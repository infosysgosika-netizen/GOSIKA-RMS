<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\Branch;
use App\Models\Permission;
use App\Models\Subscription;
use App\Models\SubscriptionPlan;
use App\Models\Tenant;
use App\Models\User;
use App\Support\PlanFeatureCatalog;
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
        if (! in_array($featureKey, PlanFeatureCatalog::keys(), true)) {
            return false;
        }

        $overrides = $this->featureOverrides($tenant);
        if (array_key_exists($featureKey, $overrides)) {
            return $overrides[$featureKey];
        }

        $plan = $this->currentPlan($tenant);
        if (! $plan) {
            return false;
        }

        if (! $plan->features_configured) {
            return true;
        }

        return $plan->features->contains(fn ($feature) => $feature->key === $featureKey);
    }

    public function allowsPermission(Tenant $tenant, string $permission): bool
    {
        $featureKey = PlanFeatureCatalog::featureForPermission($permission);

        return $featureKey === null || $this->hasFeature($tenant, $featureKey);
    }

    public function availablePermissionKeys(Tenant $tenant): array
    {
        return $this->filterPermissions(
            $tenant,
            Permission::query()->pluck('key')->all(),
        );
    }

    public function filterPermissions(Tenant $tenant, array $permissions): array
    {
        $enabledFeatures = [];
        foreach ($this->featureAccess($tenant)['features'] as $feature) {
            if ($feature['enabled']) {
                $enabledFeatures[$feature['key']] = true;
            }
        }

        return array_values(array_filter($permissions, function (string $permission) use ($enabledFeatures): bool {
            $featureKey = PlanFeatureCatalog::featureForPermission($permission);

            return $featureKey === null || isset($enabledFeatures[$featureKey]);
        }));
    }

    public function featureAccess(Tenant $tenant): array
    {
        $plan = $this->currentPlan($tenant);
        $overrides = $this->featureOverrides($tenant);

        $planEnabled = [];
        if ($plan) {
            $planFeatureKeys = $plan->features->pluck('key')->all();
            $planEnabled = $plan->features_configured
                ? array_fill_keys($planFeatureKeys, true)
                : array_fill_keys(PlanFeatureCatalog::keys(), true);
        }

        return [
            'plan_name' => $plan?->name,
            'overrides' => $overrides,
            'features' => array_map(function (array $feature) use ($planEnabled, $overrides): array {
                $planDefault = (bool) ($planEnabled[$feature['key']] ?? false);
                $override = $overrides[$feature['key']] ?? null;

                return [
                    ...$feature,
                    'plan_enabled' => $planDefault,
                    'override' => $override,
                    'enabled' => $override ?? $planDefault,
                ];
            }, PlanFeatureCatalog::all()),
        ];
    }

    private function featureOverrides(Tenant $tenant): array
    {
        $settings = $tenant->settings ?? [];
        $overrides = is_array($settings) ? ($settings['feature_overrides'] ?? []) : [];
        if (! is_array($overrides)) {
            return [];
        }

        return collect($overrides)
            ->filter(fn ($enabled, $key) => in_array($key, PlanFeatureCatalog::keys(), true) && is_bool($enabled))
            ->all();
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
