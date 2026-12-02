<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\Branch;
use App\Models\Subscription;
use App\Models\SubscriptionPlan;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Validation\ValidationException;

/**
 * Centralized subscription plan entitlement & usage-limit checker.
 */
class PlanEntitlementService
{
    public function activeSubscription(Tenant $tenant): ?Subscription
    {
        return $tenant->subscriptions()
            ->with('plan.features')
            ->whereIn('status', ['active', 'trialing'])
            ->latest('starts_at')
            ->first();
    }

    public function currentPlan(Tenant $tenant): ?SubscriptionPlan
    {
        return $this->activeSubscription($tenant)?->plan;
    }

    public function hasFeature(Tenant $tenant, string $featureKey): bool
    {
        $plan = $this->currentPlan($tenant);

        if (! $plan) {
            return false;
        }

        return $plan->features->contains(fn ($feature) => $feature->key === $featureKey);
    }

    public function ensureCanAddBranch(Tenant $tenant): void
    {
        $plan = $this->currentPlan($tenant);

        if (! $plan || $plan->max_branches === null) {
            return;
        }

        $used = Branch::query()
            ->withoutGlobalScope('tenant')
            ->where('tenant_id', $tenant->id)
            ->count();

        if ($used >= (int) $plan->max_branches) {
            throw ValidationException::withMessages([
                'plan' => ["Your {$plan->name} plan allows up to {$plan->max_branches} branch(es). Upgrade your plan to add more."],
            ]);
        }
    }

    public function ensureCanAddStaff(Tenant $tenant): void
    {
        $plan = $this->currentPlan($tenant);

        if (! $plan || $plan->max_staff === null) {
            return;
        }

        $used = User::query()
            ->where('tenant_id', $tenant->id)
            ->where('is_active', true)
            ->count();

        if ($used >= (int) $plan->max_staff) {
            throw ValidationException::withMessages([
                'plan' => ["Your {$plan->name} plan allows up to {$plan->max_staff} active staff member(s). Upgrade your plan to invite more."],
            ]);
        }
    }
}
