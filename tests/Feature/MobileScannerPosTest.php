<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\Branch;
use App\Models\Category;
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

class MobileScannerPosTest extends TestCase
{
    use RefreshDatabase;

    private function createCashier(string $name, string $slug): array
    {
        $tenant = Tenant::create([
            'uuid' => (string) Str::uuid(),
            'name' => $name,
            'slug' => $slug,
            'owner_name' => 'Owner '.$name,
            'owner_email' => 'owner-'.$slug.'@gosika.test',
            'currency' => 'NPR',
            'timezone' => 'Asia/Kathmandu',
            'status' => 'active',
        ]);

        $plan = SubscriptionPlan::firstOrCreate(
            ['slug' => 'test-retail-plan'],
            [
                'name' => 'Test Retail Plan',
                'monthly_price' => 1000,
                'yearly_price' => 10000,
                'currency' => 'NPR',
                'is_active' => true,
                'features_configured' => false,
            ],
        );
        $tenant->subscriptions()->create([
            'subscription_plan_id' => $plan->id,
            'billing_cycle' => 'monthly',
            'status' => 'active',
            'starts_at' => now()->subDay(),
            'ends_at' => now()->addMonth(),
            'amount' => 1000,
            'currency' => 'NPR',
        ]);

        $branch = Branch::create([
            'tenant_id' => $tenant->id,
            'name' => 'Main Branch',
            'code' => 'MAIN-'.$tenant->id,
            'slug' => 'main-'.$tenant->id,
            'is_active' => true,
        ]);

        $role = Role::create([
            'tenant_id' => $tenant->id,
            'name' => 'Cashier',
            'slug' => 'cashier-'.$tenant->id,
        ]);

        $permIds = [];
        foreach (['orders.view', 'orders.create', 'products.view'] as $key) {
            $perm = Permission::firstOrCreate(['key' => $key], ['label' => $key, 'group' => 'operations']);
            $permIds[] = $perm->id;
        }
        $role->permissions()->sync($permIds);

        $user = User::create([
            'tenant_id' => $tenant->id,
            'name' => 'Cashier '.$name,
            'email' => $slug.'@gosika.test',
            'password' => bcrypt('Password123!'),
            'is_active' => true,
        ]);
        $user->roles()->attach($role->id, ['tenant_id' => $tenant->id]);
        $user->branches()->attach($branch->id, ['tenant_id' => $tenant->id]);

        $category = Category::create([
            'tenant_id' => $tenant->id,
            'name' => 'General',
            'slug' => 'general-'.$tenant->id,
            'is_active' => true,
        ]);

        $product = Product::create([
            'tenant_id' => $tenant->id,
            'category_id' => $category->id,
            'name' => 'Notebook A5',
            'slug' => 'notebook-a5-'.$tenant->id,
            'sku' => 'NB-'.$tenant->id,
            'barcode' => '890123456789'.$tenant->id,
            'price' => 150.00,
            'tax_rate' => 13,
            'is_available' => true,
        ]);

        return [$tenant, $branch, $user, $product];
    }

