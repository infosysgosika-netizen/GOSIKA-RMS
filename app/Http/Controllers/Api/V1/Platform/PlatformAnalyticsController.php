<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Platform;

use App\Http\Controllers\Controller;
use App\Models\Order;
use App\Models\PlatformPayment;
use App\Models\Subscription;
use App\Models\SubscriptionPlan;
use App\Models\Tenant;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PlatformAnalyticsController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $from = $request->date('from')?->startOfDay() ?? now()->subMonths(5)->startOfMonth();
        $to = $request->date('to')?->endOfDay() ?? now()->endOfDay();

        $totalRevenue = (float) PlatformPayment::query()
            ->where('status', 'paid')
            ->whereBetween('paid_at', [$from, $to])
            ->sum('amount');

        $newRestaurants = Tenant::query()->whereBetween('created_at', [$from, $to])->count();
        $activeRestaurants = Tenant::query()->where('status', 'active')->count();
        $totalOrders = Order::query()->withoutGlobalScope('tenant')->whereBetween('created_at', [$from, $to])->count();

        $cancelledSubs = Subscription::query()->where('status', 'cancelled')->whereBetween('cancelled_at', [$from, $to])->count();
        $totalSubs = max(1, Subscription::query()->count());

        $growth = [];
        $revenue = [];
        for ($i = 5; $i >= 0; $i--) {
            $monthStart = now()->subMonths($i)->startOfMonth();
            $monthEnd = $monthStart->copy()->endOfMonth();
            $growth[] = [
                'label' => $monthStart->format('M'),
                'restaurants' => Tenant::query()->whereBetween('created_at', [$monthStart, $monthEnd])->count(),
                'subscriptions' => Subscription::query()->whereBetween('created_at', [$monthStart, $monthEnd])->count(),
            ];
            $revenue[] = [
                'label' => $monthStart->format('M'),
                'revenue' => (float) PlatformPayment::query()
                    ->where('status', 'paid')
                    ->whereBetween('paid_at', [$monthStart, $monthEnd])
                    ->sum('amount'),
            ];
        }

        $planDistribution = SubscriptionPlan::query()
            ->withCount(['subscriptions' => fn ($q) => $q->whereIn('status', ['active', 'trialing'])])
            ->orderBy('sort_order')
            ->get()
            ->map(fn (SubscriptionPlan $plan, int $idx) => [
                'plan' => $plan->name,
                'count' => (int) $plan->subscriptions_count,
                'color' => ['#173D32', '#E87532', '#3E8C68', '#0EA5E9'][$idx % 4],
            ]);

        $topRestaurants = Tenant::query()
            ->with('activeSubscription.plan')
            ->get()
            ->map(function (Tenant $tenant) use ($from, $to) {
                $ordersQuery = Order::query()
                    ->withoutGlobalScope('tenant')
                    ->where('tenant_id', $tenant->id)
                    ->where('status', 'completed')
                    ->whereBetween('created_at', [$from, $to]);

                return [
                    'id' => $tenant->id,
                    'name' => $tenant->name,
                    'slug' => $tenant->slug,
                    'revenue' => (float) (clone $ordersQuery)->sum('total'),
                    'orders' => (clone $ordersQuery)->count(),
                    'plan' => $tenant->activeSubscription?->plan?->name ?? 'Unassigned',
                ];
            })
            ->sortByDesc('revenue')
            ->values()
            ->take(10);

        return ApiResponse::success([
            'summary' => [
                'total_revenue' => round($totalRevenue, 2),
                'subscription_revenue' => round($totalRevenue, 2),
                'new_restaurants' => $newRestaurants,
                'active_restaurants' => $activeRestaurants,
                'churn_rate' => round(($cancelledSubs / $totalSubs) * 100, 1),
                'avg_revenue_per_restaurant' => $activeRestaurants > 0 ? round($totalRevenue / $activeRestaurants, 2) : 0,
                'total_orders' => $totalOrders,
            ],
            'growth' => $growth,
            'revenue' => $revenue,
            'plan_distribution' => $planDistribution,
            'top_restaurants' => $topRestaurants,
        ]);
    }
}
