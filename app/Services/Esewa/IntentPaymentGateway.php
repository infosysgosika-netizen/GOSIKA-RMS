<?php

declare(strict_types=1);

namespace App\Services\Esewa;

use Illuminate\Support\Facades\Http;
use RuntimeException;

class IntentPaymentGateway
{
    public function endpoint(string $environment, string $operation): string
    {
        $base = $environment === 'production'
            ? config('services.esewa.intent_production_url')
            : 'https://rc-checkout.esewa.com.np';

        if (! is_string($base) || $base === '') {
            throw new RuntimeException('Production eSewa Intent endpoint must be provided by eSewa.');
        }

        return rtrim($base, '/').'/api/client/intent/payment/'.$operation;
    }

    public function signedPayload(array $fields, string $accessKey, array $signedFields): array
    {
        $fields['signed_field_names'] = implode(',', $signedFields);
        $fields['signature'] = $this->sign($fields, $accessKey, $signedFields);

        return $fields;
    }

    public function sign(array $values, string $accessKey, array $signedFields): string
    {
        $parts = [];
        foreach ($signedFields as $field) {
            if (! array_key_exists($field, $values) || ! is_scalar($values[$field])) {
                throw new RuntimeException("Missing eSewa Intent signed field: {$field}");
            }
            $parts[] = $field.'='.$values[$field];
        }

        return base64_encode(hash_hmac('sha256', implode(',', $parts), $accessKey, true));
    }

    public function verifyCallback(array $payload, string $accessKey): bool
    {
        $fieldList = $payload['signed_field_names'] ?? null;
        $signature = $payload['signature'] ?? null;
        if (! is_string($fieldList) || ! is_string($signature)) {
            return false;
        }

        $fields = explode(',', $fieldList);
        if ($fieldList !== 'product_code,amount,reference_code,correlation_id,status'
            || count($fields) !== count(array_unique($fields))) {
            return false;
        }

        return hash_equals($this->sign($payload, $accessKey, $fields), $signature);
    }

    public function post(string $url, array $payload): array
    {
        $response = Http::acceptJson()->connectTimeout(5)->timeout(15)->post($url, $payload)->throw()->json();
        if (! is_array($response)) {
            throw new RuntimeException('Unexpected eSewa Intent response.');
        }

        return $response;
    }

    public function probe(string $url, string $productCode, string $accessKey): void
    {
        $payload = $this->signedPayload([
            'booking_id' => base64_encode('CONNECTIVITY-PROBE'),
            'product_code' => $productCode,
            'correlation_id' => '01K00000000000000000000000',
        ], $accessKey, ['booking_id', 'product_code', 'correlation_id']);
        $response = Http::acceptJson()->connectTimeout(5)->timeout(15)->post($url, $payload);

        if ($response->serverError()) {
            throw new RuntimeException('eSewa Intent endpoint returned a server error.');
        }
    }
}
