<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Public;

use App\Http\Controllers\Controller;
use App\Events\OrderUpdated;
use App\Models\EsewaGatewayConfiguration;
use App\Models\EsewaPaymentAttempt;
use App\Models\EsewaPaymentTransaction;
use App\Models\Order;
use App\Models\PlatformPayment;
use App\Models\SubscriptionInvoice;
use App\Services\Billing\BillingStatuses;
use App\Services\Billing\SubscriptionLifecycleService;
use App\Services\Esewa\EpayV2Gateway;
use App\Services\Esewa\EsewaPaymentService;
use App\Services\OrderService;
use App\Services\NotificationService;
use App\Support\ApiResponse;
use App\Support\AuditLogger;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\RequestException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use RuntimeException;

class EsewaPaymentController extends Controller
{
    public function __construct(
        private readonly EpayV2Gateway $epay,
        private readonly EsewaPaymentService $payments,
        private readonly OrderService $orders,
        private readonly NotificationService $notifications,
    ) {
    }

    public function epaySuccess(Request $request): RedirectResponse|JsonResponse
    {
        $uuid = $request->query('transaction_uuid');
        if (! is_string($uuid)) {
            return ApiResponse::error('Payment transaction was not found.', 404);
        }

        $transaction = EsewaPaymentTransaction::query()->where('transaction_uuid', $uuid)->first();
        if (! $transaction) {
            return ApiResponse::error('Payment transaction was not found.', 404);
        }
        if ($transaction->gateway_flow !== 'epay') {
            return ApiResponse::error('This historical transaction does not use the active ePay V2 flow.', 422);
        }
        $snapshot = $transaction->credential_snapshot;

        try {
            $encoded = $request->query('data');
            if (! is_string($encoded)) {
                throw new RuntimeException('Missing eSewa response data.');
            }
            $response = $this->epay->decodeAndVerifyResponse($encoded, $snapshot['secret_key']);
            if (($response['transaction_uuid'] ?? null) !== $transaction->transaction_uuid
                || ($response['product_code'] ?? null) !== $snapshot['product_code']
                || ! $this->epay->sameAmount($response['total_amount'] ?? null, (string) $transaction->expected_amount)
                || ($response['status'] ?? null) !== 'COMPLETE') {
                throw new RuntimeException('eSewa response does not match the pending payment.');
            }
        } catch (RuntimeException $exception) {
            return $this->returnRedirect($transaction, 'pending');
        }

        try {
            $status = $this->epay->checkStatus(
                $snapshot['environment'],
                $snapshot['product_code'],
                $transaction->transaction_uuid,
                (string) $transaction->expected_amount,
            );
        } catch (ConnectionException|RequestException|RuntimeException $exception) {
            $this->recordStatus($transaction, 'pending', ['status_check_error' => 'eSewa status service unavailable']);

            return $this->returnRedirect($transaction, 'pending');
        }

        $gatewayStatus = (string) ($status['status'] ?? 'PENDING');
        if ($gatewayStatus !== 'COMPLETE' || ! is_string($status['ref_id'] ?? null)) {
            $this->recordStatus($transaction, $this->normalizeEpayStatus($gatewayStatus), $status);

            return $this->returnRedirect($transaction, strtolower($gatewayStatus));
        }

        try {
            $this->settle($transaction, $status['ref_id'], $status);
        } catch (RuntimeException $exception) {
            $this->recordStatus($transaction, 'pending', ['settlement_error' => $exception->getMessage()]);

            return $this->returnRedirect($transaction, 'pending');
        }

        return $this->returnRedirect($transaction, 'success');
    }

