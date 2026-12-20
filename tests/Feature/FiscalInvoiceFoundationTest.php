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

class FiscalInvoiceFoundationTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(PermissionSeeder::class);
    }

    public function test_sequential_fiscal_invoice_reprint_and_hash_chained_audit(): void
    {
        $tenant = Tenant::query()->create([
            'name' => 'Gosika Mart', 'slug' => 'gosika-mart', 'owner_name' => 'Owner', 'owner_email' => 'f@mart.test', 'currency' => 'NPR', 'timezone' => 'Asia/Kathmandu', 'status' => 'active',
        ]);
        $branch = Branch::query()->withoutGlobalScope('tenant')->create([
            'tenant_id' => $tenant->id, 'name' => 'Main', 'code' => 'MAIN', 'slug' => 'main', 'is_active' => true,
        ]);
        $plan = SubscriptionPlan::query()->create([
            'name' => 'Pro', 'slug' => 'pro-fiscal', 'monthly_price' => 1000, 'yearly_price' => 10000, 'currency' => 'NPR', 'is_active' => true, 'features_configured' => false,
        ]);
        $tenant->subscriptions()->create([
            'subscription_plan_id' => $plan->id, 'billing_cycle' => 'monthly', 'status' => 'active', 'starts_at' => now()->subDay(), 'ends_at' => now()->addMonth(), 'amount' => 1000, 'currency' => 'NPR',
        ]);
        $role = Role::query()->withoutGlobalScope('tenant')->create([
            'tenant_id' => $tenant->id, 'name' => 'Owner', 'slug' => 'owner', 'is_system' => true,
        ]);
        $user = User::query()->create([
            'tenant_id' => $tenant->id, 'name' => 'Owner', 'email' => 'f@mart.test', 'password' => bcrypt('password'), 'is_active' => true,
        ]);
        $user->roles()->attach($role->id, ['tenant_id' => $tenant->id]);
        $user->branches()->attach($branch->id, ['tenant_id' => $tenant->id]);

        $cat = Category::query()->withoutGlobalScope('tenant')->create([
            'tenant_id' => $tenant->id, 'name' => 'General', 'slug' => 'general',
        ]);
        $product = Product::query()->withoutGlobalScope('tenant')->create([
            'tenant_id' => $tenant->id, 'category_id' => $cat->id, 'name' => 'Cable', 'slug' => 'cable', 'price' => 500, 'tax_rate' => 13, 'track_stock' => true,
        ]);

        $inv = app(ProductInventoryService::class);
        $wh = $inv->getOrCreateDefaultWarehouse($tenant->id, $branch->id);
        $inv->recordMovement($tenant->id, $branch->id, (int) $wh->id, $product->id, null, 'opening', 10, 200);

        $sale = $this->actingAs($user, 'sanctum')
            ->postJson('/api/v1/sales/checkout', [
                'tax_mode' => 'exclusive',
                'items' => [['product_id' => $product->id, 'quantity' => 1]],
                'payments' => [['method' => 'cash', 'amount' => 565]],
            ])
            ->assertCreated();

        $this->actingAs($user, 'sanctum')
            ->putJson('/api/v1/fiscal/taxpayer-profile', [
                'legal_name' => 'Gosika Mart Pvt. Ltd.',
                'pan_number' => '601234567',
                'vat_registered' => true,
                'vat_number' => '601234567',
            ])
            ->assertOk();

        $fin1 = $this->actingAs($user, 'sanctum')
            ->postJson('/api/v1/fiscal/invoices/finalize', ['sales_document_id' => $sale->json('data.id')])
            ->assertCreated()
            ->assertJsonPath('data.cbms_status', 'not_submitted_mock');

        $invoiceId = $fin1->json('data.id');

        // Re-finalizing same sales doc returns exact same invoice
        $this->actingAs($user, 'sanctum')
            ->postJson('/api/v1/fiscal/invoices/finalize', ['sales_document_id' => $sale->json('data.id')])
            ->assertCreated()
            ->assertJsonPath('data.fiscal_number', $fin1->json('data.fiscal_number'));

        // Log reprint -> copy_number increments to 2
        $this->actingAs($user, 'sanctum')
            ->postJson("/api/v1/fiscal/invoices/{$invoiceId}/reprint", ['reason' => 'Customer requested duplicate'])
            ->assertOk()
            ->assertJsonPath('data.copy_number', 2);

        // Verify hash-chained audit log links event 2 previous_hash to event 1 event_hash
        $events = $this->actingAs($user, 'sanctum')
            ->getJson("/api/v1/fiscal/invoices/{$invoiceId}/audit")
            ->assertOk()
            ->json('data');

        $this->assertCount(2, $events);
        $this->assertNull($events[0]['previous_hash']);
        $this->assertSame($events[0]['event_hash'], $events[1]['previous_hash']);
    }
}
