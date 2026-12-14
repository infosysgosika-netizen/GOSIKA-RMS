<?php

declare(strict_types=1);

namespace App\Services\Billing;

use App\Models\Branch;
use App\Models\PlatformSetting;
use App\Models\Subscription;
use App\Models\SubscriptionPlan;
use App\Models\Tenant;
use App\Models\User;
use Carbon\CarbonInterface;
use Illuminate\Validation\ValidationException;

class ProrationCalculatorService
{
    public function preview(
        Tenant $tenant,
        SubscriptionPlan $targetPlan,
        string $billingCycle,
        ?Subscription $currentSub = null,
    ): array {
        if (! in_array($billingCycle, ['monthly', 'annual'], true)) {
            throw ValidationException::withMessages([
                'billing_cycle' => ['Billing cycle must be monthly or annual.'],
            ]);
        }

        $now = now();
        $taxPercent = $this->resolveTaxPercent();

        $currentPlan = $currentSub?->plan;
        if ($currentSub && ! $currentPlan && $currentSub->subscription_plan_id) {
            $currentPlan = SubscriptionPlan::query()->find($currentSub->subscription_plan_id);
        }

        $changeType = $this->determineChangeType($currentSub, $currentPlan, $targetPlan, $billingCycle);

        $cycleDays = $this->resolveCycleDays($currentSub);
        $remainingDays = $this->resolveRemainingDays($currentSub, $cycleDays, $now);

        $currentPlanPrice = $currentPlan && $currentSub
            ? $this->resolvePlanPrice($currentPlan, $currentSub->billing_cycle)
            : (float) ($currentSub?->amount ?? 0.0);

        $regularPrice = $this->resolveRegularPrice($targetPlan, $billingCycle);
        $listPrice = $this->resolvePlanPrice($targetPlan, $billingCycle);
        $promoApplied = $listPrice < $regularPrice;

        $unusedCredit = 0.0;
        if (
            $changeType === 'upgrade'
            && $currentSub
            && $currentSub->status === BillingStatuses::SUBSCRIPTION_ACTIVE
            && $remainingDays > 0
            && $currentPlanPrice > 0
        ) {
            $unusedCredit = round($currentPlanPrice * $remainingDays / $cycleDays, 2);
        }

        $subtotal = round(max(0.0, $listPrice - $unusedCredit), 2);
        $taxAmount = round($subtotal * ($taxPercent / 100), 2);
        $totalPayable = round(max(0.0, $subtotal + $taxAmount), 2);

        [$effectiveAt, $renewalDate] = $this->resolveDates($changeType, $billingCycle, $currentSub, $now);

        [$branchCount, $staffCount, $limitWarnings] = $this->checkUsageLimits($tenant, $targetPlan);

        return [
            'change_type' => $changeType,
            'billing_cycle' => $billingCycle,
            'currency' => $tenant->currency ?: 'NPR',
            'current_plan' => $currentPlan ? [
                'id' => $currentPlan->id,
                'name' => $currentPlan->name,
                'slug' => $currentPlan->slug,
                'billing_cycle' => $currentSub?->billing_cycle,
                'price' => $currentPlanPrice,
            ] : null,
            'target_plan' => [
                'id' => $targetPlan->id,
                'name' => $targetPlan->name,
                'slug' => $targetPlan->slug,
                'max_branches' => $targetPlan->max_branches,
                'max_staff' => $targetPlan->max_staff,
            ],
            'cycle_days' => $cycleDays,
            'remaining_days' => $remainingDays,
            'current_plan_price' => $currentPlanPrice,
            'regular_price' => $regularPrice,
            'list_price' => $listPrice,
            'promo_applied' => $promoApplied,
            'promo_label' => $promoApplied ? $targetPlan->promo_label : null,
            'unused_credit' => $unusedCredit,
            'proration_credit' => $unusedCredit,
            'discount_amount' => 0.0,
            'subtotal' => $subtotal,
            'tax_percent' => $taxPercent,
            'tax_amount' => $taxAmount,
            'total_payable' => $totalPayable,
            'effective_at' => $effectiveAt,
            'renewal_date' => $renewalDate,
            'usage' => [
                'branches' => $branchCount,
                'staff' => $staffCount,
            ],
            'limit_warnings' => $limitWarnings,
        ];
    }

