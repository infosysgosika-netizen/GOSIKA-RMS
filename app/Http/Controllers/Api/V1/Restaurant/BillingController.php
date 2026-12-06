<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Restaurant;

use App\Http\Controllers\Controller;
use App\Models\Branch;
use App\Models\EsewaGatewayConfiguration;
use App\Models\EsewaPaymentTransaction;
use App\Models\PlatformPayment;
use App\Models\PlanFeature;
use App\Models\Subscription;
use App\Models\SubscriptionInvoice;
use App\Models\SubscriptionPlan;
use App\Models\User;
use App\Services\Esewa\EsewaPaymentService;
use App\Support\ApiResponse;
use App\Support\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class BillingController extends Controller
{
    public function __construct(private readonly EsewaPaymentService $esewaPayments)
    {
    }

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
        $listPrice = (float) ($validated['billing_cycle'] === 'annual' ? $plan->annual_price : $plan->monthly_price);
        $credit = $this->proratedCredit($sub, $listPrice);
        $amount = round(max(0, $listPrice - $credit), 2);
        $configuration = EsewaGatewayConfiguration::query()->where('owner_key', 'platform')->first();

        if ($amount > 0 && (
            ! $configuration?->enabled
            || ! $configuration->epay_enabled
            || ! $configuration->epay_secret_key
        )) {
            return ApiResponse::error('Platform ePay is not configured for subscription payments.', 422);
        }

        $invoice = DB::transaction(function () use ($tenantId, $sub, $plan, $validated, $amount, $credit, $listPrice) {
            return SubscriptionInvoice::query()->create([
                'tenant_id' => $tenantId,
                'subscription_id' => $sub?->id,
                'number' => 'INV-'.now()->format('Ym').'-'.strtoupper(Str::random(5)),
                'amount' => $amount,
                'tax_amount' => 0,
                'total' => $amount,
                'currency' => $sub?->currency ?? 'NPR',
                'status' => 'open',
                'issued_at' => now(),
                'due_at' => now()->addDays(7),
                'line_items' => [[
                    'description' => "{$plan->name} plan — {$validated['billing_cycle']}",
                    'amount' => $amount,
                    'list_price' => $listPrice,
                    'proration_credit' => $credit,
                    'plan_id' => $plan->id,
                    'billing_cycle' => $validated['billing_cycle'],
                ]],
            ]);
        });

        if ($amount <= 0) {
            $subscription = $sub ?? Subscription::query()->create([
                'tenant_id' => $tenantId,
                'subscription_plan_id' => $plan->id,
                'status' => 'trialing',
                'billing_cycle' => $validated['billing_cycle'],
                'starts_at' => now(),
                'ends_at' => now(),
                'amount' => 0,
                'currency' => $invoice->currency,
                'auto_renew' => true,
            ]);
            $invoice->update([
                'subscription_id' => $subscription->id,
                'status' => 'paid',
                'paid_at' => now(),
            ]);
            $subscription->update([
                'subscription_plan_id' => $plan->id,
                'status' => 'active',
                'billing_cycle' => $validated['billing_cycle'],
                'amount' => 0,
                'starts_at' => now(),
                'ends_at' => $validated['billing_cycle'] === 'annual' ? now()->addYear() : now()->addMonth(),
            ]);
        }

        $payment = $amount > 0 ? $this->startInvoicePayment($invoice) : null;
        AuditLogger::log('plan.payment_requested', "Created invoice {$invoice->number} for {$plan->name}", $invoice, $validated, $request);

        return ApiResponse::created([
            'invoice' => [
                'id' => $invoice->id,
                'invoice_number' => $invoice->number,
                'amount' => (float) $invoice->total,
                'currency' => $invoice->currency,
                'status' => $invoice->status,
                'proration_credit' => $credit,
            ],
            'payment' => $payment,
        ], 'Invoice created. Complete payment to activate the plan.');
    }

    public function payInvoice(Request $request, int $id): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $invoice = SubscriptionInvoice::query()->where('tenant_id', $tenantId)->findOrFail($id);
        if ($invoice->status === 'paid') {
            return ApiResponse::error('This invoice has already been paid.', 422);
        }

        return ApiResponse::success([
            'invoice' => ['id' => $invoice->id, 'invoice_number' => $invoice->number],
            'payment' => $this->startInvoicePayment($invoice),
        ], 'Continue to eSewa to complete payment.');
    }

    private function startInvoicePayment(SubscriptionInvoice $invoice): array
    {
        $configuration = EsewaGatewayConfiguration::query()->where('owner_key', 'platform')->first();
        if (! $configuration?->enabled || ! $configuration->epay_enabled || ! $configuration->epay_secret_key) {
            throw ValidationException::withMessages([
                'payment' => ['Platform ePay is not configured for subscription payments.'],
            ]);
        }

        $returnUrl = url('/app/billing?invoice='.$invoice->id);
        $transaction = DB::transaction(function () use ($invoice, $configuration, $returnUrl) {
            $lockedInvoice = SubscriptionInvoice::query()
                ->where('tenant_id', $invoice->tenant_id)
                ->lockForUpdate()
                ->findOrFail($invoice->id);
            if ($lockedInvoice->status === 'paid') {
                throw ValidationException::withMessages(['invoice' => ['This invoice has already been paid.']]);
            }

            $transaction = EsewaPaymentTransaction::query()
                ->where('payment_owner_type', 'platform')
                ->where('payable_type', SubscriptionInvoice::class)
                ->where('payable_id', $lockedInvoice->id)
                ->where('status', 'pending')
                ->where('created_at', '>=', now()->subMinutes(5))
                ->latest('id')
                ->first();

            if ($transaction) {
                return $transaction;
            }

            EsewaPaymentTransaction::query()
                ->where('payment_owner_type', 'platform')
                ->where('payable_type', SubscriptionInvoice::class)
                ->where('payable_id', $lockedInvoice->id)
                ->where('status', 'pending')
                ->update(['status' => 'failed']);

            $transaction = $this->esewaPayments->createTransaction(
                $configuration,
                'platform',
                null,
                SubscriptionInvoice::class,
                $lockedInvoice->id,
                'epay',
                (float) $lockedInvoice->total,
                $lockedInvoice->currency,
                $returnUrl,
            );
            PlatformPayment::query()->create([
                'tenant_id' => $lockedInvoice->tenant_id,
                'subscription_id' => $lockedInvoice->subscription_id,
                'subscription_invoice_id' => $lockedInvoice->id,
                'reference' => 'PAY-'.now()->format('Ymd').'-'.strtoupper(Str::random(8)),
                'amount' => $lockedInvoice->total,
                'currency' => $lockedInvoice->currency,
                'method' => 'esewa',
                'status' => 'pending',
                'gateway' => 'esewa',
                'gateway_reference' => $transaction->transaction_uuid,
            ]);

            return $transaction;
        });

        return $this->esewaPayments->startEpay(
            $transaction,
            route('esewa.epay.success', ['transaction_uuid' => $transaction->transaction_uuid]),
            route('esewa.epay.failure', ['transaction_uuid' => $transaction->transaction_uuid]),
        ) + ['transaction_uuid' => $transaction->transaction_uuid];
    }

    private function proratedCredit(?Subscription $subscription, float $newPrice): float
    {
        if (! $subscription
            || (float) $subscription->amount >= $newPrice
            || ! $subscription->starts_at
            || ! $subscription->ends_at
            || ! $subscription->ends_at->isFuture()) {
            return 0;
        }

        $duration = $subscription->starts_at->diffInSeconds($subscription->ends_at);
        if ($duration <= 0) {
            return 0;
        }

        $remaining = now()->diffInSeconds($subscription->ends_at);

        return round((float) $subscription->amount * min(1, $remaining / $duration), 2);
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
