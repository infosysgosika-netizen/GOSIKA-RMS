<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\Branch;
use App\Models\Order;
use App\Models\Product;
use App\Models\SubscriptionPlan;
use App\Models\User;
use App\Services\TenantProvisioningService;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class TenantIsolationAndRbacTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->fakeTransactionalEmailTransport();
        $this->seed(DatabaseSeeder::class);
    }

    public function test_tenant_cannot_read_or_modify_another_tenants_records(): void
    {
        $starter = SubscriptionPlan::query()->where('slug', 'starter')->firstOrFail();
        $second = app(TenantProvisioningService::class)->provision([
            'name' => 'Momo House',
            'owner_name' => 'Kiran Lama',
            'owner_email' => 'owner@momohouse.test',
            'plan_id' => $starter->id,
            'trial_days' => 14,
        ]);

        $spiceOrder = Order::query()->withoutGlobalScope('tenant')->firstOrFail();
        $spiceProduct = Product::query()->withoutGlobalScope('tenant')->firstOrFail();
        $spiceBranch = Branch::query()->withoutGlobalScope('tenant')->where('tenant_id', $spiceOrder->tenant_id)->firstOrFail();

        Sanctum::actingAs($second['owner']);

        $this->getJson("/api/v1/orders/{$spiceOrder->id}")->assertStatus(404);
        $this->getJson("/api/v1/products/{$spiceProduct->id}")->assertStatus(404);
        $this->postJson("/api/v1/orders/{$spiceOrder->id}/cancel", ['reason' => 'Hijack'])->assertStatus(404);

        // Cross-tenant branch header must be rejected
        $this->withHeader('X-Branch-Id', (string) $spiceBranch->id)
            ->getJson('/api/v1/dashboard')
            ->assertStatus(403);
    }

    public function test_rbac_permissions_enforce_role_boundaries(): void
    {
        $kitchenUser = User::query()->where('email', 'kitchen@spicegarden.test')->firstOrFail();
        Sanctum::actingAs($kitchenUser);

        $this->getJson('/api/v1/kitchen/orders')->assertOk();
        $this->getJson('/api/v1/reports/sales')->assertStatus(403);
        $this->postJson('/api/v1/branches', ['name' => 'Unauthorized', 'code' => 'NO'])->assertStatus(403);
    }

    public function test_plan_branch_limit_is_enforced_when_creating_branch(): void
    {
        $starter = SubscriptionPlan::query()->where('slug', 'starter')->firstOrFail();
        $provisioned = app(TenantProvisioningService::class)->provision([
            'name' => 'Single Outlet Cafe',
            'owner_name' => 'Rita Gurung',
            'owner_email' => 'owner@singlecafe.test',
            'plan_id' => $starter->id,
            'trial_days' => 14,
        ]);

        Sanctum::actingAs($provisioned['owner']);

        $this->postJson('/api/v1/branches', [
            'name' => 'Second Outlet',
            'code' => 'SEC',
        ])->assertStatus(422)
            ->assertJsonValidationErrors(['plan']);
    }
}
