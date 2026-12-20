<?php

declare(strict_types=1);

namespace App\Services\Esewa;

use Illuminate\Http\Client\PendingRequest;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;
use Illuminate\Validation\ValidationException;
use RuntimeException;

class EpayV2Gateway
{
    private const SIGNED_FIELDS = ['total_amount', 'transaction_uuid', 'product_code'];

    public function formUrl(string $environment): string
    {
        return $environment === 'production'
            ? 'https://epay.esewa.com.np/api/epay/main/v2/form'
            : 'https://rc-epay.esewa.com.np/api/epay/main/v2/form';
    }

    public function requestFields(
        string $productCode,
        string $secretKey,
        string $transactionUuid,
        string $amount,
        string $successUrl,
        string $failureUrl,
    ): array {
        if (! preg_match('/^[A-Za-z0-9-]+$/', $transactionUuid)) {
            throw ValidationException::withMessages(['transaction_uuid' => ['Use letters, numbers, and hyphens only.']]);
        }

        $fields = [
            'amount' => $amount,
            'tax_amount' => '0',
            'total_amount' => $amount,
            'transaction_uuid' => $transactionUuid,
            'product_code' => $productCode,
            'product_service_charge' => '0',
            'product_delivery_charge' => '0',
            'success_url' => $successUrl,
            'failure_url' => $failureUrl,
            'signed_field_names' => implode(',', self::SIGNED_FIELDS),
        ];
        $fields['signature'] = $this->sign($fields, $secretKey, self::SIGNED_FIELDS);

        return $fields;
    }

    public function decodeAndVerifyResponse(string $encodedResponse, string $secretKey): array
    {
        $decoded = base64_decode($encodedResponse, true);
        $response = is_string($decoded) ? json_decode($decoded, true) : null;

        if (! is_array($response) || ! is_string($response['signed_field_names'] ?? null)) {
            throw new RuntimeException('Invalid eSewa ePay response payload.');
        }

        $signedFields = explode(',', $response['signed_field_names']);
        $allowedFields = ['transaction_code', 'status', 'total_amount', 'transaction_uuid', 'product_code', 'signed_field_names'];
        if (count($signedFields) !== count(array_unique($signedFields))
            || array_diff($signedFields, $allowedFields)
            || ! in_array('transaction_uuid', $signedFields, true)
            || ! in_array('product_code', $signedFields, true)
            || ! in_array('total_amount', $signedFields, true)
            || ! is_string($response['signature'] ?? null)) {
            throw new RuntimeException('Invalid eSewa ePay signed fields.');
        }

        $expected = $this->sign($response, $secretKey, $signedFields);
        if (! hash_equals($expected, $response['signature'])) {
            throw new RuntimeException('Invalid eSewa ePay response signature.');
        }

        return $response;
    }

    public function checkStatus(
        string $environment,
        string $productCode,
        string $transactionUuid,
        string $totalAmount,
    ): array {
        $url = $this->statusUrl($environment);
        $response = $this->http()->get($url, [
            'product_code' => $productCode,
            'total_amount' => $totalAmount,
            'transaction_uuid' => $transactionUuid,
        ])->throw()->json();

        if (! is_array($response)
            || ($response['product_code'] ?? null) !== $productCode
            || (string) ($response['transaction_uuid'] ?? '') !== $transactionUuid
            || ! $this->sameAmount($response['total_amount'] ?? null, $totalAmount)
            || ! in_array($response['status'] ?? null, [
                'COMPLETE', 'PENDING', 'FULL_REFUND', 'PARTIAL_REFUND',
                'AMBIGUOUS', 'NOT_FOUND', 'CANCELED',
            ], true)) {
            throw new RuntimeException('Unexpected eSewa ePay status response.');
        }

        if ($response['status'] === 'COMPLETE'
            && (! is_string($response['ref_id'] ?? null) || trim($response['ref_id']) === '')) {
            throw new RuntimeException('Completed eSewa ePay status response is missing its reference ID.');
        }

        return $response;
    }

    public function probe(string $environment, string $productCode): array
    {
        $url = $this->statusUrl($environment);
        $response = $this->http()->get($url, [
            'product_code' => $productCode,
            'total_amount' => '1.00',
            'transaction_uuid' => 'CONNECTIVITY-PROBE',
        ]);
        if (! $response->successful() && $response->status() !== 400) {
            throw new RuntimeException('HTTP '.$response->status().' response from the status endpoint.');
        }
        $body = $response->json();
        if (is_array($body) && (string) ($body['code'] ?? '') === '0') {
            throw new RuntimeException('The status service returned application error code 0.');
        }

        return [
            'stage' => 'http',
            'endpoint' => $url,
            'http_status' => $response->status(),
        ];
    }

    public function connectionFailureStage(ConnectionException $exception): string
    {
        $message = strtolower($exception->getMessage());

        if (preg_match('/curl error 6\b|could not resolve|name resolution|resolving timed out/', $message)) {
            return 'DNS';
        }
        if (preg_match('/curl error (35|51|58|59|60|66|77|80|83|90)\b|ssl|tls|certificate|handshake/', $message)) {
            return 'TLS';
        }
        if (preg_match('/curl error 7\b|failed to connect|connection refused|connection timed out/', $message)) {
            return 'TCP';
        }
        if (preg_match('/curl error 28\b|operation timed out|timed out waiting for response/', $message)) {
            return 'HTTP';
        }

        return 'network';
    }

    public function statusUrl(string $environment): string
    {
        return $environment === 'production'
            ? 'https://esewa.com.np/api/epay/transaction/status/'
            : 'https://rc.esewa.com.np/api/epay/transaction/status/';
    }

    public function sameAmount(mixed $actual, string $expected): bool
    {
        if (! is_numeric(str_replace(',', '', (string) $actual))) {
            return false;
        }

        return number_format((float) str_replace(',', '', (string) $actual), 2, '.', '')
            === number_format((float) $expected, 2, '.', '');
    }

    public function sign(array $values, string $secret, array $fields): string
    {
        $parts = [];
        foreach ($fields as $field) {
            if (! array_key_exists($field, $values) || ! is_scalar($values[$field])) {
                throw new RuntimeException("Missing eSewa signed field: {$field}");
            }
            $parts[] = $field.'='.$values[$field];
        }

        return base64_encode(hash_hmac('sha256', implode(',', $parts), $secret, true));
    }

    private function http(): PendingRequest
    {
        return Http::acceptJson()->connectTimeout(5)->timeout(15);
    }
}
