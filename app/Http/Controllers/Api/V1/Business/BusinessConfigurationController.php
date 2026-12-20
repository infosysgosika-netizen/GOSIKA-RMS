<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Business;

use App\Http\Controllers\Controller;
use App\Models\Branch;
use App\Models\BranchModuleSetting;
use App\Models\BusinessType;
use App\Models\ModuleRegistry;
use App\Models\Subscription;
use App\Models\SubscriptionPlan;
use App\Models\TenantModule;
use App\Services\BusinessModuleService;
use App\Support\ApiResponse;
use App\Support\AuditLogger;
use App\Support\PlanFeatureCatalog;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class BusinessConfigurationController extends Controller
{
    public function __construct(
        private readonly BusinessModuleService $businessModules,
    ) {}

    public function categories(): JsonResponse
    {
        $categories = BusinessType::query()
            ->where('status', 'active')
            ->orderBy('sort_order')
            ->get();

        return ApiResponse::success($categories);
    }

    public function plans(Request $request): JsonResponse
    {
        $tenant = $request->user()->tenant;
        $existingProfile = $tenant ? $this->businessModules->primaryProfile($tenant) : null;
        // After setup is completed, only return plans for the locked business category
        $businessType = ($existingProfile?->onboarding_completed_at !== null && $existingProfile->businessType)
            ? $existingProfile->businessType->code
            : ($request->string('business_type')->trim()->value() ?: null);

        $query = SubscriptionPlan::query()
            ->with('features')
            ->where('is_active', true)
            ->where('is_archived', false);

        if ($businessType) {
            $hasCategoryPlans = SubscriptionPlan::query()
                ->where('is_active', true)
                ->where('is_archived', false)
                ->where('business_type_code', $businessType)
                ->exists();

            if ($hasCategoryPlans) {
                $query->where('business_type_code', $businessType);
            } else {
                $query->whereNull('business_type_code');
            }
        } else {
            $query->whereNull('business_type_code');
        }

        $categoryNames = BusinessType::query()->pluck('name', 'code')->all();

        $plans = $query->orderBy('sort_order')->get()->map(function (SubscriptionPlan $plan) use ($categoryNames, $businessType) {
            $code = $plan->business_type_code;
            $features = $plan->features->map(fn ($f) => [
                'key' => $f->key,
                'label' => $f->label,
            ])->values();

            // Determine module keys included in this plan
            $moduleKeys = ['core'];
            $catalog = PlanFeatureCatalog::forBusinessType($code ?? $businessType);
            $featureKeys = $features->pluck('key')->all();
            foreach ($catalog as $catFeat) {
                if (! $plan->features_configured || in_array($catFeat['key'], $featureKeys, true)) {
                    $moduleKeys[] = $catFeat['module_key'];
                }
            }
            $moduleKeys = array_values(array_unique($moduleKeys));

            return [
                'id' => $plan->id,
                'name' => $plan->name,
                'slug' => $plan->slug,
                'business_type_code' => $code,
                'business_type_name' => $code ? ($categoryNames[$code] ?? $code) : 'All Categories',
                'description' => $plan->description,
                'monthly_price' => (float) $plan->monthly_price,
                'annual_price' => (float) $plan->annual_price,
                'trial_days' => (int) $plan->trial_days,
                'max_branches' => $plan->max_branches,
                'max_staff' => $plan->max_staff,
                'features' => $features,
                'included_modules' => $moduleKeys,
            ];
        });

        return ApiResponse::success($plans);
    }

    public function profile(Request $request): JsonResponse
    {
        $tenant = $request->user()->tenant;
        $profile = $this->businessModules->primaryProfile($tenant);
        $enabledModules = $this->businessModules->enabledModuleKeys($tenant);

        return ApiResponse::success([
            'tenant' => [
                'id' => $tenant->id,
                'name' => $tenant->name,
                'slug' => $tenant->slug,
                'phone' => $tenant->phone,
                'address' => $tenant->address,
                'city' => $tenant->city,
                'country' => $tenant->country,
                'currency' => $tenant->currency,
                'timezone' => $tenant->timezone,
            ],
            'profile' => $profile,
            'enabled_modules' => $enabledModules,
            'onboarding_completed' => $profile?->onboarding_completed_at !== null,
        ]);
    }

    public function completeOnboarding(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'business_type_code' => ['required', 'string', Rule::exists('business_types', 'code')],
            'plan_id' => ['nullable', 'integer', Rule::exists('subscription_plans', 'id')],
            'legal_name' => ['required', 'string', 'max:180'],
            'registration_number' => ['required', 'string', 'max:100'],
            'pan_number' => ['required', 'string', 'max:50'],
            'vat_registered' => ['required', 'boolean'],
            'vat_number' => ['required_if:vat_registered,true', 'nullable', 'string', 'max:50'],
            'modules' => ['nullable', 'array'],
            'modules.*' => ['string', Rule::exists('module_registry', 'module_key')],
            'phone' => ['required', 'string', 'max:40'],
            'address' => ['required', 'string', 'max:255'],
            'city' => ['required', 'string', 'max:100'],
        ]);

        $tenant = $request->user()->tenant;
        $businessType = BusinessType::query()->where('code', $validated['business_type_code'])->firstOrFail();

        $existingProfile = $this->businessModules->primaryProfile($tenant);
        if ($existingProfile?->onboarding_completed_at !== null
            && $existingProfile->businessType
            && $existingProfile->businessType->code !== $businessType->code) {
            throw ValidationException::withMessages([
                'business_type_code' => ['Business category cannot be changed after setup. You can only switch plans within your business category.'],
            ]);
        }

        if (! empty($validated['phone']) || ! empty($validated['address']) || ! empty($validated['city'])) {
            $tenant->forceFill(array_filter([
                'phone' => $validated['phone'] ?? null,
                'address' => $validated['address'] ?? null,
                'city' => $validated['city'] ?? null,
            ], fn ($v) => $v !== null))->save();
        }

        $profile = $this->businessModules->setPrimaryBusinessType($tenant, $businessType, [
            'legal_name' => $validated['legal_name'],
            'registration_number' => $validated['registration_number'] ?? null,
            'pan_number' => $validated['pan_number'] ?? null,
            'vat_registered' => (bool) ($validated['vat_registered'] ?? false),
            'vat_number' => $validated['vat_number'] ?? null,
            'onboarding_completed_at' => now(),
        ], $request->user());

        // Assign selected plan and sync modules strictly from the plan
        if (! empty($validated['plan_id'])) {
            $plan = SubscriptionPlan::query()->with('features')->findOrFail((int) $validated['plan_id']);
            DB::transaction(function () use ($tenant, $plan, $businessType, $request): void {
                Subscription::query()
                    ->where('tenant_id', $tenant->id)
                    ->whereIn('status', ['active', 'trialing'])
                    ->update(['status' => 'cancelled', 'cancelled_at' => now()]);

                Subscription::query()->create([
                    'tenant_id' => $tenant->id,
                    'subscription_plan_id' => $plan->id,
                    'billing_cycle' => 'monthly',
                    'status' => $plan->trial_days > 0 ? 'trialing' : 'active',
                    'starts_at' => now(),
                    'ends_at' => $plan->trial_days > 0 ? now()->addDays((int) $plan->trial_days) : now()->addMonth(),
                    'trial_ends_at' => $plan->trial_days > 0 ? now()->addDays((int) $plan->trial_days) : null,
                    'amount' => $plan->monthly_price,
                    'currency' => $tenant->currency ?? 'NPR',
                    'auto_renew' => true,
                ]);

                $allowedModules = ['core'];
                $catalog = PlanFeatureCatalog::forBusinessType($businessType->code);
                $featureKeys = $plan->features->pluck('key')->all();
                foreach ($catalog as $catFeat) {
                    if (! $plan->features_configured || in_array($catFeat['key'], $featureKeys, true)) {
                        $allowedModules[] = $catFeat['module_key'];
                    }
                }
                if ($businessType->code === 'restaurant') {
                    $allowedModules[] = 'restaurant';
                } elseif (in_array('sales', $allowedModules, true)) {
                    $allowedModules[] = 'retail';
                }
                $allowedModules = array_values(array_unique($allowedModules));

                // Disable modules not in plan (except core)
                TenantModule::query()
                    ->withoutGlobalScope('tenant')
                    ->where('tenant_id', $tenant->id)
                    ->whereNotIn('module_key', $allowedModules)
                    ->update(['status' => 'disabled', 'disabled_at' => now(), 'configured_by' => $request->user()->id]);

                foreach ($allowedModules as $mk) {
                    TenantModule::query()
                        ->withoutGlobalScope('tenant')
                        ->updateOrCreate(
                            ['tenant_id' => $tenant->id, 'module_key' => $mk],
                            ['status' => 'enabled', 'enabled_at' => now(), 'disabled_at' => null, 'configured_by' => $request->user()->id],
                        );
                }
            });
        }

        AuditLogger::log('business.onboarding_completed', 'Completed business setup wizard', $profile, [
            'business_type' => $businessType->code,
        ], $request);

        return ApiResponse::success([
            'profile' => $profile,
            'enabled_modules' => $this->businessModules->enabledModuleKeys($tenant),
        ], 'Business setup saved successfully.');
    }

    public function modules(Request $request): JsonResponse
    {
        $tenant = $request->user()->tenant;
        $enabledKeys = $this->businessModules->enabledModuleKeys($tenant);
        $tenantModuleRows = TenantModule::query()
            ->withoutGlobalScope('tenant')
            ->where('tenant_id', $tenant->id)
            ->get()
            ->keyBy('module_key');

        $registry = ModuleRegistry::query()->orderBy('sort_order')->get()->map(function (ModuleRegistry $mod) use ($enabledKeys, $tenantModuleRows) {
            $row = $tenantModuleRows->get($mod->module_key);

            return [
                'module_key' => $mod->module_key,
                'name' => $mod->name,
                'description' => $mod->description,
                'category' => $mod->category,
                'version' => $mod->version,
                'dependencies' => $mod->dependencies ?? [],
                'status' => $mod->status,
                'is_core' => (bool) $mod->is_core,
                'is_regulated' => (bool) $mod->is_regulated,
                'enabled' => in_array($mod->module_key, $enabledKeys, true),
                'enabled_at' => $row?->enabled_at,
                'configuration' => $row?->configuration,
            ];
        });

        return ApiResponse::success($registry);
    }

    public function toggleModule(Request $request, string $moduleKey): JsonResponse
    {
        $validated = $request->validate([
            'enabled' => ['required', 'boolean'],
            'configuration' => ['nullable', 'array'],
        ]);

        $tenant = $request->user()->tenant;
        $record = $this->businessModules->toggleModule(
            $tenant,
            $moduleKey,
            (bool) $validated['enabled'],
            $request->user(),
            $validated['configuration'] ?? [],
        );

        AuditLogger::log(
            $validated['enabled'] ? 'business.module_enabled' : 'business.module_disabled',
            sprintf('%s module %s', $validated['enabled'] ? 'Enabled' : 'Disabled', $moduleKey),
            $record,
            ['module_key' => $moduleKey, 'enabled' => $validated['enabled']],
            $request,
        );

        return ApiResponse::success([
            'module' => $record,
            'enabled_modules' => $this->businessModules->enabledModuleKeys($tenant),
        ], $validated['enabled'] ? 'Module enabled.' : 'Module disabled.');
    }

    public function branchSettings(Request $request, int $branchId): JsonResponse
    {
        $tenant = $request->user()->tenant;
        $branch = Branch::query()
            ->withoutGlobalScope('tenant')
            ->where('tenant_id', $tenant->id)
            ->findOrFail($branchId);

        $posProfile = $this->businessModules->getOrCreateBranchPosProfile($branch);
        $moduleOverrides = BranchModuleSetting::query()
            ->withoutGlobalScope('tenant')
            ->where('tenant_id', $tenant->id)
            ->where('branch_id', $branch->id)
            ->get();

        return ApiResponse::success([
            'branch' => $branch->only(['id', 'name', 'code', 'slug', 'is_active']),
            'pos_profile' => $posProfile,
            'module_overrides' => $moduleOverrides,
        ]);
    }

    public function updateBranchPosProfile(Request $request, int $branchId): JsonResponse
    {
        $validated = $request->validate([
            'pos_mode' => ['required', Rule::in(['restaurant', 'retail', 'wholesale', 'service'])],
            'barcode_enabled' => ['boolean'],
            'auto_increment_scan' => ['boolean'],
            'default_unit_code' => ['string', 'max:30'],
            'tax_mode' => [Rule::in(['inclusive', 'exclusive'])],
            'allow_credit_sale' => ['boolean'],
            'allow_discount' => ['boolean'],
            'allow_negative_stock' => ['boolean'],
            'printer_paper_size' => [Rule::in(['58mm', '80mm', 'a4'])],
            'offline_enabled' => ['boolean'],
        ]);

        $tenant = $request->user()->tenant;
        $branch = Branch::query()
            ->withoutGlobalScope('tenant')
            ->where('tenant_id', $tenant->id)
            ->findOrFail($branchId);

        $profile = $this->businessModules->getOrCreateBranchPosProfile($branch);
        $profile->fill($validated)->save();

        AuditLogger::log('branch.pos_profile_updated', 'Updated branch POS profile', $profile, $validated, $request);

        return ApiResponse::success($profile->refresh(), 'Branch POS profile updated.');
    }
}
