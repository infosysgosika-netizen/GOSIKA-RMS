<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Operations;

use App\Events\OrderUpdated;
use App\Http\Controllers\Controller;
use App\Models\Order;
use App\Models\OrderItem;
use App\Services\OrderService;
use App\Support\ApiResponse;
use App\Support\Presenters;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class KitchenController extends Controller
{
    public function __construct(private readonly OrderService $orders)
    {
    }

    public function index(): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $branchId = (int) app('currentBranchId');

        $tickets = Order::query()
            ->with(['branch:id,name', 'table:id,number,name', 'customer:id,name,phone', 'waiter:id,name', 'items.modifiers'])
            ->where('tenant_id', $tenantId)
            ->where('branch_id', $branchId)
            ->whereIn('status', ['pending', 'confirmed', 'preparing', 'ready'])
            ->orderBy('placed_at')
            ->get();

        $new = $tickets->whereIn('status', ['pending', 'confirmed'])->values()->map(fn (Order $o) => Presenters::order($o, true));
        $preparing = $tickets->where('status', 'preparing')->values()->map(fn (Order $o) => Presenters::order($o, true));
        $ready = $tickets->where('status', 'ready')->values()->map(fn (Order $o) => Presenters::order($o, true));

        $completedToday = Order::query()
            ->where('tenant_id', $tenantId)
            ->where('branch_id', $branchId)
            ->where('status', 'completed')
            ->whereNotNull('placed_at')
            ->whereNotNull('completed_at')
            ->whereDate('completed_at', today())
            ->get(['placed_at', 'completed_at']);

        $avgPrepMinutes = $completedToday->isNotEmpty()
            ? round($completedToday->avg(fn (Order $o) => max(1, $o->placed_at->diffInMinutes($o->completed_at))), 1)
            : null;

        return ApiResponse::success([
            'new' => $new,
            'preparing' => $preparing,
            'ready' => $ready,
            'average_prep_minutes' => $avgPrepMinutes,
        ]);
    }

    public function accept(Request $request, int $id): JsonResponse
    {
        $order = $this->findTicket($id);
        $updated = $this->orders->transition($order, 'confirmed', $request->user(), 'Accepted by kitchen');
        try {
            broadcast(new OrderUpdated($updated))->toOthers();
        } catch (\Throwable) {
        }

        return ApiResponse::success(Presenters::order($updated, true));
    }

    public function start(Request $request, int $id): JsonResponse
    {
        $order = $this->findTicket($id);
        $updated = $this->orders->transition($order, 'preparing', $request->user(), 'Preparation started');
        $updated->items()->where('status', 'pending')->update(['status' => 'preparing']);
        try {
            broadcast(new OrderUpdated($updated))->toOthers();
        } catch (\Throwable) {
        }

        return ApiResponse::success(Presenters::order($updated->refresh(), true));
    }

    public function ready(Request $request, int $id): JsonResponse
    {
        $order = $this->findTicket($id);
        $updated = $this->orders->transition($order, 'ready', $request->user(), 'Order ready for service');
        $updated->items()->update(['status' => 'ready']);
        try {
            broadcast(new OrderUpdated($updated))->toOthers();
        } catch (\Throwable) {
        }

        return ApiResponse::success(Presenters::order($updated->refresh(), true));
    }

    public function completeItem(int $id, int $itemId): JsonResponse
    {
        $order = $this->findTicket($id);
        $item = OrderItem::query()->where('order_id', $order->id)->findOrFail($itemId);
        $item->update(['status' => 'ready']);

        return ApiResponse::success(Presenters::order($order->refresh(), true));
    }

    private function findTicket(int $id): Order
    {
        $tenantId = (int) app('currentTenantId');
        $branchId = (int) app('currentBranchId');

        return Order::query()
            ->where('tenant_id', $tenantId)
            ->where('branch_id', $branchId)
            ->findOrFail($id);
    }
}
