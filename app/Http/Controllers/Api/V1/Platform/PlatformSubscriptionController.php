<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Platform;

use App\Http\Controllers\Controller;
use App\Models\Branch;
use App\Models\PlatformPayment;
use App\Models\Subscription;
use App\Models\SubscriptionHistory;
use App\Models\SubscriptionInvoice;
use App\Models\SubscriptionPlan;
use App\Models\User;
use App\Services\Billing\BillingStatuses;
use App\Services\Billing\SubscriptionLifecycleService;
use App\Support\ApiResponse;
use App\Support\AuditLogger;
use App\Support\TenantCategoryFilter;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class PlatformSubscriptionController extends Controller
{
    public function __construct(private readonly SubscriptionLifecycleService $lifecycle)
    {
    }

    public function index(Request $request): JsonResponse
    {
        $query = Subscription::query()->with(['tenant', 'plan.features']);

        if ($status = $request->string('status')->trim()->value()) {
            $query->where('status', $status);
        }

        if ($planId = $request->integer('plan_id')) {
            $query->where('subscription_plan_id', $planId);
        }

        if ($search = $request->string('search')->trim()->value()) {
            $query->whereHas('tenant', fn ($q) => $q->where('name', 'like', "%{$search}%")->orWhere('owner_email', 'like', "%{$search}%"));
        }

        TenantCategoryFilter::apply($query, $request->string('business_type')->trim()->value());

        $paginator = $query->latest('starts_at')->paginate(min(100, max(1, $request->integer('per_page', 15))));
        $categoryMap = TenantCategoryFilter::mapForTenants($paginator->getCollection()->pluck('tenant_id')->all());
        $paginator->getCollection()->transform(function (Subscription $sub) use ($categoryMap) {
            $data = $this->present($sub);
            $cat = $categoryMap[$sub->tenant_id] ?? ['code' => 'restaurant', 'name' => 'Restaurant & Cafe'];
            $data['business_type_code'] = $cat['code'];
            $data['business_type_name'] = $cat['name'];

            return $data;
        });

        return ApiResponse::paginated($paginator);
    }

    public function show(int $id): JsonResponse
    {
        $sub = Subscription::query()->with(['tenant', 'plan.features', 'pendingPlan'])->findOrFail($id);
        $tenant = $sub->tenant;
        $plan = $sub->plan;

        $histories = SubscriptionHistory::query()
            ->with(['fromPlan:id,name', 'toPlan:id,name', 'invoice:id,number,status,total', 'actor:id,name,email'])
            ->where('subscription_id', $sub->id)
            ->latest('effective_at')
            ->get()
            ->map(fn (SubscriptionHistory $h) => [
                'id' => $h->id,
                'change_type' => $h->change_type,
                'from_plan' => $h->fromPlan ? ['id' => $h->fromPlan->id, 'name' => $h->fromPlan->name] : null,
                'to_plan' => $h->toPlan ? ['id' => $h->toPlan->id, 'name' => $h->toPlan->name] : null,
                'billing_cycle' => $h->billing_cycle,
                'previous_amount' => $h->previous_amount !== null ? (float) $h->previous_amount : null,
                'new_amount' => (float) $h->new_amount,
                'currency' => $h->currency,
                'effective_at' => $h->effective_at?->toIso8601String(),
                'period_start' => $h->period_start?->toIso8601String(),
                'period_end' => $h->period_end?->toIso8601String(),
                'invoice' => $h->invoice ? [
                    'id' => $h->invoice->id,
                    'number' => $h->invoice->number,
                    'status' => $h->invoice->status,
                    'total' => (float) $h->invoice->total,
                ] : null,
                'actor' => $h->actor ? ['id' => $h->actor->id, 'name' => $h->actor->name] : null,
                'reason' => $h->reason,
            ]);

        $invoices = SubscriptionInvoice::query()
            ->where('tenant_id', $sub->tenant_id)
            ->latest('issued_at')
            ->limit(25)
            ->get()
            ->map(fn (SubscriptionInvoice $inv) => [
                'id' => $inv->id,
                'number' => $inv->number,
                'type' => $inv->type,
                'status' => $inv->status,
                'total' => (float) $inv->total,
                'amount_paid' => (float) $inv->amount_paid,
                'balance_due' => (float) $inv->balance_due,
                'currency' => $inv->currency,
                'issued_at' => $inv->issued_at?->toIso8601String(),
                'due_at' => $inv->due_at?->toIso8601String(),
                'paid_at' => $inv->paid_at?->toIso8601String(),
            ]);

        $payments = PlatformPayment::query()
            ->with('invoice:id,number')
            ->where('tenant_id', $sub->tenant_id)
            ->latest('created_at')
            ->limit(25)
            ->get()
            ->map(fn (PlatformPayment $p) => [
                'id' => $p->id,
                'reference' => $p->reference,
                'invoice_number' => $p->invoice?->number,
                'amount' => (float) $p->amount,
                'currency' => $p->currency,
                'method' => $p->method,
                'status' => $p->status,
                'paid_at' => $p->paid_at?->toIso8601String(),
                'created_at' => $p->created_at?->toIso8601String(),
            ]);

        $branchesUsed = Branch::query()->withoutGlobalScope('tenant')->where('tenant_id', $sub->tenant_id)->count();
        $staffUsed = User::query()->where('tenant_id', $sub->tenant_id)->where('is_active', true)->count();

        return ApiResponse::success([
            'subscription' => $this->present($sub),
            'tenant' => $tenant ? [
                'id' => $tenant->id,
                'name' => $tenant->name,
                'slug' => $tenant->slug,
                'owner_name' => $tenant->owner_name,
                'owner_email' => $tenant->owner_email,
                'billing_email' => $tenant->billing_email,
                'phone' => $tenant->phone,
                'billing_phone' => $tenant->billing_phone,
                'address' => $tenant->billing_address ?: $tenant->address,
                'status' => $tenant->status,
                'created_at' => $tenant->created_at?->toIso8601String(),
            ] : null,
            'usage' => [
                'branches_used' => $branchesUsed,
                'branches_limit' => $plan?->max_branches,
                'staff_used' => $staffUsed,
                'staff_limit' => $plan?->max_staff,
            ],
            'histories' => $histories,
            'invoices' => $invoices,
            'payments' => $payments,
        ]);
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

        $sub = DB::transaction(function () use ($validated, $plan, $starts, $ends, $amount, $request) {
            $sub = Subscription::query()->create([
                'tenant_id' => $validated['tenant_id'],
                'subscription_plan_id' => $plan->id,
                'status' => BillingStatuses::SUBSCRIPTION_ACTIVE,
                'billing_cycle' => $validated['billing_cycle'],
                'starts_at' => $starts,
                'ends_at' => $ends,
                'amount' => $amount,
                'currency' => 'NPR',
                'auto_renew' => true,
            ]);

            SubscriptionHistory::query()->create([
                'tenant_id' => $sub->tenant_id,
                'subscription_id' => $sub->id,
                'from_plan_id' => null,
                'to_plan_id' => $plan->id,
                'change_type' => 'initial',
                'billing_cycle' => $validated['billing_cycle'],
                'previous_amount' => null,
                'new_amount' => $amount,
                'currency' => $sub->currency,
                'effective_at' => $starts,
                'period_start' => $starts,
                'period_end' => $ends,
                'actor_id' => $request->user()?->id,
                'reason' => 'Assigned by platform administrator',
            ]);

            return $sub;
        });

        AuditLogger::log('subscription.created', "Assigned {$plan->name} plan", $sub, $validated, $request);

        return ApiResponse::created($this->present($sub->load(['tenant', 'plan.features'])));
    }

    public function renew(Request $request, int $id): JsonResponse
    {
        $sub = Subscription::query()->with('plan', 'tenant')->findOrFail($id);
        $activateImmediately = $request->boolean('activate_immediately', false);

        if ($activateImmediately) {
            $updated = DB::transaction(function () use ($sub, $request) {
                $locked = Subscription::query()->with('plan')->lockForUpdate()->findOrFail($sub->id);
                $base = $locked->ends_at && $locked->ends_at->isFuture() ? $locked->ends_at->copy() : now();
                $newEnd = $locked->billing_cycle === 'annual' ? $base->copy()->addYear() : $base->copy()->addMonth();
                $planPrice = $locked->billing_cycle === 'annual'
                    ? (float) ($locked->plan?->annual_price ?? $locked->amount)
                    : (float) ($locked->plan?->monthly_price ?? $locked->amount);

                $locked->update([
                    'status' => BillingStatuses::SUBSCRIPTION_ACTIVE,
                    'ends_at' => $newEnd,
                    'last_renewed_at' => now(),
                    'grace_ends_at' => null,
                    'past_due_at' => null,
                    'expired_at' => null,
                    'cancelled_at' => null,
                ]);

                SubscriptionHistory::query()->create([
                    'tenant_id' => $locked->tenant_id,
                    'subscription_id' => $locked->id,
                    'from_plan_id' => $locked->subscription_plan_id,
                    'to_plan_id' => $locked->subscription_plan_id,
                    'change_type' => 'renewal',
                    'billing_cycle' => $locked->billing_cycle,
                    'previous_amount' => $locked->amount,
                    'new_amount' => $planPrice,
                    'currency' => $locked->currency,
                    'effective_at' => now(),
                    'period_start' => $base,
                    'period_end' => $newEnd,
                    'actor_id' => $request->user()?->id,
                    'reason' => $request->string('reason')->trim()->value() ?: 'Complimentary / immediate admin renewal',
                ]);

                return $locked->refresh()->load(['tenant', 'plan.features']);
            });

            AuditLogger::log('subscription.renewed_immediate', "Immediately renewed subscription #{$sub->id}", $updated, [], $request);

            return ApiResponse::success($this->present($updated), 'Subscription renewed.');
        }

        $invoice = $this->lifecycle->createRenewalInvoice($sub, $request->user());
        AuditLogger::log(
            'subscription.renewal_invoiced',
            $invoice ? "Generated renewal invoice {$invoice->number} for subscription #{$sub->id}" : "Renewal invoice already exists for subscription #{$sub->id}",
            $invoice ?? $sub,
            [],
            $request,
        );

        return ApiResponse::success(
            $this->present($sub->refresh()->load(['tenant', 'plan.features'])),
            $invoice ? "Renewal invoice {$invoice->number} generated. Subscription extends once paid." : 'Renewal invoice already exists for the current period.',
        );
    }

    public function extend(Request $request, int $id): JsonResponse
    {
        $validated = $request->validate([
            'days' => ['required', 'integer', 'min:1', 'max:365'],
            'reason' => ['required', 'string', 'max:255'],
        ]);

        $sub = DB::transaction(function () use ($id, $validated, $request) {
            $locked = Subscription::query()->with(['tenant', 'plan.features'])->lockForUpdate()->findOrFail($id);
            $base = $locked->ends_at && $locked->ends_at->isFuture() ? $locked->ends_at->copy() : now();
            $newEnd = $base->addDays((int) $validated['days']);

            $locked->update([
                'ends_at' => $newEnd,
                'status' => $locked->status === BillingStatuses::SUBSCRIPTION_EXPIRED ? BillingStatuses::SUBSCRIPTION_ACTIVE : $locked->status,
                'grace_ends_at' => $locked->grace_ends_at ? $locked->grace_ends_at->copy()->addDays((int) $validated['days']) : null,
                'expired_at' => null,
            ]);

            SubscriptionHistory::query()->create([
                'tenant_id' => $locked->tenant_id,
                'subscription_id' => $locked->id,
                'from_plan_id' => $locked->subscription_plan_id,
                'to_plan_id' => $locked->subscription_plan_id,
                'change_type' => 'extension',
                'billing_cycle' => $locked->billing_cycle,
                'previous_amount' => $locked->amount,
                'new_amount' => $locked->amount,
                'currency' => $locked->currency,
                'effective_at' => now(),
                'period_start' => $locked->starts_at,
                'period_end' => $newEnd,
                'actor_id' => $request->user()?->id,
                'reason' => "Extended by {$validated['days']} day(s): {$validated['reason']}",
            ]);

            return $locked->refresh()->load(['tenant', 'plan.features']);
        });

        AuditLogger::log('subscription.extended', "Extended subscription #{$sub->id} by {$validated['days']} days", $sub, $validated, $request);

        return ApiResponse::success($this->present($sub), 'Subscription extended.');
    }

    public function suspend(Request $request, int $id): JsonResponse
    {
        $validated = $request->validate(['reason' => ['required', 'string', 'max:255']]);

        $sub = DB::transaction(function () use ($id, $validated, $request) {
            $locked = Subscription::query()->with(['tenant', 'plan.features'])->lockForUpdate()->findOrFail($id);
            $locked->update([
                'status' => BillingStatuses::SUBSCRIPTION_SUSPENDED,
                'suspended_at' => now(),
                'cancel_reason' => $validated['reason'],
            ]);

            SubscriptionHistory::query()->create([
                'tenant_id' => $locked->tenant_id,
                'subscription_id' => $locked->id,
                'from_plan_id' => $locked->subscription_plan_id,
                'to_plan_id' => $locked->subscription_plan_id,
                'change_type' => 'suspension',
                'billing_cycle' => $locked->billing_cycle,
                'previous_amount' => $locked->amount,
                'new_amount' => $locked->amount,
                'currency' => $locked->currency,
                'effective_at' => now(),
                'actor_id' => $request->user()?->id,
                'reason' => $validated['reason'],
            ]);

            return $locked->refresh()->load(['tenant', 'plan.features']);
        });

        AuditLogger::log('subscription.suspended', "Suspended subscription #{$sub->id}", $sub, $validated, $request);

        return ApiResponse::success($this->present($sub), 'Subscription suspended.');
    }

    public function reactivate(Request $request, int $id): JsonResponse
    {
        $validated = $request->validate(['reason' => ['nullable', 'string', 'max:255']]);

        $sub = DB::transaction(function () use ($id, $validated, $request) {
            $locked = Subscription::query()->with(['tenant', 'plan.features'])->lockForUpdate()->findOrFail($id);
            $endsAt = $locked->ends_at && $locked->ends_at->isFuture()
                ? $locked->ends_at
                : ($locked->billing_cycle === 'annual' ? now()->addYear() : now()->addMonth());

            $locked->update([
                'status' => BillingStatuses::SUBSCRIPTION_ACTIVE,
                'ends_at' => $endsAt,
                'suspended_at' => null,
                'cancelled_at' => null,
                'past_due_at' => null,
                'expired_at' => null,
                'grace_ends_at' => null,
                'auto_renew' => true,
            ]);

            SubscriptionHistory::query()->create([
                'tenant_id' => $locked->tenant_id,
                'subscription_id' => $locked->id,
                'from_plan_id' => $locked->subscription_plan_id,
                'to_plan_id' => $locked->subscription_plan_id,
                'change_type' => 'reactivation',
                'billing_cycle' => $locked->billing_cycle,
                'previous_amount' => $locked->amount,
                'new_amount' => $locked->amount,
                'currency' => $locked->currency,
                'effective_at' => now(),
                'period_start' => $locked->starts_at,
                'period_end' => $endsAt,
                'actor_id' => $request->user()?->id,
                'reason' => $validated['reason'] ?? 'Reactivated by platform administrator',
            ]);

            return $locked->refresh()->load(['tenant', 'plan.features']);
        });

        AuditLogger::log('subscription.reactivated', "Reactivated subscription #{$sub->id}", $sub, $validated, $request);

        return ApiResponse::success($this->present($sub), 'Subscription reactivated.');
    }

    public function cancel(Request $request, int $id): JsonResponse
    {
        $validated = $request->validate(['reason' => ['nullable', 'string', 'max:255']]);
        $sub = DB::transaction(function () use ($id, $validated, $request) {
            $locked = Subscription::query()->with(['tenant', 'plan.features'])->lockForUpdate()->findOrFail($id);

            $locked->update([
                'status' => BillingStatuses::SUBSCRIPTION_CANCELLED,
                'cancelled_at' => now(),
                'cancel_reason' => $validated['reason'] ?? null,
                'auto_renew' => false,
            ]);

            SubscriptionHistory::query()->create([
                'tenant_id' => $locked->tenant_id,
                'subscription_id' => $locked->id,
                'from_plan_id' => $locked->subscription_plan_id,
                'to_plan_id' => $locked->subscription_plan_id,
                'change_type' => 'cancellation',
                'billing_cycle' => $locked->billing_cycle,
                'previous_amount' => $locked->amount,
                'new_amount' => $locked->amount,
                'currency' => $locked->currency,
                'effective_at' => now(),
                'actor_id' => $request->user()?->id,
                'reason' => $validated['reason'] ?? 'Cancelled by platform administrator',
            ]);

            return $locked->refresh()->load(['tenant', 'plan.features']);
        });

        AuditLogger::log('subscription.cancelled', "Cancelled subscription #{$sub->id}", $sub, $validated, $request);

        return ApiResponse::success($this->present($sub), 'Subscription cancelled.');
    }

    public function changePlan(Request $request, int $id): JsonResponse
    {
        $validated = $request->validate([
            'plan_id' => ['required', 'exists:subscription_plans,id'],
            'billing_cycle' => ['required', 'in:monthly,annual'],
            'immediate' => ['sometimes', 'boolean'],
            'reason' => ['nullable', 'string', 'max:255'],
        ]);

        $sub = Subscription::query()->with('tenant', 'plan')->findOrFail($id);
        $plan = SubscriptionPlan::query()->findOrFail($validated['plan_id']);
        $amount = $validated['billing_cycle'] === 'annual' ? $plan->annual_price : $plan->monthly_price;

        if ($request->boolean('immediate', true)) {
            $updated = DB::transaction(function () use ($sub, $plan, $validated, $amount, $request) {
                $locked = Subscription::query()->lockForUpdate()->findOrFail($sub->id);
                $oldPlanId = $locked->subscription_plan_id;
                $oldAmount = $locked->amount;

                $locked->update([
                    'subscription_plan_id' => $plan->id,
                    'billing_cycle' => $validated['billing_cycle'],
                    'amount' => $amount,
                    'status' => BillingStatuses::SUBSCRIPTION_ACTIVE,
                    'pending_plan_id' => null,
                    'pending_billing_cycle' => null,
                    'pending_effective_at' => null,
                ]);

                SubscriptionHistory::query()->create([
                    'tenant_id' => $locked->tenant_id,
                    'subscription_id' => $locked->id,
                    'from_plan_id' => $oldPlanId,
                    'to_plan_id' => $plan->id,
                    'change_type' => 'admin_change',
                    'billing_cycle' => $validated['billing_cycle'],
                    'previous_amount' => $oldAmount,
                    'new_amount' => $amount,
                    'currency' => $locked->currency,
                    'effective_at' => now(),
                    'period_start' => $locked->starts_at,
                    'period_end' => $locked->ends_at,
                    'actor_id' => $request->user()?->id,
                    'reason' => $validated['reason'] ?? 'Plan changed by platform administrator',
                ]);

                return $locked->refresh()->load(['tenant', 'plan.features']);
            });

            AuditLogger::log('plan.changed', "Changed subscription #{$sub->id} to {$plan->name}", $updated, $validated, $request);

            return ApiResponse::success($this->present($updated), 'Subscription plan updated.');
        }

        $result = $this->lifecycle->requestPlanChange($sub->tenant, $plan, $validated['billing_cycle'], $request->user(), false);

        return ApiResponse::success($this->present($sub->refresh()->load(['tenant', 'plan.features'])), 'Plan change processed.');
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
                'features' => $sub->plan->relationLoaded('features') ? $sub->plan->features : [],
                'is_active' => (bool) $sub->plan->is_active,
                'sort_order' => (int) $sub->plan->sort_order,
            ] : null,
            'status' => $sub->status,
            'billing_cycle' => $sub->billing_cycle,
            'starts_at' => $sub->starts_at?->toIso8601String(),
            'ends_at' => $sub->ends_at?->toIso8601String(),
            'trial_ends_at' => $sub->trial_ends_at?->toIso8601String(),
            'grace_ends_at' => $sub->grace_ends_at?->toIso8601String(),
            'cancelled_at' => $sub->cancelled_at?->toIso8601String(),
            'pending_plan_id' => $sub->pending_plan_id,
            'pending_billing_cycle' => $sub->pending_billing_cycle,
            'pending_effective_at' => $sub->pending_effective_at?->toIso8601String(),
            'amount' => (float) $sub->amount,
            'currency' => $sub->currency,
        ];
    }
}
