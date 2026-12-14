<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Mail\TransactionalEmail;
use App\Models\SubscriptionPlan;
use App\Models\Tenant;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Storage;
use Illuminate\Http\UploadedFile;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AuthAndPlatformTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->fakeTransactionalEmailTransport();
        $this->seed(DatabaseSeeder::class);
    }

    public function test_users_can_authenticate_and_fetch_profile(): void
    {
        $response = $this->postJson('/api/v1/auth/login', [
            'email' => 'admin@gosika.test',
            'password' => 'Password123!',
        ]);

        $response->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.user.is_platform_admin', true);

        $token = $response->json('data.token');

        $this->withToken($token)
            ->getJson('/api/v1/auth/me')
            ->assertOk()
            ->assertJsonPath('data.email', 'admin@gosika.test');
    }

    public function test_user_can_request_and_complete_a_password_reset(): void
    {
        $user = User::query()->where('email', 'owner@spicegarden.test')->firstOrFail();
        $user->forceFill([
            'password_setup_required' => true,
            'email_verified_at' => null,
        ])->save();

        $this->postJson('/api/v1/auth/forgot-password', ['email' => $user->email])
            ->assertOk()
            ->assertJsonPath('data.message', 'If an account exists, a reset link has been sent.');

        $token = null;
        Mail::assertSent(TransactionalEmail::class, function (TransactionalEmail $mail) use (&$token): bool {
            $url = (string) $mail->actionUrl;
            parse_str((string) parse_url($url, PHP_URL_QUERY), $query);
            $token = $query['token'] ?? null;

            return str_contains($url, '/reset-password?');
        });
        $this->assertIsString($token);

        $tokenRecord = $user->createToken('existing-session')->accessToken;

        $this->postJson('/api/v1/auth/reset-password', [
            'email' => $user->email,
            'token' => $token,
            'password' => 'NewPassword123!',
            'password_confirmation' => 'NewPassword123!',
        ])
            ->assertOk()
            ->assertJsonPath('data.message', 'Your password has been set successfully.');

        $user->refresh();
        $this->assertTrue(Hash::check('NewPassword123!', $user->password));
        $this->assertFalse($user->password_setup_required);
        $this->assertNotNull($user->email_verified_at);
        $this->assertDatabaseMissing('personal_access_tokens', ['id' => $tokenRecord->id]);
        $this->assertDatabaseHas('audit_logs', [
            'action' => 'auth.password_reset',
            'entity_id' => $user->id,
        ]);

        $this->postJson('/api/v1/auth/reset-password', [
            'email' => $user->email,
            'token' => $token,
            'password' => 'AnotherPassword123!',
            'password_confirmation' => 'AnotherPassword123!',
        ])->assertStatus(422);
    }

    public function test_password_reset_requires_matching_password_confirmation(): void
    {
        $this->postJson('/api/v1/auth/reset-password', [
            'email' => 'admin@gosika.test',
            'token' => 'unused-token',
            'password' => 'NewPassword123!',
            'password_confirmation' => 'DifferentPassword123!',
        ])
            ->assertStatus(422)
            ->assertJsonValidationErrors('password');
    }

    public function test_forgot_password_response_does_not_disclose_unknown_accounts(): void
    {
        $sentBefore = Mail::sent(TransactionalEmail::class)->count();

        $this->postJson('/api/v1/auth/forgot-password', ['email' => 'unknown@gosika.test'])
            ->assertOk()
            ->assertJsonPath('data.message', 'If an account exists, a reset link has been sent.');

        Mail::assertSentTimes(TransactionalEmail::class, $sentBefore);
    }

    public function test_restaurant_owner_cannot_access_platform_portal(): void
    {
        $owner = User::query()->where('email', 'owner@spicegarden.test')->firstOrFail();
        Sanctum::actingAs($owner);

        $this->getJson('/api/v1/platform/dashboard')->assertStatus(403);
        $this->getJson('/api/v1/platform/restaurants')->assertStatus(403);
    }

    public function test_platform_admin_can_edit_restaurant_and_primary_owner_details(): void
    {
        $admin = User::query()->where('email', 'admin@gosika.test')->firstOrFail();
        $tenant = Tenant::query()->where('slug', 'spice-garden')->firstOrFail();
        $owner = User::query()
            ->where('tenant_id', $tenant->id)
            ->where('email', $tenant->owner_email)
            ->firstOrFail();
        $this->actingAs($admin, 'sanctum');

        $this->patchJson("/api/v1/platform/restaurants/{$tenant->id}", [
            'owner_email' => 'admin@gosika.test',
        ])
            ->assertStatus(422)
            ->assertJsonValidationErrors('owner_email');

        $this->patchJson("/api/v1/platform/restaurants/{$tenant->id}", [
            'name' => 'Spice Garden Bistro',
            'owner_name' => 'Aarav Sharma Updated',
            'owner_email' => 'aarav.updated@spicegarden.test',
            'phone' => '+977-9801234567',
            'city' => 'Lalitpur',
        ])
            ->assertOk()
            ->assertJsonPath('data.name', 'Spice Garden Bistro')
            ->assertJsonPath('data.owner_email', 'aarav.updated@spicegarden.test');

        $this->assertDatabaseHas('users', [
            'id' => $owner->id,
            'name' => 'Aarav Sharma Updated',
            'email' => 'aarav.updated@spicegarden.test',
            'phone' => '+977-9801234567',
        ]);
        $this->assertDatabaseHas('tenants', [
            'id' => $tenant->id,
            'name' => 'Spice Garden Bistro',
            'city' => 'Lalitpur',
        ]);
    }

    public function test_super_admin_can_provision_suspend_approve_and_impersonate_restaurant(): void
    {
        $admin = User::query()->where('email', 'admin@gosika.test')->firstOrFail();
        $starter = SubscriptionPlan::query()->where('slug', 'starter')->firstOrFail();
        Sanctum::actingAs($admin);

        $this->getJson('/api/v1/platform/dashboard')
            ->assertOk()
            ->assertJsonStructure(['data' => ['summary', 'revenue_trend', 'plan_distribution', 'recent_activities', 'renewals']]);

        $create = $this->postJson('/api/v1/platform/restaurants', [
            'name' => 'Himalayan Bistro',
            'owner_name' => 'Suman Shrestha',
            'owner_email' => 'owner@himalayan.test',
            'phone' => '+977-9801234567',
            'city' => 'Lalitpur',
            'plan_id' => $starter->id,
            'trial_days' => 14,
        ]);

        $create->assertStatus(201)->assertJsonPath('data.name', 'Himalayan Bistro');
        $this->assertArrayNotHasKey('temporary_password', $create->json('data'));
        $tenantId = $create->json('data.id');
        $restaurantOwner = User::query()->where('email', 'owner@himalayan.test')->firstOrFail();
        $this->assertTrue($restaurantOwner->password_setup_required);
        $this->assertNull($restaurantOwner->email_verified_at);
        $this->assertFalse(Hash::check('Password123!', $restaurantOwner->password));

        $this->postJson("/api/v1/platform/restaurants/{$tenantId}/suspend", ['reason' => 'Billing review'])
            ->assertOk()
            ->assertJsonPath('data.status', 'suspended');

        $this->postJson("/api/v1/platform/restaurants/{$tenantId}/approve")
            ->assertOk()
            ->assertJsonPath('data.status', 'active');

        $impersonate = $this->postJson("/api/v1/platform/restaurants/{$tenantId}/impersonate");
        $impersonate->assertOk()->assertJsonStructure(['data' => ['token', 'expires_at']]);

        $this->assertDatabaseHas('audit_logs', [
            'action' => 'impersonation.started',
            'entity_id' => $tenantId,
        ]);

        $tenant = Tenant::query()->findOrFail($tenantId);
        $this->assertSame('active', $tenant->status);
    }

    public function test_signed_in_user_can_manage_profile_and_email_change_requires_password(): void
    {
        $user = User::query()->where('email', 'owner@spicegarden.test')->firstOrFail();
        Sanctum::actingAs($user);

        $this->patchJson('/api/v1/auth/profile', [
            'name' => 'Aarav Updated',
            'email' => 'aarav.updated@spicegarden.test',
            'phone' => '+977-9801234567',
            'avatar_url' => null,
        ])
            ->assertStatus(422)
            ->assertJsonValidationErrors('current_password');

        $this->patchJson('/api/v1/auth/profile', [
            'name' => 'Aarav Updated',
            'email' => 'aarav.updated@spicegarden.test',
            'phone' => '+977-9801234567',
            'avatar_url' => null,
            'current_password' => 'Password123!',
        ])
            ->assertOk()
            ->assertJsonPath('data.name', 'Aarav Updated')
            ->assertJsonPath('data.email', 'aarav.updated@spicegarden.test');

        $this->assertDatabaseHas('users', [
            'id' => $user->id,
            'email' => 'aarav.updated@spicegarden.test',
            'phone' => '+977-9801234567',
            'email_verified_at' => null,
        ]);
    }

    public function test_user_can_upload_own_avatar(): void
    {
        Storage::fake('public');
        $user = User::query()->where('email', 'admin@gosika.test')->firstOrFail();
        Sanctum::actingAs($user);

        $response = $this->postJson('/api/v1/auth/profile/avatar', [
            'file' => UploadedFile::fake()->image('profile.png'),
        ]);

        $response->assertCreated()->assertJsonStructure(['data' => ['path', 'url']]);
        Storage::disk('public')->assertExists($response->json('data.path'));
    }

    public function test_user_can_change_password_and_revoke_other_sessions(): void
    {
        $user = User::query()->where('email', 'admin@gosika.test')->firstOrFail();
        $currentToken = $user->createToken('current-session');
        $otherToken = $user->createToken('other-session')->accessToken;

        $this->withToken($currentToken->plainTextToken)
            ->putJson('/api/v1/auth/password', [
                'current_password' => 'incorrect',
                'password' => 'NewPassword123!',
                'password_confirmation' => 'NewPassword123!',
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors('current_password');

        $this->withToken($currentToken->plainTextToken)
            ->putJson('/api/v1/auth/password', [
                'current_password' => 'Password123!',
                'password' => 'NewPassword123!',
                'password_confirmation' => 'NewPassword123!',
            ])
            ->assertOk()
            ->assertJsonPath('data.message', 'Password changed successfully.');

        $this->assertTrue(Hash::check('NewPassword123!', $user->refresh()->password));
        $this->assertDatabaseHas('personal_access_tokens', ['id' => $currentToken->accessToken->id]);
        $this->assertDatabaseMissing('personal_access_tokens', ['id' => $otherToken->id]);
    }

    public function test_platform_role_assignment_restricts_admin_permissions(): void
    {
        $admin = User::query()->where('email', 'admin@gosika.test')->firstOrFail();
        $restrictedAdmin = User::factory()->create([
            'email' => 'restricted-admin@gosika.test',
            'is_platform_admin' => true,
        ]);
        Sanctum::actingAs($admin);

        $role = $this->postJson('/api/v1/platform/roles', [
            'name' => 'Dashboard Reviewer',
            'permissions' => ['platform.dashboard.view', 'platform.users.view'],
        ])
            ->assertCreated()
            ->assertJsonPath('data.slug', 'dashboard-reviewer')
            ->json('data');

        $this->patchJson("/api/v1/platform/users/{$restrictedAdmin->id}/roles", [
            'roles' => [$role['id']],
        ])
            ->assertOk()
            ->assertJsonPath('data.roles_configured', true);

        $restrictedAdmin->refresh();
        $this->assertSame(
            ['platform.dashboard.view', 'platform.users.view'],
            $restrictedAdmin->permissionKeys(),
        );

        Sanctum::actingAs($restrictedAdmin);
        $this->getJson('/api/v1/platform/dashboard')->assertOk();
        $this->getJson('/api/v1/platform/restaurants')->assertForbidden();
        $this->getJson('/api/v1/platform/roles')->assertForbidden();
    }
}
