<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Platform;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\PlatformPayment;
use App\Models\Subscription;
use App\Models\SubscriptionPlan;
use App\Models\Tenant;
use App\Support\ApiResponse;
use App\Support\TenantCategoryFilter;
use Illuminate\Http\JsonResponse;

class PlatformDashboardController extends Controller
{
    public function index(): JsonResponse
    {
        $totalRestaurants = Tenant::query()->count();
        $activeSubscriptions = Subscription::query()->where('status', 'active')->count();
        $trialAccounts = Subscription::query()->where('status', 'trialing')->count();
        $suspendedAccounts = Tenant::query()->where('status', 'suspended')->count();
        $totalRevenue = (float) PlatformPayment::query()->where('status', 'paid')->sum('amount');

        $mrr = (float) Subscription::query()
            ->where('status', 'active')
            ->get()
            ->sum(fn (Subscription $sub) => $sub->billing_cycle === 'annual' ? ((float) $sub->amount / 12) : (float) $sub->amount);

        $revenueTrend = [];
        for ($i = 5; $i >= 0; $i--) {
            $monthStart = now()->subMonths($i)->startOfMonth();
            $monthEnd = $monthStart->copy()->endOfMonth();
            $amount = (float) PlatformPayment::query()
                ->where('status', 'paid')
                ->whereBetween('paid_at', [$monthStart, $monthEnd])
                ->sum('amount');

            $revenueTrend[] = [
                'label' => $monthStart->format('M Y'),
                'month' => $monthStart->format('M'),
                'revenue' => round($amount, 2),
            ];
        }

        $planDistribution = SubscriptionPlan::query()
            ->withCount(['subscriptions' => fn ($q) => $q->whereIn('status', ['active', 'trialing'])])
            ->orderBy('sort_order')
            ->get()
            ->map(fn (SubscriptionPlan $plan, int $index) => [
                'plan' => $plan->name,
                'name' => $plan->name,
                'count' => (int) $plan->subscriptions_count,
                'subscribers' => (int) $plan->subscriptions_count,
                'color' => ['#173D32', '#E87532', '#3E8C68', '#0EA5E9'][$index % 4],
            ])
            ->values();

        $recentActivities = AuditLog::query()
            ->with('user:id,name')
            ->latest('created_at')
            ->limit(10)
            ->get()
            ->map(fn (AuditLog $log) => [
                'id' => $log->id,
                'action' => $log->action,
                'description' => $log->description ?? $log->action,
                'user_name' => $log->user?->name ?? 'System',
                'created_at' => $log->created_at?->toIso8601String(),
            ]);

        $renewals = Subscription::query()
            ->with(['tenant', 'plan'])
            ->whereIn('status', ['active', 'trialing'])
            ->where('ends_at', '<=', now()->addDays(30))
            ->orderBy('ends_at')
            ->limit(8)
            ->get()
            ->map(fn (Subscription $sub) => [
                'id' => $sub->id,
                'subscription_id' => $sub->id,
                'tenant' => $sub->tenant ? [
                    'id' => $sub->tenant->id,
                    'uuid' => $sub->tenant->uuid,
                    'name' => $sub->tenant->name,
                    'slug' => $sub->tenant->slug,
                    'currency' => $sub->tenant->currency,
                    'timezone' => $sub->tenant->timezone,
                    'status' => $sub->tenant->status,
                ] : null,
                'tenant_name' => $sub->tenant?->name,
                'plan_name' => $sub->plan?->name,
                'plan' => $sub->plan ? ['id' => $sub->plan->id, 'name' => $sub->plan->name, 'slug' => $sub->plan->slug] : null,
                'ends_at' => $sub->ends_at?->toIso8601String(),
                'amount' => (float) $sub->amount,
                'currency' => $sub->currency,
            ]);

        return ApiResponse::success([
            'summary' => [
                'total_restaurants' => $totalRestaurants,
                'active_subscriptions' => $activeSubscriptions,
                'trial_accounts' => $trialAccounts,
                'suspended_accounts' => $suspendedAccounts,
                'monthly_recurring_revenue' => round($mrr, 2),
                'total_revenue' => round($totalRevenue, 2),
                'active_restaurants' => Tenant::query()->where('status', 'active')->count(),
                'new_restaurants_this_month' => Tenant::query()->where('created_at', '>=', now()->startOfMonth())->count(),
            ],
            'revenue_trend' => $revenueTrend,
            'plan_distribution' => $planDistribution,
            'category_distribution' => TenantCategoryFilter::distribution(),
            'recent_activities' => $recentActivities,
            'renewals' => $renewals,
        ]);
    }
}
