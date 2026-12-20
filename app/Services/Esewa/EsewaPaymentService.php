<?php

declare(strict_types=1);

namespace App\Services\Esewa;

use App\Models\EsewaGatewayConfiguration;
use App\Models\EsewaPaymentAttempt;
use App\Models\EsewaPaymentTransaction;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use RuntimeException;

class EsewaPaymentService
{
    public function __construct(
        private readonly EpayV2Gateway $epay,
    ) {
    }

    public function createTransaction(
        EsewaGatewayConfiguration $configuration,
        string $ownerType,
        ?int $ownerId,
        string $payableType,
        int $payableId,
        float $amount,
        string $currency,
        string $returnUrl,
    ): EsewaPaymentTransaction {
        if (! $configuration->enabled || ! $configuration->epay_enabled || ! $configuration->epaySecretForEnvironment()) {
            throw new RuntimeException('The eSewa ePay flow is not configured and enabled.');
        }

        $uuid = (string) Str::uuid();
        $snapshot = [
            'environment' => $configuration->environment,
            'product_code' => $configuration->product_code,
            'secret_key' => $configuration->epaySecretForEnvironment(),
            'return_url' => $returnUrl,
        ];

        return DB::transaction(function () use ($configuration, $ownerType, $ownerId, $payableType, $payableId, $amount, $currency, $uuid, $snapshot) {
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
                'gateway_flow' => 'epay',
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

    public function verifyTransaction(EsewaPaymentTransaction $transaction): array
    {
        $snapshot = $transaction->credential_snapshot;

        if ($transaction->gateway_flow !== 'epay') {
            throw new RuntimeException("Unsupported eSewa gateway flow: {$transaction->gateway_flow}");
        }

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

    public function attempt(EsewaPaymentTransaction $transaction): EsewaPaymentAttempt
    {
        return $transaction->attempts()->where('transaction_uuid', $transaction->transaction_uuid)->firstOrFail();
    }
}
