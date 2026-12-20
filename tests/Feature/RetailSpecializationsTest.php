<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\Branch;
use App\Models\Category;
use App\Models\Customer;
use App\Models\Permission;
use App\Models\Product;
use App\Models\Role;
use App\Models\SubscriptionPlan;
use App\Models\Tenant;
use App\Models\User;
use App\Services\SalesCheckoutService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class RetailSpecializationsTest extends TestCase
{
    use RefreshDatabase;

    public function test_batches_expiry_guard_loyalty_and_exchanges(): void
    {
        $tenant = Tenant::create([
            'uuid' => (string) Str::uuid(),
            'name' => 'Everest Grocery',
            'slug' => 'everest-grocery',
            'owner_name' => 'Owner',
            'owner_email' => 'grocery@gosika.test',
            'currency' => 'NPR',
            'timezone' => 'Asia/Kathmandu',
            'status' => 'active',
        ]);
        $branch = Branch::create([
            'tenant_id' => $tenant->id,
            'name' => 'Main',
            'code' => 'MAIN',
            'slug' => 'main',
            'is_active' => true,
        ]);
        $plan = SubscriptionPlan::create([
            'name' => 'Grocery Plan',
            'slug' => 'grocery-plan',
            'monthly_price' => 1500,
            'yearly_price' => 15000,
            'currency' => 'NPR',
            'is_active' => true,
            'features_configured' => false,
        ]);
        $tenant->subscriptions()->create([
            'subscription_plan_id' => $plan->id,
            'billing_cycle' => 'monthly',
            'status' => 'active',
            'starts_at' => now()->subDay(),
            'ends_at' => now()->addMonth(),
            'amount' => 1500,
            'currency' => 'NPR',
        ]);

        $role = Role::create(['tenant_id' => $tenant->id, 'name' => 'Owner', 'slug' => 'owner-g']);
        $permIds = [];
        foreach (['inventory.view', 'inventory.manage', 'customers.view', 'orders.view', 'orders.create'] as $k) {
            $permIds[] = Permission::firstOrCreate(['key' => $k], ['label' => $k, 'group' => 'ops'])->id;
        }
        $role->permissions()->sync($permIds);

        $user = User::create([
            'tenant_id' => $tenant->id,
            'name' => 'Grocery Owner',
            'email' => 'grocery@gosika.test',
            'password' => bcrypt('Password123!'),
            'is_active' => true,
        ]);
        $user->roles()->attach($role->id, ['tenant_id' => $tenant->id]);
        $user->branches()->attach($branch->id, ['tenant_id' => $tenant->id]);

        $cat = Category::create(['tenant_id' => $tenant->id, 'name' => 'Dairy', 'slug' => 'dairy', 'is_active' => true]);
        $product = Product::create([
            'tenant_id' => $tenant->id,
            'category_id' => $cat->id,
            'name' => 'Fresh Milk 1L',
            'slug' => 'fresh-milk-1l',
            'sku' => 'MILK-1L',
            'price' => 120,
            'is_available' => true,
        ]);
        $customer = Customer::create([
            'tenant_id' => $tenant->id,
            'name' => 'Sita Rai',
            'phone' => '9800000001',
        ]);

        Sanctum::actingAs($user);
        $headers = ['X-Branch-Id' => (string) $branch->id];

        // 1. Register an expired batch & a valid future batch
        $expRes = $this->withHeaders($headers)->postJson('/api/v1/retail/batches', [
            'product_id' => $product->id,
            'batch_number' => 'B-OLD',
            'manufactured_date' => now()->subMonths(6)->toDateString(),
            'expiry_date' => now()->subDay()->toDateString(),
            'received_qty' => 10,
            'unit_cost' => 90,
        ])->assertCreated()->assertJsonPath('data.status', 'expired');

        // Cannot restore an expired batch to eligible
        $this->withHeaders($headers)->patchJson('/api/v1/retail/batches/'.$expRes->json('data.id').'/status', [
            'status' => 'eligible',
        ])->assertStatus(422);

        $this->withHeaders($headers)->postJson('/api/v1/retail/batches', [
            'product_id' => $product->id,
            'batch_number' => 'B-NEW',
            'manufactured_date' => now()->subDays(2)->toDateString(),
            'expiry_date' => now()->addDays(15)->toDateString(),
            'received_qty' => 20,
            'unit_cost' => 95,
        ])->assertCreated()->assertJsonPath('data.status', 'near_expiry');

        // 2. Expiry window filter returns only near-expiry batch
        $near = $this->withHeaders($headers)->getJson('/api/v1/retail/batches?expiry_window=30')->assertOk();
        $this->assertCount(1, $near->json('data.data'));
        $this->assertEquals('B-NEW', $near->json('data.data.0.batch_number'));

        // 3. Loyalty earn & redeem balance guard
        $this->withHeaders($headers)->postJson("/api/v1/retail/loyalty/{$customer->id}", [
            'entry_type' => 'earn',
            'points' => 50,
        ])->assertCreated()->assertJsonPath('data.points_balance', 50);

        $this->withHeaders($headers)->postJson("/api/v1/retail/loyalty/{$customer->id}", [
            'entry_type' => 'redeem',
            'points' => 80,
        ])->assertStatus(422);

        $this->withHeaders($headers)->postJson("/api/v1/retail/loyalty/{$customer->id}", [
            'entry_type' => 'redeem',
            'points' => 20,
        ])->assertCreated()->assertJsonPath('data.points_balance', 30);

        // 4. Sales exchange calculates price difference
        $doc = app(SalesCheckoutService::class)->checkout($tenant->id, $branch->id, [
            'idempotency_key' => 'exg-seed-'.Str::random(6),
            'customer_id' => $customer->id,
            'tax_mode' => 'exclusive',
            'items' => [['product_id' => $product->id, 'quantity' => 1]],
            'payments' => [['method' => 'cash', 'amount' => 120]],
        ], $user->id);

        $this->withHeaders($headers)->postJson('/api/v1/retail/exchanges', [
            'original_sales_document_id' => $doc['id'],
            'exchange_type' => 'size',
            'returned_amount' => 120,
            'replacement_amount' => 180,
        ])->assertCreated()->assertJsonPath('data.price_difference', 60);
    }
}
