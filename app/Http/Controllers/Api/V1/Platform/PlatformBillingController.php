<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Platform;

use App\Http\Controllers\Controller;
use App\Models\PlatformPayment;
use App\Models\Subscription;
use App\Models\SubscriptionHistory;
use App\Models\SubscriptionInvoice;
use App\Models\SubscriptionPlan;
use App\Services\Billing\BillingStatuses;
use App\Support\ApiResponse;
use App\Support\TenantCategoryFilter;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\StreamedResponse;

class PlatformBillingController extends Controller
{
    public function dashboard(Request $request): JsonResponse
    {
        $filters = $this->extractFilters($request);

        $paidPaymentsQuery = $this->filteredPayments($filters)
            ->whereIn('status', [BillingStatuses::PAYMENT_PAID, BillingStatuses::PAYMENT_PARTIALLY_REFUNDED]);

        $totalRevenue = round((float) (clone $paidPaymentsQuery)->sum('amount') - (float) (clone $paidPaymentsQuery)->sum('refunded_amount'), 2);
        $monthlyRevenue = round((float) (clone $paidPaymentsQuery)
            ->where('created_at', '>=', now()->startOfMonth())
            ->sum('amount'), 2);

        $invoicesQuery = $this->filteredInvoices($filters);
        $outstandingAmount = round((float) (clone $invoicesQuery)
            ->whereIn('status', [
                BillingStatuses::INVOICE_UNPAID,
                BillingStatuses::INVOICE_OPEN,
                BillingStatuses::INVOICE_PENDING,
                BillingStatuses::INVOICE_PARTIALLY_PAID,
                BillingStatuses::INVOICE_OVERDUE,
            ])
            ->sum('balance_due'), 2);

        $activeSubscriptions = Subscription::query()
            ->when($filters['plan_id'], fn (Builder $q, int $id) => $q->where('subscription_plan_id', $id))
            ->when($filters['tenant_id'], fn (Builder $q, int $id) => $q->where('tenant_id', $id))
            ->when($filters['business_type'], fn (Builder $q, string $bt) => TenantCategoryFilter::apply($q, $bt))
            ->whereIn('status', [BillingStatuses::SUBSCRIPTION_ACTIVE, BillingStatuses::SUBSCRIPTION_TRIALING])
            ->count();

        $pastDueCount = Subscription::query()
            ->when($filters['plan_id'], fn (Builder $q, int $id) => $q->where('subscription_plan_id', $id))
            ->when($filters['tenant_id'], fn (Builder $q, int $id) => $q->where('tenant_id', $id))
            ->when($filters['business_type'], fn (Builder $q, string $bt) => TenantCategoryFilter::apply($q, $bt))
            ->whereIn('status', [BillingStatuses::SUBSCRIPTION_PAST_DUE, BillingStatuses::SUBSCRIPTION_GRACE_PERIOD])
            ->count();

        $failedPaymentsCount = $this->filteredPayments($filters)
            ->where('status', BillingStatuses::PAYMENT_FAILED)
            ->count();

        // Series 1: revenue_by_month (last 12 months or date range)
        $paidPayments = (clone $paidPaymentsQuery)
            ->with(['invoice.plan', 'subscription.plan'])
            ->get(['id', 'subscription_id', 'subscription_invoice_id', 'amount', 'refunded_amount', 'paid_at', 'created_at']);

        $revenueByMonthMap = [];
        $revenueByPlanMap = [];
        foreach ($paidPayments as $p) {
            $dt = $p->paid_at ?? $p->created_at ?? now();
            $monthKey = Carbon::parse($dt)->format('Y-m');
            $net = (float) $p->amount - (float) $p->refunded_amount;
            $revenueByMonthMap[$monthKey] = round(($revenueByMonthMap[$monthKey] ?? 0.0) + $net, 2);

            $planName = $p->invoice?->plan?->name ?? $p->subscription?->plan?->name ?? 'Manual / Other';
            $revenueByPlanMap[$planName] = round(($revenueByPlanMap[$planName] ?? 0.0) + $net, 2);
        }
        ksort($revenueByMonthMap);

        $revenueByMonth = collect($revenueByMonthMap)
            ->map(fn (float $total, string $month) => ['month' => $month, 'revenue' => $total])
            ->values()
            ->all();

        $revenueByPlan = collect($revenueByPlanMap)
            ->map(fn (float $total, string $plan) => ['plan' => $plan, 'revenue' => $total])
            ->values()
            ->all();

        // Series 3: subscriptions_over_time
        $subs = Subscription::query()
            ->when($filters['from'], fn (Builder $q, string $from) => $q->whereDate('created_at', '>=', $from))
            ->when($filters['to'], fn (Builder $q, string $to) => $q->whereDate('created_at', '<=', $to))
            ->when($filters['plan_id'], fn (Builder $q, int $id) => $q->where('subscription_plan_id', $id))
            ->when($filters['tenant_id'], fn (Builder $q, int $id) => $q->where('tenant_id', $id))
            ->when($filters['business_type'], fn (Builder $q, string $bt) => TenantCategoryFilter::apply($q, $bt))
            ->get(['id', 'created_at']);

        $subsByMonth = [];
        foreach ($subs as $sub) {
            $m = ($sub->created_at ?? now())->format('Y-m');
            $subsByMonth[$m] = ($subsByMonth[$m] ?? 0) + 1;
        }
        ksort($subsByMonth);
        $subscriptionsOverTime = collect($subsByMonth)
            ->map(fn (int $count, string $month) => ['month' => $month, 'count' => $count])
            ->values()
            ->all();

        // Series 4 & 5: renewals_vs_new & upgrades_vs_downgrades from SubscriptionHistory
        $histories = SubscriptionHistory::query()
            ->when($filters['from'], fn (Builder $q, string $from) => $q->whereDate('effective_at', '>=', $from))
            ->when($filters['to'], fn (Builder $q, string $to) => $q->whereDate('effective_at', '<=', $to))
            ->when($filters['tenant_id'], fn (Builder $q, int $id) => $q->where('tenant_id', $id))
            ->when($filters['plan_id'], fn (Builder $q, int $id) => $q->where('to_plan_id', $id))
            ->get(['id', 'change_type']);

        $renewalsVsNew = [
            'renewals' => $histories->where('change_type', 'renewal')->count(),
            'new' => $histories->whereIn('change_type', ['initial', 'activation'])->count(),
        ];

        $upgradesVsDowngrades = [
            'upgrades' => $histories->where('change_type', 'upgrade')->count(),
            'downgrades' => $histories->where('change_type', 'downgrade')->count(),
        ];

        // Series 6: payment_status_breakdown
        $paymentBreakdown = $this->filteredPayments($filters)
            ->selectRaw('status, COUNT(*) as count, COALESCE(SUM(amount), 0) as total')
            ->groupBy('status')
            ->get()
            ->map(fn ($row) => [
                'status' => $row->status,
                'count' => (int) $row->count,
                'total' => round((float) $row->total, 2),
            ])
            ->values()
            ->all();

        return ApiResponse::success([
            'metrics' => [
                'total_revenue' => $totalRevenue,
                'monthly_revenue' => $monthlyRevenue,
                'outstanding_amount' => $outstandingAmount,
                'active_subscriptions' => $activeSubscriptions,
                'past_due_subscriptions' => $pastDueCount,
                'failed_payments' => $failedPaymentsCount,
            ],
            'charts' => [
                'revenue_by_month' => $revenueByMonth,
                'revenue_by_plan' => $revenueByPlan,
                'subscriptions_over_time' => $subscriptionsOverTime,
                'renewals_vs_new' => $renewalsVsNew,
                'upgrades_vs_downgrades' => $upgradesVsDowngrades,
                'payment_status_breakdown' => $paymentBreakdown,
            ],
        ]);
    }

