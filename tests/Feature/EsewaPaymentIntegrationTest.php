<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\EsewaGatewayConfiguration;
use App\Models\EsewaPaymentTransaction;
use App\Models\Product;
use App\Models\RestaurantTable;
use App\Models\User;
use App\Services\Esewa\EpayV2Gateway;
use App\Services\Esewa\IntentPaymentGateway;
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

    public function test_restaurant_gateway_secrets_are_encrypted_and_never_returned(): void
    {
        $owner = User::query()->where('email', 'owner@spicegarden.test')->firstOrFail();
        Sanctum::actingAs($owner);

        $this->putJson('/api/v1/settings/payment-gateways/esewa', [
            'environment' => 'sandbox',
            'product_code' => 'RESTAURANT-EPAY',
            'intent_product_code' => 'RESTAURANT-INTENT',
            'epay_secret_key' => 'restaurant-private-secret',
            'intent_access_key' => 'restaurant-intent-private-key',
            'enabled' => true,
            'epay_enabled' => true,
            'intent_enabled' => true,
        ])->assertOk()
            ->assertJsonPath('data.epay_secret_configured', true)
            ->assertJsonPath('data.intent_access_key_configured', true)
            ->assertJsonMissing(['epay_secret_key' => 'restaurant-private-secret'])
            ->assertJsonMissing(['intent_access_key' => 'restaurant-intent-private-key']);

        $configuration = EsewaGatewayConfiguration::query()
            ->where('owner_key', 'restaurant:'.$owner->tenant_id)
            ->firstOrFail();
        $this->assertSame('restaurant-private-secret', $configuration->epay_secret_key);
        $this->assertNotSame(
            'restaurant-private-secret',
            DB::table('esewa_gateway_configurations')->where('id', $configuration->id)->value('epay_secret_key'),
        );

        $this->getJson('/api/v1/settings/payment-gateways/esewa')
            ->assertOk()
            ->assertJsonMissing(['epay_secret_key' => 'restaurant-private-secret'])
            ->assertJsonPath('data.epay_secret_masked', '********');

        $restaurantReveal = $this->postJson('/api/v1/settings/payment-gateways/esewa/reveal')
            ->assertOk()
            ->assertJsonPath('data.epay_secret_key', 'restaurant-private-secret')
            ->assertJsonPath('data.intent_access_key', 'restaurant-intent-private-key');
        $this->assertStringContainsString('no-store', $restaurantReveal->headers->get('Cache-Control'));

        $this->assertDatabaseMissing('esewa_gateway_configurations', [
            'owner_key' => 'platform',
            'product_code' => 'RESTAURANT-EPAY',
        ]);
    }

    public function test_platform_gateway_credentials_are_persisted_and_masked(): void
    {
        $admin = User::query()->where('email', 'admin@gosika.test')->firstOrFail();
        Sanctum::actingAs($admin);

        $this->putJson('/api/v1/platform/payment-gateways/esewa', [
            'environment' => 'sandbox',
            'product_code' => 'PLATFORM-EPAY',
            'intent_product_code' => 'PLATFORM-INTENT',
            'epay_secret_key' => 'platform-ePay-secret',
            'intent_access_key' => 'platform-intent-key',
            'enabled' => true,
            'epay_enabled' => true,
            'intent_enabled' => true,
        ])->assertOk()
            ->assertJsonPath('data.epay_secret_configured', true)
            ->assertJsonPath('data.intent_access_key_configured', true)
            ->assertJsonPath('data.verification_status', 'unverified')
            ->assertJsonMissing(['epay_secret_key' => 'platform-ePay-secret'])
            ->assertJsonMissing(['intent_access_key' => 'platform-intent-key']);

        $configuration = EsewaGatewayConfiguration::query()
            ->where('owner_key', 'platform')
            ->firstOrFail();
        $this->assertSame('PLATFORM-EPAY', $configuration->product_code);
        $this->assertSame('PLATFORM-INTENT', $configuration->intent_product_code);
        $this->assertSame('platform-ePay-secret', $configuration->epay_secret_key);
        $this->assertSame('platform-intent-key', $configuration->intent_access_key);

        $this->getJson('/api/v1/platform/payment-gateways/esewa')
            ->assertOk()
            ->assertJsonPath('data.epay_secret_configured', true)
            ->assertJsonPath('data.intent_access_key_configured', true)
            ->assertJsonMissing(['epay_secret_key' => 'platform-ePay-secret'])
            ->assertJsonMissing(['intent_access_key' => 'platform-intent-key']);

        $platformReveal = $this->postJson('/api/v1/platform/payment-gateways/esewa/reveal')
            ->assertOk()
            ->assertJsonPath('data.epay_secret_key', 'platform-ePay-secret')
            ->assertJsonPath('data.intent_access_key', 'platform-intent-key');
        $this->assertStringContainsString('no-store', $platformReveal->headers->get('Cache-Control'));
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
            'intent_enabled' => false,
        ]);
        $table = RestaurantTable::query()->withoutGlobalScope('tenant')->where('tenant_id', $tenantId)->firstOrFail();
        $product = Product::query()->withoutGlobalScope('tenant')->where('tenant_id', $tenantId)->firstOrFail();

        $created = $this->postJson('/api/v1/public/orders', [
            'restaurant' => 'spice-garden',
            'branch' => 'thamel',
            'table_token' => $table->qr_token,
            'type' => 'dine_in',
            'payment_method' => 'esewa',
            'customer' => ['name' => 'Gateway Guest', 'phone' => '9800000000'],
            'items' => [['product_id' => $product->id, 'quantity' => 1]],
        ])->assertCreated()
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
        ])->assertCreated()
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
    }

    public function test_intent_order_books_with_restaurant_credentials_and_settles_after_status_verification(): void
    {
        $tenantId = (int) User::query()->where('email', 'owner@spicegarden.test')->value('tenant_id');
        EsewaGatewayConfiguration::query()->create([
            'owner_type' => 'restaurant',
            'owner_id' => $tenantId,
            'owner_key' => 'restaurant:'.$tenantId,
            'environment' => 'sandbox',
            'product_code' => 'RESTAURANT-EPAY',
            'intent_product_code' => 'RESTAURANT-INTENT',
            'intent_access_key' => 'restaurant-intent-key',
            'enabled' => true,
            'epay_enabled' => false,
            'intent_enabled' => true,
        ]);
        $table = RestaurantTable::query()->withoutGlobalScope('tenant')->where('tenant_id', $tenantId)->firstOrFail();
        $product = Product::query()->withoutGlobalScope('tenant')->where('tenant_id', $tenantId)->firstOrFail();
        $uuid = null;
        Http::fake(function ($request) use (&$uuid) {
            if (str_ends_with($request->url(), '/book')) {
                $uuid = $request['transaction_uuid'];

                return Http::response([
                    'code' => 'IP-201',
                    'data' => [
                        'booking_id' => 'BOOKING-1',
                        'correlation_id' => 'CORRELATION-1',
                        'deeplink' => 'https://esewa.com.np/#/intent',
                    ],
                ]);
            }

            return Http::response([
                'code' => 'IP-201',
                'data' => [
                    'booking_id' => 'BOOKING-1',
                    'product_code' => 'RESTAURANT-INTENT',
                    'correlation_id' => 'CORRELATION-1',
                    'transaction_id' => $uuid,
                    'reference_code' => 'INTENT-REF-1',
                    'status' => 'SUCCESS',
                ],
            ]);
        });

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
            ->assertJsonPath('data.payment.flow', 'intent')
            ->assertJsonPath('data.payment.deeplink', 'https://esewa.com.np/#/intent');

        $transactionUuid = $created->json('data.payment.transaction_uuid');
        $orderId = $created->json('data.order_id');
        $transaction = EsewaPaymentTransaction::query()->where('transaction_uuid', $transactionUuid)->firstOrFail();
        $this->assertSame($transactionUuid, $uuid);
        $this->assertSame('RESTAURANT-INTENT', $transaction->credential_snapshot['product_code']);
        $this->assertSame('restaurant-intent-key', $transaction->credential_snapshot['access_key']);
        $this->assertSame('BOOKING-1', $transaction->booking_id);
        $this->assertSame('CORRELATION-1', $transaction->correlation_id);
        $this->assertDatabaseHas('orders', ['id' => $orderId, 'payment_status' => 'unpaid', 'status' => 'pending']);

        $this->getJson('/api/v1/payments/esewa/'.$transactionUuid.'/status')
            ->assertOk()
            ->assertJsonPath('data.status', 'success');

        $this->assertDatabaseHas('esewa_payment_transactions', [
            'transaction_uuid' => $transactionUuid,
            'gateway_flow' => 'intent',
            'status' => 'paid',
            'gateway_reference' => 'INTENT-REF-1',
        ]);
        $this->assertDatabaseHas('orders', [
            'id' => $orderId,
            'payment_status' => 'paid',
            'status' => 'confirmed',
        ]);
        Http::assertSent(fn ($request) => str_ends_with($request->url(), '/book')
            && $request['product_code'] === 'RESTAURANT-INTENT'
            && $request['signed_field_names'] === 'product_code,amount,transaction_uuid'
            && $request['signature'] === (new IntentPaymentGateway)->sign(
                $request->data(),
                'restaurant-intent-key',
                ['product_code', 'amount', 'transaction_uuid'],
            ));
    }
}
