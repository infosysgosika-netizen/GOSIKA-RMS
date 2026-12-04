<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use InvalidArgumentException;
use Tests\TestCase;

class PlatformAdminSeederTest extends TestCase
{
    use RefreshDatabase;

    public function test_production_seeding_creates_configured_admin_without_demo_fixtures(): void
    {
        $this->app->detectEnvironment(static fn () => 'production');

        config([
            'gosika.initial_admin.name' => 'Workspace Administrator',
            'gosika.initial_admin.email' => 'admin@example.com',
            'gosika.initial_admin.password' => 'Abcd1234',
        ]);

        app(DatabaseSeeder::class)->run();

        $admin = User::query()->where('email', 'admin@example.com')->firstOrFail();

        $this->assertSame('Workspace Administrator', $admin->name);
        $this->assertTrue($admin->is_platform_admin);
        $this->assertTrue($admin->is_active);
        $this->assertTrue(Hash::check('Abcd1234', $admin->password));
        $this->assertDatabaseMissing('tenants', ['slug' => 'spice-garden']);
    }

    public function test_production_seeding_skips_admin_when_credentials_are_not_configured(): void
    {
        $this->app->detectEnvironment(static fn () => 'production');

        config([
            'gosika.initial_admin.name' => '',
            'gosika.initial_admin.email' => '',
            'gosika.initial_admin.password' => '',
        ]);

        Log::shouldReceive('warning')
            ->once()
            ->withArgs(fn (string $message) => str_contains($message, 'Platform admin seeding skipped'));

        app(DatabaseSeeder::class)->run();

        $this->assertDatabaseCount('users', 0);
        $this->assertDatabaseMissing('tenants', ['slug' => 'spice-garden']);
    }

    public function test_production_seeding_rejects_partially_configured_admin_credentials(): void
    {
        $this->app->detectEnvironment(static fn () => 'production');

        config([
            'gosika.initial_admin.name' => 'Workspace Administrator',
            'gosika.initial_admin.email' => '',
            'gosika.initial_admin.password' => '',
        ]);

        $this->expectException(InvalidArgumentException::class);
        $this->expectExceptionMessage('To seed a platform admin');

        app(DatabaseSeeder::class)->run();
    }

    public function test_production_seeding_rejects_passwords_shorter_than_eight_characters(): void
    {
        $this->app->detectEnvironment(static fn () => 'production');

        config([
            'gosika.initial_admin.name' => 'Workspace Administrator',
            'gosika.initial_admin.email' => 'admin@example.com',
            'gosika.initial_admin.password' => 'abc1234',
        ]);

        $this->expectException(InvalidArgumentException::class);
        $this->expectExceptionMessage('at least 8 characters');

        app(DatabaseSeeder::class)->run();
    }

    public function test_interactive_production_seeding_prompts_for_initial_admin_credentials(): void
    {
        $this->app->detectEnvironment(static fn () => 'production');

        config([
            'gosika.initial_admin.name' => '',
            'gosika.initial_admin.email' => '',
            'gosika.initial_admin.password' => '',
        ]);

        $this->artisan('db:seed', [
            '--class' => \Database\Seeders\PlatformAdminSeeder::class,
            '--force' => true,
        ])
            ->expectsQuestion('Platform admin name', 'Workspace Administrator')
            ->expectsQuestion('Platform admin email', 'admin@example.com')
            ->expectsQuestion('Platform admin password (minimum 8 characters)', 'Abcd1234')
            ->expectsQuestion('Confirm platform admin password', 'Abcd1234')
            ->assertExitCode(0);

        $admin = User::query()->where('email', 'admin@example.com')->firstOrFail();
        $this->assertSame('Workspace Administrator', $admin->name);
        $this->assertTrue(Hash::check('Abcd1234', $admin->password));
    }
}
