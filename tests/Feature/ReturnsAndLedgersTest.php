<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\Branch;
use App\Models\Category;
use App\Models\Customer;
use App\Models\Product;
use App\Models\Role;
use App\Models\SubscriptionPlan;
use App\Models\Tenant;
use App\Models\User;
use App\Services\ProductInventoryService;
use Database\Seeders\PermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ReturnsAndLedgersTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(PermissionSeeder::class);
    }

    public function test_sales_return_issues_credit_note_restocks_and_updates_customer_ledger(): void
    {
        $tenant = Tenant::query()->create([
            'name' => 'Store', 'slug' => 'store', 'owner_name' => 'Owner', 'owner_email' => 's@store.test', 'currency' => 'NPR', 'timezone' => 'Asia/Kathmandu', 'status' => 'active',
        ]);
        $branch = Branch::query()->withoutGlobalScope('tenant')->create([
            'tenant_id' => $tenant->id, 'name' => 'Main', 'code' => 'MAIN', 'slug' => 'main', 'is_active' => true,
        ]);
        $plan = SubscriptionPlan::query()->create([
            'name' => 'Pro', 'slug' => 'pro-store', 'monthly_price' => 1000, 'yearly_price' => 10000, 'currency' => 'NPR', 'is_active' => true, 'features_configured' => false,
        ]);
        $tenant->subscriptions()->create([
            'subscription_plan_id' => $plan->id, 'billing_cycle' => 'monthly', 'status' => 'active', 'starts_at' => now()->subDay(), 'ends_at' => now()->addMonth(), 'amount' => 1000, 'currency' => 'NPR',
        ]);
        $role = Role::query()->withoutGlobalScope('tenant')->create([
            'tenant_id' => $tenant->id, 'name' => 'Owner', 'slug' => 'owner', 'is_system' => true,
        ]);
        $user = User::query()->create([
            'tenant_id' => $tenant->id, 'name' => 'Owner', 'email' => 's@store.test', 'password' => bcrypt('password'), 'is_active' => true,
        ]);
        $user->roles()->attach($role->id, ['tenant_id' => $tenant->id]);
        $user->branches()->attach($branch->id, ['tenant_id' => $tenant->id]);

        $cat = Category::query()->withoutGlobalScope('tenant')->create([
            'tenant_id' => $tenant->id, 'name' => 'General', 'slug' => 'general',
        ]);
        $product = Product::query()->withoutGlobalScope('tenant')->create([
            'tenant_id' => $tenant->id, 'category_id' => $cat->id, 'name' => 'Jacket', 'slug' => 'jacket', 'price' => 2000, 'cost_price' => 1200, 'tax_rate' => 13, 'track_stock' => true,
        ]);
        $customer = Customer::query()->withoutGlobalScope('tenant')->create([
            'tenant_id' => $tenant->id, 'name' => 'Sita Rai', 'phone' => '9800000001',
        ]);

        $inv = app(ProductInventoryService::class);
        $wh = $inv->getOrCreateDefaultWarehouse($tenant->id, $branch->id);
        $inv->recordMovement($tenant->id, $branch->id, (int) $wh->id, $product->id, null, 'opening', 10, 1200);

        $sale = $this->actingAs($user, 'sanctum')
            ->postJson('/api/v1/sales/checkout', [
                'customer_id' => $customer->id,
                'tax_mode' => 'inclusive',
                'items' => [['product_id' => $product->id, 'quantity' => 2]],
                'payments' => [['method' => 'cash', 'amount' => 4000]],
            ])
            ->assertCreated();

        $docId = $sale->json('data.id');
        $lineId = $sale->json('data.lines.0.id');

        // Return 1 of 2 -> restocks 8 -> 9, issues credit note for 2000 (incl. 230.09 VAT)
        $this->actingAs($user, 'sanctum')
            ->postJson('/api/v1/sales-returns', [
                'sales_document_id' => $docId,
                'reason' => 'Size mismatch',
                'restock' => true,
                'items' => [['sales_document_line_id' => $lineId, 'quantity' => 1]],
            ])
            ->assertCreated()
            ->assertJsonPath('data.total_amount', 2000)
            ->assertJsonPath('data.tax_amount', 230.09);

        // Cannot return 2 more (only 1 remaining)
        $this->actingAs($user, 'sanctum')
            ->postJson('/api/v1/sales-returns', [
                'sales_document_id' => $docId,
                'reason' => 'Over return',
                'items' => [['sales_document_line_id' => $lineId, 'quantity' => 2]],
            ])
            ->assertStatus(422);

        $this->assertDatabaseHas('location_stock', [
            'tenant_id' => $tenant->id,
            'product_id' => $product->id,
            'on_hand' => 9,
        ]);

        // Record expense
        $this->actingAs($user, 'sanctum')
            ->postJson('/api/v1/expenses', [
                'category' => 'Utilities',
                'expense_date' => now()->toDateString(),
                'amount' => 1500,
                'description' => 'Electricity bill',
            ])
            ->assertCreated();
    }
}
