<?php

declare(strict_types=1);

namespace App\Support;

use App\Models\Category;
use App\Models\Customer;
use App\Models\Modifier;
use App\Models\ModifierGroup;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\OrderPayment;
use App\Models\OrderStatusHistory;
use App\Models\Product;
use App\Models\ProductVariant;
use App\Models\RestaurantTable;

/**
 * Consistent JSON presentation helpers for restaurant-domain models.
 */
class Presenters
{
    public static function mediaUrl(?string $path): ?string
    {
        if (! $path) {
            return null;
        }

        if (str_starts_with($path, 'http://') || str_starts_with($path, 'https://') || str_starts_with($path, '/')) {
            return $path;
        }

        return asset('storage/'.ltrim($path, '/'));
    }

    public static function normalizeMediaPath(?string $urlOrPath): ?string
    {
        if (! $urlOrPath) {
            return null;
        }

        $trimmed = trim($urlOrPath);
        if ($trimmed === '') {
            return null;
        }

        $storagePos = strpos($trimmed, '/storage/');
        if ($storagePos !== false) {
            return ltrim(substr($trimmed, $storagePos + strlen('/storage/')), '/');
        }

        return $trimmed;
    }

    public static function category(Category $category): array
    {
        return [
            'id' => $category->id,
            'name' => $category->name,
            'slug' => $category->slug,
            'description' => $category->description,
            'image_url' => self::mediaUrl($category->image_path),
            'sort_order' => (int) $category->sort_order,
            'is_active' => (bool) $category->is_active,
            'products_count' => isset($category->products_count) ? (int) $category->products_count : null,
        ];
    }

    public static function product(Product $product): array
    {
        $product->loadMissing('category:id,name', 'variants', 'modifierGroups.modifiers');

        return [
            'id' => $product->id,
            'category_id' => (int) ($product->category_id ?? 0),
            'category' => $product->category ? ['id' => $product->category->id, 'name' => $product->category->name] : null,
            'name' => $product->name,
            'sku' => $product->sku,
            'barcode' => $product->barcode,
            'description' => $product->description,
            'image_url' => self::mediaUrl($product->image_path),
            'price' => (float) $product->price,
            'cost_price' => (float) $product->cost_price,
            'tax_rate' => (float) $product->tax_rate,
            'is_available' => (bool) $product->is_available,
            'track_stock' => (bool) $product->track_stock,
            'is_featured' => (bool) $product->is_featured,
            'preparation_time' => (int) $product->preparation_time,
            'station' => $product->station,
            'variants' => $product->variants->map(fn (ProductVariant $v) => [
                'id' => $v->id,
                'name' => $v->name,
                'sku' => $v->sku,
                'price' => (float) $v->price,
                'cost_price' => (float) $v->cost_price,
                'is_default' => (bool) $v->is_default,
                'is_available' => (bool) $v->is_available,
            ])->values(),
            'modifiers' => $product->modifierGroups->map(fn (ModifierGroup $g) => [
                'id' => $g->id,
                'name' => $g->name,
                'type' => $g->selection_type === 'multiple' ? 'multiple' : 'single',
                'is_required' => (bool) $g->is_required,
                'min_select' => (int) $g->min_selections,
                'max_select' => (int) $g->max_selections,
                'options' => $g->modifiers->map(fn (Modifier $m) => [
                    'id' => $m->id,
                    'name' => $m->name,
                    'price' => (float) $m->price,
                    'is_default' => false,
                    'is_available' => (bool) $m->is_available,
                ])->values(),
            ])->values(),
        ];
    }

    public static function table(RestaurantTable $table): array
    {
        $table->loadMissing('diningArea:id,name', 'activeOrder', 'branch.tenant');

        return [
            'id' => $table->id,
            'dining_area_id' => (int) ($table->dining_area_id ?? 0),
            'dining_area' => $table->diningArea ? ['id' => $table->diningArea->id, 'name' => $table->diningArea->name] : null,
            'number' => $table->number,
            'name' => $table->name,
            'capacity' => (int) $table->capacity,
            'status' => $table->status,
            'qr_token' => $table->qr_token,
            'qr_url' => $table->qr_url,
            'active_order' => $table->activeOrder ? [
                'id' => $table->activeOrder->id,
                'order_number' => $table->activeOrder->number,
                'total' => (float) $table->activeOrder->total,
                'status' => $table->activeOrder->status,
            ] : null,
        ];
    }

