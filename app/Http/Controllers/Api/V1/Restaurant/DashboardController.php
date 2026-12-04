<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Restaurant;

use App\Http\Controllers\Controller;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Product;
use App\Models\RestaurantActivityLog;
use App\Models\RestaurantTable;
use App\Support\ApiResponse;
use App\Support\Presenters;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class DashboardController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $branchId = $request->integer('branch_id') ?: null;

        $from = $request->date('from')?->startOfDay() ?? now()->startOfDay();
        $to = $request->date('to')?->endOfDay() ?? now()->endOfDay();

        $days = max(1, (int) $from->diffInDays($to) + 1);
        $prevFrom = $from->copy()->subDays($days);
        $prevTo = $from->copy()->subSecond();

        $ordersBase = Order::query()
            ->where('tenant_id', $tenantId)
            ->when($branchId, fn ($q) => $q->where('branch_id', $branchId));

        $periodOrders = (clone $ordersBase)->whereBetween('placed_at', [$from, $to]);
        $prevOrders = (clone $ordersBase)->whereBetween('placed_at', [$prevFrom, $prevTo]);

        $totalOrders = (clone $periodOrders)->where('status', '!=', 'held')->count();
        $completedOrders = (clone $periodOrders)->where('status', 'completed')->count();
        $cancelledOrders = (clone $periodOrders)->where('status', 'cancelled')->count();
        $revenue = (float) (clone $periodOrders)->where('status', 'completed')->sum('total');
        $avgOrder = $completedOrders > 0 ? round($revenue / $completedOrders, 2) : 0.0;

        $prevRevenue = (float) (clone $prevOrders)->where('status', 'completed')->sum('total');
        $prevOrderCount = (clone $prevOrders)->where('status', '!=', 'held')->count();

        $salesChange = $prevRevenue > 0 ? round((($revenue - $prevRevenue) / $prevRevenue) * 100, 1) : 0.0;
        $ordersChange = $prevOrderCount > 0 ? round((($totalOrders - $prevOrderCount) / $prevOrderCount) * 100, 1) : 0.0;

        $tablesQuery = RestaurantTable::query()
            ->where('tenant_id', $tenantId)
            ->when($branchId, fn ($q) => $q->where('branch_id', $branchId));

        $totalTables = (clone $tablesQuery)->count();
        $activeTables = (clone $tablesQuery)->where('status', 'occupied')->count();

        $pendingKitchen = (clone $ordersBase)
            ->whereIn('status', ['pending', 'confirmed', 'preparing'])
            ->count();

        $salesOverview = [];
        $cursor = $from->copy()->startOfDay();
        $limit = 0;
        while ($cursor->lte($to) && $limit < 31) {
            $dayEnd = $cursor->copy()->endOfDay();
            $dayOrders = (clone $ordersBase)
                ->whereBetween('placed_at', [$cursor, $dayEnd])
                ->where('status', 'completed');

            $salesOverview[] = [
                'label' => $days <= 1 ? $cursor->format('M j') : $cursor->format('M j'),
                'sales' => round((float) (clone $dayOrders)->sum('total'), 2),
                'orders' => (clone $dayOrders)->count(),
            ];
            $cursor->addDay();
            $limit++;
        }

        $bestSellerRows = OrderItem::query()
            ->selectRaw('product_id, product_name, SUM(quantity) as qty_sum, SUM(total) as rev_sum')
            ->where('tenant_id', $tenantId)
            ->whereHas('order', fn ($q) => $q
                ->where('status', 'completed')
                ->whereBetween('placed_at', [$from, $to])
                ->when($branchId, fn ($bq) => $bq->where('branch_id', $branchId)))
            ->groupBy('product_id', 'product_name')
            ->orderByDesc('qty_sum')
            ->limit(6)
            ->get()
            ->map(fn ($row) => [
                'id' => (int) ($row->product_id ?? 0),
                'name' => $row->product_name,
                'quantity' => (float) $row->qty_sum,
                'revenue' => round((float) $row->rev_sum, 2),
            ]);
        $bestSellerProducts = Product::query()
            ->where('tenant_id', $tenantId)
            ->whereIn('id', $bestSellerRows->pluck('id')->filter()->all())
            ->get(['id', 'image_path'])
            ->keyBy('id');
        $bestSellers = $bestSellerRows->map(fn (array $row) => [
            ...$row,
            'image_url' => Presenters::mediaUrl($bestSellerProducts->get($row['id'])?->image_path),
        ]);

        $recentOrders = (clone $ordersBase)
            ->with(['branch:id,name', 'table:id,number,name', 'customer:id,name,phone', 'waiter:id,name'])
            ->withCount('items')
            ->latest('placed_at')
            ->limit(8)
            ->get()
            ->map(fn (Order $o) => Presenters::order($o));

        $activities = RestaurantActivityLog::query()
            ->with('user:id,name')
            ->where('tenant_id', $tenantId)
            ->when($branchId, fn ($q) => $q->where('branch_id', $branchId))
            ->latest('created_at')
            ->limit(10)
            ->get()
            ->map(fn (RestaurantActivityLog $log) => [
                'id' => $log->id,
                'description' => $log->description,
                'user_name' => $log->user?->name ?? 'System',
                'created_at' => $log->created_at?->toIso8601String(),
            ]);

        return ApiResponse::success([
            'summary' => [
                'today_orders' => $totalOrders,
                'today_revenue' => round($revenue, 2),
                'average_order_value' => $avgOrder,
                'active_tables' => $activeTables,
                'total_tables' => $totalTables,
                'pending_kitchen_orders' => $pendingKitchen,
                'completed_orders' => $completedOrders,
                'cancelled_orders' => $cancelledOrders,
                'sales_change_percent' => $salesChange,
                'orders_change_percent' => $ordersChange,
            ],
            'sales_overview' => $salesOverview,
            'best_sellers' => $bestSellers,
            'recent_orders' => $recentOrders,
            'recent_activities' => $activities,
        ]);
    }
}
