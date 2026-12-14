<?php

declare(strict_types=1);

namespace App\Services\Billing;

use App\Models\BillingNotification;
use App\Models\PlatformPayment;
use App\Models\Subscription;
use App\Models\SubscriptionInvoice;
use App\Services\NotificationService;
use App\Services\TransactionalEmailService;
use Illuminate\Support\Str;
use Throwable;

class BillingNotificationService
{
    public function __construct(
        private readonly TransactionalEmailService $emails,
        private readonly NotificationService $notifications,
    ) {
    }

    public function notifyInvoiceIssued(SubscriptionInvoice $invoice): void
    {
        $invoice->loadMissing('tenant', 'plan');
        $tenant = $invoice->tenant;
        $recipient = $tenant?->billing_email ?: $tenant?->owner_email;
        if (! $tenant || ! is_string($recipient) || filter_var($recipient, FILTER_VALIDATE_EMAIL) === false) {
            return;
        }

        $eventKey = "invoice:{$invoice->id}:issued";
        $this->dispatchOnce(
            $eventKey,
            'invoice_issued',
            $recipient,
            [
                'owner_name' => $tenant->owner_name ?: $tenant->name,
                'restaurant_name' => $tenant->name,
                'invoice_number' => $invoice->number,
                'plan_name' => $invoice->plan?->name ?? 'Subscription',
                'amount' => ($invoice->currency ?: 'NPR') . ' ' . number_format((float) $invoice->total, 2),
                'due_at' => $invoice->due_at?->format('M j, Y') ?? 'On receipt',
            ],
            url('/app/billing/invoices/' . $invoice->id),
            $tenant->id,
            $invoice->subscription_id,
            $invoice->id,
        );
    }

    public function notifyPaymentSuccessful(
        SubscriptionInvoice $invoice,
        PlatformPayment $payment,
        bool $notifyRestaurant = true,
        bool $forceResend = false,
    ): void
    {
        $invoice->loadMissing('tenant');
        $tenant = $invoice->tenant;
        if (! $tenant) {
            return;
        }

        if ($notifyRestaurant) {
            $this->notifications->tenantAdmins(
                $tenant->id,
                'Payment received',
                'Payment of ' . ($payment->currency ?: 'NPR') . ' '
                    . number_format((float) $payment->amount, 2)
                    . " received for invoice {$invoice->number}.",
                'payment',
                [
                    'invoice_id' => $invoice->id,
                    'payment_id' => $payment->id,
                    'action_url' => url('/app/billing/invoices/' . $invoice->id),
                ],
            );
        }

        $recipient = $tenant->billing_email ?: $tenant->owner_email;
        if (! is_string($recipient) || filter_var($recipient, FILTER_VALIDATE_EMAIL) === false) {
            return;
        }

        $eventKey = $forceResend
            ? "payment:{$payment->id}:receipt:" . Str::uuid()
            : "payment:{$payment->id}:paid";
        $this->dispatchOnce(
            $eventKey,
            'payment_successful',
            $recipient,
            [
                'owner_name' => $tenant->owner_name ?: $tenant->name,
                'restaurant_name' => $tenant->name,
                'invoice_number' => $invoice->number,
                'amount' => ($payment->currency ?: 'NPR') . ' ' . number_format((float) $payment->amount, 2),
                'reference' => $payment->gateway_reference ?: $payment->reference,
            ],
            url('/app/billing/invoices/' . $invoice->id),
            $tenant->id,
            $invoice->subscription_id,
            $invoice->id,
            $forceResend,
        );
    }

    public function notifyPaymentFailed(SubscriptionInvoice $invoice, string $transactionUuid): void
    {
        $invoice->loadMissing('tenant');
        $tenant = $invoice->tenant;
        $recipient = $tenant?->billing_email ?: $tenant?->owner_email;
        if (! $tenant || ! is_string($recipient) || filter_var($recipient, FILTER_VALIDATE_EMAIL) === false) {
            return;
        }

        $eventKey = "payment:failed:{$transactionUuid}";
        $this->dispatchOnce(
            $eventKey,
            'payment_failed',
            $recipient,
            [
                'owner_name' => $tenant->owner_name ?: $tenant->name,
                'restaurant_name' => $tenant->name,
                'invoice_number' => $invoice->number,
                'amount' => ($invoice->currency ?: 'NPR') . ' ' . number_format((float) $invoice->balance_due, 2),
            ],
            url('/app/billing/invoices/' . $invoice->id),
            $tenant->id,
            $invoice->subscription_id,
            $invoice->id,
        );
    }

    public function notifyDowngradeScheduled(Subscription $subscription, string $targetPlanName, string $cycle): void
    {
        $subscription->loadMissing('tenant');
        $tenant = $subscription->tenant;
        $recipient = $tenant?->billing_email ?: $tenant?->owner_email;
        if (! $tenant || ! is_string($recipient) || filter_var($recipient, FILTER_VALIDATE_EMAIL) === false) {
            return;
        }

        $effectiveAt = $subscription->pending_effective_at?->format('M j, Y') ?? $subscription->ends_at?->format('M j, Y') ?? 'next renewal';
        $eventKey = "subscription:{$subscription->id}:downgrade:" . ($subscription->pending_effective_at?->timestamp ?? time());

        $this->dispatchOnce(
            $eventKey,
            'downgrade_scheduled',
            $recipient,
            [
                'owner_name' => $tenant->owner_name ?: $tenant->name,
                'restaurant_name' => $tenant->name,
                'plan_name' => $targetPlanName,
                'billing_cycle' => $cycle,
                'effective_at' => $effectiveAt,
            ],
            url('/app/billing'),
            $tenant->id,
            $subscription->id,
            null,
        );
    }

    private function dispatchOnce(
        string $eventKey,
        string $templateKey,
        string $recipient,
        array $variables,
        string $actionUrl,
        int $tenantId,
        ?int $subscriptionId,
        ?int $invoiceId,
        bool $forceResend = false,
    ): bool {
        try {
            if ($forceResend) {
                $this->emails->queue($templateKey, $recipient, $variables, $actionUrl);
                $queued = true;
            } else {
                $queued = $this->emails->queueOnce(
                    $eventKey,
                    $templateKey,
                    $recipient,
                    $variables,
                    $actionUrl,
                );
            }
            if ($queued) {
                BillingNotification::query()->firstOrCreate(
                    ['event_key' => $eventKey],
                    [
                        'tenant_id' => $tenantId,
                        'subscription_id' => $subscriptionId,
                        'subscription_invoice_id' => $invoiceId,
                        'type' => $templateKey,
                        'recipient' => $recipient,
                        'status' => 'queued',
                        'sent_at' => now(),
                    ],
                );
            }
            return $queued;
        } catch (Throwable $exception) {
            report($exception);
            return false;
        }
    }
}