    public function reports(Request $request): JsonResponse
    {
        $type = $request->string('type', 'revenue')->trim()->value();
        $rows = $this->buildReportRows($type, $this->extractFilters($request));

        return ApiResponse::success([
            'type' => $type,
            'count' => count($rows),
            'rows' => $rows,
        ]);
    }

    public function exportReport(Request $request): StreamedResponse
    {
        $type = $request->string('type', 'revenue')->trim()->value();
        $rows = $this->buildReportRows($type, $this->extractFilters($request));
        $filename = "gosika-billing-{$type}-" . now()->format('Ymd-His') . '.csv';

        return response()->streamDownload(function () use ($rows): void {
            $handle = fopen('php://output', 'w');
            if ($handle === false) {
                return;
            }

            if ($rows !== []) {
                fputcsv($handle, array_keys($rows[0]));
                foreach ($rows as $row) {
                    fputcsv($handle, array_map(fn ($v) => is_scalar($v) || $v === null ? $v : json_encode($v), $row));
                }
            } else {
                fputcsv($handle, ['message']);
                fputcsv($handle, ['No records found for selected filters']);
            }

            fclose($handle);
        }, $filename, [
            'Content-Type' => 'text/csv; charset=UTF-8',
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function extractFilters(Request $request): array
    {
        return [
            'from' => $request->string('from')->trim()->value() ?: null,
            'to' => $request->string('to')->trim()->value() ?: null,
            'plan_id' => $request->integer('plan_id') ?: null,
            'tenant_id' => $request->integer('tenant_id') ?: null,
            'method' => $request->string('method')->trim()->value() ?: null,
            'invoice_status' => $request->string('invoice_status')->trim()->value() ?: null,
            'payment_status' => $request->string('payment_status')->trim()->value() ?: null,
            'business_type' => $request->string('business_type')->trim()->value() ?: null,
        ];
    }

    private function filteredPayments(array $filters): Builder
    {
        return PlatformPayment::query()
            ->when($filters['from'], fn (Builder $q, string $from) => $q->whereDate('created_at', '>=', $from))
            ->when($filters['to'], fn (Builder $q, string $to) => $q->whereDate('created_at', '<=', $to))
            ->when($filters['tenant_id'], fn (Builder $q, int $id) => $q->where('tenant_id', $id))
            ->when($filters['business_type'], fn (Builder $q, string $bt) => TenantCategoryFilter::apply($q, $bt))
            ->when($filters['method'], fn (Builder $q, string $m) => $q->where('method', $m))
            ->when($filters['payment_status'], fn (Builder $q, string $s) => $q->where('status', $s))
            ->when($filters['plan_id'], function (Builder $q, int $planId): void {
                $q->where(function (Builder $sub) use ($planId): void {
                    $sub->whereHas('invoice', fn (Builder $iq) => $iq->where('subscription_plan_id', $planId))
                        ->orWhereHas('subscription', fn (Builder $sq) => $sq->where('subscription_plan_id', $planId));
                });
            });
    }

    private function filteredInvoices(array $filters): Builder
    {
        return SubscriptionInvoice::query()
            ->when($filters['from'], fn (Builder $q, string $from) => $q->whereDate('issued_at', '>=', $from))
            ->when($filters['to'], fn (Builder $q, string $to) => $q->whereDate('issued_at', '<=', $to))
            ->when($filters['tenant_id'], fn (Builder $q, int $id) => $q->where('tenant_id', $id))
            ->when($filters['business_type'], fn (Builder $q, string $bt) => TenantCategoryFilter::apply($q, $bt))
            ->when($filters['plan_id'], fn (Builder $q, int $id) => $q->where('subscription_plan_id', $id))
            ->when($filters['invoice_status'], fn (Builder $q, string $s) => $q->where('status', $s));
    }

    /**
     * @return list<array<string, mixed>>
     */
    private function buildReportRows(string $type, array $filters): array
    {
        return match ($type) {
            'invoice' => $this->filteredInvoices($filters)->with(['tenant:id,name', 'plan:id,name'])->latest('issued_at')->get()
                ->map(fn (SubscriptionInvoice $i) => [
                    'invoice_number' => $i->number,
                    'tenant' => $i->tenant?->name,
                    'plan' => $i->plan?->name,
                    'type' => $i->type,
                    'status' => $i->status,
                    'subtotal' => (float) $i->subtotal,
                    'tax_amount' => (float) $i->tax_amount,
                    'total' => (float) $i->total,
                    'amount_paid' => (float) $i->amount_paid,
                    'balance_due' => (float) $i->balance_due,
                    'currency' => $i->currency,
                    'issued_at' => $i->issued_at?->toDateString(),
                    'due_at' => $i->due_at?->toDateString(),
                ])->all(),

            'outstanding' => $this->filteredInvoices($filters)
                ->with(['tenant:id,name,owner_email', 'plan:id,name'])
                ->whereIn('status', [
                    BillingStatuses::INVOICE_UNPAID,
                    BillingStatuses::INVOICE_OPEN,
                    BillingStatuses::INVOICE_PENDING,
                    BillingStatuses::INVOICE_PARTIALLY_PAID,
                    BillingStatuses::INVOICE_OVERDUE,
                ])
                ->where('balance_due', '>', 0)
                ->latest('due_at')
                ->get()
                ->map(fn (SubscriptionInvoice $i) => [
                    'invoice_number' => $i->number,
                    'tenant' => $i->tenant?->name,
                    'email' => $i->tenant?->owner_email,
                    'status' => $i->status,
                    'total' => (float) $i->total,
                    'balance_due' => (float) $i->balance_due,
                    'currency' => $i->currency,
                    'due_at' => $i->due_at?->toDateString(),
                ])->all(),

            'payment', 'revenue' => $this->filteredPayments($filters)
                ->with(['tenant:id,name', 'invoice:id,number'])
                ->when($type === 'revenue', fn (Builder $q) => $q->whereIn('status', [BillingStatuses::PAYMENT_PAID, BillingStatuses::PAYMENT_PARTIALLY_REFUNDED]))
                ->latest('created_at')
                ->get()
                ->map(fn (PlatformPayment $p) => [
                    'reference' => $p->reference,
                    'invoice_number' => $p->invoice?->number,
                    'tenant' => $p->tenant?->name,
                    'method' => $p->method,
                    'gateway' => $p->gateway,
                    'gateway_reference' => $p->gateway_reference,
                    'status' => $p->status,
                    'amount' => (float) $p->amount,
                    'refunded_amount' => (float) $p->refunded_amount,
                    'currency' => $p->currency,
                    'paid_at' => $p->paid_at?->toDateTimeString(),
                ])->all(),

            'refund' => $this->filteredPayments($filters)
                ->with(['tenant:id,name', 'invoice:id,number'])
                ->whereIn('status', [BillingStatuses::PAYMENT_REFUNDED, BillingStatuses::PAYMENT_PARTIALLY_REFUNDED])
                ->latest('updated_at')
                ->get()
                ->map(fn (PlatformPayment $p) => [
                    'reference' => $p->reference,
                    'invoice_number' => $p->invoice?->number,
                    'tenant' => $p->tenant?->name,
                    'amount' => (float) $p->amount,
                    'refunded_amount' => (float) $p->refunded_amount,
                    'status' => $p->status,
                    'currency' => $p->currency,
                ])->all(),

            'failed_payments' => $this->filteredPayments($filters)
                ->with(['tenant:id,name', 'invoice:id,number'])
                ->whereIn('status', [BillingStatuses::PAYMENT_FAILED, BillingStatuses::PAYMENT_CANCELLED])
                ->latest('created_at')
                ->get()
                ->map(fn (PlatformPayment $p) => [
                    'reference' => $p->reference,
                    'invoice_number' => $p->invoice?->number,
                    'tenant' => $p->tenant?->name,
                    'method' => $p->method,
                    'status' => $p->status,
                    'amount' => (float) $p->amount,
                    'failure_reason' => $p->failure_reason,
                    'created_at' => $p->created_at?->toDateTimeString(),
                ])->all(),

            'subscription' => Subscription::query()
                ->with(['tenant:id,name', 'plan:id,name'])
                ->when($filters['plan_id'], fn (Builder $q, int $id) => $q->where('subscription_plan_id', $id))
                ->when($filters['tenant_id'], fn (Builder $q, int $id) => $q->where('tenant_id', $id))
                ->latest('starts_at')
                ->get()
                ->map(fn (Subscription $s) => [
                    'subscription_id' => $s->id,
                    'tenant' => $s->tenant?->name,
                    'plan' => $s->plan?->name,
                    'status' => $s->status,
                    'billing_cycle' => $s->billing_cycle,
                    'amount' => (float) $s->amount,
                    'currency' => $s->currency,
                    'starts_at' => $s->starts_at?->toDateString(),
                    'ends_at' => $s->ends_at?->toDateString(),
                    'grace_ends_at' => $s->grace_ends_at?->toDateString(),
                ])->all(),

            'renewal', 'upgrade_downgrade' => SubscriptionHistory::query()
                ->with(['tenant:id,name', 'fromPlan:id,name', 'toPlan:id,name'])
                ->when($filters['from'], fn (Builder $q, string $from) => $q->whereDate('effective_at', '>=', $from))
                ->when($filters['to'], fn (Builder $q, string $to) => $q->whereDate('effective_at', '<=', $to))
                ->when($filters['tenant_id'], fn (Builder $q, int $id) => $q->where('tenant_id', $id))
                ->when($type === 'renewal', fn (Builder $q) => $q->where('change_type', 'renewal'))
                ->when($type === 'upgrade_downgrade', fn (Builder $q) => $q->whereIn('change_type', ['upgrade', 'downgrade']))
                ->latest('effective_at')
                ->get()
                ->map(fn (SubscriptionHistory $h) => [
                    'tenant' => $h->tenant?->name,
                    'change_type' => $h->change_type,
                    'from_plan' => $h->fromPlan?->name,
                    'to_plan' => $h->toPlan?->name,
                    'billing_cycle' => $h->billing_cycle,
                    'previous_amount' => $h->previous_amount !== null ? (float) $h->previous_amount : null,
                    'new_amount' => (float) $h->new_amount,
                    'effective_at' => $h->effective_at?->toDateTimeString(),
                ])->all(),

            'plan_distribution' => SubscriptionPlan::query()
                ->withCount(['subscriptions as active_count' => fn (Builder $q) => $q->whereIn('status', [BillingStatuses::SUBSCRIPTION_ACTIVE, BillingStatuses::SUBSCRIPTION_TRIALING])])
                ->orderBy('sort_order')
                ->get()
                ->map(fn (SubscriptionPlan $p) => [
                    'plan_id' => $p->id,
                    'name' => $p->name,
                    'monthly_price' => (float) $p->monthly_price,
                    'annual_price' => (float) $p->annual_price,
                    'active_subscribers' => (int) $p->active_count,
                ])->all(),

            default => [],
        };
    }
}