    public function calculateRenewalPricing(Subscription $subscription, SubscriptionPlan $plan): array
    {
        $billingCycle = $subscription->billing_cycle === 'annual' ? 'annual' : 'monthly';
        $taxPercent = $this->resolveTaxPercent();
        $regularPrice = $this->resolveRegularPrice($plan, $billingCycle);
        $listPrice = $this->resolvePlanPrice($plan, $billingCycle);
        $subtotal = round(max(0.0, $listPrice), 2);
        $taxAmount = round($subtotal * ($taxPercent / 100), 2);
        $totalPayable = round(max(0.0, $subtotal + $taxAmount), 2);

        $periodStart = $subscription->ends_at ? $subscription->ends_at->copy() : now();
        $periodEnd = $billingCycle === 'annual'
            ? $periodStart->copy()->addYear()
            : $periodStart->copy()->addMonth();

        return [
            'change_type' => 'renewal',
            'billing_cycle' => $billingCycle,
            'currency' => $subscription->currency ?: ($subscription->tenant?->currency ?: 'NPR'),
            'regular_price' => $regularPrice,
            'list_price' => $listPrice,
            'unused_credit' => 0.0,
            'discount_amount' => 0.0,
            'subtotal' => $subtotal,
            'tax_percent' => $taxPercent,
            'tax_amount' => $taxAmount,
            'total_payable' => $totalPayable,
            'effective_at' => $periodStart,
            'renewal_date' => $periodEnd,
        ];
    }

    public function resolvePlanPrice(SubscriptionPlan $plan, string $billingCycle): float
    {
        $regular = $this->resolveRegularPrice($plan, $billingCycle);
        $promo = $billingCycle === 'annual'
            ? $plan->promo_annual_price
            : $plan->promo_monthly_price;

        if ($promo !== null && (float) $promo >= 0 && (float) $promo < $regular) {
            return round((float) $promo, 2);
        }

        return $regular;
    }

    public function resolveRegularPrice(SubscriptionPlan $plan, string $billingCycle): float
    {
        $price = $billingCycle === 'annual'
            ? $plan->annual_price
            : $plan->monthly_price;

        return round(max(0.0, (float) $price), 2);
    }

    public function resolveTaxPercent(): float
    {
        $payments = PlatformSetting::query()->where('key', 'section_payments')->first()?->value;

        if (! is_array($payments) || ! array_key_exists('tax_percent', $payments)) {
            return 0.0;
        }

        $tax = (float) $payments['tax_percent'];

        return round(min(100.0, max(0.0, $tax)), 2);
    }

    private function determineChangeType(
        ?Subscription $currentSub,
        ?SubscriptionPlan $currentPlan,
        SubscriptionPlan $targetPlan,
        string $billingCycle,
    ): string {
        if (! $currentSub || in_array($currentSub->status, [
            BillingStatuses::SUBSCRIPTION_EXPIRED,
            BillingStatuses::SUBSCRIPTION_CANCELLED,
            BillingStatuses::SUBSCRIPTION_SUSPENDED,
        ], true)) {
            return 'new';
        }

        $isSamePlanAndCycle = (int) $currentSub->subscription_plan_id === (int) $targetPlan->id
            && $currentSub->billing_cycle === $billingCycle;

        if ($isSamePlanAndCycle) {
            if (in_array($currentSub->status, [
                BillingStatuses::SUBSCRIPTION_PAST_DUE,
                BillingStatuses::SUBSCRIPTION_GRACE_PERIOD,
            ], true)) {
                return 'renewal';
            }

            return 'same';
        }

        if (! $currentPlan) {
            return 'new';
        }

        if ((int) $currentPlan->id === (int) $targetPlan->id) {
            return $billingCycle === 'annual' && $currentSub->billing_cycle === 'monthly'
                ? 'upgrade'
                : 'downgrade';
        }

        $currentPrice = $this->resolvePlanPrice($currentPlan, $currentSub->billing_cycle);
        $targetPrice = $this->resolvePlanPrice($targetPlan, $billingCycle);

        $currentMonthlyEq = $currentSub->billing_cycle === 'annual' ? ($currentPrice / 12) : $currentPrice;
        $targetMonthlyEq = $billingCycle === 'annual' ? ($targetPrice / 12) : $targetPrice;

        if (abs($targetMonthlyEq - $currentMonthlyEq) > 0.009) {
            return $targetMonthlyEq > $currentMonthlyEq ? 'upgrade' : 'downgrade';
        }

        return $targetPlan->sort_order >= $currentPlan->sort_order ? 'upgrade' : 'downgrade';
    }

