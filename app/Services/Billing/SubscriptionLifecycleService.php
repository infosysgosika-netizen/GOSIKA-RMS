<?php

declare(strict_types=1);

namespace App\Services\Billing;

use App\Models\PlatformPayment;
use App\Models\PlatformSetting;
use App\Models\Subscription;
use App\Models\SubscriptionChangeRequest;
use App\Models\SubscriptionHistory;
use App\Models\SubscriptionInvoice;
use App\Models\SubscriptionPlan;
use App\Models\Tenant;
use App\Models\User;
use App\Support\AuditLogger;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class SubscriptionLifecycleService
{
    public function __construct(
        private readonly ProrationCalculatorService $prorationCalculator,
        private readonly InvoiceService $invoiceService,
    ) {
    }

    public function previewPlanChange(Tenant $tenant, SubscriptionPlan $targetPlan, string $billingCycle): array
    {
        $currentSub = $this->resolveCurrentSubscription($tenant);

        return $this->prorationCalculator->preview($tenant, $targetPlan, $billingCycle, $currentSub);
    }

    public function requestPlanChange(
        Tenant $tenant,
        SubscriptionPlan $targetPlan,
        string $billingCycle,
        ?User $actor = null,
        bool $immediateDowngrade = false,
    ): array {
        return DB::transaction(function () use (
            $tenant,
            $targetPlan,
            $billingCycle,
            $actor,
            $immediateDowngrade,
        ): array {
            $currentSub = $this->resolveCurrentSubscription($tenant, true);
            $preview = $this->prorationCalculator->preview($tenant, $targetPlan, $billingCycle, $currentSub);

            if ($preview['change_type'] === 'same') {
                throw ValidationException::withMessages([
                    'plan_id' => ['You are already subscribed to this plan and billing cycle.'],
                ]);
            }

            if ($preview['change_type'] === 'downgrade' && $currentSub) {
                if (! $immediateDowngrade) {
                    SubscriptionChangeRequest::query()
                        ->where('subscription_id', $currentSub->id)
                        ->where('status', 'scheduled')
                        ->update([
                            'status' => 'cancelled',
                            'cancelled_at' => now(),
                            'reason' => 'Superseded by a newer scheduled plan change',
                        ]);

                    $changeRequest = SubscriptionChangeRequest::query()->create([
                        'tenant_id' => $tenant->id,
                        'subscription_id' => $currentSub->id,
                        'from_plan_id' => $currentSub->subscription_plan_id,
                        'to_plan_id' => $targetPlan->id,
                        'from_billing_cycle' => $currentSub->billing_cycle,
                        'to_billing_cycle' => $billingCycle,
                        'change_type' => 'downgrade',
                        'status' => 'scheduled',
                        'effective_at' => $preview['effective_at'],
                        'proration_credit' => 0.0,
                        'payable_amount' => 0.0,
                        'requested_by' => $actor?->id,
                        'meta' => ['limit_warnings' => $preview['limit_warnings']],
                    ]);

                    $currentSub->update([
                        'pending_plan_id' => $targetPlan->id,
                        'pending_billing_cycle' => $billingCycle,
                        'pending_effective_at' => $preview['effective_at'],
                    ]);

                    AuditLogger::log(
                        'subscription.downgrade_scheduled',
                        "Scheduled downgrade to {$targetPlan->name} ({$billingCycle}) for {$tenant->name}",
                        $currentSub,
                        [
                            'tenant_id' => $tenant->id,
                            'from_plan_id' => $currentSub->subscription_plan_id,
                            'to_plan_id' => $targetPlan->id,
                            'effective_at' => $preview['effective_at']->toIso8601String(),
                        ],
                    );

                    return [
                        'status' => 'scheduled',
                        'idempotent' => false,
                        'change_request' => $changeRequest,
                        'subscription' => $currentSub->fresh(['plan', 'pendingPlan']),
                        'preview' => $preview,
                    ];
                }

                $fromPlanId = $currentSub->subscription_plan_id;
                $previousAmount = (float) $currentSub->amount;
                $newAmount = $this->prorationCalculator->resolvePlanPrice($targetPlan, $billingCycle);

                $currentSub->update([
                    'subscription_plan_id' => $targetPlan->id,
                    'billing_cycle' => $billingCycle,
                    'amount' => $newAmount,
                    'pending_plan_id' => null,
                    'pending_billing_cycle' => null,
                    'pending_effective_at' => null,
                ]);

                SubscriptionHistory::query()->create([
                    'tenant_id' => $tenant->id,
                    'subscription_id' => $currentSub->id,
                    'from_plan_id' => $fromPlanId,
                    'to_plan_id' => $targetPlan->id,
                    'change_type' => 'downgrade',
                    'billing_cycle' => $billingCycle,
                    'previous_amount' => $previousAmount,
                    'new_amount' => $newAmount,
                    'currency' => $currentSub->currency ?: ($tenant->currency ?: 'NPR'),
                    'effective_at' => now(),
                    'period_start' => $currentSub->starts_at,
                    'period_end' => $currentSub->ends_at,
                    'actor_id' => $actor?->id,
                    'reason' => 'Immediate downgrade applied',
                ]);

                AuditLogger::log(
                    'subscription.downgraded_immediately',
                    "Applied immediate downgrade to {$targetPlan->name} ({$billingCycle}) for {$tenant->name}",
                    $currentSub,
                    [
                        'tenant_id' => $tenant->id,
                        'from_plan_id' => $fromPlanId,
                        'to_plan_id' => $targetPlan->id,
                        'actor_id' => $actor?->id,
                    ],
                );

                return [
                    'status' => 'applied',
                    'idempotent' => false,
                    'subscription' => $currentSub->fresh(['plan']),
                    'preview' => $preview,
                ];
            }

            $invoiceType = match ($preview['change_type']) {
                'upgrade' => 'upgrade',
                'renewal' => 'renewal',
                default => 'subscription',
            };

            $cycleWindowStart = $currentSub?->starts_at ?? now()->subDays(30);
            $existingInvoice = SubscriptionInvoice::query()
                ->with('items')
                ->where('tenant_id', $tenant->id)
                ->where('subscription_plan_id', $targetPlan->id)
                ->where('billing_cycle', $billingCycle)
                ->where('type', $invoiceType)
                ->whereIn('status', [
                    BillingStatuses::INVOICE_UNPAID,
                    BillingStatuses::INVOICE_OPEN,
                    BillingStatuses::INVOICE_PENDING,
                ])
                ->where('created_at', '>=', $cycleWindowStart)
                ->latest('id')
                ->first();

            if ($existingInvoice) {
                $existingRequest = SubscriptionChangeRequest::query()
                    ->where('subscription_invoice_id', $existingInvoice->id)
                    ->latest('id')
                    ->first();

                return [
                    'status' => 'pending_payment',
                    'idempotent' => true,
                    'invoice' => $existingInvoice,
                    'change_request' => $existingRequest,
                    'preview' => $preview,
                ];
            }

            $invoice = $this->invoiceService->createSubscriptionInvoice(
                $tenant,
                $currentSub,
                $targetPlan,
                $billingCycle,
                $preview,
                $invoiceType,
                $actor,
            );

            if ((float) $preview['total_payable'] <= 0.0) {
                $invoice->update([
                    'status' => BillingStatuses::INVOICE_PAID,
                    'paid_at' => now(),
                    'amount_paid' => 0.0,
                    'balance_due' => 0.0,
                ]);

                if ((float) $preview['unused_credit'] >= (float) $preview['list_price'] && (float) $preview['unused_credit'] > 0) {
                    AuditLogger::log(
                        'subscription.zero_payable_credit_applied',
                        "Proration credit fully covered {$invoice->number} for {$tenant->name}",
                        $invoice,
                        [
                            'tenant_id' => $tenant->id,
                            'unused_credit' => $preview['unused_credit'],
                            'list_price' => $preview['list_price'],
                            'actor_id' => $actor?->id,
                        ],
                    );
                }

                $subscription = $this->activateFromPaidInvoice($invoice, null, $actor);

                return [
                    'status' => 'applied',
                    'idempotent' => false,
                    'invoice' => $invoice->fresh('items'),
                    'subscription' => $subscription,
                    'preview' => $preview,
                ];
            }

            $changeRequest = null;
            if ($currentSub) {
                $changeRequest = SubscriptionChangeRequest::query()->create([
                    'tenant_id' => $tenant->id,
                    'subscription_id' => $currentSub->id,
                    'from_plan_id' => $currentSub->subscription_plan_id,
                    'to_plan_id' => $targetPlan->id,
                    'from_billing_cycle' => $currentSub->billing_cycle,
                    'to_billing_cycle' => $billingCycle,
                    'change_type' => $preview['change_type'],
                    'status' => 'pending_payment',
                    'effective_at' => $preview['effective_at'],
                    'proration_credit' => $preview['unused_credit'],
                    'payable_amount' => $preview['total_payable'],
                    'subscription_invoice_id' => $invoice->id,
                    'requested_by' => $actor?->id,
                    'meta' => ['limit_warnings' => $preview['limit_warnings']],
                ]);
            }

            return [
                'status' => 'pending_payment',
                'idempotent' => false,
                'invoice' => $invoice,
                'change_request' => $changeRequest,
                'preview' => $preview,
            ];
        });
    }

    public function activateFromPaidInvoice(
        SubscriptionInvoice $invoice,
        ?PlatformPayment $payment = null,
        ?User $actor = null,
    ): Subscription {
        return DB::transaction(function () use ($invoice, $payment, $actor): Subscription {
            $lockedInvoice = SubscriptionInvoice::query()
                ->whereKey($invoice->id)
                ->lockForUpdate()
                ->firstOrFail();

            $tenant = Tenant::query()->findOrFail($lockedInvoice->tenant_id);
            $planId = $lockedInvoice->subscription_plan_id;

            $subscription = null;
            if ($lockedInvoice->subscription_id) {
                $subscription = Subscription::query()
                    ->whereKey($lockedInvoice->subscription_id)
                    ->lockForUpdate()
                    ->first();
            }

            if (! $subscription) {
                $subscription = Subscription::query()
                    ->where('tenant_id', $tenant->id)
                    ->latest('id')
                    ->lockForUpdate()
                    ->first();
            }

            if (! $planId && $subscription) {
                $planId = $subscription->subscription_plan_id;
            }

            $plan = SubscriptionPlan::query()->findOrFail($planId);
            $billingCycle = in_array($lockedInvoice->billing_cycle, ['monthly', 'annual'], true)
                ? $lockedInvoice->billing_cycle
                : ($subscription?->billing_cycle ?? 'monthly');

            $now = now();
            $fromPlanId = $subscription?->subscription_plan_id;
            $previousAmount = $subscription ? (float) $subscription->amount : null;

            $isSameCycleActiveUpgrade = $subscription
                && $subscription->status === BillingStatuses::SUBSCRIPTION_ACTIVE
                && $subscription->billing_cycle === $billingCycle
                && $subscription->ends_at
                && $subscription->ends_at->gt($now)
                && $lockedInvoice->type !== 'renewal';

            if ($isSameCycleActiveUpgrade) {
                $startsAt = $subscription->starts_at ?? $now;
                $endsAt = $subscription->ends_at->copy();
            } elseif (
                $lockedInvoice->type === 'renewal'
                && $subscription
                && $subscription->ends_at
                && $subscription->ends_at->gt($now)
            ) {
                $startsAt = $subscription->starts_at ?? $now;
                $endsAt = $billingCycle === 'annual'
                    ? $subscription->ends_at->copy()->addYear()
                    : $subscription->ends_at->copy()->addMonth();
            } else {
                $startsAt = $now->copy();
                $endsAt = $billingCycle === 'annual'
                    ? $startsAt->copy()->addYear()
                    : $startsAt->copy()->addMonth();
            }

            $recurringAmount = $this->prorationCalculator->resolvePlanPrice($plan, $billingCycle);

            $attributes = [
                'tenant_id' => $tenant->id,
                'subscription_plan_id' => $plan->id,
                'status' => BillingStatuses::SUBSCRIPTION_ACTIVE,
                'billing_cycle' => $billingCycle,
                'starts_at' => $startsAt,
                'ends_at' => $endsAt,
                'grace_ends_at' => null,
                'past_due_at' => null,
                'expired_at' => null,
                'suspended_at' => null,
                'pending_plan_id' => null,
                'pending_billing_cycle' => null,
                'pending_effective_at' => null,
                'amount' => $recurringAmount,
                'currency' => $lockedInvoice->currency ?: ($tenant->currency ?: 'NPR'),
                'auto_renew' => $subscription?->auto_renew ?? true,
            ];

            if ($lockedInvoice->type === 'renewal') {
                $attributes['last_renewed_at'] = $now;
            }

            if ($subscription) {
                $subscription->update($attributes);
            } else {
                $subscription = Subscription::query()->create($attributes);
            }

            if (! $lockedInvoice->subscription_id) {
                $lockedInvoice->update(['subscription_id' => $subscription->id]);
            }

            SubscriptionChangeRequest::query()
                ->where('subscription_invoice_id', $lockedInvoice->id)
                ->whereIn('status', ['pending_payment', 'scheduled'])
                ->update([
                    'status' => 'applied',
                    'applied_at' => $now,
                ]);

            $historyType = match ($lockedInvoice->type) {
                'renewal' => 'renewal',
                'upgrade' => 'upgrade',
                default => $fromPlanId ? 'activation' : 'initial',
            };

            SubscriptionHistory::query()->create([
                'tenant_id' => $tenant->id,
                'subscription_id' => $subscription->id,
                'from_plan_id' => $fromPlanId,
                'to_plan_id' => $plan->id,
                'change_type' => $historyType,
                'billing_cycle' => $billingCycle,
                'previous_amount' => $previousAmount,
                'new_amount' => $recurringAmount,
                'currency' => $subscription->currency,
                'effective_at' => $now,
                'period_start' => $startsAt,
                'period_end' => $endsAt,
                'subscription_invoice_id' => $lockedInvoice->id,
                'platform_payment_id' => $payment?->id,
                'actor_id' => $actor?->id,
                'reason' => "Activated from paid invoice {$lockedInvoice->number}",
            ]);

            AuditLogger::log(
                'subscription.activated',
                "Activated {$plan->name} ({$billingCycle}) for {$tenant->name} from invoice {$lockedInvoice->number}",
                $subscription,
                [
                    'tenant_id' => $tenant->id,
                    'invoice_id' => $lockedInvoice->id,
                    'payment_id' => $payment?->id,
                    'plan_id' => $plan->id,
                    'recurring_amount' => $recurringAmount,
                ],
            );

            return $subscription->fresh(['plan']);
        });
    }

    public function createRenewalInvoice(Subscription $subscription): ?SubscriptionInvoice
    {
        $subscription->loadMissing(['tenant', 'plan']);

        if (! $subscription->ends_at || ! $subscription->plan || ! $subscription->tenant) {
            return null;
        }

        $uniqueKey = "renewal:{$subscription->id}:{$subscription->ends_at->format('Ymd')}";

        $existing = SubscriptionInvoice::query()
            ->with('items')
            ->where('unique_renewal_key', $uniqueKey)
            ->first();

        if ($existing) {
            return $existing;
        }

        $pricing = $this->prorationCalculator->calculateRenewalPricing($subscription, $subscription->plan);

        try {
            return $this->invoiceService->createSubscriptionInvoice(
                $subscription->tenant,
                $subscription,
                $subscription->plan,
                $subscription->billing_cycle === 'annual' ? 'annual' : 'monthly',
                $pricing,
                'renewal',
                null,
                $uniqueKey,
            );
        } catch (QueryException $exception) {
            $concurrent = SubscriptionInvoice::query()
                ->with('items')
                ->where('unique_renewal_key', $uniqueKey)
                ->first();

            if ($concurrent) {
                return $concurrent;
            }

            throw $exception;
        }
    }

    /**
     * @return array{downgrades_applied: int, moved_to_past_due: int, moved_to_expired: int, renewal_invoices_created: int}
     */
    public function processExpiriesAndGracePeriods(): array
    {
        $now = now();
        $graceDays = $this->resolveGracePeriodDays();

        $summary = [
            'downgrades_applied' => 0,
            'moved_to_past_due' => 0,
            'moved_to_expired' => 0,
            'renewal_invoices_created' => 0,
        ];

        // 1. Apply due scheduled downgrades
        $dueDowngrades = Subscription::query()
            ->whereNotNull('pending_plan_id')
            ->whereNotNull('pending_effective_at')
            ->where('pending_effective_at', '<=', $now)
            ->get();

        foreach ($dueDowngrades as $sub) {
            DB::transaction(function () use ($sub, $now, &$summary): void {
                $locked = Subscription::query()->whereKey($sub->id)->lockForUpdate()->first();
                if (! $locked || ! $locked->pending_plan_id) {
                    return;
                }

                $newPlan = SubscriptionPlan::query()->find($locked->pending_plan_id);
                if (! $newPlan) {
                    return;
                }

                $fromPlanId = $locked->subscription_plan_id;
                $previousAmount = (float) $locked->amount;
                $newCycle = $locked->pending_billing_cycle ?: $locked->billing_cycle;
                $newAmount = $this->prorationCalculator->resolvePlanPrice($newPlan, $newCycle);

                $startsAt = $now->copy();
                $endsAt = $newCycle === 'annual' ? $startsAt->copy()->addYear() : $startsAt->copy()->addMonth();

                $locked->update([
                    'subscription_plan_id' => $newPlan->id,
                    'billing_cycle' => $newCycle,
                    'amount' => $newAmount,
                    'starts_at' => $startsAt,
                    'ends_at' => $endsAt,
                    'pending_plan_id' => null,
                    'pending_billing_cycle' => null,
                    'pending_effective_at' => null,
                ]);

                SubscriptionChangeRequest::query()
                    ->where('subscription_id', $locked->id)
                    ->where('status', 'scheduled')
                    ->update([
                        'status' => 'applied',
                        'applied_at' => $now,
                    ]);

                SubscriptionHistory::query()->create([
                    'tenant_id' => $locked->tenant_id,
                    'subscription_id' => $locked->id,
                    'from_plan_id' => $fromPlanId,
                    'to_plan_id' => $newPlan->id,
                    'change_type' => 'downgrade',
                    'billing_cycle' => $newCycle,
                    'previous_amount' => $previousAmount,
                    'new_amount' => $newAmount,
                    'currency' => $locked->currency ?: 'NPR',
                    'effective_at' => $now,
                    'period_start' => $startsAt,
                    'period_end' => $endsAt,
                    'reason' => 'Scheduled downgrade applied at period end',
                ]);

                $summary['downgrades_applied']++;
            });
        }

        // 2. Move active / trialing subscriptions past ends_at to past_due or expired
        $endedSubs = Subscription::query()
            ->whereIn('status', [BillingStatuses::SUBSCRIPTION_ACTIVE, BillingStatuses::SUBSCRIPTION_TRIALING])
            ->whereNotNull('ends_at')
            ->where('ends_at', '<=', $now)
            ->get();

        foreach ($endedSubs as $sub) {
            $renewalCreated = false;

            DB::transaction(function () use ($sub, $now, $graceDays, &$summary, &$renewalCreated): void {
                $locked = Subscription::query()->whereKey($sub->id)->lockForUpdate()->first();
                if (! $locked || ! in_array($locked->status, [
                    BillingStatuses::SUBSCRIPTION_ACTIVE,
                    BillingStatuses::SUBSCRIPTION_TRIALING,
                ], true)) {
                    return;
                }

                if ($locked->auto_renew) {
                    $existingKey = "renewal:{$locked->id}:{$locked->ends_at->format('Ymd')}";
                    $hadInvoice = SubscriptionInvoice::query()->where('unique_renewal_key', $existingKey)->exists();
                    $invoice = $this->createRenewalInvoice($locked);
                    if ($invoice && ! $hadInvoice) {
                        $renewalCreated = true;
                    }
                }

                if ($graceDays > 0) {
                    $graceEndsAt = $locked->ends_at->copy()->addDays($graceDays);
                    if ($graceEndsAt->gt($now)) {
                        $locked->update([
                            'status' => BillingStatuses::SUBSCRIPTION_PAST_DUE,
                            'past_due_at' => $now,
                            'grace_ends_at' => $graceEndsAt,
                        ]);
                        $summary['moved_to_past_due']++;
                        return;
                    }
                }

                $locked->update([
                    'status' => BillingStatuses::SUBSCRIPTION_EXPIRED,
                    'expired_at' => $now,
                ]);
                $summary['moved_to_expired']++;
            });

            if ($renewalCreated) {
                $summary['renewal_invoices_created']++;
            }
        }

        // 3. Move past_due / grace_period subscriptions past grace_ends_at to expired
        $graceExpiredSubs = Subscription::query()
            ->whereIn('status', [BillingStatuses::SUBSCRIPTION_PAST_DUE, BillingStatuses::SUBSCRIPTION_GRACE_PERIOD])
            ->where(function ($query) use ($now): void {
                $query->whereNull('grace_ends_at')->orWhere('grace_ends_at', '<=', $now);
            })
            ->get();

        foreach ($graceExpiredSubs as $sub) {
            DB::transaction(function () use ($sub, $now, &$summary): void {
                $locked = Subscription::query()->whereKey($sub->id)->lockForUpdate()->first();
                if (! $locked || ! in_array($locked->status, [
                    BillingStatuses::SUBSCRIPTION_PAST_DUE,
                    BillingStatuses::SUBSCRIPTION_GRACE_PERIOD,
                ], true)) {
                    return;
                }

                $locked->update([
                    'status' => BillingStatuses::SUBSCRIPTION_EXPIRED,
                    'expired_at' => $now,
                ]);
                $summary['moved_to_expired']++;
            });
        }

        return $summary;
    }

    private function resolveCurrentSubscription(Tenant $tenant, bool $lock = false): ?Subscription
    {
        $query = $tenant->subscriptions()
            ->with('plan')
            ->whereIn('status', [
                BillingStatuses::SUBSCRIPTION_ACTIVE,
                BillingStatuses::SUBSCRIPTION_TRIALING,
                BillingStatuses::SUBSCRIPTION_PAST_DUE,
                BillingStatuses::SUBSCRIPTION_GRACE_PERIOD,
            ])
            ->latest('starts_at');

        if ($lock) {
            $query->lockForUpdate();
        }

        $current = $query->first();

        if ($current) {
            return $current;
        }

        $fallback = $tenant->subscriptions()->with('plan')->latest('id');
        if ($lock) {
            $fallback->lockForUpdate();
        }

        return $fallback->first();
    }

    private function resolveGracePeriodDays(): int
    {
        $defaults = PlatformSetting::query()->where('key', 'section_subscription_defaults')->first()?->value;
        if (is_array($defaults) && isset($defaults['grace_period_days'])) {
            return max(0, (int) $defaults['grace_period_days']);
        }

        $legacy = PlatformSetting::query()->where('key', 'grace_period_days')->first()?->value;

        return $legacy !== null ? max(0, (int) $legacy) : 7;
    }
}