    public static function order(Order $order, bool $detailed = false): array
    {
        $order->loadMissing('branch:id,name', 'table:id,number,name', 'customer:id,name,phone', 'waiter:id,name');

        if ($detailed) {
            $order->loadMissing('items.modifiers', 'items.product', 'payments', 'statusHistory.user:id,name');
        }
        if ($order->relationLoaded('items')) {
            $order->loadMissing('items.product');
        }

        $payload = [
            'id' => $order->id,
            'order_number' => $order->number,
            'branch_id' => (int) $order->branch_id,
            'branch' => $order->branch ? ['id' => $order->branch->id, 'name' => $order->branch->name] : null,
            'table' => $order->table ? ['id' => $order->table->id, 'number' => $order->table->number, 'name' => $order->table->name] : null,
            'type' => $order->type,
            'status' => $order->status,
            'payment_status' => $order->payment_status,
            'customer' => $order->customer ? [
                'id' => $order->customer->id,
                'name' => $order->customer->name,
                'phone' => $order->customer->phone,
            ] : ($order->customer_name ? ['id' => 0, 'name' => $order->customer_name, 'phone' => $order->customer_phone] : null),
            'waiter' => $order->waiter ? ['id' => $order->waiter->id, 'name' => $order->waiter->name] : null,
            'subtotal' => (float) $order->subtotal,
            'discount_amount' => (float) $order->discount_amount,
            'tax_amount' => (float) $order->tax_amount,
            'service_charge' => (float) $order->service_charge,
            'total' => (float) $order->total,
            'paid_amount' => (float) $order->paid_amount,
            'notes' => $order->notes,
            'tracking_token' => $order->tracking_token,
            'items_count' => $order->relationLoaded('items') ? $order->items->count() : ($order->items_count ?? null),
            'created_at' => $order->created_at?->toIso8601String(),
            'updated_at' => $order->updated_at?->toIso8601String(),
        ];

        if ($detailed || $order->relationLoaded('items')) {
            $payload['items'] = $order->items->map(function (OrderItem $item) {
                $modsTotal = $item->modifiers->sum(fn ($m) => (float) $m->price * (int) $m->quantity);

                return [
                    'id' => $item->id,
                    'product_id' => $item->product_id,
                    'product_name' => $item->product_name,
                    'image_url' => $item->product ? self::mediaUrl($item->product->image_path) : null,
                    'variant_name' => $item->variant_name,
                    'quantity' => (float) $item->quantity,
                    'unit_price' => (float) $item->unit_price,
                    'modifiers_total' => round($modsTotal, 2),
                    'discount_amount' => (float) $item->discount_amount,
                    'tax_amount' => (float) $item->tax_amount,
                    'total' => (float) $item->total,
                    'notes' => $item->notes,
                    'status' => $item->status,
                    'station' => $item->station,
                    'modifiers' => $item->modifiers->map(fn ($m) => [
                        'id' => $m->id,
                        'name' => $m->name,
                        'price' => (float) $m->price,
                        'quantity' => (int) $m->quantity,
                    ])->values(),
                ];
            })->values();
        }

        if ($detailed) {
            $payload['payments'] = $order->payments->map(fn (OrderPayment $p) => self::payment($p))->values();
            $payload['status_history'] = $order->statusHistory->map(fn (OrderStatusHistory $h) => [
                'id' => $h->id,
                'status' => $h->status,
                'note' => $h->note,
                'user' => $h->user ? ['id' => $h->user->id, 'name' => $h->user->name] : null,
                'created_at' => $h->created_at?->toIso8601String(),
            ])->values();
        }

        return $payload;
    }

    public static function payment(OrderPayment $payment): array
    {
        $payment->loadMissing('order:id,number');

        return [
            'id' => $payment->id,
            'reference' => $payment->reference,
            'order' => $payment->order ? [
                'id' => $payment->order->id,
                'order_number' => $payment->order->number,
            ] : null,
            'amount' => (float) $payment->amount,
            'refunded_amount' => (float) $payment->refunded_amount,
            'method' => $payment->method,
            'status' => $payment->status === 'completed' ? 'paid' : $payment->status,
            'paid_at' => $payment->paid_at?->toIso8601String(),
            'created_at' => $payment->created_at?->toIso8601String(),
        ];
    }

    public static function customer(Customer $customer): array
    {
        return [
            'id' => $customer->id,
            'name' => $customer->name,
            'phone' => $customer->phone,
            'email' => $customer->email,
            'address' => $customer->address,
            'loyalty_points' => (int) $customer->loyalty_points,
            'total_spent' => (float) $customer->total_spent,
            'orders_count' => (int) $customer->total_orders,
            'notes' => $customer->notes,
            'last_order_at' => $customer->last_order_at?->toIso8601String(),
            'created_at' => $customer->created_at?->toIso8601String(),
        ];
    }
}
