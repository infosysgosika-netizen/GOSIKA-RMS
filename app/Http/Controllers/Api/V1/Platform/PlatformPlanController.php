<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Platform;

use App\Http\Controllers\Controller;
use App\Models\PlanFeature;
use App\Models\SubscriptionPlan;
use App\Support\ApiResponse;
use App\Support\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class PlatformPlanController extends Controller
{
    public function index(): JsonResponse
    {
        $plans = SubscriptionPlan::query()
            ->with('features')
            ->withCount(['subscriptions as subscribers_count' => fn ($q) => $q->whereIn('status', ['active', 'trialing'])])
            ->orderBy('sort_order')
            ->get()
            ->map(fn (SubscriptionPlan $plan) => $this->present($plan));

        return ApiResponse::success($plans);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:80'],
            'description' => ['nullable', 'string', 'max:255'],
            'monthly_price' => ['required', 'numeric', 'min:0'],
            'annual_price' => ['required', 'numeric', 'min:0'],
            'trial_days' => ['required', 'integer', 'min:0', 'max:90'],
            'max_branches' => ['nullable', 'integer', 'min:1'],
            'max_staff' => ['nullable', 'integer', 'min:1'],
            'is_active' => ['boolean'],
            'sort_order' => ['nullable', 'integer'],
            'features' => ['array'],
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
                'description' => $validated['description'] ?? null,
                'monthly_price' => $validated['monthly_price'],
                'annual_price' => $validated['annual_price'],
                'trial_days' => $validated['trial_days'],
                'max_branches' => $validated['max_branches'] ?? null,
                'max_staff' => $validated['max_staff'] ?? null,
                'is_active' => $validated['is_active'] ?? true,
                'sort_order' => $validated['sort_order'] ?? 0,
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
            'description' => ['nullable', 'string', 'max:255'],
            'monthly_price' => ['required', 'numeric', 'min:0'],
            'annual_price' => ['required', 'numeric', 'min:0'],
            'trial_days' => ['required', 'integer', 'min:0', 'max:90'],
            'max_branches' => ['nullable', 'integer', 'min:1'],
            'max_staff' => ['nullable', 'integer', 'min:1'],
            'is_active' => ['boolean'],
            'sort_order' => ['nullable', 'integer'],
            'features' => ['array'],
        ]);

        DB::transaction(function () use ($plan, $validated) {
            $plan->update([
                'name' => $validated['name'],
                'description' => $validated['description'] ?? null,
                'monthly_price' => $validated['monthly_price'],
                'annual_price' => $validated['annual_price'],
                'trial_days' => $validated['trial_days'],
                'max_branches' => $validated['max_branches'] ?? null,
                'max_staff' => $validated['max_staff'] ?? null,
                'is_active' => $validated['is_active'] ?? true,
                'sort_order' => $validated['sort_order'] ?? $plan->sort_order,
            ]);

            if (array_key_exists('features', $validated)) {
                $this->syncFeatures($plan, $validated['features'] ?? []);
            }
        });

        $plan->refresh()->load('features')->loadCount(['subscriptions as subscribers_count' => fn ($q) => $q->whereIn('status', ['active', 'trialing'])]);
        AuditLogger::log('plan.updated', "Updated plan {$plan->name}", $plan, [], $request);

        return ApiResponse::success($this->present($plan));
    }

    public function destroy(Request $request, int $id): JsonResponse
    {
        $plan = SubscriptionPlan::query()->findOrFail($id);

        if ($plan->subscriptions()->whereIn('status', ['active', 'trialing'])->exists()) {
            return ApiResponse::error('Cannot delete a plan that still has active or trialing subscribers.', 422);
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

    private function present(SubscriptionPlan $plan): array
    {
        return [
            'id' => $plan->id,
            'name' => $plan->name,
            'slug' => $plan->slug,
            'description' => $plan->description,
            'monthly_price' => (float) $plan->monthly_price,
            'annual_price' => (float) $plan->annual_price,
            'trial_days' => (int) $plan->trial_days,
            'max_branches' => $plan->max_branches,
            'max_staff' => $plan->max_staff,
            'is_active' => (bool) $plan->is_active,
            'sort_order' => (int) $plan->sort_order,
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
