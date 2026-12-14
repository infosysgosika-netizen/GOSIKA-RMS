<?php

declare(strict_types=1);

namespace App\Services\Billing;

use App\Models\PlatformPayment;
use App\Models\SubscriptionInvoice;
use App\Models\User;
use App\Support\AuditLogger;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * Handles offline invoice payments and payment refunds with pessimistic locking and audit logging.
 */
class OfflinePaymentService
{
    /**
     * Record an offline payment against a subscription invoice.
     *
     * @param  array<string, mixed>  $data
     */
    public function recordPayment(SubscriptionInvoice $invoice, array $data, User $actor): PlatformPayment
    {
        return DB::transaction(function () use ($invoice, $data, $actor): PlatformPayment {
            /** @var SubscriptionInvoice $lockedInvoice */
            $lockedInvoice = SubscriptionInvoice::query()
                ->whereKey($invoice->id)
                ->lockForUpdate()
                ->firstOrFail();

            if (in_array($lockedInvoice->status, [
                BillingStatuses::INVOICE_CANCELLED,
                BillingStatuses::INVOICE_REFUNDED,
                BillingStatuses::INVOICE_PAID,
            ], true)) {
                throw ValidationException::withMessages([
                    'invoice' => ["Cannot record payment for an invoice with status '{$lockedInvoice->status}'."],
                ]);
            }

            $amount = round((float) ($data['amount'] ?? 0), 2);
            $balanceDue = round((float) $lockedInvoice->balance_due, 2);
            if ($balanceDue <= 0.0
                && $lockedInvoice->status !== BillingStatuses::INVOICE_PAID
                && (float) $lockedInvoice->amount_paid < (float) $lockedInvoice->total) {
                $balanceDue = round(
                    (float) $lockedInvoice->total - (float) $lockedInvoice->amount_paid,
                    2,
                );
            }

            if ($amount <= 0.0) {
                throw ValidationException::withMessages([
                    'amount' => ['Payment amount must be greater than zero.'],
                ]);
            }

            if ($amount > $balanceDue) {
                throw ValidationException::withMessages([
                    'amount' => ['Payment amount cannot exceed the remaining balance due.'],
                ]);
            }

            $paymentDate = ! empty($data['payment_date'])
                ? Carbon::parse((string) $data['payment_date'])
                : now();

            $newAmountPaid = round((float) $lockedInvoice->amount_paid + $amount, 2);
            $newBalanceDue = round(max(0.0, $balanceDue - $amount), 2);
            $isFullyPaid = $newBalanceDue <= 0.0;

            $lockedInvoice->amount_paid = number_format($newAmountPaid, 2, '.', '');
            $lockedInvoice->balance_due = number_format($newBalanceDue, 2, '.', '');
            $lockedInvoice->status = $isFullyPaid
                ? BillingStatuses::INVOICE_PAID
                : BillingStatuses::INVOICE_PARTIALLY_PAID;

            if ($isFullyPaid) {
                $lockedInvoice->paid_at = $paymentDate;
            }

            $lockedInvoice->save();

            /** @var PlatformPayment $payment */
            $payment = PlatformPayment::query()->create([
                'tenant_id' => $lockedInvoice->tenant_id,
                'subscription_id' => $lockedInvoice->subscription_id,
                'subscription_invoice_id' => $lockedInvoice->id,
                'reference' => 'OFF-' . now()->format('Ymd') . '-' . strtoupper(Str::random(6)),
                'amount' => number_format($amount, 2, '.', ''),
                'refunded_amount' => '0.00',
                'currency' => $lockedInvoice->currency ?: 'NPR',
                'method' => (string) ($data['method'] ?? 'bank_transfer'),
                'status' => BillingStatuses::PAYMENT_PAID,
                'gateway' => (string) ($data['gateway'] ?? 'offline'),
                'gateway_reference' => $data['gateway_reference'] ?? null,
                'paid_at' => $paymentDate,
                'payment_date' => $paymentDate,
                'verified_by' => $actor->id,
                'recorded_by' => $actor->id,
                'notes' => $data['notes'] ?? null,
                'proof_path' => $data['proof_path'] ?? null,
                'meta' => is_array($data['meta'] ?? null) ? $data['meta'] : null,
            ]);

            $hasPlanLineItem = $lockedInvoice->subscription_plan_id !== null
                || $lockedInvoice->items()->where('item_type', 'plan')->exists();

            if ($lockedInvoice->status === BillingStatuses::INVOICE_PAID
                && ($lockedInvoice->subscription_id !== null || $hasPlanLineItem)) {
                app(SubscriptionLifecycleService::class)
                    ->activateFromPaidInvoice($lockedInvoice, $payment, $actor);
            }

            if ($lockedInvoice->status === BillingStatuses::INVOICE_PAID) {
                app(BillingNotificationService::class)->notifyPaymentSuccessful($lockedInvoice, $payment);
            }

            AuditLogger::log(
                'platform_payment.offline_recorded',
                "Recorded offline payment {$payment->reference} for invoice {$lockedInvoice->number}",
                $payment,
                [
                    'tenant_id' => $lockedInvoice->tenant_id,
                    'subscription_invoice_id' => $lockedInvoice->id,
                    'invoice_number' => $lockedInvoice->number,
                    'invoice_status' => $lockedInvoice->status,
                    'amount' => $payment->amount,
                    'currency' => $payment->currency,
                    'method' => $payment->method,
                    'reference' => $payment->reference,
                    'recorded_by' => $actor->id,
                ],
            );

            return $payment;
        });
    }

