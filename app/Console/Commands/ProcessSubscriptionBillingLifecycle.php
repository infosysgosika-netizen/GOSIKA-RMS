<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Models\EsewaPaymentTransaction;
use App\Models\Subscription;
use App\Models\SubscriptionInvoice;
use App\Services\Billing\BillingNotificationService;
use App\Services\Billing\BillingStatuses;
use App\Services\Billing\SubscriptionLifecycleService;
use Illuminate\Console\Command;

class ProcessSubscriptionBillingLifecycle extends Command
{
    protected $signature = 'subscriptions:process-lifecycle';

    protected $description = 'Process subscription renewals, overdue invoices, scheduled downgrades, expiries, and stale payment timeouts';

    public function handle(
        SubscriptionLifecycleService $lifecycle,
        BillingNotificationService $notifications,
    ): int {
        // 1. Mark overdue invoices
        $overdueCount = SubscriptionInvoice::query()
            ->whereIn('status', [BillingStatuses::INVOICE_OPEN, BillingStatuses::INVOICE_UNPAID, BillingStatuses::INVOICE_PARTIALLY_PAID])
            ->whereNotNull('due_at')
            ->where('due_at', '<', now())
            ->where('balance_due', '>', 0)
            ->update(['status' => BillingStatuses::INVOICE_OVERDUE]);

        // 2. Generate renewal invoices for active auto-renew subscriptions within 7 days of expiry
        $renewalInvoicesCreated = 0;
        Subscription::query()
            ->with(['tenant', 'plan'])
            ->where('status', BillingStatuses::SUBSCRIPTION_ACTIVE)
            ->where('auto_renew', true)
            ->whereBetween('ends_at', [now(), now()->addDays(7)])
            ->chunkById(100, function ($subscriptions) use ($lifecycle, $notifications, &$renewalInvoicesCreated): void {
                foreach ($subscriptions as $subscription) {
                    $invoice = $lifecycle->createRenewalInvoice($subscription);
                    if ($invoice && $invoice->wasRecentlyCreated) {
                        $renewalInvoicesCreated++;
                        $notifications->notifyInvoiceIssued($invoice);
                    }
                }
            });

        // 3. Process scheduled downgrades, expiries, and grace period transitions
        $lifecycleStats = $lifecycle->processExpiriesAndGracePeriods();

        // 4. Mark stale pending eSewa transactions (> 2 hours old) as expired
        $expiredTxCount = EsewaPaymentTransaction::query()
            ->where('payment_owner_type', 'platform')
            ->where('status', 'pending')
            ->where('created_at', '<', now()->subHours(2))
            ->update(['status' => 'expired']);

        $this->info(
            "Lifecycle processed: overdue_invoices={$overdueCount}, renewal_invoices={$renewalInvoicesCreated}, " .
            "downgrades_applied={$lifecycleStats['downgrades_applied']}, past_due={$lifecycleStats['moved_to_past_due']}, " .
            "expired={$lifecycleStats['moved_to_expired']}, stale_esewa_expired={$expiredTxCount}"
        );

        return self::SUCCESS;
    }
}
