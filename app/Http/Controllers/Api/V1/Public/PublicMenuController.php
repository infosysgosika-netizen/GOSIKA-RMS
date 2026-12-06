<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Public;

use App\Events\OrderUpdated;
use App\Http\Controllers\Controller;
use App\Models\Branch;
use App\Models\Category;
use App\Models\EsewaGatewayConfiguration;
use App\Models\Order;
use App\Models\Product;
use App\Models\RestaurantSetting;
use App\Models\RestaurantTable;
use App\Models\Tenant;
use App\Services\NotificationService;
use App\Services\Esewa\EsewaPaymentService;
use App\Services\OrderService;
use App\Support\ApiResponse;
use App\Support\Presenters;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PublicMenuController extends Controller
{
    public function __construct(
        private readonly OrderService $orders,
        private readonly NotificationService $notifications,
        private readonly EsewaPaymentService $esewaPayments,
    ) {
    }

    public function menu(Request $request, string $restaurantSlug, string $branchSlug): JsonResponse
    {
        $tenant = Tenant::query()->where('slug', $restaurantSlug)->where('status', 'active')->firstOrFail();
        $branch = Branch::query()
            ->withoutGlobalScope('tenant')
            ->where('tenant_id', $tenant->id)
            ->where('slug', $branchSlug)
            ->where('is_active', true)
            ->firstOrFail();

        $tableToken = $request->query('table');
        $table = null;
        $tableValid = true;

        if ($tableToken) {
            $table = RestaurantTable::query()
                ->withoutGlobalScope('tenant')
                ->where('tenant_id', $tenant->id)
                ->where('branch_id', $branch->id)
                ->where('qr_token', $tableToken)
                ->first();

            $tableValid = $table !== null;
        }

        $settings = $this->settings($tenant, $branch);

        $categories = Category::query()
            ->withoutGlobalScope('tenant')
            ->where('tenant_id', $tenant->id)
            ->where('is_active', true)
            ->orderBy('sort_order')
            ->get()
            ->map(fn (Category $c) => Presenters::category($c));

        $products = Product::query()
            ->withoutGlobalScope('tenant')
            ->with(['category:id,name', 'variants', 'modifierGroups.modifiers'])
            ->where('tenant_id', $tenant->id)
            ->orderBy('sort_order')
            ->orderBy('name')
            ->get()
            ->map(fn (Product $p) => Presenters::product($p));

        return ApiResponse::success([
            'restaurant' => [
                'name' => $tenant->name,
                'slug' => $tenant->slug,
                'logo_url' => $this->restaurantLogo($tenant),
                'phone' => $tenant->phone,
                'address' => $tenant->address,
                'currency' => $tenant->currency,
            ],
            'branch' => [
                'id' => $branch->id,
                'name' => $branch->name,
                'slug' => $branch->slug,
                'address' => $branch->address,
                'phone' => $branch->phone,
            ],
            'table' => $table ? [
                'id' => $table->id,
                'number' => $table->number,
                'name' => $table->name,
                'label' => $table->name ?: $table->number,
            ] : null,
            'table_valid' => $tableValid,
            'categories' => $categories,
            'products' => $products,
            'settings' => $settings,
        ]);
    }

    public function placeOrder(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'restaurant' => ['required', 'string'],
            'branch' => ['required', 'string'],
            'table_token' => ['nullable', 'string'],
            'type' => ['required', 'in:dine_in,takeaway,delivery'],
            'notes' => ['nullable', 'string', 'max:300'],
            'payment_method' => ['nullable', 'string', 'max:32'],
            'payment_flow' => ['nullable', 'in:epay,intent'],
            'customer' => ['required', 'array'],
            'customer.name' => ['required', 'string', 'min:2', 'max:80'],
            'customer.phone' => ['nullable', 'string', 'max:24'],
            'customer.email' => ['nullable', 'email', 'max:254'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.product_id' => ['required', 'integer'],
            'items.*.variant_id' => ['nullable', 'integer'],
            'items.*.quantity' => ['required', 'integer', 'min:1', 'max:50'],
            'items.*.modifier_ids' => ['nullable', 'array'],
            'items.*.notes' => ['nullable', 'string', 'max:200'],
        ]);

        $tenant = Tenant::query()->where('slug', $validated['restaurant'])->where('status', 'active')->firstOrFail();
        $branch = Branch::query()
            ->withoutGlobalScope('tenant')
            ->where('tenant_id', $tenant->id)
            ->where('slug', $validated['branch'])
            ->where('is_active', true)
            ->firstOrFail();

        $settings = $this->settings($tenant, $branch);

        if (! $settings['qr_enabled']) {
            return ApiResponse::error('QR ordering is currently disabled for this restaurant.', 403);
        }

        if ($settings['require_customer_phone'] && empty($validated['customer']['phone'])) {
            return ApiResponse::error('Please enter your phone number to place an order.', 422, [
                'customer.phone' => ['Phone number is required.'],
            ]);
        }

        $esewaConfiguration = null;
        if (($validated['payment_method'] ?? null) === 'esewa') {
            $esewaConfiguration = EsewaGatewayConfiguration::query()
                ->where('owner_key', 'restaurant:'.$tenant->id)
                ->where('owner_type', 'restaurant')
                ->where('owner_id', $tenant->id)
                ->first();
            $flow = $validated['payment_flow'] ?? ($esewaConfiguration?->epay_enabled ? 'epay' : 'intent');

            if (! $esewaConfiguration?->enabled
                || ($flow === 'epay' && (! $esewaConfiguration->epay_enabled || ! $esewaConfiguration->epay_secret_key))
                || ($flow === 'intent' && (! $esewaConfiguration->intent_enabled || ! $esewaConfiguration->intent_access_key))) {
                return ApiResponse::error('This restaurant has not configured eSewa payments.', 422);
            }
        }

        $table = null;
        if (! empty($validated['table_token'])) {
            $table = RestaurantTable::query()
                ->withoutGlobalScope('tenant')
                ->where('tenant_id', $tenant->id)
                ->where('branch_id', $branch->id)
                ->where('qr_token', $validated['table_token'])
                ->first();

            if (! $table) {
                return ApiResponse::error('This table QR token is invalid or expired.', 422, [
                    'table_token' => ['Invalid table QR token.'],
                ]);
            }
        }

        $order = $this->orders->create($tenant->id, $branch->id, [
            'type' => $table ? 'dine_in' : $validated['type'],
            'source' => 'qr',
            'status' => 'pending',
            'table_id' => $table?->id,
            'allow_occupied_table' => true,
            'customer_name' => $validated['customer']['name'],
            'customer_phone' => $validated['customer']['phone'] ?? null,
            'customer_email' => $validated['customer']['email'] ?? null,
            'notes' => $validated['notes'] ?? null,
            'items' => $validated['items'],
        ]);

        if (! $esewaConfiguration) {
            $this->notifyOrderPlaced($tenant->id, $branch, $order, $table);
        }

        $result = [
            'order_id' => $order->id,
            'order_number' => $order->number,
            'tracking_token' => $order->tracking_token,
            'status' => $order->status,
            'total' => (float) $order->total,
            'estimated_ready_at' => now()->addMinutes(18)->toIso8601String(),
        ];

        if ($esewaConfiguration) {
            $flow = $validated['payment_flow'] ?? ($esewaConfiguration->epay_enabled ? 'epay' : 'intent');
            $returnUrl = url('/track/'.$order->tracking_token);
            $transaction = $this->esewaPayments->createTransaction(
                $esewaConfiguration,
                'restaurant',
                $tenant->id,
                Order::class,
                $order->id,
                $flow,
                (float) $order->total,
                $tenant->currency,
                $returnUrl,
            );

            if ($flow === 'epay') {
                $result['payment'] = $this->esewaPayments->startEpay(
                    $transaction,
                    route('esewa.epay.success', ['transaction_uuid' => $transaction->transaction_uuid]),
                    route('esewa.epay.failure', ['transaction_uuid' => $transaction->transaction_uuid]),
                ) + ['flow' => $flow, 'transaction_uuid' => $transaction->transaction_uuid];
            } else {
                $result['payment'] = $this->esewaPayments->startIntent(
                    $transaction,
                    route('esewa.intent.callback', ['transaction_uuid' => $transaction->transaction_uuid]),
                    $returnUrl.'?payment=pending&transaction='.urlencode($transaction->transaction_uuid).'&flow=intent',
                    ['remarks' => 'Food order '.$order->number],
                ) + ['flow' => $flow, 'transaction_uuid' => $transaction->transaction_uuid];
            }
        }

        return ApiResponse::created($result, $esewaConfiguration ? 'Order created; complete payment to confirm it.' : 'Order placed successfully.');
    }

    public function trackOrder(string $trackingToken): JsonResponse
    {
        $order = Order::query()
            ->withoutGlobalScope('tenant')
            ->with([
                'branch.tenant',
                'items.modifiers',
                'items.product' => fn ($query) => $query->withoutGlobalScope('tenant'),
                'statusHistory',
            ])
            ->where('tracking_token', $trackingToken)
            ->firstOrFail();

        $tenant = $order->branch?->tenant;
        $history = $order->statusHistory->keyBy('status');

        return ApiResponse::success([
            'order_number' => $order->number,
            'status' => $order->status,
            'type' => $order->type,
            'subtotal' => (float) $order->subtotal,
            'discount_amount' => (float) $order->discount_amount,
            'tax_amount' => (float) $order->tax_amount,
            'service_charge' => (float) $order->service_charge,
            'total' => (float) $order->total,
            'currency' => $tenant?->currency ?? 'NPR',
            'customer_name' => $order->customer_name ? explode(' ', trim($order->customer_name))[0] : null,
            'created_at' => $order->placed_at?->toIso8601String() ?? $order->created_at?->toIso8601String(),
            'confirmed_at' => $history->get('confirmed')?->created_at?->toIso8601String(),
            'preparing_at' => $history->get('preparing')?->created_at?->toIso8601String(),
            'ready_at' => $history->get('ready')?->created_at?->toIso8601String(),
            'completed_at' => $order->completed_at?->toIso8601String(),
            'cancelled_at' => $order->cancelled_at?->toIso8601String(),
            'cancellation_reason' => $order->cancel_reason,
            'estimated_ready_at' => in_array($order->status, ['completed', 'cancelled'], true)
                ? null
                : ($order->placed_at ?? $order->created_at)?->copy()->addMinutes(18)->toIso8601String(),
            'restaurant' => [
                'name' => $tenant?->name ?? 'Restaurant',
                'slug' => $tenant?->slug,
                'logo_url' => $this->restaurantLogo($tenant),
                'phone' => $tenant?->phone,
            ],
            'branch' => [
                'name' => $order->branch?->name ?? 'Branch',
                'slug' => $order->branch?->slug,
                'address' => $order->branch?->address,
                'phone' => $order->branch?->phone,
            ],
            'items' => $order->items->map(fn ($item) => [
                'id' => $item->id,
                'product_name' => $item->product_name,
                'image_url' => Presenters::mediaUrl($item->product?->image_path),
                'variant_name' => $item->variant_name,
                'quantity' => (float) $item->quantity,
                'unit_price' => (float) $item->unit_price,
                'total' => (float) $item->total,
                'notes' => $item->notes,
                'modifiers' => $item->modifiers->map(fn ($m) => [
                    'id' => $m->id,
                    'name' => $m->name,
                    'price' => (float) $m->price,
                    'quantity' => (int) $m->quantity,
                ])->values(),
            ])->values(),
        ]);
    }

    private function settings(Tenant $tenant, Branch $branch): array
    {
        $rows = RestaurantSetting::query()
            ->withoutGlobalScope('tenant')
            ->where('tenant_id', $tenant->id)
            ->where(fn ($q) => $q->whereNull('branch_id')->orWhere('branch_id', $branch->id))
            ->get()
            ->sortBy(fn (RestaurantSetting $s) => $s->branch_id ? 1 : 0)
            ->mapWithKeys(fn (RestaurantSetting $s) => [$s->key => $s->value]);

        $paymentMethods = (array) ($rows->get('payment_methods') ?? ['cash', 'esewa', 'khalti', 'fonepay']);
        $esewa = EsewaGatewayConfiguration::query()
            ->where('owner_key', 'restaurant:'.$tenant->id)
            ->first();
        if (! $esewa?->enabled || (
            ! ($esewa->epay_enabled && $esewa->epay_secret_key)
            && ! ($esewa->intent_enabled && $esewa->intent_access_key)
        )) {
            $paymentMethods = array_values(array_filter($paymentMethods, fn ($method) => $method !== 'esewa'));
        } elseif (! in_array('esewa', $paymentMethods, true)) {
            $paymentMethods[] = 'esewa';
        }
        $esewaFlows = $esewa?->enabled
            ? array_values(array_filter([
                $esewa->epay_enabled && $esewa->epay_secret_key ? 'epay' : null,
                $esewa->intent_enabled && $esewa->intent_access_key ? 'intent' : null,
            ]))
            : [];

        return [
            'currency' => (string) ($rows->get('currency') ?? $tenant->currency ?? 'NPR'),
            'tax_inclusive' => (bool) ($rows->get('tax_inclusive') ?? false),
            'tax_rate' => (float) ($rows->get('default_tax_rate') ?? 13),
            'service_charge_rate' => (float) ($rows->get('service_charge_percent') ?? 0),
            'qr_enabled' => (bool) ($rows->get('enabled') ?? true),
            'require_customer_phone' => (bool) ($rows->get('require_customer_phone') ?? true),
            'payment_methods' => $paymentMethods,
            'esewa_flows' => $esewaFlows,
            'allow_dine_in' => true,
            'allow_takeaway' => true,
            'allow_delivery' => false,
            'estimated_prep_time' => 18,
        ];
    }

    private function notifyOrderPlaced(int $tenantId, Branch $branch, Order $order, ?RestaurantTable $table): void
    {
        $this->notifications->tenantAdmins(
            $tenantId,
            'New QR order received',
            "Order {$order->number} placed at {$branch->name}".($table ? " (Table {$table->number})" : ''),
            'order',
            ['order_id' => $order->id],
        );

        try {
            broadcast(new OrderUpdated($order, 'created'))->toOthers();
        } catch (\Throwable) {
        }
    }

    private function restaurantLogo(?Tenant $tenant): ?string
    {
        if (! $tenant) {
            return null;
        }

        $path = $tenant->logo_path;
        if (! $path) {
            $legacySetting = RestaurantSetting::query()
                ->withoutGlobalScope('tenant')
                ->where('tenant_id', $tenant->id)
                ->whereNull('branch_id')
                ->where('key', 'logo_url')
                ->first();
            $path = is_string($legacySetting?->value) ? $legacySetting->value : null;
        }

        return Presenters::mediaUrl($path);
    }
}