    /**
     * Refund a paid (or partially refunded) platform payment and update its linked invoice.
     */
    public function refundPayment(PlatformPayment $payment, float $amount, string $reason, User $actor): PlatformPayment
    {
        return DB::transaction(function () use ($payment, $amount, $reason, $actor): PlatformPayment {
            /** @var PlatformPayment $lockedPayment */
            $lockedPayment = PlatformPayment::query()
                ->whereKey($payment->id)
                ->lockForUpdate()
                ->firstOrFail();

            if (! in_array($lockedPayment->status, [
                BillingStatuses::PAYMENT_PAID,
                BillingStatuses::PAYMENT_PARTIALLY_REFUNDED,
            ], true)) {
                throw ValidationException::withMessages([
                    'payment' => ["Only paid payments can be refunded (current status: '{$lockedPayment->status}')."],
                ]);
            }

            $refundAmount = round($amount, 2);
            $remainingRefundable = round((float) $lockedPayment->amount - (float) $lockedPayment->refunded_amount, 2);

            if ($refundAmount <= 0.0) {
                throw ValidationException::withMessages([
                    'amount' => ['Refund amount must be greater than zero.'],
                ]);
            }

            if ($refundAmount > $remainingRefundable) {
                throw ValidationException::withMessages([
                    'amount' => ['Refund amount cannot exceed the remaining refundable payment amount.'],
                ]);
            }

            $newRefundedAmount = round((float) $lockedPayment->refunded_amount + $refundAmount, 2);
            $isFullRefund = $newRefundedAmount >= round((float) $lockedPayment->amount, 2);

            $meta = is_array($lockedPayment->meta) ? $lockedPayment->meta : [];
            $refunds = is_array($meta['refunds'] ?? null) ? $meta['refunds'] : [];
            $refunds[] = [
                'amount' => number_format($refundAmount, 2, '.', ''),
                'reason' => $reason,
                'actor_id' => $actor->id,
                'refunded_at' => now()->toIso8601String(),
            ];
            $meta['refunds'] = $refunds;

            $lockedPayment->refunded_amount = number_format($newRefundedAmount, 2, '.', '');
            $lockedPayment->status = $isFullRefund
                ? BillingStatuses::PAYMENT_REFUNDED
                : BillingStatuses::PAYMENT_PARTIALLY_REFUNDED;
            $lockedPayment->meta = $meta;
            $lockedPayment->save();

            if ($lockedPayment->subscription_invoice_id !== null) {
                /** @var SubscriptionInvoice|null $lockedInvoice */
                $lockedInvoice = SubscriptionInvoice::query()
                    ->whereKey($lockedPayment->subscription_invoice_id)
                    ->lockForUpdate()
                    ->first();

                if ($lockedInvoice !== null) {
                    $newInvoicePaid = round(max(0.0, (float) $lockedInvoice->amount_paid - $refundAmount), 2);
                    $newBalanceDue = round(min((float) $lockedInvoice->total, (float) $lockedInvoice->balance_due + $refundAmount), 2);

                    $lockedInvoice->amount_paid = number_format($newInvoicePaid, 2, '.', '');
                    $lockedInvoice->balance_due = number_format($newBalanceDue, 2, '.', '');

                    if ($isFullRefund && $newInvoicePaid <= 0.0) {
                        $lockedInvoice->status = BillingStatuses::INVOICE_REFUNDED;
                    } elseif ($lockedInvoice->status === BillingStatuses::INVOICE_PAID) {
                        $lockedInvoice->status = BillingStatuses::INVOICE_PARTIALLY_PAID;
                    }

                    $refundNote = sprintf(
                        '[Refund %s] Amount: %s %s — %s',
                        now()->toDateTimeString(),
                        number_format($refundAmount, 2, '.', ''),
                        $lockedPayment->currency,
                        $reason,
                    );
                    $lockedInvoice->notes = trim(($lockedInvoice->notes ? $lockedInvoice->notes . "\n" : '') . $refundNote);
                    $lockedInvoice->save();
                }
            }

            AuditLogger::log(
                'platform_payment.refunded',
                "Refunded {$refundAmount} {$lockedPayment->currency} on payment {$lockedPayment->reference}",
                $lockedPayment,
                [
                    'tenant_id' => $lockedPayment->tenant_id,
                    'subscription_invoice_id' => $lockedPayment->subscription_invoice_id,
                    'refund_amount' => number_format($refundAmount, 2, '.', ''),
                    'total_refunded' => $lockedPayment->refunded_amount,
                    'payment_status' => $lockedPayment->status,
                    'reason' => $reason,
                    'actor_id' => $actor->id,
                ],
            );

            return $lockedPayment;
        });
    }
}
