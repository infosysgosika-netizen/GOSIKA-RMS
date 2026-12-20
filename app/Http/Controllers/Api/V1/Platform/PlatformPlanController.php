<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Platform;

use App\Http\Controllers\Controller;
use App\Models\BusinessType;
use App\Models\PlanFeature;
use App\Models\SubscriptionInvoice;
use App\Models\SubscriptionPlan;
use App\Support\ApiResponse;
use App\Support\AuditLogger;
use App\Support\PlanFeatureCatalog;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class PlatformPlanController extends Controller
{
    public function featureCatalog(Request $request): JsonResponse
    {
        $businessType = $request->string('business_type')->trim()->value() ?: null;

        return ApiResponse::success(PlanFeatureCatalog::forBusinessType($businessType));
    }

    public function index(Request $request): JsonResponse
    {
        $query = SubscriptionPlan::query()
            ->with('features')
            ->withCount(['subscriptions as subscribers_count' => fn ($q) => $q->whereIn('status', ['active', 'trialing'])]);

        if ($businessType = $request->string('business_type')->trim()->value()) {
            $query->where(function ($q) use ($businessType): void {
                $q->where('business_type_code', $businessType)
                    ->orWhereNull('business_type_code');
            });
        }

        $categoryNames = BusinessType::query()->pluck('name', 'code')->all();

        $plans = $query->orderBy('sort_order')
            ->get()
            ->map(fn (SubscriptionPlan $plan) => $this->present($plan, $categoryNames));

        return ApiResponse::success($plans);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:80'],
            'business_type_code' => ['nullable', 'string', 'max:60', 'exists:business_types,code'],
            'description' => ['nullable', 'string', 'max:255'],
            'monthly_price' => ['required', 'numeric', 'min:0'],
            'annual_price' => ['required', 'numeric', 'min:0'],
            'promo_monthly_price' => ['nullable', 'numeric', 'min:0'],
            'promo_annual_price' => ['nullable', 'numeric', 'min:0'],
            'promo_label' => ['nullable', 'string', 'max:80'],
            'trial_days' => ['required', 'integer', 'min:0', 'max:90'],
            'allow_trial' => ['boolean'],
            'max_branches' => ['nullable', 'integer', 'min:1'],
            'max_staff' => ['nullable', 'integer', 'min:1'],
            'is_active' => ['boolean'],
            'is_visible' => ['boolean'],
            'sort_order' => ['nullable', 'integer'],
            'upgrade_policy' => ['nullable', 'in:prorate,full_price'],
            'downgrade_policy' => ['nullable', 'in:end_of_period,immediate'],
            ...$this->featureValidationRules(true),
        ]);

        $plan = DB::transaction(function () use ($validated) {
            $slug = Str::slug($validated['name']);
            $base = $slug;
            $i = 1;
            while (SubscriptionPlan::withTrashed()->where('slug', $slug)->exists()) {
                $slug = "{$base}-{$i}";
                $i++;
            }

            $plan = SubscriptionPlan::query()->create([
                'name' => $validated['name'],
                'slug' => $slug,
                'business_type_code' => $validated['business_type_code'] ?? null,
                'description' => $validated['description'] ?? null,
                'monthly_price' => $validated['monthly_price'],
                'annual_price' => $validated['annual_price'],
                'promo_monthly_price' => $validated['promo_monthly_price'] ?? null,
                'promo_annual_price' => $validated['promo_annual_price'] ?? null,
                'promo_label' => $validated['promo_label'] ?? null,
                'trial_days' => $validated['trial_days'],
                'allow_trial' => $validated['allow_trial'] ?? true,
                'max_branches' => $validated['max_branches'] ?? null,
                'max_staff' => $validated['max_staff'] ?? null,
                'is_active' => $validated['is_active'] ?? true,
                'features_configured' => true,
                'is_visible' => $validated['is_visible'] ?? true,
                'is_archived' => false,
                'sort_order' => $validated['sort_order'] ?? 0,
                'upgrade_policy' => $validated['upgrade_policy'] ?? 'prorate',
                'downgrade_policy' => $validated['downgrade_policy'] ?? 'end_of_period',
            ]);

            $this->syncFeatures($plan, $validated['features'] ?? []);

            return $plan->load('features');
        });

        AuditLogger::log('plan.created', "Created plan {$plan->name}", $plan, [], $request);

        return ApiResponse::created($this->present($plan));
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $plan = SubscriptionPlan::query()->findOrFail($id);
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:80'],
            'business_type_code' => ['nullable', 'string', 'max:60', 'exists:business_types,code'],
            'description' => ['nullable', 'string', 'max:255'],
            'monthly_price' => ['required', 'numeric', 'min:0'],
            'annual_price' => ['required', 'numeric', 'min:0'],
            'promo_monthly_price' => ['nullable', 'numeric', 'min:0'],
            'promo_annual_price' => ['nullable', 'numeric', 'min:0'],
            'promo_label' => ['nullable', 'string', 'max:80'],
            'trial_days' => ['required', 'integer', 'min:0', 'max:90'],
            'allow_trial' => ['boolean'],
            'max_branches' => ['nullable', 'integer', 'min:1'],
            'max_staff' => ['nullable', 'integer', 'min:1'],
            'is_active' => ['boolean'],
            'is_visible' => ['boolean'],
            'is_archived' => ['boolean'],
            'sort_order' => ['nullable', 'integer'],
            'upgrade_policy' => ['nullable', 'in:prorate,full_price'],
            'downgrade_policy' => ['nullable', 'in:end_of_period,immediate'],
            ...$this->featureValidationRules(),
        ]);

        DB::transaction(function () use ($plan, $validated) {
            $plan->update([
                'name' => $validated['name'],
                'business_type_code' => array_key_exists('business_type_code', $validated)
                    ? ($validated['business_type_code'] ?: null)
                    : $plan->business_type_code,
                'description' => $validated['description'] ?? null,
                'monthly_price' => $validated['monthly_price'],
                'annual_price' => $validated['annual_price'],
                'promo_monthly_price' => $validated['promo_monthly_price'] ?? null,
                'promo_annual_price' => $validated['promo_annual_price'] ?? null,
                'promo_label' => $validated['promo_label'] ?? null,
                'trial_days' => $validated['trial_days'],
                'allow_trial' => $validated['allow_trial'] ?? $plan->allow_trial,
                'max_branches' => $validated['max_branches'] ?? null,
                'max_staff' => $validated['max_staff'] ?? null,
                'is_active' => $validated['is_active'] ?? true,
                'features_configured' => array_key_exists('features', $validated)
                    ? true
                    : $plan->features_configured,
                'is_visible' => $validated['is_visible'] ?? $plan->is_visible,
                'is_archived' => $validated['is_archived'] ?? $plan->is_archived,
                'sort_order' => $validated['sort_order'] ?? $plan->sort_order,
                'upgrade_policy' => $validated['upgrade_policy'] ?? $plan->upgrade_policy,
                'downgrade_policy' => $validated['downgrade_policy'] ?? $plan->downgrade_policy,
            ]);

            if (array_key_exists('features', $validated)) {
                $this->syncFeatures($plan, $validated['features'] ?? []);
            }
        });

        $plan->refresh()->load('features')->loadCount(['subscriptions as subscribers_count' => fn ($q) => $q->whereIn('status', ['active', 'trialing'])]);
        AuditLogger::log('plan.updated', "Updated plan {$plan->name}", $plan, ['monthly_price' => $validated['monthly_price'], 'annual_price' => $validated['annual_price']], $request);

        return ApiResponse::success($this->present($plan));
    }

    public function duplicate(Request $request, int $id): JsonResponse
    {
        $source = SubscriptionPlan::query()->with('features')->findOrFail($id);

        $copy = DB::transaction(function () use ($source) {
            $base = $source->slug . '-copy';
            $slug = $base;
            $i = 1;
            while (SubscriptionPlan::withTrashed()->where('slug', $slug)->exists()) {
                $slug = "{$base}-{$i}";
                $i++;
            }

            $copy = SubscriptionPlan::query()->create([
                'name' => $source->name . ' (Copy)',
                'slug' => $slug,
                'description' => $source->description,
                'monthly_price' => $source->monthly_price,
                'annual_price' => $source->annual_price,
                'promo_monthly_price' => $source->promo_monthly_price,
                'promo_annual_price' => $source->promo_annual_price,
                'promo_label' => $source->promo_label,
                'trial_days' => $source->trial_days,
                'allow_trial' => $source->allow_trial,
                'max_branches' => $source->max_branches,
                'max_staff' => $source->max_staff,
                'is_active' => false,
                'features_configured' => $source->features_configured,
                'is_visible' => false,
                'is_archived' => false,
                'sort_order' => $source->sort_order + 1,
                'upgrade_policy' => $source->upgrade_policy,
                'downgrade_policy' => $source->downgrade_policy,
            ]);

            foreach ($source->features as $index => $feature) {
                PlanFeature::query()->create([
                    'subscription_plan_id' => $copy->id,
                    'key' => $feature->key,
                    'label' => $feature->label,
                    'limit_type' => $feature->limit_type,
                    'limit_value' => $feature->limit_value,
                    'sort_order' => $index,
                ]);
            }

            return $copy->load('features');
        });

        AuditLogger::log('plan.duplicated', "Duplicated plan {$source->name} as {$copy->name}", $copy, ['source_plan_id' => $source->id], $request);

        return ApiResponse::created($this->present($copy), 'Plan duplicated.');
    }

    public function archive(Request $request, int $id): JsonResponse
    {
        $plan = SubscriptionPlan::query()->findOrFail($id);
        $plan->update([
            'is_archived' => true,
            'is_active' => false,
            'is_visible' => false,
        ]);

        AuditLogger::log('plan.archived', "Archived plan {$plan->name}", $plan, [], $request);

        return ApiResponse::success($this->present($plan->refresh()->load('features')), 'Plan archived.');
    }

    public function destroy(Request $request, int $id): JsonResponse
    {
        $plan = SubscriptionPlan::query()->findOrFail($id);

        if ($plan->subscriptions()->withTrashed()->exists()
            || SubscriptionInvoice::query()->where('subscription_plan_id', $plan->id)->exists()) {
            return ApiResponse::error('Cannot delete a plan referenced by existing subscriptions or invoices. Archive it instead.', 422);
        }

        $plan->delete();
        AuditLogger::log('plan.deleted', "Deleted plan {$plan->name}", $plan, [], $request);

        return ApiResponse::success(['message' => 'Plan deleted.']);
    }

    private function syncFeatures(SubscriptionPlan $plan, array $features): void
    {
        $plan->features()->delete();

        foreach ($features as $index => $feature) {
            if (! is_array($feature) || empty($feature['key'])) {
                continue;
            }
            PlanFeature::query()->create([
                'subscription_plan_id' => $plan->id,
                'key' => $feature['key'],
                'label' => $feature['label'] ?? $feature['key'],
                'limit_type' => $feature['limit_type'] ?? 'boolean',
                'limit_value' => $feature['limit_value'] ?? null,
                'sort_order' => $index,
            ]);
        }
    }

    private function featureValidationRules(bool $required = false): array
    {
        $catalogKeys = PlanFeatureCatalog::keys();

        return [
            'features' => [$required ? 'required' : 'sometimes', 'array'],
            'features.*' => ['array'],
            'features.*.key' => [
                'required',
                'string',
                'max:100',
                function (string $attribute, mixed $value, \Closure $fail) use ($catalogKeys): void {
                    if (in_array($value, $catalogKeys, true)) {
                        return;
                    }

                    if (is_string($value) && preg_match('/^highlight:[a-z0-9]+(?:-[a-z0-9]+)*$/', $value)) {
                        return;
                    }

                    $fail("The {$attribute} must be a catalog feature or a plan highlight.");
                },
            ],
            'features.*.label' => ['required', 'string', 'max:120'],
            'features.*.limit_type' => ['required', 'in:boolean,number,unlimited'],
            'features.*.limit_value' => ['nullable', 'numeric', 'min:0'],
        ];
    }

    private function present(SubscriptionPlan $plan, ?array $categoryNames = null): array
    {
        $categoryNames ??= BusinessType::query()->pluck('name', 'code')->all();
        $code = $plan->business_type_code;

        return [
            'id' => $plan->id,
            'name' => $plan->name,
            'slug' => $plan->slug,
            'business_type_code' => $code,
            'business_type_name' => $code ? ($categoryNames[$code] ?? $code) : 'All Categories',
            'description' => $plan->description,
            'monthly_price' => (float) $plan->monthly_price,
            'annual_price' => (float) $plan->annual_price,
            'promo_monthly_price' => $plan->promo_monthly_price !== null ? (float) $plan->promo_monthly_price : null,
            'promo_annual_price' => $plan->promo_annual_price !== null ? (float) $plan->promo_annual_price : null,
            'promo_label' => $plan->promo_label,
            'trial_days' => (int) $plan->trial_days,
            'allow_trial' => (bool) $plan->allow_trial,
            'max_branches' => $plan->max_branches,
            'max_staff' => $plan->max_staff,
            'is_active' => (bool) $plan->is_active,
            'features_configured' => (bool) $plan->features_configured,
            'is_visible' => (bool) $plan->is_visible,
            'is_archived' => (bool) $plan->is_archived,
            'sort_order' => (int) $plan->sort_order,
            'upgrade_policy' => $plan->upgrade_policy,
            'downgrade_policy' => $plan->downgrade_policy,
            'subscribers_count' => (int) ($plan->subscribers_count ?? 0),
            'features' => $plan->features->map(fn (PlanFeature $f) => [
                'key' => $f->key,
                'label' => $f->label,
                'limit_type' => $f->limit_type,
                'limit_value' => $f->limit_value,
            ])->values(),
        ];
    }
}
