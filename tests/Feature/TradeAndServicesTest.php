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
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class TradeAndServicesTest extends TestCase
{
    use RefreshDatabase;

    public function test_serial_imei_guards_repairs_trade_orders_and_booking_conflicts(): void
    {
        $tenant = Tenant::create([
            'uuid' => (string) Str::uuid(),
            'name' => 'TechZone Trade',
            'slug' => 'techzone-trade',
            'owner_name' => 'Owner',
            'owner_email' => 'trade@gosika.test',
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
            'name' => 'Trade Plan',
            'slug' => 'trade-plan',
            'monthly_price' => 3000,
            'yearly_price' => 30000,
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
            'amount' => 3000,
            'currency' => 'NPR',
        ]);

        $role = Role::create(['tenant_id' => $tenant->id, 'name' => 'Owner', 'slug' => 'owner-t']);
        $permIds = [];
        foreach (['inventory.view', 'inventory.manage', 'orders.view', 'orders.create'] as $k) {
            $permIds[] = Permission::firstOrCreate(['key' => $k], ['label' => $k, 'group' => 'ops'])->id;
        }
        $role->permissions()->sync($permIds);

        $user = User::create([
            'tenant_id' => $tenant->id,
            'name' => 'Tech Owner',
            'email' => 'trade@gosika.test',
            'password' => bcrypt('Password123!'),
            'is_active' => true,
        ]);
        $user->roles()->attach($role->id, ['tenant_id' => $tenant->id]);
        $user->branches()->attach($branch->id, ['tenant_id' => $tenant->id]);

        $cat = Category::create(['tenant_id' => $tenant->id, 'name' => 'Phones', 'slug' => 'phones', 'is_active' => true]);
        $product = Product::create([
            'tenant_id' => $tenant->id,
            'category_id' => $cat->id,
            'name' => 'Phone X',
            'slug' => 'phone-x',
            'sku' => 'PHX',
            'price' => 50000,
            'is_available' => true,
        ]);
        $customer = Customer::create(['tenant_id' => $tenant->id, 'name' => 'Hari Thapa', 'phone' => '9800000002']);

        Sanctum::actingAs($user);
        $headers = ['X-Branch-Id' => (string) $branch->id];

        // 1. Register serial/IMEI, duplicate rejected
        $dev = $this->withHeaders($headers)->postJson('/api/v1/trade/serials', [
            'product_id' => $product->id,
            'serial_number' => 'SN-001',
            'imei_1' => '351234567890001',
            'warranty_months' => 12,
        ])->assertCreated();
        $devId = $dev->json('data.id');

        $this->withHeaders($headers)->postJson('/api/v1/trade/serials', [
            'product_id' => $product->id,
            'serial_number' => 'SN-001',
        ])->assertStatus(422);

        // 2. Sell device once -> warranty activated; selling twice blocked
        $this->withHeaders($headers)->postJson("/api/v1/trade/serials/{$devId}/sell", [
            'customer_id' => $customer->id,
        ])->assertOk()->assertJsonPath('data.status', 'sold');

        $this->withHeaders($headers)->postJson("/api/v1/trade/serials/{$devId}/sell", [
            'customer_id' => $customer->id,
        ])->assertStatus(422);

        // 3. Repair job lifecycle
        $job = $this->withHeaders($headers)->postJson('/api/v1/trade/repair-jobs', [
            'job_type' => 'repair',
            'customer_id' => $customer->id,
            'stock_serial_id' => $devId,
            'device_label' => 'Phone X (SN-001)',
            'reported_issue' => 'Cracked display',
            'estimated_cost' => 4500,
        ])->assertCreated();

        $this->withHeaders($headers)->patchJson('/api/v1/trade/repair-jobs/'.$job->json('data.id').'/status', [
            'status' => 'ready',
            'final_cost' => 4200,
        ])->assertOk()->assertJsonPath('data.status', 'ready');

        // 4. Quotation -> Sales Order -> Delivery dispatch
        $qtn = $this->withHeaders($headers)->postJson('/api/v1/trade/orders', [
            'order_kind' => 'quotation',
            'customer_id' => $customer->id,
            'total_amount' => 120000,
            'advance_amount' => 30000,
        ])->assertCreated();

        $this->withHeaders($headers)->postJson('/api/v1/trade/orders/'.$qtn->json('data.id').'/convert')
            ->assertOk()
            ->assertJsonPath('data.order_kind', 'sales_order');

        $this->withHeaders($headers)->postJson('/api/v1/trade/deliveries', [
            'trade_order_id' => $qtn->json('data.id'),
            'vehicle_number' => 'BA 1 KHA 1234',
            'driver_name' => 'Raju',
            'site_address' => 'Patan',
        ])->assertCreated()->assertJsonPath('data.status', 'dispatched');

        // 5. Service booking anti-double-booking overlap check
        $this->withHeaders($headers)->postJson('/api/v1/trade/bookings', [
            'customer_id' => $customer->id,
            'assigned_user_id' => $user->id,
            'booking_date' => '2026-12-25',
            'start_time' => '10:00',
            'end_time' => '11:00',
            'price' => 1500,
        ])->assertCreated();

        // Overlapping 10:30–11:30 must be rejected
        $this->withHeaders($headers)->postJson('/api/v1/trade/bookings', [
            'customer_id' => $customer->id,
            'assigned_user_id' => $user->id,
            'booking_date' => '2026-12-25',
            'start_time' => '10:30',
            'end_time' => '11:30',
            'price' => 1500,
        ])->assertStatus(422);

        // Non-overlapping 11:00–12:00 succeeds
        $this->withHeaders($headers)->postJson('/api/v1/trade/bookings', [
            'customer_id' => $customer->id,
            'assigned_user_id' => $user->id,
            'booking_date' => '2026-12-25',
            'start_time' => '11:00',
            'end_time' => '12:00',
            'price' => 1500,
        ])->assertCreated();
    }
}
