<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Operations;

use App\Events\OrderUpdated;
use App\Http\Controllers\Controller;
use App\Models\Category;
use App\Models\Order;
use App\Models\Product;
use App\Models\RestaurantSetting;
use App\Models\RestaurantTable;
use App\Services\NotificationService;
use App\Services\OrderService;
use App\Support\ApiResponse;
use App\Support\Presenters;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PosController extends Controller
{
    public function __construct(
        private readonly OrderService $orders,
        private readonly NotificationService $notifications,
    ) {
    }

    public function menu(): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $branchId = (int) app('currentBranchId');

        $categories = Category::query()
            ->where('tenant_id', $tenantId)
            ->where('is_active', true)
            ->orderBy('sort_order')
            ->orderBy('name')
            ->get()
            ->map(fn (Category $c) => Presenters::category($c));

        $products = Product::query()
            ->with(['category:id,name', 'variants', 'modifierGroups.modifiers'])
            ->where('tenant_id', $tenantId)
            ->orderBy('sort_order')
            ->orderBy('name')
            ->get()
            ->map(fn (Product $p) => Presenters::product($p));

        $settingsRows = RestaurantSetting::query()
            ->where('tenant_id', $tenantId)
            ->where(fn ($q) => $q->whereNull('branch_id')->orWhere('branch_id', $branchId))
            ->get()
            ->sortBy(fn (RestaurantSetting $s) => $s->branch_id ? 1 : 0)
            ->mapWithKeys(fn (RestaurantSetting $s) => [$s->key => $s->value]);

        return ApiResponse::success([
            'categories' => $categories,
            'products' => $products,
            'tax_inclusive' => (bool) ($settingsRows->get('tax_inclusive') ?? false),
            'service_charge_rate' => (float) ($settingsRows->get('service_charge_percent') ?? 0),
            'settings' => [
                'tax_inclusive' => (bool) ($settingsRows->get('tax_inclusive') ?? false),
                'service_charge_rate' => (float) ($settingsRows->get('service_charge_percent') ?? 0),
                'default_tax_rate' => (float) ($settingsRows->get('default_tax_rate') ?? 13),
            ],
        ]);
    }

    public function tables(): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $branchId = (int) app('currentBranchId');

        $castType = \Illuminate\Support\Facades\DB::getDriverName() === 'sqlite' ? 'INTEGER' : 'UNSIGNED';

        $tables = RestaurantTable::query()
            ->with(['diningArea:id,name', 'activeOrder', 'branch.tenant'])
            ->where('tenant_id', $tenantId)
            ->where('branch_id', $branchId)
            ->orderByRaw("CAST(number AS {$castType}) ASC, number ASC")
            ->get()
            ->map(fn (RestaurantTable $t) => Presenters::table($t));

        return ApiResponse::success($tables);
    }

    public function heldOrders(): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $branchId = (int) app('currentBranchId');

        $held = Order::query()
            ->with(['branch:id,name', 'table:id,number,name', 'customer:id,name,phone', 'items.modifiers'])
            ->where('tenant_id', $tenantId)
            ->where('branch_id', $branchId)
            ->where('status', 'held')
            ->latest('updated_at')
            ->get()
            ->map(fn (Order $o) => Presenters::order($o, true));

        return ApiResponse::success($held);
    }

    public function storeOrder(Request $request): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $branchId = (int) app('currentBranchId');

        $validated = $request->validate([
            'type' => ['required', 'in:dine_in,takeaway,delivery,qr'],
            'status' => ['sometimes', 'in:pending,held'],
            'table_id' => ['nullable', 'integer'],
            'customer_id' => ['nullable', 'integer'],
            'customer_name' => ['nullable', 'string', 'max:120'],
            'customer_phone' => ['nullable', 'string', 'max:32'],
            'customer_email' => ['nullable', 'email', 'max:254'],
            'notes' => ['nullable', 'string', 'max:500'],
            'discount' => ['nullable', 'array'],
            'discount.type' => ['nullable', 'in:percent,fixed'],
            'discount.value' => ['nullable', 'numeric', 'min:0'],
            'tip_amount' => ['nullable', 'numeric', 'min:0'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.product_id' => ['required', 'integer'],
            'items.*.variant_id' => ['nullable', 'integer'],
            'items.*.quantity' => ['required', 'numeric', 'min:0.01'],
            'items.*.modifier_ids' => ['nullable', 'array'],
            'items.*.notes' => ['nullable', 'string', 'max:255'],
        ]);

        if (! empty($validated['discount']['value']) && (float) $validated['discount']['value'] > 0 && ! $request->user()->hasPermission('orders.discount')) {
            return ApiResponse::error('You do not have permission to apply discounts.', 403);
        }

        $validated['source'] = 'pos';
        $order = $this->orders->create($tenantId, $branchId, $validated, $request->user());

        if ($order->status !== 'held') {
            $this->notifications->tenantAdmins($tenantId, 'New POS order', "Order {$order->number} created.", 'order', ['order_id' => $order->id]);
            try {
                broadcast(new OrderUpdated($order, 'created'))->toOthers();
            } catch (\Throwable) {
            }
        }

        return ApiResponse::created(Presenters::order($order, true));
    }

    public function hold(int $id): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $order = Order::query()->where('tenant_id', $tenantId)->findOrFail($id);
        $updated = $this->orders->markHeld($order, true);

        return ApiResponse::success(Presenters::order($updated, true), 'Order placed on hold.');
    }

    public function resume(int $id): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $order = Order::query()->where('tenant_id', $tenantId)->findOrFail($id);
        $updated = $this->orders->markHeld($order, false);

        return ApiResponse::success(Presenters::order($updated, true), 'Held order resumed.');
    }

    public function checkout(Request $request, int $id): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $order = Order::query()->where('tenant_id', $tenantId)->findOrFail($id);

        $validated = $request->validate([
            'payments' => ['required', 'array', 'min:1'],
            'payments.*.method' => ['required', 'in:cash,card,esewa,khalti,fonepay,bank_transfer,other'],
            'payments.*.amount' => ['required', 'numeric', 'min:0.01'],
            'payments.*.tendered' => ['nullable', 'numeric', 'min:0'],
            'payments.*.reference' => ['nullable', 'string', 'max:120'],
            'discount' => ['nullable', 'array'],
            'discount.type' => ['nullable', 'in:percent,fixed'],
            'discount.value' => ['nullable', 'numeric', 'min:0'],
            'tip' => ['nullable', 'numeric', 'min:0'],
        ]);

        if (! empty($validated['discount']['value']) && (float) $validated['discount']['value'] > 0 && ! $request->user()->hasPermission('orders.discount')) {
            return ApiResponse::error('You do not have permission to apply discounts.', 403);
        }

        $options = [];
        if (isset($validated['discount'])) {
            $options['discount_type'] = $validated['discount']['type'] ?? null;
            $options['discount_value'] = $validated['discount']['value'] ?? 0;
        }
        if (array_key_exists('tip', $validated)) {
            $options['tip_amount'] = $validated['tip'] ?? 0;
        }

        $result = $this->orders->checkout($order, $validated['payments'], $request->user(), $options);

        try {
            broadcast(new OrderUpdated($result['order'], 'paid'))->toOthers();
        } catch (\Throwable) {
        }

        return ApiResponse::success([
            'order' => Presenters::order($result['order'], true),
            'payment' => $result['payment'] ? Presenters::payment($result['payment']) : null,
            'receipt' => $result['receipt'],
        ], 'Payment completed.');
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

        return ApiResponse::success([
            'order' => Presenters::order($result['order'], true),
            'split_order' => Presenters::order($result['split_order'], true),
        ], 'Bill split.');
    }
}