    public function epayFailure(Request $request): RedirectResponse|JsonResponse
    {
        $uuid = $request->query('transaction_uuid');
        $transaction = is_string($uuid)
            ? EsewaPaymentTransaction::query()->where('transaction_uuid', $uuid)->first()
            : null;
        if (! $transaction) {
            return ApiResponse::error('Payment transaction was not found.', 404);
        }
        if ($transaction->gateway_flow !== 'epay') {
            return ApiResponse::error('This historical transaction does not use the active ePay V2 flow.', 422);
        }

        $snapshot = $transaction->credential_snapshot;
        try {
            $status = $this->epay->checkStatus(
                $snapshot['environment'],
                $snapshot['product_code'],
                $transaction->transaction_uuid,
                (string) $transaction->expected_amount,
            );
        } catch (ConnectionException|RequestException|RuntimeException $exception) {
            $this->recordStatus($transaction, 'pending', ['status_check_error' => 'eSewa status service unavailable']);

            return $this->returnRedirect($transaction, 'pending');
        }

        if (($status['status'] ?? null) === 'COMPLETE' && is_string($status['ref_id'] ?? null)) {
            try {
                $this->settle($transaction, $status['ref_id'], $status);
            } catch (RuntimeException $exception) {
                $this->recordStatus($transaction, 'pending', ['settlement_error' => $exception->getMessage()]);

                return $this->returnRedirect($transaction, 'pending');
            }

            return $this->returnRedirect($transaction, 'success');
        }

        $statusValue = (string) ($status['status'] ?? 'PENDING');
        $this->recordStatus($transaction, $this->normalizeEpayStatus($statusValue), $status);

        return $this->returnRedirect($transaction, strtolower($statusValue));
    }

    public function status(string $transactionUuid): JsonResponse
    {
        $transaction = EsewaPaymentTransaction::query()
            ->where('transaction_uuid', $transactionUuid)
            ->firstOrFail();

        if ($transaction->status === 'paid') {
            return ApiResponse::success(['status' => 'success'], 'Payment already verified.');
        }
        if ($transaction->gateway_flow !== 'epay') {
            return ApiResponse::error('This historical transaction does not use the active ePay V2 flow.', 422);
        }
        try {
            $snapshot = $transaction->credential_snapshot;
            $status = $this->epay->checkStatus(
                $snapshot['environment'],
                $snapshot['product_code'],
                $transaction->transaction_uuid,
                (string) $transaction->expected_amount,
            );
        } catch (ConnectionException|RequestException $exception) {
            return ApiResponse::error('eSewa status service is temporarily unavailable.', 502);
        } catch (RuntimeException $exception) {
            return ApiResponse::error('Could not verify the eSewa ePay transaction.', 502);
        }

        $statusValue = (string) $status['status'];
        if ($statusValue === 'COMPLETE' && is_string($status['ref_id'] ?? null)) {
            $this->settle($transaction, $status['ref_id'], $status);

            return ApiResponse::success(['status' => 'success']);
        }
        $this->recordStatus($transaction, $this->normalizeEpayStatus($statusValue), $status);

        return ApiResponse::success(['status' => strtolower($statusValue)]);
    }

    public function retry(string $transactionUuid): JsonResponse
    {
        $previous = EsewaPaymentTransaction::query()
            ->where('transaction_uuid', $transactionUuid)
            ->where('payment_owner_type', 'restaurant')
            ->firstOrFail();
        if (! in_array($previous->status, ['failed', 'canceled'], true)
            || $previous->payable_type !== Order::class) {
            return ApiResponse::error('This payment is still pending or cannot be retried.', 409);
        }

        $order = Order::query()->withoutGlobalScope('tenant')
            ->where('tenant_id', $previous->payment_owner_id)
            ->findOrFail($previous->payable_id);
        if ($order->payment_status === 'paid' || $order->status === 'cancelled'
            || abs((float) $order->due_amount - (float) $previous->expected_amount) > 0.009) {
            return ApiResponse::error('This order is no longer eligible for payment retry.', 409);
        }

        $configuration = EsewaGatewayConfiguration::query()
            ->where('owner_key', 'restaurant:'.$previous->payment_owner_id)
            ->firstOrFail();
        $transaction = $this->payments->createTransaction(
            $configuration,
            'restaurant',
            (int) $previous->payment_owner_id,
            Order::class,
            $order->id,
            (float) $order->due_amount,
            $order->branch?->tenant?->currency ?? $previous->currency,
            url('/track/'.$order->tracking_token),
        );

        $checkout = $this->payments->startEpay(
            $transaction,
            route('esewa.epay.success', ['transaction_uuid' => $transaction->transaction_uuid]),
            route('esewa.epay.failure', ['transaction_uuid' => $transaction->transaction_uuid]),
        ) + ['flow' => 'epay', 'transaction_uuid' => $transaction->transaction_uuid];

        return ApiResponse::created(['payment' => $checkout], 'Payment retry created.');
    }

