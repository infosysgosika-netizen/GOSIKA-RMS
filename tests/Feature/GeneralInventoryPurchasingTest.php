<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\Branch;
use App\Models\Category;
use App\Models\Product;
use App\Models\Role;
use App\Models\SubscriptionPlan;
use App\Models\Supplier;
use App\Models\Tenant;
use App\Models\User;
use Database\Seeders\PermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class GeneralInventoryPurchasingTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(PermissionSeeder::class);
    }

    public function test_purchase_receive_updates_stock_and_supplier_ledger_and_prevents_negative_stock(): void
    {
        $tenant = Tenant::query()->create([
            'name' => 'Mart', 'slug' => 'mart', 'owner_name' => 'Owner', 'owner_email' => 'o@mart.test', 'currency' => 'NPR', 'timezone' => 'Asia/Kathmandu', 'status' => 'active',
        ]);
        $branch = Branch::query()->withoutGlobalScope('tenant')->create([
            'tenant_id' => $tenant->id, 'name' => 'Main', 'code' => 'MAIN', 'slug' => 'main', 'is_active' => true,
        ]);
        $plan = SubscriptionPlan::query()->create([
            'name' => 'Pro', 'slug' => 'pro-mart', 'monthly_price' => 1000, 'yearly_price' => 10000, 'currency' => 'NPR', 'is_active' => true, 'features_configured' => false,
        ]);
        $tenant->subscriptions()->create([
            'subscription_plan_id' => $plan->id, 'billing_cycle' => 'monthly', 'status' => 'active', 'starts_at' => now()->subDay(), 'ends_at' => now()->addMonth(), 'amount' => 1000, 'currency' => 'NPR',
        ]);
        $role = Role::query()->withoutGlobalScope('tenant')->create([
            'tenant_id' => $tenant->id, 'name' => 'Owner', 'slug' => 'owner', 'is_system' => true,
        ]);
        $user = User::query()->create([
            'tenant_id' => $tenant->id, 'name' => 'Owner', 'email' => 'o@mart.test', 'password' => bcrypt('password'), 'is_active' => true,
        ]);
        $user->roles()->attach($role->id, ['tenant_id' => $tenant->id]);
        $user->branches()->attach($branch->id, ['tenant_id' => $tenant->id]);

        $cat = Category::query()->withoutGlobalScope('tenant')->create([
            'tenant_id' => $tenant->id, 'name' => 'Dry Goods', 'slug' => 'dry-goods',
        ]);
        $product = Product::query()->withoutGlobalScope('tenant')->create([
            'tenant_id' => $tenant->id, 'category_id' => $cat->id, 'name' => 'Basmati Rice 5kg', 'slug' => 'basmati-5kg', 'price' => 950, 'cost_price' => 800, 'track_stock' => true,
        ]);
        $supplier = Supplier::query()->withoutGlobalScope('tenant')->create([
            'tenant_id' => $tenant->id, 'name' => 'Nepal Grain Traders',
        ]);

        // Receive 10 units @ 800 = 8000
        $this->actingAs($user, 'sanctum')
            ->postJson('/api/v1/general-inventory/purchases/receive', [
                'supplier_id' => $supplier->id,
                'items' => [
                    ['product_id' => $product->id, 'quantity' => 10, 'unit_cost' => 800],
                ],
            ])
            ->assertCreated()
            ->assertJsonPath('data.total_amount', 8000)
            ->assertJsonPath('data.supplier_balance', 8000);

        // Adjust down by 3 -> 7 remaining
        $this->actingAs($user, 'sanctum')
            ->postJson('/api/v1/general-inventory/adjustments', [
                'product_id' => $product->id,
                'adjustment_type' => 'damaged',
                'quantity_delta' => -3,
                'reason' => 'Torn bags',
            ])
            ->assertCreated()
            ->assertJsonPath('data.balance_after', 7);

        // Attempting to reduce by 20 must fail (no negative stock)
        $this->actingAs($user, 'sanctum')
            ->postJson('/api/v1/general-inventory/adjustments', [
                'product_id' => $product->id,
                'adjustment_type' => 'decrease',
                'quantity_delta' => -20,
                'reason' => 'Too much',
            ])
            ->assertStatus(422);

        // Supplier ledger reflects 8000 payable
        $this->actingAs($user, 'sanctum')
            ->getJson("/api/v1/general-inventory/suppliers/{$supplier->id}/ledger")
            ->assertOk()
            ->assertJsonPath('data.balance', 8000)
            ->assertJsonCount(1, 'data.entries');
    }
}
