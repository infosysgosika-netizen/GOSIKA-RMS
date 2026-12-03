<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Restaurant;

use App\Events\OrderUpdated;
use App\Http\Controllers\Controller;
use App\Models\Order;
use App\Models\RestaurantTable;
use App\Services\OrderService;
use App\Support\ApiResponse;
use App\Support\Presenters;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class OrderController extends Controller
{
    public function __construct(private readonly OrderService $orders)
    {
    }

    public function index(Request $request): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $branchId = $request->integer('branch_id') ?: (int) app('currentBranchId');

        $query = Order::query()
            ->with(['branch:id,name', 'table:id,number,name', 'customer:id,name,phone', 'waiter:id,name'])
            ->withCount('items')
            ->where('tenant_id', $tenantId)
            ->when($branchId, fn ($q) => $q->where('branch_id', $branchId));

        if ($status = $request->string('status')->trim()->value()) {
            $query->where('status', $status);
        }

        if ($type = $request->string('type')->trim()->value()) {
            $query->where('type', $type);
        }

        if ($paymentStatus = $request->string('payment_status')->trim()->value()) {
            $query->where('payment_status', $paymentStatus);
        }

        if ($tableId = $request->integer('table_id')) {
            $query->where('table_id', $tableId);
        }

        if ($from = $request->string('from')->trim()->value()) {
            $query->whereDate('created_at', '>=', $from);
        }

        if ($to = $request->string('to')->trim()->value()) {
            $query->whereDate('created_at', '<=', $to);
        }

        if ($search = $request->string('search')->trim()->value()) {
            $query->where(fn ($q) => $q->where('number', 'like', "%{$search}%")
                ->orWhere('customer_name', 'like', "%{$search}%")
                ->orWhere('customer_phone', 'like', "%{$search}%")
                ->orWhereHas('customer', fn ($cq) => $cq->where('name', 'like', "%{$search}%")->orWhere('phone', 'like', "%{$search}%")));
        }

        $sortBy = in_array($request->string('sort_by')->value(), ['created_at', 'total', 'status'], true)
            ? $request->string('sort_by')->value()
            : 'created_at';
        $sortDir = $request->string('sort_dir')->value() === 'asc' ? 'asc' : 'desc';

        $paginator = $query->orderBy($sortBy, $sortDir)->paginate(min(100, max(1, $request->integer('per_page', 15))));
        $paginator->getCollection()->transform(fn (Order $o) => Presenters::order($o));

        return ApiResponse::paginated($paginator);
    }

    public function store(Request $request): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $branchId = (int) app('currentBranchId');

        $validated = $request->validate([
            'type' => ['required', 'in:dine_in,takeaway,delivery,qr'],
            'table_id' => ['nullable', 'integer'],
            'customer_id' => ['nullable', 'integer'],
            'customer_name' => ['nullable', 'string', 'max:120'],
            'customer_phone' => ['nullable', 'string', 'max:32'],
            'notes' => ['nullable', 'string', 'max:500'],
            'discount' => ['nullable', 'array'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.product_id' => ['required', 'integer'],
            'items.*.variant_id' => ['nullable', 'integer'],
            'items.*.quantity' => ['required', 'numeric', 'min:0.01'],
            'items.*.modifier_ids' => ['nullable', 'array'],
            'items.*.notes' => ['nullable', 'string', 'max:255'],
        ]);

        $order = $this->orders->create($tenantId, $branchId, $validated, $request->user());
        try {
            broadcast(new OrderUpdated($order, 'created'))->toOthers();
        } catch (\Throwable) {
        }

        return ApiResponse::created(Presenters::order($order, true));
    }

    public function show(int $id): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $order = Order::query()->where('tenant_id', $tenantId)->findOrFail($id);

        return ApiResponse::success(Presenters::order($order, true));
    }

    public function changeStatus(Request $request, int $id): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $order = Order::query()->where('tenant_id', $tenantId)->findOrFail($id);

        $validated = $request->validate([
            'status' => ['required', 'in:pending,confirmed,preparing,ready,served,completed,cancelled'],
            'note' => ['nullable', 'string', 'max:255'],
        ]);

        $updated = $this->orders->transition($order, $validated['status'], $request->user(), $validated['note'] ?? null);
        try {
            broadcast(new OrderUpdated($updated))->toOthers();
        } catch (\Throwable) {
        }

        return ApiResponse::success(Presenters::order($updated, true));
    }

    public function cancel(Request $request, int $id): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $order = Order::query()->where('tenant_id', $tenantId)->findOrFail($id);
        $validated = $request->validate(['reason' => ['required', 'string', 'max:255']]);

        $cancelled = $this->orders->cancel($order, $validated['reason'], $request->user());
        try {
            broadcast(new OrderUpdated($cancelled, 'cancelled'))->toOthers();
        } catch (\Throwable) {
        }

        return ApiResponse::success(Presenters::order($cancelled, true));
    }

    public function transfer(Request $request, int $id): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $order = Order::query()->where('tenant_id', $tenantId)->findOrFail($id);
        $validated = $request->validate(['table_id' => ['required', 'integer']]);

        $targetTable = RestaurantTable::query()
            ->where('tenant_id', $tenantId)
            ->where('branch_id', $order->branch_id)
            ->findOrFail($validated['table_id']);

        DB::transaction(function () use ($order, $targetTable) {
            if ($order->table_id) {
                RestaurantTable::query()->whereKey($order->table_id)->update(['status' => 'available']);
            }
            $order->update(['table_id' => $targetTable->id, 'type' => 'dine_in']);
            $targetTable->update(['status' => 'occupied']);
        });

        return ApiResponse::success(Presenters::order($order->refresh(), true));
    }

    public function split(Request $request, int $id): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $order = Order::query()->where('tenant_id', $tenantId)->findOrFail($id);

        $validated = $request->validate([
            'items' => ['required', 'array', 'min:1'],
            'items.*.item_id' => ['required', 'integer'],
            'items.*.quantity' => ['required', 'numeric', 'min:0.01'],
        ]);

        $result = $this->orders->split($order, $validated['items'], $request->user());

        return ApiResponse::success(Presenters::order($result['order'], true), 'Order split successfully.');
    }
}
