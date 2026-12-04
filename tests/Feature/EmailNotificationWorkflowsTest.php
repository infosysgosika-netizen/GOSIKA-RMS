<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Mail\TransactionalEmail;
use App\Models\PlatformSetting;
use App\Models\Subscription;
use App\Models\User;
use App\Services\PlatformMailSettings;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Mail\MailManager;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Password;
use Tests\TestCase;

class EmailNotificationWorkflowsTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->fakeTransactionalEmailTransport();
        $this->seed(DatabaseSeeder::class);
    }

    public function test_password_setup_reset_verifies_and_activates_a_new_restaurant_owner(): void
    {
        $owner = User::query()->where('email', 'owner@spicegarden.test')->firstOrFail();
        $owner->forceFill([
            'password_setup_required' => true,
            'is_active' => true,
            'email_verified_at' => null,
        ])->save();
        $token = Password::broker()->createToken($owner);

        $this->postJson('/api/v1/auth/reset-password', [
            'email' => $owner->email,
            'token' => $token,
            'password' => 'NewPassword123',
            'password_confirmation' => 'NewPassword123',
        ])->assertOk();

        $owner->refresh();
        $this->assertFalse($owner->password_setup_required);
        $this->assertTrue($owner->is_active);
        $this->assertNotNull($owner->email_verified_at);
        $this->assertTrue(Hash::check('NewPassword123', $owner->password));

        $this->postJson('/api/v1/auth/login', [
            'email' => $owner->email,
            'password' => 'NewPassword123',
        ])->assertOk();
    }

    public function test_forgot_password_uses_the_editable_branded_template_and_keeps_generic_response(): void
    {
        config(['queue.default' => 'database']);

        $owner = User::query()->where('email', 'owner@spicegarden.test')->firstOrFail();
        PlatformSetting::query()->updateOrCreate(
            ['key' => 'section_email_templates'],
            [
                'group' => 'email_templates',
                'value' => [
                    'password_reset' => [
                        'subject' => 'Custom reset for {{user_name}}',
                        'heading' => 'Choose a new password',
                        'body' => 'Use the secure link below.',
                        'action_label' => 'Continue',
                    ],
                ],
            ],
        );

        $response = $this->postJson('/api/v1/auth/forgot-password', ['email' => $owner->email]);
        $response->assertOk()
            ->assertJsonPath('data.message', 'If an account exists, a reset link has been sent.');

        Mail::assertSent(TransactionalEmail::class, function (TransactionalEmail $mail) use ($owner): bool {
            return $mail->subjectLine === "Custom reset for {$owner->name}"
                && $mail->heading === 'Choose a new password'
                && str_contains((string) $mail->actionUrl, '/reset-password?');
        });

        $unknownResponse = $this->postJson('/api/v1/auth/forgot-password', ['email' => 'missing@example.test']);
        $unknownResponse->assertOk()
            ->assertJsonPath('data.message', $response->json('data.message'));
    }

    public function test_transactional_email_builds_reply_to_with_laravel_address_type(): void
    {
        $mailer = (new MailManager(app()))->mailer('array');

        $mailer->to('recipient@example.test')->send(new TransactionalEmail(
            'Test message',
            'Test heading',
            'Test body',
            replyToAddress: 'support@example.test',
        ));

        $this->assertCount(1, $mailer->getSymfonyTransport()->messages());
    }

    public function test_subscription_reminder_days_are_configurable_and_dispatch_is_idempotent(): void
    {
        PlatformSetting::query()->updateOrCreate(
            ['key' => 'section_subscription_defaults'],
            ['group' => 'subscription_defaults', 'value' => ['email_reminder_days' => [2]]],
        );
        $subscription = Subscription::query()->whereIn('status', ['active', 'trialing'])->firstOrFail();
        $endsAt = now()->startOfDay()->addDays(2)->endOfDay();
        $subscription->forceFill(['ends_at' => $endsAt])->save();
        $eventKey = "subscription:{$subscription->id}:expiring:".$endsAt->timestamp.':2';

        $this->artisan('subscriptions:notify-email')->assertExitCode(0);
        $this->assertDatabaseHas('email_dispatches', [
            'event_key' => $eventKey,
            'recipient' => $subscription->tenant->owner_email,
        ]);

        $this->artisan('subscriptions:notify-email')->assertExitCode(0);
        $this->assertSame(1, \DB::table('email_dispatches')->where('event_key', $eventKey)->count());

        $subscription->forceFill(['ends_at' => now()->subMinute()])->save();
        $expiredKey = "subscription:{$subscription->id}:expired:".$subscription->ends_at->timestamp;
        $this->artisan('subscriptions:notify-email')->assertExitCode(0);
        $this->assertDatabaseHas('email_dispatches', ['event_key' => $expiredKey]);
    }

    public function test_platform_email_settings_never_echo_or_store_smtp_secrets(): void
    {
        $admin = User::query()->where('email', 'admin@gosika.test')->firstOrFail();
        $this->actingAs($admin, 'sanctum');
        $smtpPassword = 'must-not-be-persisted';

        $response = $this->putJson('/api/v1/platform/settings', [
            'email' => [
                'from_name' => 'GOSIKA Test',
                'from_email' => 'notifications@example.test',
                'smtp_host' => 'smtp.example.test',
                'smtp_port' => 587,
                'smtp_username' => 'smtp-user',
                'smtp_password' => $smtpPassword,
                'encryption' => 'tls',
            ],
            'email_templates' => [
                'password_reset' => [
                    'subject' => 'Reset for {{user_name}}',
                ],
            ],
        ]);

        $response->assertOk()
            ->assertJsonPath('data.email.smtp_password', '')
            ->assertJsonPath('data.email.smtp_password_configured', true)
            ->assertJsonPath('data.email_templates.password_reset.subject', 'Reset for {{user_name}}');
        $this->assertDatabaseHas('platform_settings', ['key' => 'section_email']);
        $this->assertDatabaseHas('platform_settings', ['key' => 'section_email_templates']);

        $storedEmailSettings = PlatformSetting::query()->where('key', 'section_email')->firstOrFail()->value;
        $this->assertNotSame($smtpPassword, $storedEmailSettings['smtp_password_encrypted']);
        $this->assertSame($smtpPassword, Crypt::decryptString($storedEmailSettings['smtp_password_encrypted']));
        $this->assertStringNotContainsString($smtpPassword, json_encode($storedEmailSettings));
    }

    public function test_platform_email_settings_prefill_laravel_mail_config_without_exposing_password(): void
    {
        PlatformSetting::query()->where('key', 'section_email')->delete();
        $environmentPassword = 'environment-only-secret';
        config([
            'mail.from.name' => 'Environment Mailer',
            'mail.from.address' => 'mailer@example.test',
            'mail.mailers.smtp.host' => 'smtp.environment.test',
            'mail.mailers.smtp.port' => 587,
            'mail.mailers.smtp.username' => 'environment-user',
            'mail.mailers.smtp.password' => $environmentPassword,
            'mail.mailers.smtp.scheme' => 'smtp',
        ]);
        $admin = User::query()->where('email', 'admin@gosika.test')->firstOrFail();
        $this->actingAs($admin, 'sanctum');

        $response = $this->getJson('/api/v1/platform/settings');

        $response->assertOk()
            ->assertJsonPath('data.email.from_name', 'Environment Mailer')
            ->assertJsonPath('data.email.from_email', 'mailer@example.test')
            ->assertJsonPath('data.email.smtp_host', 'smtp.environment.test')
            ->assertJsonPath('data.email.smtp_port', 587)
            ->assertJsonPath('data.email.smtp_username', 'environment-user')
            ->assertJsonPath('data.email.smtp_password', '')
            ->assertJsonPath('data.email.smtp_password_configured', true)
            ->assertJsonPath('data.email.smtp_password_source', 'environment');
        $this->assertStringNotContainsString($environmentPassword, json_encode($response->json()));

        app(PlatformMailSettings::class)->configure();
        $this->assertSame($environmentPassword, config('mail.mailers.smtp.password'));
    }

    public function test_super_admin_can_send_a_test_email_using_database_smtp_settings(): void
    {
        Mail::fake();
        $admin = User::query()->where('email', 'admin@gosika.test')->firstOrFail();
        $this->actingAs($admin, 'sanctum');

        $this->putJson('/api/v1/platform/settings', [
            'email' => [
                'from_name' => 'GOSIKA RMS',
                'from_email' => 'notifications@example.test',
                'reply_to' => 'support@example.test',
                'smtp_host' => 'smtp.example.test',
                'smtp_port' => 587,
                'smtp_username' => 'smtp-user',
                'smtp_password' => 'test-app-password',
                'encryption' => 'tls',
            ],
        ])->assertOk();

        $this->postJson('/api/v1/platform/settings/email/test', [
            'recipient' => 'admin@example.test',
        ])->assertOk()
            ->assertJsonPath('data.recipient', 'admin@example.test');

        Mail::assertSent(TransactionalEmail::class, function (TransactionalEmail $mail): bool {
            return $mail->subjectLine === 'GOSIKA RMS SMTP test'
                && $mail->replyToAddress === 'support@example.test';
        });
    }
}
