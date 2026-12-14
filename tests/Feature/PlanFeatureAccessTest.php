<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\Subscription;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class PlanFeatureAccessTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->fakeTransactionalEmailTransport();
        $this->seed(DatabaseSeeder::class);
    }

    public function test_plan_features_set_default_page_permissions_and_restaurant_overrides(): void
    {
        $owner = User::query()->where('email', 'owner@spicegarden.test')->firstOrFail();
        $tenant = $owner->tenant;
        $subscription = Subscription::query()
            ->where('tenant_id', $tenant->id)
            ->latest('id')
            ->firstOrFail();
        $subscription->update([
            'status' => 'active',
            'starts_at' => now()->subDay(),
            'ends_at' => now()->addMonth(),
        ]);
        $tenant->subscriptions()->where('id', '!=', $subscription->id)->update(['status' => 'cancelled']);
        $plan = $subscription->plan;

        $plan->features()->delete();
        $plan->update(['features_configured' => true]);
        $plan->features()->create([
            'key' => 'orders',
            'label' => 'POS & orders',
            'limit_type' => 'boolean',
            'limit_value' => 1,
        ]);

        $this->assertTrue($owner->hasPermission('orders.view'));
        $this->assertFalse($owner->hasPermission('inventory.view'));

        $settings = $tenant->settings ?? [];
        $settings['feature_overrides'] = ['inventory' => true];
        $tenant->update(['settings' => $settings]);
        $owner->unsetRelation('tenant');
        $this->assertTrue($owner->hasPermission('inventory.view'));

        $settings['feature_overrides'] = ['orders' => false];
        $tenant->update(['settings' => $settings]);
        $owner->unsetRelation('tenant');
        $this->assertFalse($owner->hasPermission('orders.view'));
    }

    public function test_platform_can_configure_plan_modules_and_restaurant_overrides(): void
    {
        $tenant = User::query()->where('email', 'owner@spicegarden.test')->firstOrFail()->tenant;
        $admin = User::query()->create([
            'name' => 'Platform admin',
            'email' => 'platform-feature-admin@example.test',
            'password' => Hash::make('Password123!'),
            'is_platform_admin' => true,
            'is_active' => true,
        ]);
        Sanctum::actingAs($admin);

        $this->getJson('/api/v1/platform/plan-features')
            ->assertOk()
            ->assertJsonFragment(['key' => 'orders', 'label' => 'POS & orders']);

        $this->postJson('/api/v1/platform/plans', [
            'name' => 'Incomplete feature plan',
            'monthly_price' => 100,
            'annual_price' => 1000,
            'trial_days' => 0,
        ])->assertUnprocessable()->assertJsonValidationErrors('features');

        $plan = $this->postJson('/api/v1/platform/plans', [
            'name' => 'Feature test plan',
            'monthly_price' => 100,
            'annual_price' => 1000,
            'trial_days' => 0,
            'features' => [[
                'key' => 'orders',
                'label' => 'POS & orders',
                'limit_type' => 'boolean',
                'limit_value' => 1,
            ]],
        ])->assertCreated();

        $this->assertTrue($plan->json('data.features_configured'));
        $this->assertSame('orders', $plan->json('data.features.0.key'));

        $this->patchJson("/api/v1/platform/restaurants/{$tenant->id}/features", [
            'overrides' => ['inventory' => true],
        ])->assertOk()
            ->assertJsonPath('data.overrides.inventory', true);
    }
}