    private function resolveCycleDays(?Subscription $currentSub): int
    {
        if (
            $currentSub
            && $currentSub->starts_at
            && $currentSub->ends_at
            && $currentSub->ends_at->gt($currentSub->starts_at)
        ) {
            return (int) max(1, round($currentSub->starts_at->diffInDays($currentSub->ends_at, true)));
        }

        return $currentSub?->billing_cycle === 'annual' ? 365 : 30;
    }

    private function resolveRemainingDays(?Subscription $currentSub, int $cycleDays, CarbonInterface $now): int
    {
        if (! $currentSub || ! $currentSub->ends_at || $currentSub->ends_at->lte($now)) {
            return 0;
        }

        $seconds = max(0, $now->diffInSeconds($currentSub->ends_at, false));
        $days = (int) round($seconds / 86400);

        return min($cycleDays, max(0, $days));
    }

    /**
     * @return array{0: CarbonInterface, 1: CarbonInterface}
     */
    private function resolveDates(
        string $changeType,
        string $billingCycle,
        ?Subscription $currentSub,
        CarbonInterface $now,
    ): array {
        if ($changeType === 'downgrade' && $currentSub && $currentSub->ends_at && $currentSub->ends_at->gt($now)) {
            $effectiveAt = $currentSub->ends_at->copy();
            $renewalDate = $billingCycle === 'annual'
                ? $effectiveAt->copy()->addYear()
                : $effectiveAt->copy()->addMonth();

            return [$effectiveAt, $renewalDate];
        }

        if (
            $changeType === 'upgrade'
            && $currentSub
            && $currentSub->status === BillingStatuses::SUBSCRIPTION_ACTIVE
            && $currentSub->billing_cycle === $billingCycle
            && $currentSub->ends_at
            && $currentSub->ends_at->gt($now)
        ) {
            return [$now->copy(), $currentSub->ends_at->copy()];
        }

        $effectiveAt = $now->copy();
        $renewalDate = $billingCycle === 'annual'
            ? $effectiveAt->copy()->addYear()
            : $effectiveAt->copy()->addMonth();

        return [$effectiveAt, $renewalDate];
    }

    /**
     * @return array{0: int, 1: int, 2: list<string>}
     */
    private function checkUsageLimits(Tenant $tenant, SubscriptionPlan $targetPlan): array
    {
        $branchCount = Branch::query()
            ->withoutGlobalScope('tenant')
            ->where('tenant_id', $tenant->id)
            ->count();

        $staffCount = User::query()
            ->where('tenant_id', $tenant->id)
            ->where('is_active', true)
            ->count();

        $warnings = [];

        if ($targetPlan->max_branches !== null && $branchCount > (int) $targetPlan->max_branches) {
            $warnings[] = "You currently have {$branchCount} branch(es), which exceeds the {$targetPlan->name} plan limit of {$targetPlan->max_branches}. Existing branches will remain intact, but you cannot add new branches.";
        }

        if ($targetPlan->max_staff !== null && $staffCount > (int) $targetPlan->max_staff) {
            $warnings[] = "You currently have {$staffCount} active staff member(s), which exceeds the {$targetPlan->name} plan limit of {$targetPlan->max_staff}. Existing staff will remain intact, but you cannot invite new staff.";
        }

        return [$branchCount, $staffCount, $warnings];
    }
}
