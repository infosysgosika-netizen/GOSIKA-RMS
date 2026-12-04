<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\SubscriptionPlan;
use App\Models\Tenant;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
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

    public function test_restaurant_owner_cannot_access_platform_portal(): void
    {
        $owner = User::query()->where('email', 'owner@spicegarden.test')->firstOrFail();
        Sanctum::actingAs($owner);

        $this->getJson('/api/v1/platform/dashboard')->assertStatus(403);
        $this->getJson('/api/v1/platform/restaurants')->assertStatus(403);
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
}