    private function settle(EsewaPaymentTransaction $transaction, string $gatewayReference, array $response): void
    {
        if ($gatewayReference === '') {
            throw new RuntimeException('eSewa did not provide a payment reference.');
        }

        $settledNow = false;
        $orderDetails = null;
        DB::transaction(function () use ($transaction, $gatewayReference, $response, &$settledNow, &$orderDetails) {
            $locked = EsewaPaymentTransaction::query()->whereKey($transaction->id)->lockForUpdate()->firstOrFail();
            if ($locked->status === 'paid') {
                return;
            }

            if ($locked->payable_type === Order::class) {
                $order = Order::query()->withoutGlobalScope('tenant')
                    ->where('tenant_id', $locked->payment_owner_id)
                    ->lockForUpdate()
                    ->findOrFail($locked->payable_id);
                if ($order->status === 'cancelled'
                    || abs((float) $order->due_amount - (float) $locked->expected_amount) > 0.009) {
                    throw new RuntimeException('Order amount or status changed before payment settlement.');
                }

                $checkout = $this->orders->checkout($order, [[
                    'method' => 'esewa',
                    'amount' => (float) $locked->expected_amount,
                    'reference' => $gatewayReference,
                ]]);
                $orderDetails = [
                    'tenant_id' => (int) $checkout['order']->tenant_id,
                    'order_id' => (int) $checkout['order']->id,
                    'order_number' => (string) $checkout['order']->number,
                    'branch_name' => (string) ($checkout['order']->branch?->name ?? 'Restaurant'),
                ];
            } elseif ($locked->payable_type === SubscriptionInvoice::class) {
                $platformPayment = PlatformPayment::query()
                    ->where(function ($query) use ($locked): void {
                        $query->where('transaction_uuid', $locked->transaction_uuid)
                            ->orWhere('gateway_reference', $locked->transaction_uuid);
                    })
                    ->lockForUpdate()
                    ->firstOrFail();
                $invoice = SubscriptionInvoice::query()
                    ->where('tenant_id', $platformPayment->tenant_id)
                    ->lockForUpdate()
                    ->findOrFail($locked->payable_id);
                if ($invoice->status === BillingStatuses::INVOICE_PAID) {
                    $platformPayment->update([
                        'status' => BillingStatuses::PAYMENT_PAID,
                        'gateway_reference' => $gatewayReference,
                        'transaction_uuid' => $locked->transaction_uuid,
                        'paid_at' => now(),
                    ]);
                } else {
                    $expectedPayable = (float) ($invoice->balance_due > 0 ? $invoice->balance_due : $invoice->total);
                    if (abs($expectedPayable - (float) $locked->expected_amount) > 0.009) {
                        throw new RuntimeException('Invoice amount changed before payment settlement.');
                    }

                    $platformPayment->update([
                        'status' => BillingStatuses::PAYMENT_PAID,
                        'gateway_reference' => $gatewayReference,
                        'transaction_uuid' => $locked->transaction_uuid,
                        'paid_at' => now(),
                        'payment_date' => now(),
                    ]);
                    $invoice->update([
                        'amount_paid' => $invoice->total,
                        'balance_due' => 0,
                        'status' => BillingStatuses::INVOICE_PAID,
                        'paid_at' => now(),
                    ]);
                    app(SubscriptionLifecycleService::class)->activateFromPaidInvoice($invoice, $platformPayment);
                    app(\App\Services\Billing\BillingNotificationService::class)->notifyPaymentSuccessful($invoice, $platformPayment);
                }
            } else {
                throw new RuntimeException('Unsupported eSewa payment target.');
            }

            $locked->update([
                'status' => 'paid',
                'paid_amount' => $locked->expected_amount,
                'gateway_reference' => $gatewayReference,
                'gateway_response' => $response,
                'verified_at' => now(),
            ]);
            EsewaPaymentAttempt::query()
                ->where('transaction_id', $locked->id)
                ->where('transaction_uuid', $locked->transaction_uuid)
                ->update(['status' => 'paid', 'gateway_response' => json_encode($response)]);
            EsewaGatewayConfiguration::query()->whereKey($locked->configuration_id)->update([
                'verification_status' => 'verified',
                'verified_at' => now(),
            ]);
            $settledNow = true;
        });

        if ($settledNow) {
            AuditLogger::log(
                'esewa.payment.verified',
                "Verified eSewa {$transaction->gateway_flow} transaction {$transaction->transaction_uuid}",
                $transaction,
                ['gateway_reference' => $gatewayReference, 'amount' => (float) $transaction->expected_amount],
            );
            if ($orderDetails) {
                $this->notifications->tenantAdmins(
                    $orderDetails['tenant_id'],
                    'eSewa order payment received',
                    "Order {$orderDetails['order_number']} at {$orderDetails['branch_name']} has been paid.",
                    'payment',
                    ['order_id' => $orderDetails['order_id']],
                );
                try {
                    $order = Order::query()->withoutGlobalScope('tenant')->findOrFail($orderDetails['order_id']);
                    broadcast(new OrderUpdated($order, 'paid'))->toOthers();
                } catch (\Throwable) {
                }
            }
        }
    }

