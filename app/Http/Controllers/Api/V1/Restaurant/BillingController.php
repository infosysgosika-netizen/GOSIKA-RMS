<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Restaurant;

use App\Http\Controllers\Controller;
use App\Models\Branch;
use App\Models\BusinessType;
use App\Models\EsewaGatewayConfiguration;
use App\Models\EsewaPaymentTransaction;
use App\Models\PlatformPayment;
use App\Models\PlanFeature;
use App\Models\Subscription;
use App\Models\SubscriptionChangeRequest;
use App\Models\SubscriptionHistory;
use App\Models\SubscriptionInvoice;
use App\Models\SubscriptionPlan;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Billing\BillingStatuses;
use App\Services\Billing\InvoicePdfService;
use App\Services\Billing\InvoiceService;
use App\Services\Billing\SubscriptionLifecycleService;
use App\Services\BusinessModuleService;
use App\Services\Esewa\EsewaPaymentService;
use App\Support\ApiResponse;
use App\Support\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class BillingController extends Controller
{
    public function __construct(
        private readonly EsewaPaymentService $esewaPayments,
        private readonly SubscriptionLifecycleService $lifecycle,
        private readonly InvoiceService $invoiceService,
        private readonly InvoicePdfService $invoicePdf,
        private readonly BusinessModuleService $businessModules,
    ) {
    }

    public function show(): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');

        return ApiResponse::success($this->payload($tenantId));
    }

    public function previewPlanChange(Request $request): JsonResponse
    {
        $tenant = Tenant::query()->findOrFail((int) app('currentTenantId'));
        $validated = $request->validate([
            'plan_id' => ['required', 'exists:subscription_plans,id'],
            'billing_cycle' => ['required', 'in:monthly,annual'],
        ]);

        $plan = SubscriptionPlan::query()
            ->where('is_active', true)
            ->where('is_archived', false)
            ->findOrFail($validated['plan_id']);

        $this->ensurePlanMatchesTenantCategory($tenant, $plan);

        return ApiResponse::success(
            $this->lifecycle->previewPlanChange($tenant, $plan, $validated['billing_cycle']),
        );
    }

    public function changePlan(Request $request): JsonResponse
    {
        $tenant = Tenant::query()->findOrFail((int) app('currentTenantId'));
        $validated = $request->validate([
            'plan_id' => ['required', 'exists:subscription_plans,id'],
            'billing_cycle' => ['required', 'in:monthly,annual'],
        ]);

        $plan = SubscriptionPlan::query()
            ->where('is_active', true)
            ->where('is_archived', false)
            ->findOrFail($validated['plan_id']);

        $this->ensurePlanMatchesTenantCategory($tenant, $plan);

        $result = $this->lifecycle->requestPlanChange($tenant, $plan, $validated['billing_cycle'], $request->user());

        if (($result['status'] ?? null) === 'pending_payment' && isset($result['invoice'])) {
            /** @var SubscriptionInvoice $invoice */
            $invoice = $result['invoice'];
            $payment = null;
            if ((float) $invoice->balance_due > 0 && $invoice->status !== BillingStatuses::INVOICE_PAID) {
                $payment = $this->startInvoicePayment($invoice);
            }

            AuditLogger::log(
                'plan.payment_requested',
                "Requested plan change to {$plan->name} ({$validated['billing_cycle']}) with invoice {$invoice->number}",
                $invoice,
                $validated,
                $request,
            );

            return ApiResponse::created([
                'status' => 'pending_payment',
                'idempotent' => (bool) ($result['idempotent'] ?? false),
                'invoice' => $this->presentInvoiceSummary($invoice),
                'payment' => $payment,
                'change_request' => $result['change_request'] ?? null,
                'preview' => $result['preview'] ?? null,
            ], 'Invoice ready. Complete payment to activate the plan.');
        }

        return ApiResponse::success([
            'status' => $result['status'] ?? 'applied',
            'subscription' => $result['subscription'] ?? null,
            'change_request' => $result['change_request'] ?? null,
            'invoice' => isset($result['invoice']) ? $this->presentInvoiceSummary($result['invoice']) : null,
            'preview' => $result['preview'] ?? null,
        ], ($result['status'] ?? '') === 'scheduled' ? 'Downgrade scheduled for the end of your current billing period.' : 'Plan updated.');
    }

    public function invoices(Request $request): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $query = SubscriptionInvoice::query()->where('tenant_id', $tenantId);

        if ($status = $request->string('status')->trim()->value()) {
            $query->where('status', $status);
        }

        if ($type = $request->string('type')->trim()->value()) {
            $query->where('type', $type);
        }

        if ($search = $request->string('search')->trim()->value()) {
            $query->where(fn ($q) => $q->where('number', 'like', "%{$search}%")->orWhere('notes', 'like', "%{$search}%"));
        }

        $paginator = $query->latest('issued_at')->paginate(min(100, max(1, $request->integer('per_page', 15))));
        $paginator->getCollection()->transform(fn (SubscriptionInvoice $inv) => $this->presentInvoiceSummary($inv));

        return ApiResponse::paginated($paginator);
    }

    public function showInvoice(int $id): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $invoice = SubscriptionInvoice::query()->where('tenant_id', $tenantId)->findOrFail($id);

        return ApiResponse::success($this->invoiceService->presentInvoiceDetail($invoice));
    }

    public function printInvoice(int $id): Response
    {
        $tenantId = (int) app('currentTenantId');
        $invoice = SubscriptionInvoice::query()->where('tenant_id', $tenantId)->findOrFail($id);

        return response($this->invoicePdf->renderHtml($invoice), 200, [
            'Content-Type' => 'text/html; charset=UTF-8',
        ]);
    }

    public function downloadPdf(int $id): Response
    {
        $tenantId = (int) app('currentTenantId');
        $invoice = SubscriptionInvoice::query()->where('tenant_id', $tenantId)->findOrFail($id);
        $pdf = $this->invoicePdf->generatePdf($invoice);

        return response($pdf, 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'attachment; filename="invoice-'.$invoice->number.'.pdf"',
            'Content-Length' => (string) strlen($pdf),
        ]);
    }

    public function payInvoice(Request $request, int $id): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');

        $invoice = SubscriptionInvoice::query()->where('tenant_id', $tenantId)->findOrFail($id);

        if (in_array($invoice->status, [
            BillingStatuses::INVOICE_PAID,
            BillingStatuses::INVOICE_CANCELLED,
            BillingStatuses::INVOICE_REFUNDED,
        ], true)) {
            return ApiResponse::error("Invoices with status '{$invoice->status}' cannot be paid.", 422);
        }

        return ApiResponse::success([
            'invoice' => $this->presentInvoiceSummary($invoice),
            'payment' => $this->startInvoicePayment($invoice),
        ], 'Continue to eSewa to complete payment.');
    }

    public function payments(Request $request): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $query = PlatformPayment::query()
            ->with('invoice:id,number')
            ->where('tenant_id', $tenantId);

        if ($status = $request->string('status')->trim()->value()) {
            $query->where('status', $status);
        }

        $paginator = $query->latest('created_at')->paginate(min(100, max(1, $request->integer('per_page', 15))));
        $paginator->getCollection()->transform(fn (PlatformPayment $p) => [
            'id' => $p->id,
            'reference' => $p->reference,
            'invoice_id' => $p->subscription_invoice_id,
            'invoice_number' => $p->invoice?->number,
            'amount' => (float) $p->amount,
            'refunded_amount' => (float) $p->refunded_amount,
            'currency' => $p->currency,
            'method' => $p->method,
            'gateway' => $p->gateway,
            'gateway_reference' => $p->gateway_reference,
            'transaction_uuid' => $p->transaction_uuid,
            'status' => $p->status,
            'paid_at' => $p->paid_at?->toIso8601String(),
            'created_at' => $p->created_at?->toIso8601String(),
        ]);

        return ApiResponse::paginated($paginator);
    }

    public function history(Request $request): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $paginator = SubscriptionHistory::query()
            ->with(['fromPlan:id,name,slug', 'toPlan:id,name,slug', 'invoice:id,number'])
            ->where('tenant_id', $tenantId)
            ->latest('effective_at')
            ->paginate(min(100, max(1, $request->integer('per_page', 20))));

        $paginator->getCollection()->transform(fn (SubscriptionHistory $h) => [
            'id' => $h->id,
            'change_type' => $h->change_type,
            'billing_cycle' => $h->billing_cycle,
            'from_plan' => $h->fromPlan ? ['id' => $h->fromPlan->id, 'name' => $h->fromPlan->name] : null,
            'to_plan' => $h->toPlan ? ['id' => $h->toPlan->id, 'name' => $h->toPlan->name] : null,
            'previous_amount' => $h->previous_amount !== null ? (float) $h->previous_amount : null,
            'new_amount' => (float) $h->new_amount,
            'currency' => $h->currency,
            'effective_at' => $h->effective_at?->toIso8601String(),
            'period_start' => $h->period_start?->toIso8601String(),
            'period_end' => $h->period_end?->toIso8601String(),
            'invoice_number' => $h->invoice?->number,
            'reason' => $h->reason,
        ]);

        return ApiResponse::paginated($paginator);
    }

    public function billingProfile(): JsonResponse
    {
        $tenant = Tenant::query()->findOrFail((int) app('currentTenantId'));

        return ApiResponse::success($this->presentBillingProfile($tenant));
    }

    public function updateBillingProfile(Request $request): JsonResponse
    {
        $tenant = Tenant::query()->findOrFail((int) app('currentTenantId'));
        $validated = $request->validate([
            'billing_name' => ['nullable', 'string', 'max:150'],
            'billing_email' => ['nullable', 'email', 'max:254'],
            'billing_phone' => ['nullable', 'string', 'max:32'],
            'billing_address' => ['nullable', 'string', 'max:255'],
            'tax_number' => ['nullable', 'string', 'max:64'],
        ]);

        $tenant->update($validated);
        AuditLogger::log('billing_profile.updated', "Updated billing profile for {$tenant->name}", $tenant, $validated, $request);

        return ApiResponse::success($this->presentBillingProfile($tenant->refresh()), 'Billing profile updated.');
    }

    private function startInvoicePayment(SubscriptionInvoice $invoice): array
    {
        $configuration = EsewaGatewayConfiguration::query()->where('owner_key', 'platform')->first();
        if (! $configuration?->enabled || ! $configuration->epay_enabled || ! $configuration->epaySecretForEnvironment()) {
            throw ValidationException::withMessages([
                'payment' => ['Platform eSewa ePay is not configured for subscription payments.'],
            ]);
        }

        $returnUrl = url('/app/billing?invoice=' . $invoice->id);
        $payableAmount = (float) ($invoice->balance_due > 0 ? $invoice->balance_due : $invoice->total);

        $transaction = DB::transaction(function () use ($invoice, $configuration, $returnUrl, $payableAmount) {
            $lockedInvoice = SubscriptionInvoice::query()
                ->where('tenant_id', $invoice->tenant_id)
                ->lockForUpdate()
                ->findOrFail($invoice->id);

            if (in_array($lockedInvoice->status, [
                BillingStatuses::INVOICE_PAID,
                BillingStatuses::INVOICE_CANCELLED,
                BillingStatuses::INVOICE_REFUNDED,
            ], true)) {
                throw ValidationException::withMessages([
                    'invoice' => ["Invoices with status '{$lockedInvoice->status}' cannot be paid."],
                ]);
            }

            $transaction = EsewaPaymentTransaction::query()
                ->where('payment_owner_type', 'platform')
                ->where('payable_type', SubscriptionInvoice::class)
                ->where('payable_id', $lockedInvoice->id)
                ->where('gateway_flow', 'epay')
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
                ->where('gateway_flow', 'epay')
                ->where('status', 'pending')
                ->update(['status' => 'failed']);

            $transaction = $this->esewaPayments->createTransaction(
                $configuration,
                'platform',
                null,
                SubscriptionInvoice::class,
                $lockedInvoice->id,
                $payableAmount,
                $lockedInvoice->currency ?: 'NPR',
                $returnUrl,
            );

            PlatformPayment::query()->create([
                'tenant_id' => $lockedInvoice->tenant_id,
                'subscription_id' => $lockedInvoice->subscription_id,
                'subscription_invoice_id' => $lockedInvoice->id,
                'reference' => 'PAY-' . now()->format('Ymd') . '-' . strtoupper(Str::random(8)),
                'amount' => $payableAmount,
                'refunded_amount' => 0,
                'currency' => $lockedInvoice->currency ?: 'NPR',
                'method' => 'esewa',
                'status' => BillingStatuses::PAYMENT_PENDING,
                'gateway' => 'esewa',
                'gateway_reference' => $transaction->transaction_uuid,
                'transaction_uuid' => $transaction->transaction_uuid,
            ]);

            return $transaction;
        });

        return $this->esewaPayments->startEpay(
            $transaction,
            route('esewa.epay.success', ['transaction_uuid' => $transaction->transaction_uuid]),
            route('esewa.epay.failure', ['transaction_uuid' => $transaction->transaction_uuid]),
        ) + ['flow' => 'epay', 'transaction_uuid' => $transaction->transaction_uuid];
    }

    private function ensurePlanMatchesTenantCategory(Tenant $tenant, SubscriptionPlan $plan): void
    {
        $categoryCode = $this->businessModules->primaryProfile($tenant)?->businessType?->code;
        if ($categoryCode && $plan->business_type_code && $plan->business_type_code !== $categoryCode) {
            throw ValidationException::withMessages([
                'plan_id' => ['This plan is not available for your business category.'],
            ]);
        }
    }

    private function payload(int $tenantId): array
    {
        $tenant = Tenant::query()->findOrFail($tenantId);

        $sub = Subscription::query()
            ->with(['plan.features', 'pendingPlan'])
            ->where('tenant_id', $tenantId)
            ->latest('starts_at')
            ->first();

        $plansQuery = SubscriptionPlan::query()
            ->with('features')
            ->where('is_active', true)
            ->where('is_visible', true)
            ->where('is_archived', false);

        $primaryProfile = $this->businessModules->primaryProfile($tenant);
        $businessTypeCode = $primaryProfile?->businessType?->code;

        if ($businessTypeCode) {
            $hasCategoryPlans = SubscriptionPlan::query()
                ->where('is_active', true)
                ->where('is_visible', true)
                ->where('is_archived', false)
                ->where('business_type_code', $businessTypeCode)
                ->exists();

            if ($hasCategoryPlans) {
                $plansQuery->where('business_type_code', $businessTypeCode);
            } else {
                $plansQuery->whereNull('business_type_code');
            }
        } else {
            $plansQuery->whereNull('business_type_code');
        }

        $plans = $plansQuery
            ->orderBy('sort_order')
            ->get()
            ->map(fn (SubscriptionPlan $p) => $this->presentPlan($p))
            ->values();

        $invoices = SubscriptionInvoice::query()
            ->where('tenant_id', $tenantId)
            ->latest('issued_at')
            ->limit(20)
            ->get()
            ->map(fn (SubscriptionInvoice $inv) => $this->presentInvoiceSummary($inv))
            ->values();

        $scheduledChange = $sub
            ? SubscriptionChangeRequest::query()
                ->with(['fromPlan:id,name', 'toPlan:id,name'])
                ->where('subscription_id', $sub->id)
                ->where('status', 'scheduled')
                ->latest('id')
                ->first()
            : null;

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
                'grace_ends_at' => $sub->grace_ends_at?->toIso8601String(),
                'cancelled_at' => $sub->cancelled_at?->toIso8601String(),
                'pending_plan_id' => $sub->pending_plan_id,
                'pending_plan' => $sub->pendingPlan ? [
                    'id' => $sub->pendingPlan->id,
                    'name' => $sub->pendingPlan->name,
                    'slug' => $sub->pendingPlan->slug,
                ] : null,
                'pending_billing_cycle' => $sub->pending_billing_cycle,
                'pending_effective_at' => $sub->pending_effective_at?->toIso8601String(),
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
            'billing_profile' => $this->presentBillingProfile($tenant),
            'scheduled_change' => $scheduledChange ? [
                'id' => $scheduledChange->id,
                'from_plan' => $scheduledChange->fromPlan?->name,
                'to_plan' => $scheduledChange->toPlan?->name,
                'to_billing_cycle' => $scheduledChange->to_billing_cycle,
                'effective_at' => $scheduledChange->effective_at?->toIso8601String(),
                'status' => $scheduledChange->status,
            ] : null,
        ];
    }

    private function presentInvoiceSummary(SubscriptionInvoice $inv): array
    {
        return [
            'id' => $inv->id,
            'number' => $inv->number,
            'invoice_number' => $inv->number,
            'type' => $inv->type,
            'billing_cycle' => $inv->billing_cycle,
            'amount' => (float) $inv->total,
            'subtotal' => (float) $inv->subtotal,
            'proration_credit' => (float) $inv->proration_credit,
            'tax_amount' => (float) $inv->tax_amount,
            'total' => (float) $inv->total,
            'amount_paid' => (float) $inv->amount_paid,
            'balance_due' => (float) $inv->balance_due,
            'currency' => $inv->currency,
            'status' => $inv->status,
            'issued_at' => $inv->issued_at?->toIso8601String(),
            'due_at' => $inv->due_at?->toIso8601String(),
            'paid_at' => $inv->paid_at?->toIso8601String(),
        ];
    }

    private function presentBillingProfile(Tenant $tenant): array
    {
        return [
            'billing_name' => $tenant->billing_name,
            'billing_email' => $tenant->billing_email,
            'billing_phone' => $tenant->billing_phone,
            'billing_address' => $tenant->billing_address,
            'tax_number' => $tenant->tax_number,
            'tenant_name' => $tenant->name,
            'owner_email' => $tenant->owner_email,
            'phone' => $tenant->phone,
            'address' => $tenant->address,
            'city' => $tenant->city,
            'country' => $tenant->country,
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
            'promo_monthly_price' => $plan->promo_monthly_price !== null ? (float) $plan->promo_monthly_price : null,
            'promo_annual_price' => $plan->promo_annual_price !== null ? (float) $plan->promo_annual_price : null,
            'promo_label' => $plan->promo_label,
            'trial_days' => (int) $plan->trial_days,
            'allow_trial' => (bool) $plan->allow_trial,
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
