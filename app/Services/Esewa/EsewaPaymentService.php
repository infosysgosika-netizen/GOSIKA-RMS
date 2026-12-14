<?php

declare(strict_types=1);

namespace App\Services\Esewa;

use App\Models\EsewaGatewayConfiguration;
use App\Models\EsewaPaymentAttempt;
use App\Models\EsewaPaymentTransaction;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\RequestException;
use RuntimeException;

class EsewaPaymentService
{
    public function __construct(
        private readonly EpayV2Gateway $epay,
        private readonly IntentPaymentGateway $intent,
    ) {
    }

    public function createTransaction(
        EsewaGatewayConfiguration $configuration,
        string $ownerType,
        ?int $ownerId,
        string $payableType,
        int $payableId,
        string $flow,
        float $amount,
        string $currency,
        string $returnUrl,
    ): EsewaPaymentTransaction {
        if (! $configuration->enabled
            || ($flow === 'epay' && (! $configuration->epay_enabled || ! $configuration->epay_secret_key))
            || ($flow === 'intent' && (! $configuration->intent_enabled || ! $configuration->intent_access_key))) {
            throw new RuntimeException('The selected eSewa payment flow is not configured and enabled.');
        }

        $uuid = (string) Str::uuid();
        $snapshot = [
            'environment' => $configuration->environment,
            'product_code' => $flow === 'intent'
                ? ($configuration->intent_product_code ?: $configuration->product_code)
                : $configuration->product_code,
            'secret_key' => $flow === 'epay' ? $configuration->epay_secret_key : null,
            'access_key' => $flow === 'intent' ? $configuration->intent_access_key : null,
            'return_url' => $returnUrl,
        ];

        return DB::transaction(function () use ($configuration, $ownerType, $ownerId, $payableType, $payableId, $flow, $amount, $currency, $uuid, $snapshot) {
            $attemptNumber = EsewaPaymentTransaction::query()
                ->where('payable_type', $payableType)
                ->where('payable_id', $payableId)
                ->where('payment_owner_type', $ownerType)
                ->when(
                    $ownerId !== null,
                    fn ($query) => $query->where('payment_owner_id', $ownerId),
                    fn ($query) => $query->whereNull('payment_owner_id'),
                )
                ->count() + 1;

            $transaction = EsewaPaymentTransaction::query()->create([
                'configuration_id' => $configuration->id,
                'payment_owner_type' => $ownerType,
                'payment_owner_id' => $ownerId,
                'payable_type' => $payableType,
                'payable_id' => $payableId,
                'gateway' => 'esewa',
                'gateway_flow' => $flow,
                'transaction_uuid' => $uuid,
                'expected_amount' => number_format($amount, 2, '.', ''),
                'currency' => $currency,
                'status' => 'pending',
                'credential_snapshot' => $snapshot,
            ]);

            $transaction->attempts()->create([
                'attempt_number' => $attemptNumber,
                'transaction_uuid' => $uuid,
                'status' => 'pending',
            ]);

            return $transaction;
        });
    }

    public function startEpay(EsewaPaymentTransaction $transaction, string $successUrl, string $failureUrl): array
    {
        $snapshot = $transaction->credential_snapshot;

        return [
            'form_url' => $this->epay->formUrl($snapshot['environment']),
            'fields' => $this->epay->requestFields(
                $snapshot['product_code'],
                $snapshot['secret_key'],
                $transaction->transaction_uuid,
                number_format((float) $transaction->expected_amount, 2, '.', ''),
                $successUrl,
                $failureUrl,
            ),
        ];
    }

    public function startIntent(
        EsewaPaymentTransaction $transaction,
        string $callbackUrl,
        string $redirectUrl,
        array $properties = [],
    ): array {
        $snapshot = $transaction->credential_snapshot;
        $payload = $this->intent->signedPayload([
            'product_code' => $snapshot['product_code'],
            'amount' => number_format((float) $transaction->expected_amount, 2, '.', ''),
            'transaction_uuid' => $transaction->transaction_uuid,
        ], $snapshot['access_key'], ['product_code', 'amount', 'transaction_uuid']);
        $payload['callback_url'] = $callbackUrl;
        $payload['redirect_url'] = $redirectUrl;
        $payload['properties'] = $properties ?: ['remarks' => 'Restaurant SaaS payment'];

        try {
            $response = $this->intent->post(
                $this->intent->endpoint($snapshot['environment'], 'book'),
                $payload,
            );
            $data = $response['data'] ?? null;
            if (($response['code'] ?? null) !== 'IP-201'
                || ! is_array($data)
                || ! is_string($data['booking_id'] ?? null)
                || ! is_string($data['correlation_id'] ?? null)
                || ! is_string($data['deeplink'] ?? null)
                || ! $this->isEsewaDeeplink($data['deeplink'])) {
                throw new RuntimeException('eSewa did not return a valid Intent booking.');
            }
        } catch (ConnectionException|RequestException|RuntimeException $exception) {
            DB::transaction(function () use ($transaction, $exception) {
                $locked = EsewaPaymentTransaction::query()->whereKey($transaction->id)->lockForUpdate()->firstOrFail();
                if ($locked->status !== 'paid') {
                    $reason = substr($exception->getMessage(), 0, 500);
                    $locked->update(['status' => 'failed', 'gateway_response' => ['booking_error' => $reason]]);
                    $locked->attempts()->where('transaction_uuid', $locked->transaction_uuid)->update([
                        'status' => 'failed',
                        'failure_reason' => $reason,
                        'gateway_response' => json_encode(['booking_error' => $reason]),
                    ]);
                }
            });

            throw $exception;
        }

        DB::transaction(function () use ($transaction, $data, $response) {
            EsewaPaymentTransaction::query()->whereKey($transaction->id)->lockForUpdate()->firstOrFail()->update([
                'booking_id' => $data['booking_id'],
                'correlation_id' => $data['correlation_id'],
                'gateway_response' => $response,
            ]);
        });

        return [
            'booking_id' => $data['booking_id'],
            'correlation_id' => $data['correlation_id'],
            'deeplink' => $data['deeplink'],
        ];
    }