    private function recordStatus(EsewaPaymentTransaction $transaction, string $status, array $response): void
    {
        DB::transaction(function () use ($transaction, $status, $response) {
            $locked = EsewaPaymentTransaction::query()->whereKey($transaction->id)->lockForUpdate()->firstOrFail();
            if ($locked->status === 'paid') {
                return;
            }
            $failureReason = $status === 'failed'
                ? (string) ($response['verification_error'] ?? $response['status'] ?? 'Payment failed')
                : ($status === 'canceled' ? 'Payment cancelled by user' : null);

            $locked->update(['status' => $status, 'gateway_response' => $response]);
            $locked->attempts()->where('transaction_uuid', $locked->transaction_uuid)->update([
                'status' => $status,
                'failure_reason' => $failureReason,
                'gateway_response' => json_encode($response),
            ]);

            if ($locked->payable_type === SubscriptionInvoice::class && in_array($status, ['failed', 'canceled'], true)) {
                $mappedStatus = $status === 'canceled'
                    ? BillingStatuses::PAYMENT_CANCELLED
                    : BillingStatuses::PAYMENT_FAILED;

                PlatformPayment::query()
                    ->where(function ($query) use ($locked): void {
                        $query->where('transaction_uuid', $locked->transaction_uuid)
                            ->orWhere('gateway_reference', $locked->transaction_uuid);
                    })
                    ->whereIn('status', [BillingStatuses::PAYMENT_PENDING, BillingStatuses::PAYMENT_INITIATED])
                    ->update([
                        'status' => $mappedStatus,
                        'failure_reason' => $failureReason,
                    ]);
            }
        });
    }

    private function returnRedirect(EsewaPaymentTransaction $transaction, string $status): RedirectResponse
    {
        $returnUrl = $transaction->credential_snapshot['return_url'];
        $separator = str_contains($returnUrl, '?') ? '&' : '?';

        return redirect()->away($returnUrl.$separator.'payment='.urlencode($status).'&transaction='.urlencode($transaction->transaction_uuid));
    }

    private function normalizeEpayStatus(string $status): string
    {
        return match ($status) {
            'COMPLETE' => 'paid',
            'PENDING', 'AMBIGUOUS' => 'pending',
            'CANCELED' => 'canceled',
            'FULL_REFUND', 'PARTIAL_REFUND' => 'reversed',
            default => 'failed',
        };
    }

}
