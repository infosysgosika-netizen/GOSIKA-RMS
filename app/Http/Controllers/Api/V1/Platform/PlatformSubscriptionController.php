<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Platform;

use App\Http\Controllers\Controller;
use App\Models\Subscription;
use App\Models\SubscriptionInvoice;
use App\Models\SubscriptionPlan;
use App\Support\ApiResponse;
use App\Support\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class PlatformSubscriptionController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $query = Subscription::query()->with(['tenant', 'plan']);

        if ($status = $request->string('status')->trim()->value()) {
            $query->where('status', $status);
        }

        if ($planId = $request->integer('plan_id')) {
            $query->where('subscription_plan_id', $planId);
        }

        if ($search = $request->string('search')->trim()->value()) {
            $query->whereHas('tenant', fn ($q) => $q->where('name', 'like', "%{$search}%")->orWhere('owner_email', 'like', "%{$search}%"));
        }

        $paginator = $query->latest('starts_at')->paginate(min(100, max(1, $request->integer('per_page', 15))));
        $paginator->getCollection()->transform(fn (Subscription $sub) => $this->present($sub));

        return ApiResponse::paginated($paginator);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'tenant_id' => ['required', 'exists:tenants,id'],
            'plan_id' => ['required', 'exists:subscription_plans,id'],
            'billing_cycle' => ['required', 'in:monthly,annual'],
            'starts_at' => ['required', 'date'],
        ]);

        $plan = SubscriptionPlan::query()->findOrFail($validated['plan_id']);
        $starts = now()->parse($validated['starts_at']);
        $ends = $validated['billing_cycle'] === 'annual' ? $starts->copy()->addYear() : $starts->copy()->addMonth();
        $amount = $validated['billing_cycle'] === 'annual' ? $plan->annual_price : $plan->monthly_price;

        $sub = Subscription::query()->create([
            'tenant_id' => $validated['tenant_id'],
            'subscription_plan_id' => $plan->id,
            'status' => 'active',
            'billing_cycle' => $validated['billing_cycle'],
            'starts_at' => $starts,
            'ends_at' => $ends,
            'amount' => $amount,
            'currency' => 'NPR',
            'auto_renew' => true,
        ]);

        AuditLogger::log('subscription.created', "Assigned {$plan->name} plan", $sub, $validated, $request);

        return ApiResponse::created($this->present($sub->load(['tenant', 'plan'])));
    }

    public function renew(Request $request, int $id): JsonResponse
    {
        $sub = Subscription::query()->with('plan', 'tenant')->findOrFail($id);

        $updated = DB::transaction(function () use ($sub) {
            $base = $sub->ends_at && $sub->ends_at->isFuture() ? $sub->ends_at->copy() : now();
            $newEnd = $sub->billing_cycle === 'annual' ? $base->addYear() : $base->addMonth();

            $sub->update([
                'status' => 'active',
                'ends_at' => $newEnd,
                'cancelled_at' => null,
            ]);

            SubscriptionInvoice::query()->create([
                'tenant_id' => $sub->tenant_id,
                'subscription_id' => $sub->id,
                'number' => 'INV-'.now()->format('Ym').'-'.strtoupper(Str::random(5)),
                'amount' => $sub->amount,
                'tax_amount' => 0,
                'total' => $sub->amount,
                'currency' => $sub->currency,
                'status' => 'open',
                'issued_at' => now(),
                'due_at' => now()->addDays(7),
                'line_items' => [['description' => ($sub->plan?->name ?? 'Plan')." renewal ({$sub->billing_cycle})", 'amount' => (float) $sub->amount]],
            ]);

            return $sub->refresh()->load(['tenant', 'plan']);
        });

        AuditLogger::log('subscription.renewed', "Renewed subscription #{$sub->id}", $updated, [], $request);

        return ApiResponse::success($this->present($updated), 'Subscription renewed.');
    }

    public function cancel(Request $request, int $id): JsonResponse
    {
        $validated = $request->validate(['reason' => ['nullable', 'string', 'max:255']]);
        $sub = Subscription::query()->with(['tenant', 'plan'])->findOrFail($id);

        $sub->update([
            'status' => 'cancelled',
            'cancelled_at' => now(),
            'cancel_reason' => $validated['reason'] ?? null,
            'auto_renew' => false,
        ]);

        AuditLogger::log('subscription.cancelled', "Cancelled subscription #{$sub->id}", $sub, $validated, $request);

        return ApiResponse::success($this->present($sub->refresh()->load(['tenant', 'plan'])), 'Subscription cancelled.');
    }

    public function changePlan(Request $request, int $id): JsonResponse
    {
        $validated = $request->validate([
            'plan_id' => ['required', 'exists:subscription_plans,id'],
            'billing_cycle' => ['required', 'in:monthly,annual'],
        ]);

        $sub = Subscription::query()->with('tenant')->findOrFail($id);
        $plan = SubscriptionPlan::query()->findOrFail($validated['plan_id']);
        $amount = $validated['billing_cycle'] === 'annual' ? $plan->annual_price : $plan->monthly_price;

        $sub->update([
            'subscription_plan_id' => $plan->id,
            'billing_cycle' => $validated['billing_cycle'],
            'amount' => $amount,
            'status' => 'active',
        ]);

        AuditLogger::log('plan.changed', "Changed subscription #{$sub->id} to {$plan->name}", $sub, $validated, $request);

        return ApiResponse::success($this->present($sub->refresh()->load(['tenant', 'plan'])), 'Subscription plan updated.');
    }

    private function present(Subscription $sub): array
    {
        return [
            'id' => $sub->id,
            'tenant_id' => $sub->tenant_id,
            'tenant' => $sub->tenant ? [
                'id' => $sub->tenant->id,
                'uuid' => $sub->tenant->uuid,
                'name' => $sub->tenant->name,
                'slug' => $sub->tenant->slug,
                'currency' => $sub->tenant->currency,
                'timezone' => $sub->tenant->timezone,
                'status' => $sub->tenant->status,
            ] : null,
            'plan' => $sub->plan ? [
                'id' => $sub->plan->id,
                'name' => $sub->plan->name,
                'slug' => $sub->plan->slug,
                'description' => $sub->plan->description,
                'monthly_price' => (float) $sub->plan->monthly_price,
                'annual_price' => (float) $sub->plan->annual_price,
                'trial_days' => (int) $sub->plan->trial_days,
                'max_branches' => $sub->plan->max_branches,
                'max_staff' => $sub->plan->max_staff,
                'features' => [],
                'is_active' => (bool) $sub->plan->is_active,
                'sort_order' => (int) $sub->plan->sort_order,
            ] : null,
            'status' => $sub->status,
            'billing_cycle' => $sub->billing_cycle,
            'starts_at' => $sub->starts_at?->toIso8601String(),
            'ends_at' => $sub->ends_at?->toIso8601String(),
            'trial_ends_at' => $sub->trial_ends_at?->toIso8601String(),
            'cancelled_at' => $sub->cancelled_at?->toIso8601String(),
            'amount' => (float) $sub->amount,
            'currency' => $sub->currency,
        ];
    }
}