    public function test_pairing_scan_dedupe_checkout_and_tenant_isolation(): void
    {
        [$tenantA, $branchA, $userA, $productA] = $this->createCashier('Everest Mart', 'everest-mart');
        [$tenantB, $branchB, $userB] = $this->createCashier('Other Store', 'other-store');

        Sanctum::actingAs($userA);
        $headersA = ['X-Branch-Id' => (string) $branchA->id];

        // 1. Open desktop POS session
        $sessionRes = $this->withHeaders($headersA)
            ->postJson('/api/v1/pos/mobile-scanner/sessions', ['counter_name' => 'Counter 01'])
            ->assertOk();
        $sessionId = $sessionRes->json('data.id');

        // 2. Generate pairing QR token + 6-digit code
        $pairRes = $this->withHeaders($headersA)
            ->postJson('/api/v1/pos/mobile-scanner/pairing', ['pos_session_id' => $sessionId])
            ->assertCreated();
        $pairingCode = $pairRes->json('data.pairing_code');

        // 3. Cross-tenant pairing must be rejected
        Sanctum::actingAs($userB);
        $crossRes = $this->withHeaders(['X-Branch-Id' => (string) $branchB->id])
            ->postJson('/api/v1/pos/mobile-scanner/confirm', ['pairing_code' => $pairingCode]);
        $this->assertContains($crossRes->status(), [403, 404]);

        // 4. Same-tenant mobile confirms pairing
        Sanctum::actingAs($userA);
        $confirmRes = $this->withHeaders($headersA)
            ->postJson('/api/v1/pos/mobile-scanner/confirm', [
                'pairing_code' => $pairingCode,
                'device_name' => 'Cashier Phone',
            ])
            ->assertOk();
        $pairingId = $confirmRes->json('data.pairing_id');

        // 5. Scan barcode adds item to server cart
        $uuid1 = (string) Str::uuid();
        $scan1 = $this->withHeaders($headersA)
            ->postJson('/api/v1/pos/mobile-scanner/scan', [
                'pos_session_id' => $sessionId,
                'pairing_id' => $pairingId,
                'scan_event_uuid' => $uuid1,
                'code' => $productA->barcode,
            ])
            ->assertOk();
        $this->assertFalse($scan1->json('data.duplicate'));
        $this->assertEquals(1, $scan1->json('data.cart.total_quantity'));

        // 6. Replaying same scan_event_uuid is ignored (idempotent)
        $dup = $this->withHeaders($headersA)
            ->postJson('/api/v1/pos/mobile-scanner/scan', [
                'pos_session_id' => $sessionId,
                'pairing_id' => $pairingId,
                'scan_event_uuid' => $uuid1,
                'code' => $productA->barcode,
            ])
            ->assertOk();
        $this->assertTrue($dup->json('data.duplicate'));
        $this->assertEquals(1, $dup->json('data.cart.total_quantity'));

        // 7. Intentional second scan (new UUID) increments quantity
        $scan2 = $this->withHeaders($headersA)
            ->postJson('/api/v1/pos/mobile-scanner/scan', [
                'pos_session_id' => $sessionId,
                'pairing_id' => $pairingId,
                'scan_event_uuid' => (string) Str::uuid(),
                'code' => $productA->barcode,
            ])
            ->assertOk();
        $this->assertEquals(2, $scan2->json('data.cart.total_quantity'));
        $this->assertEquals(300.0, $scan2->json('data.cart.subtotal'));

        // 8. Unknown barcode returns 404 without mutating cart
        $this->withHeaders($headersA)
            ->postJson('/api/v1/pos/mobile-scanner/scan', [
                'pos_session_id' => $sessionId,
                'pairing_id' => $pairingId,
                'scan_event_uuid' => (string) Str::uuid(),
                'code' => '0000000000000',
            ])
            ->assertNotFound();

        // 9. Idempotent mobile checkout creates exactly one invoice (exclusive = zero VAT)
        $idemKey = 'mob-chk-'.Str::random(10);
        $chk1 = $this->withHeaders($headersA)
            ->postJson('/api/v1/pos/mobile-scanner/checkout/complete', [
                'pos_session_id' => $sessionId,
                'idempotency_key' => $idemKey,
                'tax_mode' => 'exclusive',
                'payments' => [['method' => 'cash', 'amount' => 300]],
            ])
            ->assertCreated();

        $docId = $chk1->json('data.id');
        $docNo = $chk1->json('data.document_no');
        $this->assertEquals(0.0, (float) $chk1->json('data.tax_amount'));
        $this->assertEquals(300.0, (float) $chk1->json('data.total_amount'));

        // Retrying checkout returns the same invoice
        $chk2 = $this->withHeaders($headersA)
            ->postJson('/api/v1/pos/mobile-scanner/checkout/complete', [
                'pos_session_id' => $sessionId,
                'idempotency_key' => $idemKey,
                'tax_mode' => 'exclusive',
                'payments' => [['method' => 'cash', 'amount' => 300]],
            ])
            ->assertOk();
        $this->assertEquals($docNo, $chk2->json('data.document_no'));

        // 10. Enqueue desktop print job
        $this->withHeaders($headersA)
            ->postJson("/api/v1/pos/mobile-scanner/receipts/{$docId}/print", [
                'pos_session_id' => $sessionId,
                'print_type' => 'thermal_80mm',
            ])
            ->assertCreated()
            ->assertJsonPath('data.status', 'pending');

        // 11. Disconnect pairing
        $this->withHeaders($headersA)
            ->deleteJson('/api/v1/pos/mobile-scanner/disconnect', ['pairing_id' => $pairingId])
            ->assertOk()
            ->assertJsonPath('data.disconnected', 1);
    }
}
