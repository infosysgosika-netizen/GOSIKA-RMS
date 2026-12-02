<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Restaurant;

use App\Http\Controllers\Controller;
use App\Models\Branch;
use App\Models\Ingredient;
use App\Models\InventoryStock;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\OrderPayment;
use App\Models\RestaurantSetting;
use App\Models\StockMovement;
use App\Models\WastageRecord;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ReportController extends Controller
{
    public function show(Request $request, string $report): JsonResponse
    {
        return ApiResponse::success($this->buildReport($request, $report));
    }

    public function export(Request $request, string $report): StreamedResponse
    {
        $payload = $this->buildReport($request, $report);

        return response()->streamDownload(function () use ($payload) {
            $out = fopen('php://output', 'w');
            fputcsv($out, array_map(fn ($col) => $col['label'], $payload['columns']));
            foreach ($payload['rows'] as $row) {
                fputcsv($out, array_map(fn ($col) => $row[$col['key']] ?? '', $payload['columns']));
            }
            fclose($out);
        }, "gosika-{$report}-report.csv", ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    private function buildReport(Request $request, string $report): array
    {
        $tenantId = (int) app('currentTenantId');
        $branchId = $request->integer('branch_id') ?: null;
        $from = $request->date('from')?->startOfDay() ?? now()->startOfMonth()->startOfDay();
        $to = $request->date('to')?->endOfDay() ?? now()->endOfDay();

        $taxInclusive = (bool) (RestaurantSetting::query()
            ->where('tenant_id', $tenantId)
            ->where('key', 'tax_inclusive')
            ->value('value') ?? false);

        $taxNote = $taxInclusive
            ? 'Prices are configured as tax-inclusive; tax column reflects the extracted tax portion.'
            : 'Prices are configured as tax-exclusive; tax and service charges are added on top of subtotal.';

        $ordersQuery = Order::query()
            ->where('tenant_id', $tenantId)
            ->whereBetween('placed_at', [$from, $to])
            ->when($branchId, fn ($q) => $q->where('branch_id', $branchId));

        return match ($report) {
            'sales' => $this->salesReport($ordersQuery, $taxNote),
            'orders' => $this->ordersReport($ordersQuery, $taxNote),
            'products' => $this->productsReport($tenantId, $branchId, $from, $to, $taxNote),
            'categories' => $this->categoriesReport($tenantId, $branchId, $from, $to, $taxNote),
            'branches' => $this->branchesReport($tenantId, $from, $to, $taxNote),
            'cashiers' => $this->staffReport($ordersQuery, 'cashier', 'Cashier performance', $taxNote),
            'waiters' => $this->staffReport($ordersQuery, 'waiter', 'Waiter performance', $taxNote),
            'tax' => $this->taxReport($ordersQuery, $taxNote),
            'discounts' => $this->discountsReport($ordersQuery, $taxNote),
            'payments' => $this->paymentsReport($tenantId, $branchId, $from, $to, $taxNote),
            'inventory' => $this->inventoryReport($tenantId, $branchId, $taxNote),
            'stock-movements' => $this->movementsReport($tenantId, $branchId, $from, $to, $taxNote),
            'wastage' => $this->wastageReport($tenantId, $branchId, $from, $to, $taxNote),
            'profit' => $this->profitReport($tenantId, $branchId, $from, $to, $taxNote),
            default => abort(404, 'Unknown report type.'),
        };
    }

    private function salesReport($ordersQuery, string $taxNote): array
    {
        $completed = (clone $ordersQuery)->where('status', 'completed')->get();
        $grouped = $completed->groupBy(fn (Order $o) => $o->placed_at?->format('Y-m-d') ?? 'Unknown')->sortKeys();

        $rows = $grouped->map(fn ($items, $day) => [
            'date' => $day,
            'orders' => $items->count(),
            'subtotal' => round((float) $items->sum('subtotal'), 2),
            'discount' => round((float) $items->sum('discount_amount'), 2),
            'tax' => round((float) $items->sum('tax_amount'), 2),
            'total' => round((float) $items->sum('total'), 2),
        ])->values()->all();

        return [
            'report' => 'sales',
            'title' => 'Daily sales revenue',
            'tax_note' => $taxNote,
            'summary' => [
                ['label' => 'Gross sales', 'value' => round((float) $completed->sum('total'), 2), 'format' => 'currency'],
                ['label' => 'Completed orders', 'value' => $completed->count(), 'format' => 'number'],
                ['label' => 'Tax collected', 'value' => round((float) $completed->sum('tax_amount'), 2), 'format' => 'currency'],
                ['label' => 'Discounts given', 'value' => round((float) $completed->sum('discount_amount'), 2), 'format' => 'currency'],
            ],
            'chart' => array_map(fn ($r) => ['label' => $r['date'], 'value' => $r['total']], $rows),
            'columns' => [
                ['key' => 'date', 'label' => 'Date', 'format' => 'text'],
                ['key' => 'orders', 'label' => 'Orders', 'format' => 'number'],
                ['key' => 'subtotal', 'label' => 'Subtotal', 'format' => 'currency'],
                ['key' => 'discount', 'label' => 'Discounts', 'format' => 'currency'],
                ['key' => 'tax', 'label' => 'Tax', 'format' => 'currency'],
                ['key' => 'total', 'label' => 'Net total', 'format' => 'currency'],
            ],
            'rows' => $rows,
        ];
    }

    private function ordersReport($ordersQuery, string $taxNote): array
    {
        $orders = (clone $ordersQuery)->with('branch:id,name')->latest('placed_at')->limit(200)->get();
        $rows = $orders->map(fn (Order $o) => [
            'number' => $o->number,
            'branch' => $o->branch?->name ?? '—',
            'type' => $o->type,
            'status' => $o->status,
            'payment_status' => $o->payment_status,
            'total' => (float) $o->total,
            'placed_at' => $o->placed_at?->toIso8601String(),
        ])->all();

        $byStatus = $orders->groupBy('status')->map(fn ($g, $status) => ['label' => $status, 'value' => $g->count()])->values()->all();

        return [
            'report' => 'orders',
            'title' => 'Orders by status',
            'tax_note' => $taxNote,
            'summary' => [
                ['label' => 'Total orders', 'value' => $orders->count(), 'format' => 'number'],
                ['label' => 'Completed', 'value' => $orders->where('status', 'completed')->count(), 'format' => 'number'],
                ['label' => 'Cancelled', 'value' => $orders->where('status', 'cancelled')->count(), 'format' => 'number'],
                ['label' => 'Order value', 'value' => round((float) $orders->sum('total'), 2), 'format' => 'currency'],
            ],
            'chart' => $byStatus,
            'columns' => [
                ['key' => 'number', 'label' => 'Order #', 'format' => 'text'],
                ['key' => 'branch', 'label' => 'Branch', 'format' => 'text'],
                ['key' => 'type', 'label' => 'Type', 'format' => 'text'],
                ['key' => 'status', 'label' => 'Status', 'format' => 'text'],
                ['key' => 'payment_status', 'label' => 'Payment', 'format' => 'text'],
                ['key' => 'total', 'label' => 'Total', 'format' => 'currency'],
                ['key' => 'placed_at', 'label' => 'Placed at', 'format' => 'date'],
            ],
            'rows' => $rows,
        ];
    }

    private function productsReport(int $tenantId, ?int $branchId, $from, $to, string $taxNote): array
    {
        $items = OrderItem::query()
            ->selectRaw('product_name, SUM(quantity) as qty, SUM(total) as revenue, SUM(cost_price * quantity) as cost')
            ->where('tenant_id', $tenantId)
            ->whereHas('order', fn ($q) => $q->where('status', 'completed')->whereBetween('placed_at', [$from, $to])->when($branchId, fn ($b) => $b->where('branch_id', $branchId)))
            ->groupBy('product_name')
            ->orderByDesc('revenue')
            ->get();

        $rows = $items->map(fn ($r) => [
            'product' => $r->product_name,
            'quantity' => round((float) $r->qty, 2),
            'revenue' => round((float) $r->revenue, 2),
            'cost' => round((float) $r->cost, 2),
            'margin' => round((float) $r->revenue - (float) $r->cost, 2),
        ])->all();

        return [
            'report' => 'products',
            'title' => 'Top selling products',
            'tax_note' => $taxNote,
            'summary' => [
                ['label' => 'Items sold', 'value' => round((float) $items->sum('qty'), 2), 'format' => 'number'],
                ['label' => 'Item revenue', 'value' => round((float) $items->sum('revenue'), 2), 'format' => 'currency'],
                ['label' => 'Estimated COGS', 'value' => round((float) $items->sum('cost'), 2), 'format' => 'currency'],
                ['label' => 'Gross margin', 'value' => round((float) $items->sum('revenue') - (float) $items->sum('cost'), 2), 'format' => 'currency'],
            ],
            'chart' => array_slice(array_map(fn ($r) => ['label' => $r['product'], 'value' => $r['revenue']], $rows), 0, 10),
            'columns' => [
                ['key' => 'product', 'label' => 'Product', 'format' => 'text'],
                ['key' => 'quantity', 'label' => 'Qty sold', 'format' => 'number'],
                ['key' => 'revenue', 'label' => 'Revenue', 'format' => 'currency'],
                ['key' => 'cost', 'label' => 'Cost', 'format' => 'currency'],
                ['key' => 'margin', 'label' => 'Gross profit', 'format' => 'currency'],
            ],
            'rows' => $rows,
        ];
    }

    private function categoriesReport(int $tenantId, ?int $branchId, $from, $to, string $taxNote): array
    {
        $items = OrderItem::query()
            ->with('product.category:id,name')
            ->where('tenant_id', $tenantId)
            ->whereHas('order', fn ($q) => $q->where('status', 'completed')->whereBetween('placed_at', [$from, $to])->when($branchId, fn ($b) => $b->where('branch_id', $branchId)))
            ->get();

        $grouped = $items->groupBy(fn (OrderItem $i) => $i->product?->category?->name ?? 'Uncategorized');
        $rows = $grouped->map(fn ($group, $cat) => [
            'category' => $cat,
            'quantity' => round((float) $group->sum('quantity'), 2),
            'revenue' => round((float) $group->sum('total'), 2),
        ])->sortByDesc('revenue')->values()->all();

        return [
            'report' => 'categories',
            'title' => 'Revenue by category',
            'tax_note' => $taxNote,
            'summary' => [
                ['label' => 'Categories', 'value' => count($rows), 'format' => 'number'],
                ['label' => 'Units sold', 'value' => round((float) $items->sum('quantity'), 2), 'format' => 'number'],
                ['label' => 'Category revenue', 'value' => round((float) $items->sum('total'), 2), 'format' => 'currency'],
            ],
            'chart' => array_map(fn ($r) => ['label' => $r['category'], 'value' => $r['revenue']], $rows),
            'columns' => [
                ['key' => 'category', 'label' => 'Category', 'format' => 'text'],
                ['key' => 'quantity', 'label' => 'Qty sold', 'format' => 'number'],
                ['key' => 'revenue', 'label' => 'Revenue', 'format' => 'currency'],
            ],
            'rows' => $rows,
        ];
    }

    private function branchesReport(int $tenantId, $from, $to, string $taxNote): array
    {
        $branches = Branch::query()->where('tenant_id', $tenantId)->get();
        $rows = $branches->map(function (Branch $branch) use ($tenantId, $from, $to) {
            $orders = Order::query()
                ->where('tenant_id', $tenantId)
                ->where('branch_id', $branch->id)
                ->where('status', 'completed')
                ->whereBetween('placed_at', [$from, $to])
                ->get();

            return [
                'branch' => $branch->name,
                'code' => $branch->code,
                'orders' => $orders->count(),
                'revenue' => round((float) $orders->sum('total'), 2),
                'avg_ticket' => $orders->count() > 0 ? round((float) $orders->sum('total') / $orders->count(), 2) : 0,
            ];
        })->all();

        return [
            'report' => 'branches',
            'title' => 'Branch performance',
            'tax_note' => $taxNote,
            'summary' => [
                ['label' => 'Branches', 'value' => count($rows), 'format' => 'number'],
                ['label' => 'Total orders', 'value' => array_sum(array_column($rows, 'orders')), 'format' => 'number'],
                ['label' => 'Combined revenue', 'value' => round(array_sum(array_column($rows, 'revenue')), 2), 'format' => 'currency'],
            ],
            'chart' => array_map(fn ($r) => ['label' => $r['branch'], 'value' => $r['revenue']], $rows),
            'columns' => [
                ['key' => 'branch', 'label' => 'Branch', 'format' => 'text'],
                ['key' => 'code', 'label' => 'Code', 'format' => 'text'],
                ['key' => 'orders', 'label' => 'Completed orders', 'format' => 'number'],
                ['key' => 'revenue', 'label' => 'Revenue', 'format' => 'currency'],
                ['key' => 'avg_ticket', 'label' => 'Avg ticket', 'format' => 'currency'],
            ],
            'rows' => $rows,
        ];
    }

    private function staffReport($ordersQuery, string $relation, string $title, string $taxNote): array
    {
        $orders = (clone $ordersQuery)->with("{$relation}:id,name")->where('status', 'completed')->get();
        $rows = $orders->groupBy(fn (Order $o) => $o->{$relation}?->name ?? 'Unassigned')->map(fn ($g, $name) => [
            'staff' => $name,
            'orders' => $g->count(),
            'revenue' => round((float) $g->sum('total'), 2),
            'avg_order' => round((float) $g->sum('total') / max(1, $g->count()), 2),
        ])->sortByDesc('revenue')->values()->all();

        return [
            'report' => $relation === 'cashier' ? 'cashiers' : 'waiters',
            'title' => $title,
            'tax_note' => $taxNote,
            'summary' => [
                ['label' => 'Staff active', 'value' => count($rows), 'format' => 'number'],
                ['label' => 'Orders handled', 'value' => $orders->count(), 'format' => 'number'],
                ['label' => 'Total revenue', 'value' => round((float) $orders->sum('total'), 2), 'format' => 'currency'],
            ],
            'chart' => array_map(fn ($r) => ['label' => $r['staff'], 'value' => $r['revenue']], $rows),
            'columns' => [
                ['key' => 'staff', 'label' => 'Staff member', 'format' => 'text'],
                ['key' => 'orders', 'label' => 'Orders', 'format' => 'number'],
                ['key' => 'revenue', 'label' => 'Revenue', 'format' => 'currency'],
                ['key' => 'avg_order', 'label' => 'Average order', 'format' => 'currency'],
            ],
            'rows' => $rows,
        ];
    }

    private function taxReport($ordersQuery, string $taxNote): array
    {
        $completed = (clone $ordersQuery)->where('status', 'completed')->get();
        $rows = $completed->groupBy(fn (Order $o) => $o->placed_at?->format('Y-m-d') ?? 'Unknown')->sortKeys()->map(fn ($g, $date) => [
            'date' => $date,
            'taxable' => round((float) $g->sum('subtotal') - (float) $g->sum('discount_amount'), 2),
            'tax_amount' => round((float) $g->sum('tax_amount'), 2),
            'service_charge' => round((float) $g->sum('service_charge'), 2),
            'total' => round((float) $g->sum('total'), 2),
        ])->values()->all();

        return [
            'report' => 'tax',
            'title' => 'Tax & service charge summary',
            'tax_note' => $taxNote,
            'summary' => [
                ['label' => 'Taxable sales', 'value' => round((float) $completed->sum('subtotal') - (float) $completed->sum('discount_amount'), 2), 'format' => 'currency'],
                ['label' => 'Tax collected', 'value' => round((float) $completed->sum('tax_amount'), 2), 'format' => 'currency'],
                ['label' => 'Service charges', 'value' => round((float) $completed->sum('service_charge'), 2), 'format' => 'currency'],
            ],
            'chart' => array_map(fn ($r) => ['label' => $r['date'], 'value' => $r['tax_amount']], $rows),
            'columns' => [
                ['key' => 'date', 'label' => 'Date', 'format' => 'text'],
                ['key' => 'taxable', 'label' => 'Taxable base', 'format' => 'currency'],
                ['key' => 'tax_amount', 'label' => 'Tax', 'format' => 'currency'],
                ['key' => 'service_charge', 'label' => 'Service charge', 'format' => 'currency'],
                ['key' => 'total', 'label' => 'Grand total', 'format' => 'currency'],
            ],
            'rows' => $rows,
        ];
    }

    private function discountsReport($ordersQuery, string $taxNote): array
    {
        $discounted = (clone $ordersQuery)->where('discount_amount', '>', 0)->latest('placed_at')->get();
        $rows = $discounted->map(fn (Order $o) => [
            'number' => $o->number,
            'type' => $o->discount_type ?? 'fixed',
            'discount_amount' => (float) $o->discount_amount,
            'total' => (float) $o->total,
            'placed_at' => $o->placed_at?->toIso8601String(),
        ])->all();

        return [
            'report' => 'discounts',
            'title' => 'Discounts applied',
            'tax_note' => $taxNote,
            'summary' => [
                ['label' => 'Discounted orders', 'value' => $discounted->count(), 'format' => 'number'],
                ['label' => 'Total discounted', 'value' => round((float) $discounted->sum('discount_amount'), 2), 'format' => 'currency'],
            ],
            'chart' => array_slice(array_map(fn ($r) => ['label' => $r['number'], 'value' => $r['discount_amount']], $rows), 0, 10),
            'columns' => [
                ['key' => 'number', 'label' => 'Order #', 'format' => 'text'],
                ['key' => 'type', 'label' => 'Type', 'format' => 'text'],
                ['key' => 'discount_amount', 'label' => 'Discount', 'format' => 'currency'],
                ['key' => 'total', 'label' => 'Order total', 'format' => 'currency'],
                ['key' => 'placed_at', 'label' => 'Placed at', 'format' => 'date'],
            ],
            'rows' => $rows,
        ];
    }

    private function paymentsReport(int $tenantId, ?int $branchId, $from, $to, string $taxNote): array
    {
        $payments = OrderPayment::query()
            ->where('tenant_id', $tenantId)
            ->where('status', 'completed')
            ->whereBetween('paid_at', [$from, $to])
            ->when($branchId, fn ($q) => $q->where('branch_id', $branchId))
            ->get();

        $rows = $payments->groupBy('method')->map(fn ($g, $method) => [
            'method' => strtoupper(str_replace('_', ' ', (string) $method)),
            'transactions' => $g->count(),
            'amount' => round((float) $g->sum('amount'), 2),
            'refunded' => round((float) $g->sum('refunded_amount'), 2),
        ])->values()->all();

        return [
            'report' => 'payments',
            'title' => 'Collections by payment method',
            'tax_note' => $taxNote,
            'summary' => [
                ['label' => 'Total collected', 'value' => round((float) $payments->sum('amount'), 2), 'format' => 'currency'],
                ['label' => 'Transactions', 'value' => $payments->count(), 'format' => 'number'],
                ['label' => 'Refunded', 'value' => round((float) $payments->sum('refunded_amount'), 2), 'format' => 'currency'],
            ],
            'chart' => array_map(fn ($r) => ['label' => $r['method'], 'value' => $r['amount']], $rows),
            'columns' => [
                ['key' => 'method', 'label' => 'Method', 'format' => 'text'],
                ['key' => 'transactions', 'label' => 'Transactions', 'format' => 'number'],
                ['key' => 'amount', 'label' => 'Collected', 'format' => 'currency'],
                ['key' => 'refunded', 'label' => 'Refunded', 'format' => 'currency'],
            ],
            'rows' => $rows,
        ];
    }

    private function inventoryReport(int $tenantId, ?int $branchId, string $taxNote): array
    {
        $stocks = InventoryStock::query()
            ->with(['ingredient:id,name,unit,reorder_level,cost_per_unit', 'branch:id,name'])
            ->where('tenant_id', $tenantId)
            ->when($branchId, fn ($q) => $q->where('branch_id', $branchId))
            ->get();

        $rows = $stocks->map(function (InventoryStock $s) {
            $value = (float) $s->quantity * (float) ($s->avg_cost ?: $s->ingredient?->cost_per_unit ?? 0);

            return [
                'ingredient' => $s->ingredient?->name ?? 'Ingredient',
                'branch' => $s->branch?->name ?? 'Branch',
                'quantity' => round((float) $s->quantity, 3),
                'unit' => $s->ingredient?->unit ?? '',
                'avg_cost' => round((float) $s->avg_cost, 2),
                'valuation' => round($value, 2),
            ];
        })->all();

        return [
            'report' => 'inventory',
            'title' => 'Inventory stock valuation',
            'tax_note' => $taxNote,
            'summary' => [
                ['label' => 'Stock lines', 'value' => count($rows), 'format' => 'number'],
                ['label' => 'Total inventory value', 'value' => round(array_sum(array_column($rows, 'valuation')), 2), 'format' => 'currency'],
            ],
            'chart' => array_slice(array_map(fn ($r) => ['label' => $r['ingredient'], 'value' => $r['valuation']], $rows), 0, 12),
            'columns' => [
                ['key' => 'ingredient', 'label' => 'Ingredient', 'format' => 'text'],
                ['key' => 'branch', 'label' => 'Branch', 'format' => 'text'],
                ['key' => 'quantity', 'label' => 'On hand', 'format' => 'number'],
                ['key' => 'unit', 'label' => 'Unit', 'format' => 'text'],
                ['key' => 'avg_cost', 'label' => 'Avg cost', 'format' => 'currency'],
                ['key' => 'valuation', 'label' => 'Valuation', 'format' => 'currency'],
            ],
            'rows' => $rows,
        ];
    }

    private function movementsReport(int $tenantId, ?int $branchId, $from, $to, string $taxNote): array
    {
        $movements = StockMovement::query()
            ->with(['ingredient:id,name,unit', 'branch:id,name'])
            ->where('tenant_id', $tenantId)
            ->when($branchId, fn ($q) => $q->where('branch_id', $branchId))
            ->whereBetween('created_at', [$from, $to])
            ->latest('created_at')
            ->limit(250)
            ->get();

        $rows = $movements->map(fn (StockMovement $m) => [
            'ingredient' => $m->ingredient?->name ?? 'Ingredient',
            'branch' => $m->branch?->name ?? 'Branch',
            'type' => $m->type,
            'quantity' => round((float) $m->quantity, 3),
            'notes' => $m->notes ?? '',
            'created_at' => $m->created_at?->toIso8601String(),
        ])->all();

        $byType = $movements->groupBy('type')->map(fn ($g, $type) => ['label' => $type, 'value' => $g->count()])->values()->all();

        return [
            'report' => 'stock-movements',
            'title' => 'Stock movement summary',
            'tax_note' => $taxNote,
            'summary' => [
                ['label' => 'Movements', 'value' => $movements->count(), 'format' => 'number'],
            ],
            'chart' => $byType,
            'columns' => [
                ['key' => 'ingredient', 'label' => 'Ingredient', 'format' => 'text'],
                ['key' => 'branch', 'label' => 'Branch', 'format' => 'text'],
                ['key' => 'type', 'label' => 'Type', 'format' => 'text'],
                ['key' => 'quantity', 'label' => 'Delta', 'format' => 'number'],
                ['key' => 'notes', 'label' => 'Notes', 'format' => 'text'],
                ['key' => 'created_at', 'label' => 'Recorded', 'format' => 'date'],
            ],
            'rows' => $rows,
        ];
    }

    private function wastageReport(int $tenantId, ?int $branchId, $from, $to, string $taxNote): array
    {
        $records = WastageRecord::query()
            ->with(['ingredient:id,name,unit', 'branch:id,name'])
            ->where('tenant_id', $tenantId)
            ->when($branchId, fn ($q) => $q->where('branch_id', $branchId))
            ->whereBetween('created_at', [$from, $to])
            ->latest('created_at')
            ->get();

        $rows = $records->map(fn (WastageRecord $w) => [
            'ingredient' => $w->ingredient?->name ?? 'Ingredient',
            'branch' => $w->branch?->name ?? 'Branch',
            'quantity' => round((float) $w->quantity, 3),
            'cost' => round((float) $w->cost, 2),
            'reason' => $w->reason,
            'created_at' => $w->created_at?->toIso8601String(),
        ])->all();

        return [
            'report' => 'wastage',
            'title' => 'Wastage & spoilage cost',
            'tax_note' => $taxNote,
            'summary' => [
                ['label' => 'Wastage events', 'value' => $records->count(), 'format' => 'number'],
                ['label' => 'Total loss', 'value' => round((float) $records->sum('cost'), 2), 'format' => 'currency'],
            ],
            'chart' => array_slice(array_map(fn ($r) => ['label' => $r['ingredient'], 'value' => $r['cost']], $rows), 0, 10),
            'columns' => [
                ['key' => 'ingredient', 'label' => 'Ingredient', 'format' => 'text'],
                ['key' => 'branch', 'label' => 'Branch', 'format' => 'text'],
                ['key' => 'quantity', 'label' => 'Quantity', 'format' => 'number'],
                ['key' => 'cost', 'label' => 'Loss', 'format' => 'currency'],
                ['key' => 'reason', 'label' => 'Reason', 'format' => 'text'],
                ['key' => 'created_at', 'label' => 'Recorded', 'format' => 'date'],
            ],
            'rows' => $rows,
        ];
    }

    private function profitReport(int $tenantId, ?int $branchId, $from, $to, string $taxNote): array
    {
        $items = OrderItem::query()
            ->with('order:id,placed_at')
            ->where('tenant_id', $tenantId)
            ->whereHas('order', fn ($q) => $q->where('status', 'completed')->whereBetween('placed_at', [$from, $to])->when($branchId, fn ($b) => $b->where('branch_id', $branchId)))
            ->get();

        $revenue = (float) $items->sum('total');
        $cogs = (float) $items->sum(fn (OrderItem $i) => (float) $i->cost_price * (float) $i->quantity);
        $wastage = (float) WastageRecord::query()
            ->where('tenant_id', $tenantId)
            ->when($branchId, fn ($q) => $q->where('branch_id', $branchId))
            ->whereBetween('created_at', [$from, $to])
            ->sum('cost');
        $netProfit = $revenue - $cogs - $wastage;

        $rows = $items->groupBy('product_name')->map(function ($group, $name) {
            $rev = (float) $group->sum('total');
            $cost = (float) $group->sum(fn (OrderItem $i) => (float) $i->cost_price * (float) $i->quantity);

            return [
                'product' => $name,
                'revenue' => round($rev, 2),
                'cogs' => round($cost, 2),
                'profit' => round($rev - $cost, 2),
            ];
        })->sortByDesc('profit')->values()->all();

        return [
            'report' => 'profit',
            'title' => 'Profit & cost analysis',
            'tax_note' => $taxNote,
            'summary' => [
                ['label' => 'Gross revenue', 'value' => round($revenue, 2), 'format' => 'currency'],
                ['label' => 'COGS', 'value' => round($cogs, 2), 'format' => 'currency'],
                ['label' => 'Wastage cost', 'value' => round($wastage, 2), 'format' => 'currency'],
                ['label' => 'Net margin', 'value' => round($netProfit, 2), 'format' => 'currency'],
            ],
            'chart' => array_slice(array_map(fn ($r) => ['label' => $r['product'], 'value' => $r['profit']], $rows), 0, 10),
            'columns' => [
                ['key' => 'product', 'label' => 'Product', 'format' => 'text'],
                ['key' => 'revenue', 'label' => 'Revenue', 'format' => 'currency'],
                ['key' => 'cogs', 'label' => 'COGS', 'format' => 'currency'],
                ['key' => 'profit', 'label' => 'Gross profit', 'format' => 'currency'],
            ],
            'rows' => $rows,
        ];
    }
}
