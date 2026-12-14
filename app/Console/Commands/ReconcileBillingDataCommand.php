<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Models\EsewaPaymentTransaction;
use App\Models\PlatformPayment;
use App\Models\SubscriptionInvoice;
use App\Services\Billing\BillingStatuses;
use App\Support\AuditLogger;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

class ReconcileBillingDataCommand extends Command
{
    protected $signature = 'billing:reconcile {--apply : Apply auditable cancellations to proven duplicate invoices}';

    protected $description = 'Inspect and optionally reconcile duplicate/anomalous subscription invoices and pending payments without deleting records';

    public function handle(): int
    {
        $apply = (bool) $this->option('apply');
        $invoices = SubscriptionInvoice::query()
            ->with(['tenant:id,name', 'subscription', 'payments'])
            ->orderBy('tenant_id')
            ->orderBy('issued_at')
            ->get();

        $this->info('=== GOSIKA RMS Billing Reconciliation Report ===');
        $duplicates = [];
        $seenOpenPlanKeys = [];
        $seenRenewalMonths = [];

        foreach ($invoices as $inv) {
            $isOpen = in_array($inv->status, [BillingStatuses::INVOICE_OPEN, BillingStatuses::INVOICE_UNPAID], true);
            $desc = (string) data_get($inv->line_items, '0.description', '');
            $planId = data_get($inv->line_items, '0.plan_id') ?? $inv->subscription?->subscription_plan_id;
            $cycle = data_get($inv->line_items, '0.billing_cycle') ?? $inv->subscription?->billing_cycle;
            $monthKey = $inv->issued_at?->format('Y-m') ?? 'unknown';

            $reason = null;
            if ($isOpen && str_contains(strtolower($desc), 'renewal')) {
                $rKey = "{$inv->tenant_id}:{$inv->subscription_id}:{$monthKey}";
                if (isset($seenRenewalMonths[$rKey])) {
                    $reason = "Duplicate renewal invoice in {$monthKey} (original: {$seenRenewalMonths[$rKey]})";
                } else {
                    $seenRenewalMonths[$rKey] = $inv->number;
                }
            } elseif ($isOpen && $inv->subscription && $planId && $cycle) {
                $pKey = "{$inv->tenant_id}:{$planId}:{$cycle}:{$monthKey}";
                if ((int) $planId === (int) $inv->subscription->subscription_plan_id
                    && $cycle === $inv->subscription->billing_cycle
                    && isset($seenOpenPlanKeys[$pKey])) {
                    $reason = "Duplicate same-plan open invoice in {$monthKey} (original: {$seenOpenPlanKeys[$pKey]})";
                } else {
                    $seenOpenPlanKeys[$pKey] = $inv->number;
                }
            }

            if ($reason !== null) {
                $duplicates[] = [$inv, $reason];
            }

            $this->line(sprintf(
                '[%s] #%d %s | Tenant: %s | Amount: %s %s | Status: %s | Payments: %d%s',
                $inv->issued_at?->toDateTimeString() ?? 'N/A',
                $inv->id,
                $inv->number,
                $inv->tenant?->name ?? $inv->tenant_id,
                $inv->currency,
                number_format((float) $inv->total, 2),
                $inv->status,
                $inv->payments->count(),
                $reason ? " | DUPLICATE: {$reason}" : '',
            ));
        }

        if ($duplicates === []) {
            $this->info('No duplicate open invoices detected.');
            return self::SUCCESS;
        }

        $this->warn(count($duplicates) . ' duplicate open invoice(s) identified.');

        if (! $apply) {
            $this->info('Dry-run mode. Re-run with --apply to cancel duplicate open invoices with full audit trail.');
            return self::SUCCESS;
        }

        DB::transaction(function () use ($duplicates): void {
            foreach ($duplicates as [$inv, $reason]) {
                /** @var SubscriptionInvoice $locked */
                $locked = SubscriptionInvoice::query()->lockForUpdate()->findOrFail($inv->id);
                if ($locked->status === BillingStatuses::INVOICE_PAID) {
                    continue;
                }

                $locked->update([
                    'status' => BillingStatuses::INVOICE_CANCELLED,
                    'balance_due' => 0,
                    'cancelled_at' => now(),
                    'cancel_reason' => "Reconciled: {$reason}",
                ]);

                PlatformPayment::query()
                    ->where('subscription_invoice_id', $locked->id)
                    ->where('status', BillingStatuses::PAYMENT_PENDING)
                    ->update([
                        'status' => BillingStatuses::PAYMENT_CANCELLED,
                        'failure_reason' => "Cancelled during reconciliation: {$reason}",
                    ]);

                EsewaPaymentTransaction::query()
                    ->where('payable_type', SubscriptionInvoice::class)
                    ->where('payable_id', $locked->id)
                    ->where('status', 'pending')
                    ->update(['status' => 'canceled']);

                AuditLogger::log(
                    'invoice.reconciled_cancelled',
                    "Reconciled and cancelled duplicate invoice {$locked->number}: {$reason}",
                    $locked,
                    ['reason' => $reason],
                );
            }
        });

        $this->info('Reconciliation applied cleanly. All records preserved and audited.');

        return self::SUCCESS;
    }
}
