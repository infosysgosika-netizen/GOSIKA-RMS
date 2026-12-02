<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Restaurant;

use App\Http\Controllers\Controller;
use App\Models\Branch;
use App\Models\PlanFeature;
use App\Models\Subscription;
use App\Models\SubscriptionInvoice;
use App\Models\SubscriptionPlan;
use App\Models\User;
use App\Support\ApiResponse;
use App\Support\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class BillingController extends Controller
{
    public function show(): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');

        return ApiResponse::success($this->payload($tenantId));
    }

    public function changePlan(Request $request): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $validated = $request->validate([
            'plan_id' => ['required', 'exists:subscription_plans,id'],
            'billing_cycle' => ['required', 'in:monthly,annual'],
        ]);

        $plan = SubscriptionPlan::query()->findOrFail($validated['plan_id']);
        $sub = Subscription::query()->where('tenant_id', $tenantId)->latest('starts_at')->first();
        $amount = $validated['billing_cycle'] === 'annual' ? $plan->annual_price : $plan->monthly_price;

        if ($sub) {
            $sub->update([
                'subscription_plan_id' => $plan->id,
                'billing_cycle' => $validated['billing_cycle'],
                'amount' => $amount,
                'status' => 'active',
                'ends_at' => $validated['billing_cycle'] === 'annual' ? now()->addYear() : now()->addMonth(),
            ]);
        } else {
            $sub = Subscription::query()->create([
                'tenant_id' => $tenantId,
                'subscription_plan_id' => $plan->id,
                'status' => 'active',
                'billing_cycle' => $validated['billing_cycle'],
                'starts_at' => now(),
                'ends_at' => $validated['billing_cycle'] === 'annual' ? now()->addYear() : now()->addMonth(),
                'amount' => $amount,
                'currency' => 'NPR',
                'auto_renew' => true,
            ]);
        }

        SubscriptionInvoice::query()->create([
            'tenant_id' => $tenantId,
            'subscription_id' => $sub->id,
            'number' => 'INV-'.now()->format('Ym').'-'.strtoupper(Str::random(5)),
            'amount' => $amount,
            'tax_amount' => 0,
            'total' => $amount,
            'currency' => $sub->currency,
            'status' => 'open',
            'issued_at' => now(),
            'due_at' => now()->addDays(7),
            'line_items' => [['description' => "{$plan->name} plan — {$validated['billing_cycle']}", 'amount' => (float) $amount]],
        ]);

        AuditLogger::log('plan.changed', "Tenant switched to {$plan->name} ({$validated['billing_cycle']})", $sub, $validated, $request);

        return ApiResponse::success($this->payload($tenantId), 'Subscription plan updated.');
    }

    private function payload(int $tenantId): array
    {
        $sub = Subscription::query()
            ->with('plan.features')
            ->where('tenant_id', $tenantId)
            ->latest('starts_at')
            ->first();

        $plans = SubscriptionPlan::query()
            ->with('features')
            ->where('is_active', true)
            ->orderBy('sort_order')
            ->get()
            ->map(fn (SubscriptionPlan $p) => $this->presentPlan($p))
            ->values();

        $invoices = SubscriptionInvoice::query()
            ->where('tenant_id', $tenantId)
            ->latest('issued_at')
            ->limit(20)
            ->get()
            ->map(fn (SubscriptionInvoice $inv) => [
                'id' => $inv->id,
                'invoice_number' => $inv->number,
                'amount' => (float) $inv->total,
                'currency' => $inv->currency,
                'status' => $inv->status,
                'issued_at' => $inv->issued_at?->toIso8601String(),
                'due_at' => $inv->due_at?->toIso8601String(),
                'paid_at' => $inv->paid_at?->toIso8601String(),
            ])
            ->values();

        return [
            'subscription' => $sub ? [
                'id' => $sub->id,
                'tenant_id' => $sub->tenant_id,
                'plan' => $sub->plan ? $this->presentPlan($sub->plan) : null,
                'status' => $sub->status,
                'billing_cycle' => $sub->billing_cycle,
                'starts_at' => $sub->starts_at?->toIso8601String(),
                'ends_at' => $sub->ends_at?->toIso8601String(),
                'trial_ends_at' => $sub->trial_ends_at?->toIso8601String(),
                'cancelled_at' => $sub->cancelled_at?->toIso8601String(),
                'amount' => (float) $sub->amount,
                'currency' => $sub->currency,
            ] : null,
            'plans' => $plans,
            'invoices' => $invoices,
            'usage' => [
                'branches_used' => Branch::query()->where('tenant_id', $tenantId)->count(),
                'branches_limit' => $sub?->plan?->max_branches,
                'staff_used' => User::query()->where('tenant_id', $tenantId)->where('is_active', true)->count(),
                'staff_limit' => $sub?->plan?->max_staff,
            ],
        ];
    }

    private function presentPlan(SubscriptionPlan $plan): array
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
            'features' => $plan->features->map(fn (PlanFeature $f) => [
                'key' => $f->key,
                'label' => $f->label,
                'limit_type' => $f->limit_type,
                'limit_value' => $f->limit_value,
            ])->values(),
        ];
    }
}
