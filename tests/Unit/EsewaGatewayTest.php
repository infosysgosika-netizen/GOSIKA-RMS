<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Services\Esewa\EpayV2Gateway;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use PHPUnit\Framework\Attributes\Test;
use RuntimeException;
use Tests\TestCase;

class EsewaGatewayTest extends TestCase
{
    #[Test]
    public function epay_signature_uses_the_documented_hmac_sha256_field_order(): void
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
    public function epay_status_check_rejects_mismatched_fields_and_complete_without_reference(): void
    {
        $response = [
            'product_code' => 'EPAYTEST',
            'transaction_uuid' => 'order-123',
            'total_amount' => 100,
            'status' => 'COMPLETE',
            'ref_id' => '0001TS9',
        ];
        Http::fake(function (Request $request) use (&$response) {
            return Http::response($response);
        });

        $gateway = new EpayV2Gateway;
        $cases = [
            [['product_code' => 'OTHER'], 'Unexpected eSewa ePay status response.'],
            [['transaction_uuid' => 'other-order'], 'Unexpected eSewa ePay status response.'],
            [['total_amount' => 101], 'Unexpected eSewa ePay status response.'],
            [['status' => 'UNKNOWN'], 'Unexpected eSewa ePay status response.'],
            [['ref_id' => null], 'Completed eSewa ePay status response is missing its reference ID.'],
        ];

        foreach ($cases as [$overrides, $expectedMessage]) {
            $response = array_replace([
                'product_code' => 'EPAYTEST',
                'transaction_uuid' => 'order-123',
                'total_amount' => 100,
                'status' => 'COMPLETE',
                'ref_id' => '0001TS9',
            ], $overrides);

            try {
                $gateway->checkStatus('sandbox', 'EPAYTEST', 'order-123', '100.00');
                $this->fail('The mismatched ePay status response should be rejected.');
            } catch (RuntimeException $exception) {
                $this->assertSame($expectedMessage, $exception->getMessage());
            }
        }
    }

    #[Test]
    public function epay_connection_probe_uses_a_non_payment_status_lookup(): void
    {
        Http::fake([
            'https://rc.esewa.com.np/api/epay/transaction/status/*' => Http::response([
                'status' => 'NOT_FOUND',
            ], 400),
        ]);

        $diagnostics = (new EpayV2Gateway)->probe('sandbox', 'EPAYTEST');

        $this->assertSame('http', $diagnostics['stage']);
        $this->assertSame(400, $diagnostics['http_status']);
        Http::assertSent(fn (Request $request) => $request->method() === 'GET'
            && str_starts_with($request->url(), 'https://rc.esewa.com.np/api/epay/transaction/status/')
            && $request['product_code'] === 'EPAYTEST'
            && $request['total_amount'] === '1.00'
            && $request['transaction_uuid'] === 'CONNECTIVITY-PROBE');
    }

    #[Test]
    public function epay_connection_failures_are_classified_by_network_stage(): void
    {
        $gateway = new EpayV2Gateway;

        $this->assertSame('DNS', $gateway->connectionFailureStage(
            new ConnectionException('cURL error 6: Could not resolve host'),
        ));
        $this->assertSame('TCP', $gateway->connectionFailureStage(
            new ConnectionException('cURL error 28: Connection timed out after 5000 milliseconds'),
        ));
        $this->assertSame('TLS', $gateway->connectionFailureStage(
            new ConnectionException('cURL error 60: SSL certificate problem'),
        ));
        $this->assertSame('HTTP', $gateway->connectionFailureStage(
            new ConnectionException('cURL error 28: Operation timed out after 15000 milliseconds'),
        ));
    }

}
