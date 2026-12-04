<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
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
            'gosika.initial_admin.password' => 'a-strong-password',
        ]);

        app(DatabaseSeeder::class)->run();

        $admin = User::query()->where('email', 'admin@example.com')->firstOrFail();

        $this->assertSame('Workspace Administrator', $admin->name);
        $this->assertTrue($admin->is_platform_admin);
        $this->assertTrue($admin->is_active);
        $this->assertTrue(Hash::check('a-strong-password', $admin->password));
        $this->assertDatabaseMissing('tenants', ['slug' => 'spice-garden']);
    }

    public function test_production_seeding_requires_admin_environment_configuration(): void
    {
        $this->app->detectEnvironment(static fn () => 'production');

        config([
            'gosika.initial_admin.name' => null,
            'gosika.initial_admin.email' => null,
            'gosika.initial_admin.password' => null,
        ]);

        $this->expectException(InvalidArgumentException::class);
        $this->expectExceptionMessage('Set GOSIKA_ADMIN_NAME, GOSIKA_ADMIN_EMAIL');

        app(DatabaseSeeder::class)->run();
    }
}
