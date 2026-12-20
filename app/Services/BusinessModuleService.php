<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\Branch;
use App\Models\BranchModuleSetting;
use App\Models\BranchPosProfile;
use App\Models\BusinessType;
use App\Models\ModuleRegistry;
use App\Models\Tenant;
use App\Models\TenantBusinessProfile;
use App\Models\TenantModule;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class BusinessModuleService
{
    public function primaryProfile(Tenant $tenant): ?TenantBusinessProfile
    {
        return TenantBusinessProfile::query()
            ->withoutGlobalScope('tenant')
            ->with('businessType')
            ->where('tenant_id', $tenant->id)
            ->where('is_primary', true)
            ->first();
    }

    /**
     * Returns enabled module keys for a tenant.
     * Existing tenants without explicit tenant_modules rows default to restaurant-compatible set.
     *
     * @return array<int, string>
     */
    public function enabledModuleKeys(Tenant $tenant): array
    {
        $rows = TenantModule::query()
            ->withoutGlobalScope('tenant')
            ->where('tenant_id', $tenant->id)
            ->where('status', 'enabled')
            ->pluck('module_key')
            ->all();

        if (! empty($rows)) {
            return array_values(array_unique(array_merge(['core'], $rows)));
        }

        // Backward-compatible default for existing restaurant tenants
        return ['core', 'catalog', 'inventory', 'purchasing', 'sales', 'finance', 'restaurant'];
    }

    public function hasModule(Tenant $tenant, string $moduleKey, ?Branch $branch = null): bool
    {
        if (! in_array($moduleKey, $this->enabledModuleKeys($tenant), true)) {
            return false;
        }

        if ($branch !== null) {
            $override = BranchModuleSetting::query()
                ->withoutGlobalScope('tenant')
                ->where('tenant_id', $tenant->id)
                ->where('branch_id', $branch->id)
                ->where('module_key', $moduleKey)
                ->first();

            if ($override !== null) {
                return (bool) $override->is_enabled;
            }
        }

        return true;
    }

    public function setPrimaryBusinessType(Tenant $tenant, BusinessType $businessType, array $profileData = [], ?User $actor = null): TenantBusinessProfile
    {
        return DB::transaction(function () use ($tenant, $businessType, $profileData, $actor): TenantBusinessProfile {
            TenantBusinessProfile::query()
                ->withoutGlobalScope('tenant')
                ->where('tenant_id', $tenant->id)
                ->where('is_primary', true)
                ->update(['is_primary' => false]);

            $profile = TenantBusinessProfile::query()
                ->withoutGlobalScope('tenant')
                ->updateOrCreate(
                    [
                        'tenant_id' => $tenant->id,
                        'business_type_id' => $businessType->id,
                    ],
                    [
                        'is_primary' => true,
                        'legal_name' => $profileData['legal_name'] ?? $tenant->name,
                        'registration_number' => $profileData['registration_number'] ?? null,
                        'pan_number' => $profileData['pan_number'] ?? $tenant->tax_number,
                        'vat_registered' => (bool) ($profileData['vat_registered'] ?? false),
                        'vat_number' => $profileData['vat_number'] ?? null,
                        'status' => 'active',
                        'onboarding_completed_at' => $profileData['onboarding_completed_at'] ?? now(),
                        'effective_from' => now()->toDateString(),
                        'settings' => $profileData['settings'] ?? null,
                    ],
                );

            foreach ($businessType->default_modules ?? [] as $moduleKey) {
                TenantModule::query()
                    ->withoutGlobalScope('tenant')
                    ->updateOrCreate(
                        [
                            'tenant_id' => $tenant->id,
                            'module_key' => $moduleKey,
                        ],
                        [
                            'status' => 'enabled',
                            'enabled_at' => now(),
                            'disabled_at' => null,
                            'configured_by' => $actor?->id,
                        ],
                    );
            }

            return $profile->load('businessType');
        });
    }

    public function toggleModule(Tenant $tenant, string $moduleKey, bool $enabled, ?User $actor = null, array $configuration = []): TenantModule
    {
        $definition = ModuleRegistry::query()->where('module_key', $moduleKey)->first();

        if (! $definition) {
            throw ValidationException::withMessages([
                'module_key' => ["Module '{$moduleKey}' does not exist in the module registry."],
            ]);
        }

        if ($definition->is_core && ! $enabled) {
            throw ValidationException::withMessages([
                'module_key' => ["Core module '{$definition->name}' cannot be disabled."],
            ]);
        }

        if ($enabled) {
            $missingDeps = [];
            $currentlyEnabled = $this->enabledModuleKeys($tenant);
            foreach ($definition->dependencies ?? [] as $dep) {
                if (! in_array($dep, $currentlyEnabled, true)) {
                    $missingDeps[] = $dep;
                }
            }

            if (! empty($missingDeps)) {
                throw ValidationException::withMessages([
                    'dependencies' => ['Enable required dependency module(s) first: '.implode(', ', $missingDeps)],
                ]);
            }
        } else {
            $currentlyEnabled = $this->enabledModuleKeys($tenant);
            $dependents = ModuleRegistry::query()
                ->whereIn('module_key', $currentlyEnabled)
                ->get()
                ->filter(fn (ModuleRegistry $mod) => in_array($moduleKey, $mod->dependencies ?? [], true))
                ->pluck('name')
                ->all();

            if (! empty($dependents)) {
                throw ValidationException::withMessages([
                    'dependencies' => ['Cannot disable because active module(s) depend on it: '.implode(', ', $dependents)],
                ]);
            }
        }

        return TenantModule::query()
            ->withoutGlobalScope('tenant')
            ->updateOrCreate(
                [
                    'tenant_id' => $tenant->id,
                    'module_key' => $moduleKey,
                ],
                [
                    'status' => $enabled ? 'enabled' : 'disabled',
                    'enabled_at' => $enabled ? now() : null,
                    'disabled_at' => $enabled ? null : now(),
                    'configured_by' => $actor?->id,
                    'configuration' => $configuration ?: null,
                ],
            );
    }

    public function getOrCreateBranchPosProfile(Branch $branch): BranchPosProfile
    {
        return BranchPosProfile::query()
            ->withoutGlobalScope('tenant')
            ->firstOrCreate(
                ['branch_id' => $branch->id],
                [
                    'tenant_id' => $branch->tenant_id,
                    'pos_mode' => 'restaurant',
                    'barcode_enabled' => true,
                    'auto_increment_scan' => true,
                    'default_unit_code' => 'pcs',
                    'tax_mode' => 'exclusive',
                    'allow_credit_sale' => false,
                    'allow_discount' => true,
                    'allow_negative_stock' => false,
                    'printer_paper_size' => '80mm',
                    'offline_enabled' => false,
                ],
            );
    }
}
