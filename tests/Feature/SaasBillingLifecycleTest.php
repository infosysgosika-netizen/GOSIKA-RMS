<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\Branch;
use App\Models\EsewaGatewayConfiguration;
use App\Models\EsewaPaymentTransaction;
use App\Models\PlatformPayment;
use App\Models\PlatformSetting;
use App\Models\Subscription;
use App\Models\SubscriptionInvoice;
use App\Models\SubscriptionPlan;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Billing\BillingStatuses;
use App\Services\Billing\InvoicePdfService;
use App\Services\Billing\InvoiceService;
use App\Services\Billing\OfflinePaymentService;
use App\Services\Billing\SubscriptionLifecycleService;
use App\Services\Esewa\EpayV2Gateway;
use App\Services\PlanEntitlementService;
use App\Services\TenantProvisioningService;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class SaasBillingLifecycleTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->fakeTransactionalEmailTransport();
        $this->seed(DatabaseSeeder::class);

        PlatformSetting::query()->updateOrCreate(
            ['key' => 'section_payments'],
            ['group' => 'payments', 'value' => ['tax_percent' => 0, 'invoice_prefix' => 'GOS-INV', 'payment_terms_days' => 7]],
        );

        EsewaGatewayConfiguration::query()->updateOrCreate(
            ['owner_key' => 'platform'],
            [
                'owner_type' => 'platform',
                'owner_id' => null,
                'environment' => 'sandbox',
                'product_code' => 'PLATFORM-MERCHANT',
                'epay_secret_key' => 'platform-secret-key',
                'enabled' => true,
                'epay_enabled' => true,
                'intent_enabled' => false,
            ],
        );
    }

    public function test_mid_cycle_upgrade_calculates_exact_proration_and_preserves_renewal_date(): void
    {
        $owner = User::query()->where('email', 'owner@spicegarden.test')->firstOrFail();
        $tenant = $owner->tenant;
        $starter = SubscriptionPlan::query()->where('slug', 'starter')->firstOrFail();
        $business = SubscriptionPlan::query()->where('slug', 'business')->firstOrFail();

        $sub = Subscription::query()->where('tenant_id', $tenant->id)->latest('id')->firstOrFail();
        $originalEnd = now()->startOfDay()->addDays(15);
        $sub->update([
            'subscription_plan_id' => $starter->id,
            'status' => BillingStatuses::SUBSCRIPTION_ACTIVE,
            'billing_cycle' => 'monthly',
            'starts_at' => now()->startOfDay()->subDays(15),
            'ends_at' => $originalEnd,
            'amount' => $starter->monthly_price,
        ]);

        Sanctum::actingAs($owner);

        // Preview: 2500 * 15 / 30 = 1250 credit; 6500 - 1250 = 5250 payable
        $preview = $this->postJson('/api/v1/billing/preview-plan-change', [
            'plan_id' => $business->id,
            'billing_cycle' => 'monthly',
        ])->assertOk();

        $this->assertSame('upgrade', $preview->json('data.change_type'));
        $this->assertEquals(1250.0, $preview->json('data.proration_credit'));
        $this->assertEquals(5250.0, $preview->json('data.total_payable'));

        // Idempotent plan change: calling twice returns the same invoice
        $first = $this->postJson('/api/v1/billing/change-plan', [
            'plan_id' => $business->id,
            'billing_cycle' => 'monthly',
        ])->assertCreated();

        $second = $this->postJson('/api/v1/billing/change-plan', [
            'plan_id' => $business->id,
            'billing_cycle' => 'monthly',
        ])->assertCreated();

        $this->assertSame(
            $first->json('data.invoice.id'),
            $second->json('data.invoice.id'),
        );

        // Verify eSewa settlement activates Business plan and preserves original renewal date
        $txUuid = $first->json('data.payment.transaction_uuid');
        $tx = EsewaPaymentTransaction::query()->where('transaction_uuid', $txUuid)->firstOrFail();

        $payload = [
            'transaction_code' => 'UPG-1',
            'status' => 'COMPLETE',
            'total_amount' => number_format((float) $tx->expected_amount, 2, '.', ''),
            'transaction_uuid' => $txUuid,
            'product_code' => 'PLATFORM-MERCHANT',
            'signed_field_names' => 'transaction_code,status,total_amount,transaction_uuid,product_code,signed_field_names',
        ];
        $payload['signature'] = (new EpayV2Gateway())->sign($payload, 'platform-secret-key', explode(',', $payload['signed_field_names']));

        Http::fake([
            'https://rc.esewa.com.np/api/epay/transaction/status/*' => Http::response([
                'product_code' => 'PLATFORM-MERCHANT',
                'transaction_uuid' => $txUuid,
                'total_amount' => (float) $tx->expected_amount,
                'status' => 'COMPLETE',
                'ref_id' => 'ESEWA-UPG-REF',
            ]),
        ]);

        $this->get('/api/v1/payments/esewa/epay/success?transaction_uuid=' . $txUuid . '&data=' . urlencode(base64_encode(json_encode($payload, JSON_THROW_ON_ERROR))))
            ->assertRedirect();

        $sub->refresh();
        $this->assertSame($business->id, $sub->subscription_plan_id);
        $this->assertSame('active', $sub->status);
        $this->assertEquals((float) $business->monthly_price, (float) $sub->amount);
        $this->assertSame($originalEnd->toDateString(), $sub->ends_at->toDateString());
    }

    public function test_downgrade_is_scheduled_for_renewal_and_applied_by_lifecycle_job_without_deleting_data(): void
    {
        $owner = User::query()->where('email', 'owner@spicegarden.test')->firstOrFail();
        $tenant = $owner->tenant;
        $starter = SubscriptionPlan::query()->where('slug', 'starter')->firstOrFail();
        $business = SubscriptionPlan::query()->where('slug', 'business')->firstOrFail();

        $sub = Subscription::query()->where('tenant_id', $tenant->id)->latest('id')->firstOrFail();
        $sub->update([
            'subscription_plan_id' => $business->id,
            'status' => BillingStatuses::SUBSCRIPTION_ACTIVE,
            'billing_cycle' => 'monthly',
            'starts_at' => now()->subDays(20),
            'ends_at' => now()->addDays(10),
            'amount' => $business->monthly_price,
        ]);

        Sanctum::actingAs($owner);

        $branchCountBefore = Branch::query()->withoutGlobalScope('tenant')->where('tenant_id', $tenant->id)->count();

        $res = $this->postJson('/api/v1/billing/change-plan', [
            'plan_id' => $starter->id,
            'billing_cycle' => 'monthly',
        ])->assertOk();

        $this->assertSame('downgrade', $res->json('data.preview.change_type'));
        $this->assertNull($res->json('data.payment'));

        $sub->refresh();
        $this->assertSame($business->id, $sub->subscription_plan_id);
        $this->assertSame($starter->id, $sub->pending_plan_id);

        // Simulate period end and run lifecycle command
        $sub->update(['ends_at' => now()->subMinute(), 'pending_effective_at' => now()->subMinute()]);
        $this->artisan('subscriptions:process-lifecycle')->assertExitCode(0);

        $sub->refresh();
        $this->assertSame($starter->id, $sub->subscription_plan_id);
        $this->assertNull($sub->pending_plan_id);
        $this->assertSame($branchCountBefore, Branch::query()->withoutGlobalScope('tenant')->where('tenant_id', $tenant->id)->count());
    }

    public function test_duplicate_renewal_invoices_are_prevented_and_grace_period_enforced(): void
    {
        $sub = Subscription::query()->firstOrFail();
        $lifecycle = app(SubscriptionLifecycleService::class);

        $first = $lifecycle->createRenewalInvoice($sub);
        $second = $lifecycle->createRenewalInvoice($sub);

        $this->assertNotNull($first);
        $this->assertNotNull($second);
        $this->assertSame($first->id, $second->id);

        // Grace period test
        $sub->update([
            'status' => BillingStatuses::SUBSCRIPTION_PAST_DUE,
            'ends_at' => now()->subDay(),
            'grace_ends_at' => now()->addDays(5),
        ]);
        $this->assertNotNull(app(PlanEntitlementService::class)->activeSubscription($sub->tenant));

        $sub->update(['grace_ends_at' => now()->subMinute()]);
        $this->assertNull(app(PlanEntitlementService::class)->activeSubscription($sub->tenant));
    }

    public function test_invoice_pdf_print_credit_notes_and_offline_partial_payments(): void
    {
        $admin = User::query()->where('email', 'admin@gosika.test')->firstOrFail();
        $owner = User::query()->where('email', 'owner@spicegarden.test')->firstOrFail();
        $tenant = $owner->tenant;

        Sanctum::actingAs($admin);

        $created = $this->postJson('/api/v1/platform/invoices', [
            'tenant_id' => $tenant->id,
            'type' => 'manual',
            'tax_percent' => 0,
            'discount_amount' => 0,
            'items' => [['description' => 'Onboarding & POS setup', 'quantity' => 1, 'unit_price' => 5000]],
        ])->assertCreated();

        $invoiceId = $created->json('data.id');
        $invoiceNumber = $created->json('data.invoice_number');
        $this->assertStringStartsWith('GOS-INV-', $invoiceNumber);

        // Partial offline payment
        $this->postJson("/api/v1/platform/invoices/{$invoiceId}/payments", [
            'amount' => 2000,
            'method' => 'bank_transfer',
            'gateway_reference' => 'BANK-PART-1',
        ])->assertCreated();

        $invoice = SubscriptionInvoice::query()->findOrFail($invoiceId);
        $this->assertSame(BillingStatuses::INVOICE_PARTIALLY_PAID, $invoice->status);
        $this->assertEquals(3000.0, (float) $invoice->balance_due);

        // Remaining payment marks invoice paid
        $this->postJson("/api/v1/platform/invoices/{$invoiceId}/payments", [
            'amount' => 3000,
            'method' => 'cash',
        ])->assertCreated();

        $invoice->refresh();
        $this->assertSame(BillingStatuses::INVOICE_PAID, $invoice->status);
        $this->assertEquals(0.0, (float) $invoice->balance_due);

        // Credit note on paid invoice preserves original total
        $this->postJson("/api/v1/platform/invoices/{$invoiceId}/credit-notes", [
            'amount' => 500,
            'reason' => 'Goodwill adjustment',
        ])->assertCreated();
        $invoice->refresh();
        $this->assertEquals(5000.0, (float) $invoice->total);

        // PDF and print endpoints
        Sanctum::actingAs($owner);
        $pdfRes = $this->get("/api/v1/billing/invoices/{$invoiceId}/pdf")->assertOk();
        $this->assertStringStartsWith('%PDF-1.4', $pdfRes->getContent());

        $printRes = $this->get("/api/v1/billing/invoices/{$invoiceId}/print")->assertOk();
        $this->assertStringContainsString($invoiceNumber, $printRes->getContent());
    }

    public function test_tenant_isolation_and_failed_payment_protection(): void
    {
        $other = app(TenantProvisioningService::class)->provision([
            'name' => 'Himalayan Bistro',
            'owner_name' => 'Suman KC',
            'owner_email' => 'owner@himalayan.test',
            'plan_id' => SubscriptionPlan::query()->where('slug', 'starter')->value('id'),
            'trial_days' => 0,
        ]);

        $otherOwner = $other['owner'];
        $spiceInvoice = SubscriptionInvoice::query()->where('tenant_id', 1)->firstOrFail();

        Sanctum::actingAs($otherOwner);
        $this->getJson("/api/v1/billing/invoices/{$spiceInvoice->id}")->assertNotFound();
        $this->postJson("/api/v1/billing/invoices/{$spiceInvoice->id}/pay")->assertNotFound();
        $this->getJson('/api/v1/platform/billing/dashboard')->assertForbidden();
        $this->getJson('/api/v1/platform/invoices')->assertForbidden();
    }
}
