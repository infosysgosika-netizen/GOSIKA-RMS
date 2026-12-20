<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\Customer;
use App\Models\Modifier;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\OrderItemModifier;
use App\Models\OrderPayment;
use App\Models\OrderStatusHistory;
use App\Models\Product;
use App\Models\ProductVariant;
use App\Models\RestaurantSetting;
use App\Models\RestaurantTable;
use App\Models\Shift;
use App\Models\User;
use App\Support\Presenters;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class OrderService
{
    public function __construct(
        private readonly InventoryService $inventory,
        private readonly TransactionalEmailService $emails,
    )
    {
    }

    public function create(int $tenantId, int $branchId, array $data, ?User $user = null): Order
    {
        return DB::transaction(function () use ($tenantId, $branchId, $data, $user) {
            $type = $data['type'] ?? 'dine_in';
            $tableId = $data['table_id'] ?? null;

            if ($type === 'dine_in' && $tableId) {
                $table = RestaurantTable::query()
                    ->withoutGlobalScope('tenant')
                    ->where('tenant_id', $tenantId)
                    ->where('branch_id', $branchId)
                    ->findOrFail($tableId);

                if ($table->status === 'occupied' && ! ($data['allow_occupied_table'] ?? false)) {
                    throw ValidationException::withMessages(['table_id' => ['This table already has an open order.']]);
                }
            }

            $customerId = $data['customer_id'] ?? null;

            if (! $customerId && (! empty($data['customer_phone']) || ! empty($data['customer_email']))) {
                $customerQuery = Customer::query()
                    ->withoutGlobalScope('tenant')
                    ->where('tenant_id', $tenantId);

                if (! empty($data['customer_phone'])) {
                    $customerQuery->where('phone', $data['customer_phone']);
                } else {
                    $customerQuery->where('email', $data['customer_email']);
                }

                $customer = $customerQuery->first();

                if (! $customer) {
                    $customer = Customer::query()->create([
                        'tenant_id' => $tenantId,
                        'name' => $data['customer_name'] ?? 'Walk-in guest',
                        'phone' => $data['customer_phone'] ?? null,
                        'email' => $data['customer_email'] ?? null,
                    ]);
                } else {
                    $customer->fill(array_filter([
                        'name' => $data['customer_name'] ?? null,
                        'email' => $data['customer_email'] ?? null,
                    ], fn ($value) => $value !== null && $value !== ''))->save();
                }

                $customerId = $customer->id;
            }

            $order = Order::query()->create([
                'tenant_id' => $tenantId,
                'branch_id' => $branchId,
                'number' => $this->number(),
                'type' => $type,
                'status' => $data['status'] ?? 'pending',
                'source' => $data['source'] ?? 'pos',
                'table_id' => $tableId,
                'customer_id' => $customerId,
                'waiter_id' => $data['waiter_id'] ?? $user?->id,
                'cashier_id' => $user?->id,
                'shift_id' => $data['shift_id'] ?? $this->openShiftId($tenantId, $branchId, $user),
                'notes' => $data['notes'] ?? null,
                'customer_name' => $data['customer_name'] ?? null,
                'customer_phone' => $data['customer_phone'] ?? null,
                'placed_at' => now(),
                'discount_type' => data_get($data, 'discount.type'),
                'discount_value' => data_get($data, 'discount.value', 0),
                'tip_amount' => $data['tip_amount'] ?? 0,
            ]);

            $this->syncItems($order, $data['items'] ?? []);
            $this->recalculate($order);
            $this->recordStatus($order, $order->status, 'Order created', $user);

            if ($tableId && $type === 'dine_in') {
                RestaurantTable::query()->withoutGlobalScope('tenant')->whereKey($tableId)->update(['status' => 'occupied']);
            }

            return $order->refresh()->load('items.modifiers', 'payments', 'table', 'customer', 'statusHistory');
        });
    }

    public function syncItems(Order $order, array $items): void
    {
        if (empty($items)) {
            throw ValidationException::withMessages(['items' => ['Add at least one item to the order.']]);
        }

        $order->items()->delete();
        $settings = $this->settings((int) $order->tenant_id, (int) $order->branch_id);
        $taxMode = (bool) data_get($settings, 'tax_inclusive', false) ? 'inclusive' : 'exclusive';
        $taxCalc = app(TaxCalculationService::class);

        foreach ($items as $row) {
            $product = Product::query()
                ->withoutGlobalScope('tenant')
                ->where('tenant_id', $order->tenant_id)
                ->find($row['product_id'] ?? null);

            if (! $product) {
                throw ValidationException::withMessages(['items' => ['One of the selected products is no longer available.']]);
            }

            $quantity = max(0.01, (float) ($row['quantity'] ?? 1));
            $variant = null;

            if (! empty($row['variant_id'])) {
                $variant = ProductVariant::query()
                    ->withoutGlobalScope('tenant')
                    ->where('tenant_id', $order->tenant_id)
                    ->where('product_id', $product->id)
                    ->findOrFail($row['variant_id']);
            }

            $unitPrice = (float) ($variant?->price ?? $product->price);
            $modifierIds = $row['modifier_ids'] ?? [];
            $modifiers = empty($modifierIds)
                ? collect()
                : Modifier::query()->withoutGlobalScope('tenant')->where('tenant_id', $order->tenant_id)->whereIn('id', $modifierIds)->get();

            $modifierTotal = $modifiers->sum(fn (Modifier $modifier) => (float) $modifier->price);
            $taxRate = (float) $product->tax_rate;
            $calc = $taxCalc->calculateLine($unitPrice + $modifierTotal, $quantity, $taxRate, 0.0, $taxMode);
            $taxAmount = $calc['tax'];

            $item = OrderItem::query()->create([
                'tenant_id' => $order->tenant_id,
                'order_id' => $order->id,
                'product_id' => $product->id,
                'product_name' => $product->name,
                'variant_name' => $variant?->name,
                'quantity' => $quantity,
                'unit_price' => $unitPrice,
                'cost_price' => (float) ($variant?->cost_price ?? $product->cost_price),
                'tax_rate' => $taxRate,
                'tax_amount' => $taxAmount,
                'total' => $calc['total'],
                'notes' => $row['notes'] ?? null,
                'station' => $product->station,
            ]);

            foreach ($modifiers as $modifier) {
                OrderItemModifier::query()->create([
                    'tenant_id' => $order->tenant_id,
                    'order_item_id' => $item->id,
                    'modifier_id' => $modifier->id,
                    'name' => $modifier->name,
                    'price' => $modifier->price,
                    'quantity' => 1,
                ]);
            }
        }
    }

    public function recalculate(Order $order, array $options = []): Order
    {
        $order->load('items');
        $subtotal = (float) $order->items->sum(fn (OrderItem $item) => (float) $item->unit_price * (float) $item->quantity + (float) $item->modifiers()->sum('price') * (float) $item->quantity);
        $tax = (float) $order->items->sum('tax_amount');

        $discountType = $options['discount_type'] ?? $order->discount_type;
        $discountValue = (float) ($options['discount_value'] ?? $order->discount_value);
        $discount = $discountType === 'percent'
            ? $subtotal * min(100, max(0, $discountValue)) / 100
            : min($subtotal, max(0, $discountValue));

        $settings = $this->settings((int) $order->tenant_id, (int) $order->branch_id);
        $taxInclusive = (bool) data_get($settings, 'tax_inclusive', false);
        $servicePercent = (float) data_get($settings, 'service_charge_percent', 0);
        $netAmount = max(0, $subtotal - $discount);
        $service = round($netAmount * $servicePercent / 100, 2);
        $tip = (float) ($options['tip_amount'] ?? $order->tip_amount);

        if ($taxInclusive) {
            // Recompute extracted tax proportionally when a discount is applied
            $discountRatio = $subtotal > 0 ? ($netAmount / $subtotal) : 1.0;
            $tax = round($tax * $discountRatio, 2);
            $total = round(max(0, $netAmount + $service + $tip), 2);
        } else {
            $total = round(max(0, $netAmount + $tax + $service + $tip), 2);
        }
        $paid = (float) $order->payments()->where('status', 'completed')->sum('amount');

        $order->fill([
            'subtotal' => round($subtotal, 2),
            'discount_type' => $discountType,
            'discount_value' => $discountValue,
            'discount_amount' => round($discount, 2),
            'tax_amount' => round($tax, 2),
            'service_charge' => $service,
            'tip_amount' => $tip,
            'total' => $total,
            'paid_amount' => round($paid, 2),
            'due_amount' => round(max(0, $total - $paid), 2),
            'payment_status' => $paid <= 0 ? 'unpaid' : ($paid + 0.009 >= $total ? 'paid' : 'partial'),
        ])->save();

        return $order->refresh();
    }

    public function checkout(Order $order, array $payments, ?User $user = null, array $options = []): array
    {
        return DB::transaction(function () use ($order, $payments, $user, $options) {
            $order->refresh()->load('items');

            if ($order->status === 'cancelled') {
                throw ValidationException::withMessages(['order' => ['A cancelled order cannot be paid.']]);
            }

            $this->recalculate($order, $options);

            $totalPaid = (float) $order->paid_amount;
            $total = (float) $order->total;
            $incoming = collect($payments)->sum(fn ($payment) => (float) ($payment['amount'] ?? 0));

            if ($incoming <= 0) {
                throw ValidationException::withMessages(['payments' => ['Enter at least one payment amount.']]);
            }

            if ($totalPaid + $incoming > $total + 0.01) {
                throw ValidationException::withMessages(['payments' => ['Payment exceeds the order total.']]);
            }

            $shiftId = $order->shift_id ?? $this->openShiftId((int) $order->tenant_id, (int) $order->branch_id, $user);

            foreach ($payments as $payment) {
                $amount = (float) ($payment['amount'] ?? 0);

                if ($amount <= 0) {
                    continue;
                }

                OrderPayment::query()->create([
                    'tenant_id' => $order->tenant_id,
                    'order_id' => $order->id,
                    'branch_id' => $order->branch_id,
                    'shift_id' => $shiftId,
                    'reference' => 'PAY-'.now()->format('Ymd').'-'.strtoupper(Str::random(6)),
                    'method' => $payment['method'] ?? 'cash',
                    'amount' => $amount,
                    'tendered' => $payment['tendered'] ?? null,
                    'change_amount' => max(0, (float) ($payment['tendered'] ?? 0) - $amount),
                    'status' => 'completed',
                    'gateway_reference' => $payment['reference'] ?? null,
                    'paid_at' => now(),
                    'processed_by' => $user?->id,
                ]);
            }

            $this->recalculate($order);

            if ((float) $order->due_amount <= 0.009) {
                $onlineQrOrder = $order->source === 'qr';
                $order->status = $onlineQrOrder ? 'confirmed' : 'completed';
                $order->completed_at = $onlineQrOrder ? null : now();
                $order->save();

                if ($order->table_id && ! $onlineQrOrder) {
                    RestaurantTable::query()->withoutGlobalScope('tenant')->whereKey($order->table_id)->update(['status' => 'available']);
                }

                if (! $onlineQrOrder) {
                    $this->updateCustomerStats($order);
                    $this->inventory->consumeOrder($order, $user);
                    $this->queueCustomerReceipt($order);
                }
            }

            $this->recordStatus($order, $order->status, 'Payment recorded', $user);

            return [
                'order' => $order->refresh()->load('items.modifiers', 'payments', 'table', 'customer'),
                'payment' => $order->payments()->latest('id')->first(),
                'receipt' => $this->receipt($order->refresh()->load('items.modifiers', 'payments', 'table', 'branch', 'cashier')),
            ];
        });
    }

    public function transition(Order $order, string $status, ?User $user = null, ?string $note = null): Order
    {
        $allowed = [
            'pending' => ['confirmed', 'preparing', 'cancelled'],
            'held' => ['pending', 'cancelled'],
            'confirmed' => ['preparing', 'ready', 'cancelled'],
            'preparing' => ['ready', 'cancelled'],
            'ready' => ['served', 'completed', 'cancelled'],
            'served' => ['completed'],
        ];

        if (! in_array($status, $allowed[$order->status] ?? [], true)) {
            throw ValidationException::withMessages(['status' => ["An order in {$order->status} state cannot move to {$status}."]]);
        }

        return DB::transaction(function () use ($order, $status, $user, $note) {
            $order->status = $status;
            $order->completed_at = in_array($status, ['completed', 'served'], true) ? now() : $order->completed_at;
            $order->save();

            if (in_array($status, ['completed', 'cancelled'], true) && $order->table_id) {
                RestaurantTable::query()->withoutGlobalScope('tenant')->whereKey($order->table_id)->update(['status' => 'available']);
            }

            if ($status === 'completed') {
                $this->updateCustomerStats($order);
                $this->inventory->consumeOrder($order, $user);
                $this->queueCustomerReceipt($order);
            }

            $this->recordStatus($order, $status, $note, $user);

            return $order->refresh()->load('items.modifiers', 'payments', 'statusHistory', 'table');
        });
    }

    public function cancel(Order $order, string $reason, ?User $user = null): Order
    {
        return DB::transaction(function () use ($order, $reason, $user) {
            if ($order->status === 'completed') {
                throw ValidationException::withMessages(['order' => ['Completed orders must be refunded rather than cancelled.']]);
            }

            $order->status = 'cancelled';
            $order->cancelled_at = now();
            $order->cancel_reason = $reason;
            $order->save();

            if ($order->table_id) {
                RestaurantTable::query()->withoutGlobalScope('tenant')->whereKey($order->table_id)->update(['status' => 'available']);
            }

            $this->recordStatus($order, 'cancelled', $reason, $user);

            return $order->refresh()->load('items.modifiers', 'payments', 'statusHistory');
        });
    }

    public function receipt(Order $order): array
    {
        $tenant = $order->branch?->tenant;
        $logoSetting = $tenant
            ? RestaurantSetting::query()
                ->where('tenant_id', $tenant->id)
                ->whereNull('branch_id')
                ->where('key', 'logo_url')
                ->first()
            : null;
        $logoValue = $logoSetting?->value;
        if (is_array($logoValue)) {
            $logoValue = data_get($logoValue, 'path', data_get($logoValue, 'url'));
        }
        $logoPath = is_string($logoValue) && $logoValue !== '' ? $logoValue : $tenant?->logo_path;

        $receiptSettings = $tenant
            ? RestaurantSetting::query()
                ->where('tenant_id', $tenant->id)
                ->whereNull('branch_id')
                ->whereIn('key', ['restaurant_name', 'header', 'footer', 'show_logo'])
                ->get()
                ->keyBy('key')
            : collect();
        $settingValue = fn (string $key, mixed $default = null) => $receiptSettings->get($key)?->value ?? $default;

        return [
            'number' => $order->number,
            'order_number' => $order->number,
            'tracking_token' => $order->tracking_token,
            'tracking_url' => $order->tracking_token ? url('/track/'.$order->tracking_token) : null,
            'qr_url' => null,
            'restaurant' => (string) $settingValue('restaurant_name', $tenant?->name ?? 'Restaurant'),
            'logo_url' => Presenters::mediaUrl(is_string($logoPath) ? $logoPath : null),
            'show_logo' => (bool) $settingValue('show_logo', true),
            'receipt_header' => (string) $settingValue('header', $tenant?->name ?? 'Restaurant'),
            'receipt_footer' => (string) $settingValue('footer', 'Thank you for dining with us.'),
            'issued_at' => $order->completed_at?->toIso8601String() ?? now()->toIso8601String(),
            'branch_name' => $order->branch?->name,
            'branch' => $order->branch?->name,
            'cashier_name' => $order->cashier?->name,
            'cashier' => $order->cashier?->name,
            'table' => $order->table?->number,
            'type' => $order->type,
            'items' => $order->items->map(fn (OrderItem $item) => [
                'name' => $item->product_name,
                'variant' => $item->variant_name,
                'quantity' => (float) $item->quantity,
                'unit_price' => (float) $item->unit_price,
                'total' => (float) $item->total,
                'modifiers' => $item->modifiers->map(fn ($modifier) => ['name' => $modifier->name, 'price' => (float) $modifier->price]),
            ]),
            'subtotal' => (float) $order->subtotal,
            'discount' => (float) $order->discount_amount,
            'tax' => (float) $order->tax_amount,
            'service_charge' => (float) $order->service_charge,
            'tip' => (float) $order->tip_amount,
            'total' => (float) $order->total,
            'paid' => (float) $order->paid_amount,
            'due' => (float) $order->due_amount,
            'payments' => $order->payments->map(fn (OrderPayment $payment) => [
                'method' => $payment->method,
                'amount' => (float) $payment->amount,
            ]),
        ];
    }

    private function queueCustomerReceipt(Order $order): void
    {
        $order->loadMissing(['customer', 'branch.tenant', 'items.modifiers', 'payments']);
        $recipient = $order->customer?->email;

        if (! is_string($recipient) || filter_var($recipient, FILTER_VALIDATE_EMAIL) === false) {
            return;
        }

        $receipt = $this->receipt($order);
        $currency = $order->branch?->tenant?->currency ?? 'NPR';
        $formatAmount = fn ($amount) => number_format((float) $amount, 2).' '.$currency;
        $items = $receipt['items']->map(fn (array $item) => [
            'name' => $item['name'].($item['variant'] ? " ({$item['variant']})" : ''),
            'quantity' => $item['quantity'],
            'total' => $formatAmount($item['total']),
        ])->all();

        $this->emails->queueOnce(
            "order:{$order->id}:receipt",
            'order_receipt',
            $recipient,
            [
                'customer_name' => $order->customer?->name ?? $order->customer_name ?? 'Guest',
                'order_number' => $order->number,
                'restaurant_name' => $order->branch?->tenant?->name ?? 'Restaurant',
            ],
            url('/track/'.$order->tracking_token),
            [
                'Order number' => $order->number,
                'Subtotal' => $formatAmount($receipt['subtotal']),
                'Tax' => $formatAmount($receipt['tax']),
                'Order total' => $formatAmount($receipt['total']),
                'Amount paid' => $formatAmount($receipt['paid']),
                'Balance due' => $formatAmount($receipt['due']),
            ],
            $items,
        );
    }

    public function markHeld(Order $order, bool $held = true): Order
    {
        $order->status = $held ? 'held' : 'pending';
        $order->save();
        $this->recordStatus($order, $order->status, $held ? 'Order held' : 'Order resumed');

        return $order->refresh();
    }

    public function split(Order $order, array $itemRows, ?User $user = null): array
    {
        return DB::transaction(function () use ($order, $itemRows, $user) {
            $newOrder = $order->replicate(['number', 'tracking_token']);
            $newOrder->number = $this->number();
            $newOrder->status = 'pending';
            $newOrder->payment_status = 'unpaid';
            $newOrder->paid_amount = 0;
            $newOrder->due_amount = 0;
            $newOrder->placed_at = now();
            $newOrder->completed_at = null;
            $newOrder->cancelled_at = null;
            $newOrder->save();

            foreach ($itemRows as $row) {
                $item = $order->items()->find($row['item_id'] ?? null);

                if (! $item) {
                    continue;
                }

                $quantity = min((float) $item->quantity, (float) ($row['quantity'] ?? 0));

                if ($quantity <= 0) {
                    continue;
                }

                $ratio = $quantity / (float) $item->quantity;
                $newItem = $item->replicate();
                $newItem->order_id = $newOrder->id;
                $newItem->quantity = $quantity;
                $newItem->tax_amount = (float) $item->tax_amount * $ratio;
                $newItem->total = (float) $item->total * $ratio;
                $newItem->save();

                $item->quantity = (float) $item->quantity - $quantity;
                $item->tax_amount = (float) $item->tax_amount * (1 - $ratio);
                $item->total = (float) $item->total * (1 - $ratio);
                $item->save();
            }

            $this->recalculate($order);
            $this->recalculate($newOrder);
            $this->recordStatus($order, $order->status, 'Order split', $user);
            $this->recordStatus($newOrder, 'pending', 'Created from split order '.$order->number, $user);

            return [
                'order' => $order->refresh()->load('items.modifiers'),
                'split_order' => $newOrder->refresh()->load('items.modifiers'),
            ];
        });
    }

    private function number(): string
    {
        do {
            $number = 'ORD-'.now()->format('Ymd').'-'.strtoupper(Str::random(5));
        } while (Order::query()->withoutGlobalScope('tenant')->where('number', $number)->exists());

        return $number;
    }

    private function openShiftId(int $tenantId, int $branchId, ?User $user): ?int
    {
        return Shift::query()
            ->withoutGlobalScope('tenant')
            ->where('tenant_id', $tenantId)
            ->where('branch_id', $branchId)
            ->when($user, fn ($query) => $query->where('user_id', $user->id))
            ->where('status', 'open')
            ->latest('opened_at')
            ->value('id');
    }

    private function settings(int $tenantId, int $branchId): array
    {
        return RestaurantSetting::query()
            ->withoutGlobalScope('tenant')
            ->where('tenant_id', $tenantId)
            ->where(fn ($query) => $query->whereNull('branch_id')->orWhere('branch_id', $branchId))
            ->get()
            ->sortBy(fn (RestaurantSetting $setting) => $setting->branch_id ? 1 : 0)
            ->mapWithKeys(fn (RestaurantSetting $setting) => [$setting->key => $setting->value])
            ->all();
    }

    private function recordStatus(Order $order, string $status, ?string $note, ?User $user = null): void
    {
        OrderStatusHistory::query()->create([
            'tenant_id' => $order->tenant_id,
            'order_id' => $order->id,
            'status' => $status,
            'note' => $note,
            'changed_by' => $user?->id,
            'created_at' => now(),
        ]);
    }

    private function updateCustomerStats(Order $order): void
    {
        if (! $order->customer_id) {
            return;
        }

        $customer = Customer::query()->withoutGlobalScope('tenant')->find($order->customer_id);

        if (! $customer) {
            return;
        }

        $customer->total_orders = (int) $customer->total_orders + 1;
        $customer->total_spent = (float) $customer->total_spent + (float) $order->total;
        $customer->last_order_at = now();
        $customer->loyalty_points = (int) $customer->loyalty_points + (int) floor((float) $order->total / 100);
        $customer->save();
    }
}
