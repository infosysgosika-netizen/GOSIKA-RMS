<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\EsewaGatewayConfiguration;
use App\Models\EsewaPaymentTransaction;
use App\Models\Product;
use App\Models\RestaurantTable;
use App\Models\User;
use App\Services\Esewa\EpayV2Gateway;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class EsewaPaymentIntegrationTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->fakeTransactionalEmailTransport();
        $this->seed(DatabaseSeeder::class);
    }

    public function test_restaurant_gateway_secret_is_encrypted_and_never_returned_or_revealed(): void
    {
        $owner = User::query()->where('email', 'owner@spicegarden.test')->firstOrFail();
        Sanctum::actingAs($owner);

        $this->putJson('/api/v1/settings/payment-gateways/esewa', [
            'environment' => 'sandbox',
            'product_code' => 'RESTAURANT-EPAY',
            'epay_secret_key' => 'restaurant-private-secret',
            'enabled' => true,
            'epay_enabled' => true,
        ])->assertOk()
            ->assertJsonPath('data.epay_secret_configured', true)
            ->assertJsonPath('data.epay_secret_masked', '********')
            ->assertJsonMissing(['epay_secret_key' => 'restaurant-private-secret'])
            ->assertJsonMissingPath('data.intent_access_key')
            ->assertJsonMissingPath('data.intent_product_code');

        $configuration = EsewaGatewayConfiguration::query()
            ->where('owner_key', 'restaurant:'.$owner->tenant_id)
            ->firstOrFail();
        $this->assertSame('restaurant-private-secret', $configuration->epaySecretForEnvironment('sandbox'));
        $this->assertNotSame(
            'restaurant-private-secret',
            DB::table('esewa_gateway_configurations')->where('id', $configuration->id)->value('sandbox_epay_secret_key'),
        );

        $this->getJson('/api/v1/settings/payment-gateways/esewa')
            ->assertOk()
            ->assertJsonMissing(['epay_secret_key' => 'restaurant-private-secret'])
            ->assertJsonMissingPath('data.intent_access_key')
            ->assertJsonPath('data.epay_secret_masked', '********');

        $this->postJson('/api/v1/settings/payment-gateways/esewa/reveal')->assertNotFound();

        $this->assertDatabaseMissing('esewa_gateway_configurations', [
            'owner_key' => 'platform',
            'product_code' => 'RESTAURANT-EPAY',
        ]);
    }

    public function test_platform_gateway_secret_is_persisted_masked_and_never_revealed(): void
    {
        $admin = User::query()->where('email', 'admin@gosika.test')->firstOrFail();
        Sanctum::actingAs($admin);

        $this->putJson('/api/v1/platform/payment-gateways/esewa', [
            'environment' => 'sandbox',
            'product_code' => 'PLATFORM-EPAY',
            'epay_secret_key' => 'platform-ePay-secret',
            'enabled' => true,
            'epay_enabled' => true,
        ])->assertOk()
            ->assertJsonPath('data.epay_secret_configured', true)
            ->assertJsonPath('data.epay_secret_masked', '********')
            ->assertJsonPath('data.verification_status', 'unverified')
            ->assertJsonMissing(['epay_secret_key' => 'platform-ePay-secret'])
            ->assertJsonMissingPath('data.intent_access_key')
            ->assertJsonMissingPath('data.intent_product_code');

        $configuration = EsewaGatewayConfiguration::query()
            ->where('owner_key', 'platform')
            ->firstOrFail();
        $this->assertSame('PLATFORM-EPAY', $configuration->product_code);
        $this->assertSame('platform-ePay-secret', $configuration->epaySecretForEnvironment('sandbox'));

        $this->getJson('/api/v1/platform/payment-gateways/esewa')
            ->assertOk()
            ->assertJsonPath('data.epay_secret_configured', true)
            ->assertJsonMissing(['epay_secret_key' => 'platform-ePay-secret'])
            ->assertJsonMissingPath('data.intent_access_key');

        $this->postJson('/api/v1/platform/payment-gateways/esewa/reveal')->assertNotFound();
    }

    public function test_gateway_credentials_are_isolated_by_environment_and_preserved_on_switch(): void
    {
        $owner = User::query()->where('email', 'owner@spicegarden.test')->firstOrFail();
        Sanctum::actingAs($owner);

        $payload = [
            'environment' => 'sandbox',
            'product_code' => 'RESTAURANT-EPAY',
            'epay_secret_key' => 'sandbox-ePay-secret',
            'enabled' => true,
            'epay_enabled' => true,
        ];
        $this->putJson('/api/v1/settings/payment-gateways/esewa', $payload)->assertOk();

        $payload['environment'] = 'production';
        $payload['epay_secret_key'] = 'production-ePay-secret';
        $this->putJson('/api/v1/settings/payment-gateways/esewa', $payload)
            ->assertOk()
            ->assertJsonPath('data.epay_secret_configured', true);

        $configuration = EsewaGatewayConfiguration::query()
            ->where('owner_key', 'restaurant:'.$owner->tenant_id)
            ->firstOrFail();
        $this->assertSame('sandbox-ePay-secret', $configuration->epaySecretForEnvironment('sandbox'));
        $this->assertSame('production-ePay-secret', $configuration->epaySecretForEnvironment('production'));

        unset($payload['epay_secret_key']);
        $payload['product_code'] = 'RESTAURANT-PRODUCTION';
        $this->putJson('/api/v1/settings/payment-gateways/esewa', $payload)->assertOk();

        $configuration->refresh();
        $this->assertSame('production-ePay-secret', $configuration->epaySecretForEnvironment('production'));
        $this->assertSame('sandbox-ePay-secret', $configuration->epaySecretForEnvironment('sandbox'));
    }

    public function test_connection_test_requires_no_secret_and_creates_no_payment(): void
    {
        $admin = User::query()->where('email', 'admin@gosika.test')->firstOrFail();
        Sanctum::actingAs($admin);
        Http::fake([
            'https://rc.esewa.com.np/api/epay/transaction/status/*' => Http::response([
                'status' => 'NOT_FOUND',
            ]),
        ]);

        $this->postJson('/api/v1/platform/payment-gateways/esewa/test')
            ->assertOk()
            ->assertJsonPath('data.diagnostics.stage', 'http')
            ->assertJsonPath('data.diagnostics.http_status', 200)
            ->assertJsonPath('data.message', 'eSewa endpoint responded with HTTP 200. No payment was created; merchant credentials are verified only after backend payment verification.');

        Http::assertSent(fn ($request) => $request->method() === 'GET'
            && str_starts_with($request->url(), 'https://rc.esewa.com.np/api/epay/transaction/status/')
            && $request['transaction_uuid'] === 'CONNECTIVITY-PROBE');
        $this->assertDatabaseCount('esewa_payment_transactions', 0);
    }

    public function test_connection_test_reports_http_failures_by_stage(): void
    {
        $admin = User::query()->where('email', 'admin@gosika.test')->firstOrFail();
        Sanctum::actingAs($admin);
        Http::fake([
            'https://rc.esewa.com.np/api/epay/transaction/status/*' => Http::response([], 503),
        ]);

        $this->postJson('/api/v1/platform/payment-gateways/esewa/test')
            ->assertStatus(502)
            ->assertJsonPath('data.stage', 'http')
            ->assertJsonPath('data.endpoint', 'https://rc.esewa.com.np/api/epay/transaction/status/');
    }

    public function test_connection_test_reports_application_level_errors_even_on_http_200(): void
    {
        $admin = User::query()->where('email', 'admin@gosika.test')->firstOrFail();
        Sanctum::actingAs($admin);
        Http::fake([
            'https://rc.esewa.com.np/api/epay/transaction/status/*' => Http::response([
                'code' => 0,
                'error_message' => 'Service is currently unavailable.',
            ]),
        ]);

        $this->postJson('/api/v1/platform/payment-gateways/esewa/test')
            ->assertStatus(502)
            ->assertJsonPath('data.stage', 'http')
            ->assertJsonPath('data.endpoint', 'https://rc.esewa.com.np/api/epay/transaction/status/');
    }

    public function test_restaurant_epay_payment_uses_its_own_merchant_and_only_settles_after_verification(): void
    {
        $tenantId = (int) User::query()->where('email', 'owner@spicegarden.test')->value('tenant_id');
        EsewaGatewayConfiguration::query()->create([
            'owner_type' => 'restaurant',
            'owner_id' => $tenantId,
            'owner_key' => 'restaurant:'.$tenantId,
            'environment' => 'sandbox',
            'product_code' => 'RESTAURANT-MERCHANT',
            'epay_secret_key' => 'restaurant-secret',
            'enabled' => true,
            'epay_enabled' => true,
        ]);
        $table = RestaurantTable::query()->withoutGlobalScope('tenant')->where('tenant_id', $tenantId)->firstOrFail();
        $product = Product::query()->withoutGlobalScope('tenant')->where('tenant_id', $tenantId)->firstOrFail();

        $created = $this->postJson('/api/v1/public/orders', [
            'restaurant' => 'spice-garden',
            'branch' => 'thamel',
            'table_token' => $table->qr_token,
            'type' => 'dine_in',
            'payment_method' => 'esewa',
            'payment_flow' => 'intent',
            'customer' => ['name' => 'Gateway Guest', 'phone' => '9800000000'],
            'items' => [['product_id' => $product->id, 'quantity' => 1]],
        ])->assertCreated()
            ->assertJsonPath('data.payment.flow', 'epay')
            ->assertJsonPath('data.payment.fields.product_code', 'RESTAURANT-MERCHANT')
            ->assertJsonPath('data.payment.fields.signed_field_names', 'total_amount,transaction_uuid,product_code');

        $transactionUuid = $created->json('data.payment.transaction_uuid');
        $orderId = $created->json('data.order_id');
        $transaction = EsewaPaymentTransaction::query()->where('transaction_uuid', $transactionUuid)->firstOrFail();

        $this->assertSame('pending', $transaction->status);
        $this->assertDatabaseHas('orders', ['id' => $orderId, 'payment_status' => 'unpaid', 'status' => 'pending']);
        $this->assertSame('restaurant-secret', $transaction->credential_snapshot['secret_key']);
        $this->assertSame('restaurant', $transaction->payment_owner_type);

        $response = [
            'transaction_code' => 'TEST-CODE',
            'status' => 'COMPLETE',
            'total_amount' => number_format((float) $transaction->expected_amount, 2, '.', ''),
            'transaction_uuid' => $transactionUuid,
            'product_code' => 'RESTAURANT-MERCHANT',
            'signed_field_names' => 'transaction_code,status,total_amount,transaction_uuid,product_code,signed_field_names',
        ];
        $response['signature'] = (new EpayV2Gateway)->sign(
            $response,
            'restaurant-secret',
            explode(',', $response['signed_field_names']),
        );
        $encoded = base64_encode(json_encode($response, JSON_THROW_ON_ERROR));

        Http::fake([
            'https://rc.esewa.com.np/api/epay/transaction/status/*' => Http::response([
                'product_code' => 'RESTAURANT-MERCHANT',
                'transaction_uuid' => $transactionUuid,
                'total_amount' => (float) $transaction->expected_amount,
                'status' => 'COMPLETE',
                'ref_id' => 'RESTAURANT-REF-1',
            ]),
        ]);

        $this->get('/api/v1/payments/esewa/epay/success?transaction_uuid='.$transactionUuid.'&data='.urlencode($encoded))
            ->assertRedirect();

        $this->assertDatabaseHas('esewa_payment_transactions', [
            'transaction_uuid' => $transactionUuid,
            'status' => 'paid',
            'gateway_reference' => 'RESTAURANT-REF-1',
        ]);
        $this->assertDatabaseHas('orders', [
            'id' => $orderId,
            'payment_status' => 'paid',
            'status' => 'confirmed',
        ]);
        $this->assertDatabaseHas('order_payments', [
            'order_id' => $orderId,
            'tenant_id' => $tenantId,
            'gateway_reference' => 'RESTAURANT-REF-1',
            'status' => 'completed',
        ]);

        $this->get('/api/v1/payments/esewa/epay/success?transaction_uuid='.$transactionUuid.'&data='.urlencode($encoded))
            ->assertRedirect();
        $this->assertSame(1, DB::table('order_payments')->where('order_id', $orderId)->count());
    }

    public function test_platform_subscription_invoice_uses_platform_credentials_and_activates_only_after_verified_payment(): void
    {
        EsewaGatewayConfiguration::query()->create([
            'owner_type' => 'platform',
            'owner_id' => null,
            'owner_key' => 'platform',
            'environment' => 'sandbox',
            'product_code' => 'PLATFORM-MERCHANT',
            'epay_secret_key' => 'platform-private-secret',
            'enabled' => true,
            'epay_enabled' => true,
            'intent_enabled' => false,
        ]);
        $owner = User::query()->where('email', 'owner@spicegarden.test')->firstOrFail();
        $plan = \App\Models\SubscriptionPlan::query()->where('slug', 'enterprise')->firstOrFail();
        Sanctum::actingAs($owner);

        $created = $this->postJson('/api/v1/billing/change-plan', [
            'plan_id' => $plan->id,
            'billing_cycle' => 'monthly',
            'flow' => 'intent',
        ])->assertCreated()
            ->assertJsonPath('data.payment.flow', 'epay')
            ->assertJsonPath('data.payment.fields.product_code', 'PLATFORM-MERCHANT');

        $transactionUuid = $created->json('data.payment.transaction_uuid');
        $transaction = EsewaPaymentTransaction::query()->where('transaction_uuid', $transactionUuid)->firstOrFail();
        $invoiceId = $transaction->payable_id;
        $this->assertSame('platform', $transaction->payment_owner_type);
        $this->assertNull($transaction->payment_owner_id);
        $this->assertSame('platform-private-secret', $transaction->credential_snapshot['secret_key']);
        $this->assertDatabaseHas('subscription_invoices', ['id' => $invoiceId, 'status' => 'unpaid']);
        $this->assertDatabaseMissing('subscriptions', [
            'tenant_id' => $owner->tenant_id,
            'subscription_plan_id' => $plan->id,
        ]);

        $response = [
            'transaction_code' => 'PLATFORM-CODE',
            'status' => 'COMPLETE',
            'total_amount' => number_format((float) $transaction->expected_amount, 2, '.', ''),
            'transaction_uuid' => $transactionUuid,
            'product_code' => 'PLATFORM-MERCHANT',
            'signed_field_names' => 'transaction_code,status,total_amount,transaction_uuid,product_code,signed_field_names',
        ];
        $response['signature'] = (new EpayV2Gateway)->sign(
            $response,
            'platform-private-secret',
            explode(',', $response['signed_field_names']),
        );
        $encoded = base64_encode(json_encode($response, JSON_THROW_ON_ERROR));
        Http::fake([
            'https://rc.esewa.com.np/api/epay/transaction/status/*' => Http::response([
                'product_code' => 'PLATFORM-MERCHANT',
                'transaction_uuid' => $transactionUuid,
                'total_amount' => (float) $transaction->expected_amount,
                'status' => 'COMPLETE',
                'ref_id' => 'PLATFORM-REF-1',
            ]),
        ]);

        $this->get('/api/v1/payments/esewa/epay/success?transaction_uuid='.$transactionUuid.'&data='.urlencode($encoded))
            ->assertRedirect();

        $this->assertDatabaseHas('subscription_invoices', ['id' => $invoiceId, 'status' => 'paid']);
        $this->assertDatabaseHas('subscriptions', [
            'tenant_id' => $owner->tenant_id,
            'subscription_plan_id' => $plan->id,
            'status' => 'active',
        ]);
        $this->assertDatabaseHas('platform_payments', [
            'subscription_invoice_id' => $invoiceId,
            'status' => 'paid',
            'gateway_reference' => 'PLATFORM-REF-1',
        ]);

        $this->get('/api/v1/payments/esewa/epay/success?transaction_uuid='.$transactionUuid.'&data='.urlencode($encoded))
            ->assertRedirect();
        $this->assertSame(
            1,
            DB::table('platform_payments')->where('subscription_invoice_id', $invoiceId)->where('status', 'paid')->count(),
        );
    }

    public function test_callback_must_match_amount_product_uuid_and_complete_status_before_verification(): void
    {
        $tenantId = (int) User::query()->where('email', 'owner@spicegarden.test')->value('tenant_id');
        EsewaGatewayConfiguration::query()->create([
            'owner_type' => 'restaurant',
            'owner_id' => $tenantId,
            'owner_key' => 'restaurant:'.$tenantId,
            'environment' => 'sandbox',
            'product_code' => 'RESTAURANT-MERCHANT',
            'epay_secret_key' => 'restaurant-secret',
            'enabled' => true,
            'epay_enabled' => true,
        ]);
        $table = RestaurantTable::query()->withoutGlobalScope('tenant')->where('tenant_id', $tenantId)->firstOrFail();
        $product = Product::query()->withoutGlobalScope('tenant')->where('tenant_id', $tenantId)->firstOrFail();
        $created = $this->postJson('/api/v1/public/orders', [
            'restaurant' => 'spice-garden',
            'branch' => 'thamel',
            'table_token' => $table->qr_token,
            'type' => 'dine_in',
            'payment_method' => 'esewa',
            'customer' => ['name' => 'Callback Validation Guest', 'phone' => '9800000000'],
            'items' => [['product_id' => $product->id, 'quantity' => 1]],
        ])->assertCreated();

        $transactionUuid = $created->json('data.payment.transaction_uuid');
        $orderId = $created->json('data.order_id');
        $transaction = EsewaPaymentTransaction::query()->where('transaction_uuid', $transactionUuid)->firstOrFail();
        $signedFields = 'transaction_code,status,total_amount,transaction_uuid,product_code,signed_field_names';
        $baseResponse = [
            'transaction_code' => 'TEST-CODE',
            'status' => 'COMPLETE',
            'total_amount' => number_format((float) $transaction->expected_amount, 2, '.', ''),
            'transaction_uuid' => $transactionUuid,
            'product_code' => 'RESTAURANT-MERCHANT',
            'signed_field_names' => $signedFields,
        ];
        $mismatches = [
            'total_amount' => number_format((float) $transaction->expected_amount + 1, 2, '.', ''),
            'transaction_uuid' => 'different-transaction',
            'product_code' => 'OTHER-MERCHANT',
            'status' => 'PENDING',
        ];
        $gateway = new EpayV2Gateway;
        Http::fake();

        foreach ($mismatches as $field => $value) {
            $response = [...$baseResponse, $field => $value];
            $response['signature'] = $gateway->sign($response, 'restaurant-secret', explode(',', $signedFields));
            $encoded = base64_encode(json_encode($response, JSON_THROW_ON_ERROR));

            $this->get('/api/v1/payments/esewa/epay/success?transaction_uuid='.$transactionUuid.'&data='.urlencode($encoded))
                ->assertRedirect();
            $this->assertDatabaseHas('esewa_payment_transactions', [
                'transaction_uuid' => $transactionUuid,
                'status' => 'pending',
            ]);
            $this->assertDatabaseHas('orders', [
                'id' => $orderId,
                'payment_status' => 'unpaid',
            ]);
        }

        Http::assertNothingSent();
    }

    public function test_platform_manual_verification_rejects_transaction_for_another_payment_owner(): void
    {
        EsewaGatewayConfiguration::query()->create([
            'owner_type' => 'platform',
            'owner_key' => 'platform',
            'environment' => 'sandbox',
            'product_code' => 'PLATFORM-MERCHANT',
            'epay_secret_key' => 'platform-private-secret',
            'enabled' => true,
            'epay_enabled' => true,
            'intent_enabled' => false,
        ]);
        $owner = User::query()->where('email', 'owner@spicegarden.test')->firstOrFail();
        $plan = \App\Models\SubscriptionPlan::query()->where('slug', 'enterprise')->firstOrFail();
        Sanctum::actingAs($owner);

        $created = $this->postJson('/api/v1/billing/change-plan', [
            'plan_id' => $plan->id,
            'billing_cycle' => 'monthly',
        ])->assertCreated();
        $transaction = EsewaPaymentTransaction::query()
            ->where('transaction_uuid', $created->json('data.payment.transaction_uuid'))
            ->firstOrFail();
        $transaction->update(['payment_owner_type' => 'restaurant']);

        $admin = User::query()->where('email', 'admin@gosika.test')->firstOrFail();
        Sanctum::actingAs($admin);

        $paymentId = DB::table('platform_payments')
            ->where('transaction_uuid', $transaction->transaction_uuid)
            ->value('id');
        Http::fake();

        $this->postJson('/api/v1/platform/payments/'.$paymentId.'/verify-gateway')
            ->assertUnprocessable()
            ->assertJsonPath('message', 'The eSewa transaction does not match this platform payment.');

        $this->assertSame(0, Http::recorded()->count());
    }

    public function test_historical_intent_records_are_preserved_but_not_processed_by_epay_v2(): void
    {
        $tenantId = (int) User::query()->where('email', 'owner@spicegarden.test')->value('tenant_id');
        EsewaGatewayConfiguration::query()->create([
            'owner_type' => 'restaurant',
            'owner_id' => $tenantId,
            'owner_key' => 'restaurant:'.$tenantId,
            'environment' => 'sandbox',
            'product_code' => 'RESTAURANT-EPAY-ONLY',
            'epay_secret_key' => 'restaurant-epay-secret',
            'enabled' => true,
            'epay_enabled' => true,
            'intent_enabled' => true,
        ]);
        $table = RestaurantTable::query()->withoutGlobalScope('tenant')->where('tenant_id', $tenantId)->firstOrFail();
        $product = Product::query()->withoutGlobalScope('tenant')->where('tenant_id', $tenantId)->firstOrFail();

        $created = $this->postJson('/api/v1/public/orders', [
            'restaurant' => 'spice-garden',
            'branch' => 'thamel',
            'table_token' => $table->qr_token,
            'type' => 'dine_in',
            'payment_method' => 'esewa',
            'payment_flow' => 'intent',
            'customer' => ['name' => 'Intent Guest', 'phone' => '9800000000'],
            'items' => [['product_id' => $product->id, 'quantity' => 1]],
        ])->assertCreated()
            ->assertJsonPath('data.payment.flow', 'epay')
            ->assertJsonPath('data.payment.fields.product_code', 'RESTAURANT-EPAY-ONLY');

        $transactionUuid = $created->json('data.payment.transaction_uuid');
        $orderId = $created->json('data.order_id');
        $transaction = EsewaPaymentTransaction::query()->where('transaction_uuid', $transactionUuid)->firstOrFail();
        $this->assertSame('epay', $transaction->gateway_flow);
        $this->assertDatabaseHas('orders', ['id' => $orderId, 'payment_status' => 'unpaid', 'status' => 'pending']);

        $transaction->update([
            'gateway_flow' => 'intent',
            'booking_id' => 'LEGACY-BOOKING',
            'correlation_id' => 'LEGACY-CORRELATION',
            'credential_snapshot' => [
                'environment' => 'sandbox',
                'product_code' => 'LEGACY-INTENT-CODE',
                'access_key' => 'legacy-intent-access-key',
                'return_url' => url('/track/'.$created->json('data.tracking_token')),
            ],
        ]);
        Http::fake();

        $this->getJson('/api/v1/payments/esewa/'.$transactionUuid.'/status')
            ->assertUnprocessable()
            ->assertJsonPath('message', 'This historical transaction does not use the active ePay V2 flow.');

        $this->assertDatabaseHas('esewa_payment_transactions', [
            'transaction_uuid' => $transactionUuid,
            'gateway_flow' => 'intent',
            'status' => 'pending',
            'payable_type' => \App\Models\Order::class,
            'payable_id' => $orderId,
        ]);
        $this->assertDatabaseHas('orders', [
            'id' => $orderId,
            'payment_status' => 'unpaid',
            'status' => 'pending',
        ]);
        Http::assertNothingSent();
    }
}
