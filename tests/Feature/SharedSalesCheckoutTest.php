<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\Branch;
use App\Models\Category;
use App\Models\Product;
use App\Models\Role;
use App\Models\SubscriptionPlan;
use App\Models\Tenant;
use App\Models\User;
use App\Services\ProductInventoryService;
use Database\Seeders\PermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class SharedSalesCheckoutTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(PermissionSeeder::class);
    }

    public function test_inclusive_and_exclusive_tax_checkout_with_idempotency_and_stock(): void
    {
        $tenant = Tenant::query()->create([
            'name' => 'Retail Shop', 'slug' => 'retail-shop', 'owner_name' => 'Owner', 'owner_email' => 'r@shop.test', 'currency' => 'NPR', 'timezone' => 'Asia/Kathmandu', 'status' => 'active',
        ]);
        $branch = Branch::query()->withoutGlobalScope('tenant')->create([
            'tenant_id' => $tenant->id, 'name' => 'Main', 'code' => 'MAIN', 'slug' => 'main', 'is_active' => true,
        ]);
        $plan = SubscriptionPlan::query()->create([
            'name' => 'Pro', 'slug' => 'pro-retail', 'monthly_price' => 1000, 'yearly_price' => 10000, 'currency' => 'NPR', 'is_active' => true, 'features_configured' => false,
        ]);
        $tenant->subscriptions()->create([
            'subscription_plan_id' => $plan->id, 'billing_cycle' => 'monthly', 'status' => 'active', 'starts_at' => now()->subDay(), 'ends_at' => now()->addMonth(), 'amount' => 1000, 'currency' => 'NPR',
        ]);
        $role = Role::query()->withoutGlobalScope('tenant')->create([
            'tenant_id' => $tenant->id, 'name' => 'Owner', 'slug' => 'owner', 'is_system' => true,
        ]);
        $user = User::query()->create([
            'tenant_id' => $tenant->id, 'name' => 'Owner', 'email' => 'r@shop.test', 'password' => bcrypt('password'), 'is_active' => true,
        ]);
        $user->roles()->attach($role->id, ['tenant_id' => $tenant->id]);
        $user->branches()->attach($branch->id, ['tenant_id' => $tenant->id]);

        $cat = Category::query()->withoutGlobalScope('tenant')->create([
            'tenant_id' => $tenant->id, 'name' => 'General', 'slug' => 'general',
        ]);
        $product = Product::query()->withoutGlobalScope('tenant')->create([
            'tenant_id' => $tenant->id, 'category_id' => $cat->id, 'name' => 'Headphones', 'slug' => 'headphones', 'price' => 1130, 'cost_price' => 700, 'tax_rate' => 13, 'track_stock' => true,
        ]);

        // Seed 5 units of stock
        $inv = app(ProductInventoryService::class);
        $wh = $inv->getOrCreateDefaultWarehouse($tenant->id, $branch->id);
        $inv->recordMovement($tenant->id, $branch->id, (int) $wh->id, $product->id, null, 'opening', 5, 700);

        // Tax-inclusive checkout: 1130 includes 13% VAT -> taxable = 1000, tax = 130, total = 1130
        $payload = [
            'idempotency_key' => 'idem-pos-001',
            'tax_mode' => 'inclusive',
            'items' => [['product_id' => $product->id, 'quantity' => 1]],
            'payments' => [
                ['method' => 'cash', 'amount' => 600],
                ['method' => 'esewa', 'amount' => 530],
            ],
        ];

        $res1 = $this->actingAs($user, 'sanctum')
            ->postJson('/api/v1/sales/checkout', $payload)
            ->assertCreated()
            ->assertJsonPath('data.taxable_amount', 1000)
            ->assertJsonPath('data.tax_amount', 130)
            ->assertJsonPath('data.total_amount', 1130)
            ->assertJsonPath('data.payment_status', 'paid');

        // Replaying with same idempotency_key returns same document & does NOT double-deduct stock
        $res2 = $this->actingAs($user, 'sanctum')
            ->postJson('/api/v1/sales/checkout', $payload)
            ->assertCreated()
            ->assertJsonPath('data.id', $res1->json('data.id'));

        $this->assertEquals($res1->json('data.document_no'), $res2->json('data.document_no'));
        $this->assertDatabaseHas('location_stock', [
            'tenant_id' => $tenant->id,
            'product_id' => $product->id,
            'on_hand' => 4,
        ]);

        // Unpaid credit bill -> pay from Sales Register endpoint
        $credit = $this->actingAs($user, 'sanctum')
            ->postJson('/api/v1/sales/checkout', [
                'tax_mode' => 'exclusive',
                'allow_credit' => true,
                'items' => [['product_id' => $product->id, 'quantity' => 1]],
                'payments' => [],
            ])
            ->assertCreated()
            ->assertJsonPath('data.payment_status', 'unpaid');

        $dueAmount = (float) $credit->json('data.due_amount');
        $this->actingAs($user, 'sanctum')
            ->postJson('/api/v1/sales/'.$credit->json('data.id').'/payments', [
                'method' => 'cash',
                'amount' => $dueAmount,
                'reference' => 'COLLECT-001',
            ])
            ->assertCreated()
            ->assertJsonPath('data.payment_status', 'paid')
            ->assertJsonPath('data.due_amount', 0);
    }
}
