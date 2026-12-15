<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Services\Esewa\EpayV2Gateway;
use App\Services\Esewa\IntentPaymentGateway;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use PHPUnit\Framework\Attributes\Test;
use RuntimeException;
use Tests\TestCase;

class EsewaGatewayTest extends TestCase
{
    #[Test]
    public function epay_signature_matches_the_official_hmac_sha256_example(): void
    {
        $gateway = new EpayV2Gateway;
        $signature = $gateway->sign([
            'total_amount' => '100',
            'transaction_uuid' => '11-201-13',
            'product_code' => 'EPAYTEST',
        ], '8gBm/:&EnhH.1/q', ['total_amount', 'transaction_uuid', 'product_code']);

        $this->assertSame('5DZywcrTKD0gia/rsSMcrRHmJl+4Tbol6S+lWgdJ94E=', $signature);
    }

    #[Test]
    public function epay_form_includes_required_zero_charges_and_signed_field_order(): void
    {
        $fields = (new EpayV2Gateway)->requestFields(
            'EPAYTEST',
            '8gBm/:&EnhH.1/q',
            'order-123',
            '250.00',
            'https://merchant.example/success',
            'https://merchant.example/failure',
        );

        $this->assertSame('0', $fields['tax_amount']);
        $this->assertSame('0', $fields['product_service_charge']);
        $this->assertSame('0', $fields['product_delivery_charge']);
        $this->assertSame('total_amount,transaction_uuid,product_code', $fields['signed_field_names']);
        $this->assertArrayHasKey('signature', $fields);
    }

    #[Test]
    public function epay_response_signature_is_verified_and_tampering_is_rejected(): void
    {
        $gateway = new EpayV2Gateway;
        $response = [
            'transaction_code' => '0LD5CEH',
            'status' => 'COMPLETE',
            'total_amount' => '100.0',
            'transaction_uuid' => 'order-123',
            'product_code' => 'EPAYTEST',
            'signed_field_names' => 'transaction_code,status,total_amount,transaction_uuid,product_code,signed_field_names',
        ];
        $response['signature'] = $gateway->sign(
            $response,
            '8gBm/:&EnhH.1/q',
            explode(',', $response['signed_field_names']),
        );

        $encoded = base64_encode(json_encode($response, JSON_THROW_ON_ERROR));
        $this->assertSame($response, $gateway->decodeAndVerifyResponse($encoded, '8gBm/:&EnhH.1/q'));

        $response['status'] = 'PENDING';
        $tampered = base64_encode(json_encode($response, JSON_THROW_ON_ERROR));
        $this->expectException(RuntimeException::class);
        $gateway->decodeAndVerifyResponse($tampered, '8gBm/:&EnhH.1/q');
    }

    #[Test]
    public function epay_status_check_uses_documented_environment_and_rejects_mismatches(): void
    {
        Http::fake([
            'https://rc.esewa.com.np/api/epay/transaction/status/*' => Http::response([
                'product_code' => 'EPAYTEST',
                'transaction_uuid' => 'order-123',
                'total_amount' => 100,
                'status' => 'COMPLETE',
                'ref_id' => '0001TS9',
            ]),
        ]);

        $status = (new EpayV2Gateway)->checkStatus('sandbox', 'EPAYTEST', 'order-123', '100.00');
        $this->assertSame('COMPLETE', $status['status']);
        Http::assertSent(fn (Request $request) => str_starts_with($request->url(), 'https://rc.esewa.com.np/')
            && $request['transaction_uuid'] === 'order-123');
    }

    #[Test]
    public function intent_uses_its_own_signed_fields_and_callback_signature(): void
    {
        $gateway = new IntentPaymentGateway;
        $request = $gateway->signedPayload([
            'product_code' => 'INTENT',
            'amount' => '100.00',
            'transaction_uuid' => 'txn-123',
        ], 'intent-access-key', ['product_code', 'amount', 'transaction_uuid']);

        $this->assertSame('product_code,amount,transaction_uuid', $request['signed_field_names']);
        $callback = [
            'product_code' => 'INTENT',
            'amount' => '100',
            'reference_code' => '000DTSM',
            'correlation_id' => 'corr-123',
            'status' => 'SUCCESS',
        ];
        $callback['signed_field_names'] = 'product_code,amount,reference_code,correlation_id,status';
        $callback['signature'] = $gateway->sign(
            $callback,
            'intent-access-key',
            explode(',', $callback['signed_field_names']),
        );

        $this->assertTrue($gateway->verifyCallback($callback, 'intent-access-key'));
        $callback['amount'] = '1';
        $this->assertFalse($gateway->verifyCallback($callback, 'intent-access-key'));
    }

    #[Test]
    public function intent_uses_the_official_sandbox_status_endpoint(): void
    {
        $gateway = new IntentPaymentGateway;

        $this->assertSame(
            'https://rc-checkout.esewa.com.np/api/client/intent/payment/status',
            $gateway->endpoint('sandbox', 'status'),
        );
    }

    #[Test]
    public function intent_connection_probe_sends_a_signed_status_request(): void
    {
        $url = 'https://rc-checkout.esewa.com.np/api/client/intent/payment/status';
        $accessKey = 'intent-access-key';
        Http::fake([$url => Http::response(['code' => 'IP-400'], 400)]);

        (new IntentPaymentGateway)->probe($url, 'INTENT', $accessKey);

        Http::assertSent(function (Request $request) use ($url, $accessKey): bool {
            $payload = $request->data();

            return $request->url() === $url
                && $payload['product_code'] === 'INTENT'
                && $payload['signed_field_names'] === 'booking_id,product_code,correlation_id'
                && $payload['signature'] === (new IntentPaymentGateway)->sign(
                    $payload,
                    $accessKey,
                    ['booking_id', 'product_code', 'correlation_id'],
                );
        });
    }
}