    public function intentStatus(EsewaPaymentTransaction $transaction): array
    {
        $snapshot = $transaction->credential_snapshot;
        $payload = $this->intent->signedPayload([
            'booking_id' => $transaction->booking_id,
            'product_code' => $snapshot['product_code'],
            'correlation_id' => $transaction->correlation_id,
        ], $snapshot['access_key'], ['booking_id', 'product_code', 'correlation_id']);
        $response = $this->intent->post(
            $this->intent->endpoint($snapshot['environment'], 'status'),
            $payload,
        );
        $data = $response['data'] ?? null;

        if (($response['code'] ?? null) !== 'IP-201'
            || ! is_array($data)
            || ($data['booking_id'] ?? null) !== $transaction->booking_id
            || ($data['product_code'] ?? null) !== $snapshot['product_code']
            || ($data['correlation_id'] ?? null) !== $transaction->correlation_id
            || (string) ($data['transaction_id'] ?? '') !== $transaction->transaction_uuid
            || ! in_array($data['status'] ?? null, ['BOOKED', 'SUCCESS', 'PENDING', 'FAILED', 'CANCELED', 'REVERTED'], true)) {
            throw new RuntimeException('Unexpected eSewa Intent status response.');
        }

        return $data;
    }

    public function cancelIntent(EsewaPaymentTransaction $transaction): array
    {
        $snapshot = $transaction->credential_snapshot;
        $payload = $this->intent->signedPayload([
            'booking_id' => $transaction->booking_id,
            'product_code' => $snapshot['product_code'],
        ], $snapshot['access_key'], ['booking_id', 'product_code']);
        $response = $this->intent->post(
            $this->intent->endpoint($snapshot['environment'], 'cancel'),
            $payload,
        );
        $data = $response['data'] ?? null;

        if (($response['code'] ?? null) !== 'IP-210'
            || ! is_array($data)
            || ($data['booking_id'] ?? null) !== $transaction->booking_id
            || ($data['status'] ?? null) !== 'CANCELED'
            || (string) ($data['transaction_id'] ?? '') !== $transaction->transaction_uuid) {
            throw new RuntimeException('eSewa did not cancel this Intent booking.');
        }

        return $data;
    }

    public function verifyTransaction(EsewaPaymentTransaction $transaction): array
    {
        $snapshot = $transaction->credential_snapshot;

        if ($transaction->gateway_flow === 'epay') {
            $raw = $this->epay->checkStatus(
                $snapshot['environment'],
                $snapshot['product_code'],
                $transaction->transaction_uuid,
                number_format((float) $transaction->expected_amount, 2, '.', ''),
            );
            $gatewayStatus = (string) ($raw['status'] ?? '');
            $normalized = match ($gatewayStatus) {
                'COMPLETE' => 'paid',
                'PENDING', 'AMBIGUOUS' => 'pending',
                'FULL_REFUND', 'PARTIAL_REFUND' => 'refunded',
                'CANCELED', 'NOT_FOUND' => 'failed',
                default => 'failed',
            };

            return [
                'flow' => 'epay',
                'status' => $normalized,
                'gateway_status' => $gatewayStatus,
                'gateway_reference' => $raw['ref_id'] ?? null,
                'raw' => $raw,
            ];
        }

        if ($transaction->gateway_flow === 'intent') {
            if (! $transaction->booking_id || ! $transaction->correlation_id) {
                throw new RuntimeException('Intent transaction is missing booking_id or correlation_id.');
            }

            $raw = $this->intentStatus($transaction);
            $gatewayStatus = (string) ($raw['status'] ?? '');
            $normalized = match ($gatewayStatus) {
                'SUCCESS' => 'paid',
                'BOOKED', 'PENDING' => 'pending',
                'REVERTED' => 'refunded',
                'FAILED', 'CANCELED' => 'failed',
                default => 'failed',
            };

            return [
                'flow' => 'intent',
                'status' => $normalized,
                'gateway_status' => $gatewayStatus,
                'gateway_reference' => $raw['reference_id'] ?? $raw['ref_id'] ?? null,
                'raw' => $raw,
            ];
        }

        throw new RuntimeException("Unsupported eSewa gateway flow: {$transaction->gateway_flow}");
    }

    public function attempt(EsewaPaymentTransaction $transaction): EsewaPaymentAttempt
    {
        return $transaction->attempts()->where('transaction_uuid', $transaction->transaction_uuid)->firstOrFail();
    }

    private function isEsewaDeeplink(string $deeplink): bool
    {
        $host = parse_url($deeplink, PHP_URL_HOST);

        return parse_url($deeplink, PHP_URL_SCHEME) === 'https'
            && is_string($host)
            && ($host === 'esewa.com.np' || str_ends_with($host, '.esewa.com.np'));
    }
}
