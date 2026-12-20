<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Operations;

use App\Events\PosSessionUpdated;
use App\Http\Controllers\Controller;
use App\Models\Product;
use App\Models\ProductBarcode;
use App\Models\ProductVariant;
use App\Services\SalesCheckoutService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class MobileScannerController extends Controller
{
    public function __construct(
        private readonly SalesCheckoutService $checkoutService,
    ) {}

    public function openSession(Request $request): JsonResponse
    {
        $tenantId = (int) $request->user()->tenant_id;
        $branchId = (int) app('currentBranchId');
        $validated = $request->validate([
            'counter_name' => ['nullable', 'string', 'max:80'],
        ]);

        $session = DB::table('pos_sessions')
            ->where('tenant_id', $tenantId)
            ->where('branch_id', $branchId)
            ->where('cashier_id', $request->user()->id)
            ->where('status', 'open')
            ->orderByDesc('id')
            ->first();

        if (! $session) {
            $id = DB::table('pos_sessions')->insertGetId([
                'tenant_id' => $tenantId,
                'branch_id' => $branchId,
                'counter_name' => $validated['counter_name'] ?? 'Counter 01',
                'cashier_id' => $request->user()->id,
                'status' => 'open',
                'cart_version' => 1,
                'opened_at' => now(),
                'expires_at' => now()->addHours(16),
                'created_at' => now(),
                'updated_at' => now(),
            ]);
            $session = DB::table('pos_sessions')->where('id', $id)->first();
        }

        return ApiResponse::success($this->presentSession($session), 'POS session active.');
    }

    public function createPairing(Request $request): JsonResponse
    {
        $tenantId = (int) $request->user()->tenant_id;
        $branchId = (int) app('currentBranchId');
        $validated = $request->validate([
            'pos_session_id' => ['required', 'integer'],
        ]);

        $session = $this->findAuthorizedSession($tenantId, $branchId, (int) $validated['pos_session_id']);

        $plainToken = Str::random(40);
        $pairingCode = str_pad((string) random_int(100000, 999999), 6, '0', STR_PAD_LEFT);
        $expiresAt = now()->addMinutes(5);

        $id = DB::table('pos_mobile_pairings')->insertGetId([
            'tenant_id' => $tenantId,
            'branch_id' => $branchId,
            'pos_session_id' => $session->id,
            'pairing_code' => $pairingCode,
            'pairing_token_hash' => hash('sha256', $plainToken),
            'status' => 'pending',
            'expires_at' => $expiresAt,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        return ApiResponse::created([
            'pairing_id' => $id,
            'pos_session_id' => $session->id,
            'counter_name' => $session->counter_name,
            'pairing_code' => $pairingCode,
            'pairing_token' => $plainToken,
            'expires_at' => $expiresAt->toIso8601String(),
        ], 'Pairing code generated.');
    }

    public function confirmPairing(Request $request): JsonResponse
    {
        $tenantId = (int) $request->user()->tenant_id;
        $branchId = (int) app('currentBranchId');
        $validated = $request->validate([
            'pairing_code' => ['nullable', 'string', 'max:12'],
            'pairing_token' => ['nullable', 'string', 'max:120'],
            'device_name' => ['nullable', 'string', 'max:120'],
            'device_type' => ['nullable', 'string', 'max:60'],
        ]);

        if (empty($validated['pairing_code']) && empty($validated['pairing_token'])) {
            throw ValidationException::withMessages([
                'pairing_code' => ['Provide a 6-digit pairing code or QR pairing token.'],
            ]);
        }

        $query = DB::table('pos_mobile_pairings')
            ->where('tenant_id', $tenantId)
            ->where('branch_id', $branchId)
            ->where('status', 'pending')
            ->where('expires_at', '>', now());

        if (! empty($validated['pairing_token'])) {
            $query->where('pairing_token_hash', hash('sha256', $validated['pairing_token']));
        } else {
            $query->where('pairing_code', trim((string) $validated['pairing_code']));
        }

        $pairing = $query->orderByDesc('id')->first();
        if (! $pairing) {
            return ApiResponse::error('Invalid or expired pairing code for this branch.', 404);
        }

        DB::table('pos_mobile_pairings')->where('id', $pairing->id)->update([
            'user_id' => $request->user()->id,
            'device_name' => $validated['device_name'] ?? 'Mobile Scanner',
            'device_type' => $validated['device_type'] ?? 'mobile_web',
            'status' => 'paired',
            'paired_at' => now(),
            'last_active_at' => now(),
            'updated_at' => now(),
        ]);

        $session = DB::table('pos_sessions')->where('id', $pairing->pos_session_id)->first();
        $this->broadcast($tenantId, $branchId, (int) $pairing->pos_session_id, 'mobile_scanner.paired', [
            'pairing_id' => $pairing->id,
            'device_name' => $validated['device_name'] ?? 'Mobile Scanner',
            'user_name' => $request->user()->name,
        ]);

        return ApiResponse::success([
            'pairing_id' => $pairing->id,
            'session' => $this->presentSession($session),
        ], 'Mobile scanner paired successfully.');
    }

    public function sessionStatus(Request $request): JsonResponse
    {
        $tenantId = (int) $request->user()->tenant_id;
        $branchId = (int) app('currentBranchId');
        $sessionId = (int) $request->query('pos_session_id');
        if (! $sessionId) {
            return ApiResponse::error('pos_session_id is required.', 422);
        }

        $session = $this->findAuthorizedSession($tenantId, $branchId, $sessionId);

        return ApiResponse::success($this->presentSession($session));
    }

    public function disconnect(Request $request): JsonResponse
    {
        $tenantId = (int) $request->user()->tenant_id;
        $branchId = (int) app('currentBranchId');
        $validated = $request->validate([
            'pairing_id' => ['nullable', 'integer'],
            'pos_session_id' => ['nullable', 'integer'],
        ]);

        $query = DB::table('pos_mobile_pairings')
            ->where('tenant_id', $tenantId)
            ->where('branch_id', $branchId)
            ->where('status', 'paired');

        if (! empty($validated['pairing_id'])) {
            $query->where('id', (int) $validated['pairing_id']);
        } elseif (! empty($validated['pos_session_id'])) {
            $query->where('pos_session_id', (int) $validated['pos_session_id']);
        } else {
            return ApiResponse::error('pairing_id or pos_session_id is required.', 422);
        }

        $rows = $query->get();
        foreach ($rows as $row) {
            DB::table('pos_mobile_pairings')->where('id', $row->id)->update([
                'status' => 'disconnected',
                'disconnected_at' => now(),
                'updated_at' => now(),
            ]);
            $this->broadcast($tenantId, $branchId, (int) $row->pos_session_id, 'mobile_scanner.disconnected', [
                'pairing_id' => $row->id,
            ]);
        }

        return ApiResponse::success(['disconnected' => $rows->count()], 'Scanner disconnected.');
    }

    public function scan(Request $request): JsonResponse
    {
        $tenantId = (int) $request->user()->tenant_id;
        $branchId = (int) app('currentBranchId');
        $validated = $request->validate([
            'pos_session_id' => ['required', 'integer'],
            'pairing_id' => ['nullable', 'integer'],
            'scan_event_uuid' => ['required', 'string', 'max:80'],
            'code' => ['required', 'string', 'max:160'],
            'scan_type' => ['nullable', Rule::in(['barcode', 'qr', 'manual'])],
        ]);

        $session = $this->findAuthorizedSession($tenantId, $branchId, (int) $validated['pos_session_id']);

        $existingEvent = DB::table('pos_scan_events')
            ->where('scan_event_uuid', $validated['scan_event_uuid'])
            ->first();

        if ($existingEvent) {
            return ApiResponse::success([
                'duplicate' => true,
                'status' => $existingEvent->status,
                'cart' => $this->presentCart($session),
            ], 'Duplicate scan ignored.');
        }

        $code = trim($validated['code']);
        $match = $this->lookupProductOrVariant($tenantId, $code);

        if (! $match) {
            DB::table('pos_scan_events')->insert([
                'tenant_id' => $tenantId,
                'branch_id' => $branchId,
                'pos_session_id' => $session->id,
                'pairing_id' => $validated['pairing_id'] ?? null,
                'scan_event_uuid' => $validated['scan_event_uuid'],
                'scanned_value' => $code,
                'scan_type' => $validated['scan_type'] ?? 'barcode',
                'status' => 'not_found',
                'error_message' => 'No product found for this barcode/code.',
                'processed_at' => now(),
                'created_at' => now(),
                'updated_at' => now(),
            ]);

            return ApiResponse::error('Product not found for scanned code.', 404);
        }

        /** @var Product $product */
        $product = $match['product'];
        /** @var ProductVariant|null $variant */
        $variant = $match['variant'];
        $unitPrice = (float) ($variant?->price ?? $product->price);

        $cart = DB::transaction(function () use ($tenantId, $branchId, $session, $validated, $product, $variant, $unitPrice, $code, $request) {
            $item = DB::table('pos_session_cart_items')
                ->where('pos_session_id', $session->id)
                ->where('product_id', $product->id)
                ->when(
                    $variant,
                    fn ($q) => $q->where('product_variant_id', $variant->id),
                    fn ($q) => $q->whereNull('product_variant_id'),
                )
                ->lockForUpdate()
                ->first();

            if ($item) {
                DB::table('pos_session_cart_items')->where('id', $item->id)->update([
                    'quantity' => (float) $item->quantity + 1,
                    'unit_price' => $unitPrice,
                    'updated_at' => now(),
                ]);
            } else {
                DB::table('pos_session_cart_items')->insert([
                    'pos_session_id' => $session->id,
                    'product_id' => $product->id,
                    'product_variant_id' => $variant?->id,
                    'quantity' => 1,
                    'unit_price' => $unitPrice,
                    'line_discount' => 0,
                    'added_by' => $request->user()->id,
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
            }

            DB::table('pos_sessions')->where('id', $session->id)->increment('cart_version');

            DB::table('pos_scan_events')->insert([
                'tenant_id' => $tenantId,
                'branch_id' => $branchId,
                'pos_session_id' => $session->id,
                'pairing_id' => $validated['pairing_id'] ?? null,
                'scan_event_uuid' => $validated['scan_event_uuid'],
                'scanned_value' => $code,
                'scan_type' => $validated['scan_type'] ?? 'barcode',
                'product_id' => $product->id,
                'product_variant_id' => $variant?->id,
                'status' => 'matched',
                'processed_at' => now(),
                'created_at' => now(),
                'updated_at' => now(),
            ]);

            if (! empty($validated['pairing_id'])) {
                DB::table('pos_mobile_pairings')
                    ->where('id', (int) $validated['pairing_id'])
                    ->where('tenant_id', $tenantId)
                    ->update(['last_active_at' => now(), 'updated_at' => now()]);
            }

            return $this->presentCart(DB::table('pos_sessions')->where('id', $session->id)->first());
        });

        $this->broadcast($tenantId, $branchId, (int) $session->id, 'pos.cart_updated', [
            'cart_version' => $cart['cart_version'],
            'item_count' => count($cart['items']),
            'last_scanned' => $product->name,
        ]);

        return ApiResponse::success([
            'duplicate' => false,
            'matched_product' => [
                'id' => $product->id,
                'name' => $product->name,
                'variant_id' => $variant?->id,
                'variant_name' => $variant?->name,
                'unit_price' => $unitPrice,
                'sku' => $variant?->sku ?? $product->sku,
            ],
            'cart' => $cart,
        ], 'Product added to POS cart.');
    }

    public function getCart(Request $request): JsonResponse
    {
        $tenantId = (int) $request->user()->tenant_id;
        $branchId = (int) app('currentBranchId');
        $sessionId = (int) $request->query('pos_session_id');
        if (! $sessionId) {
            return ApiResponse::error('pos_session_id is required.', 422);
        }

        $session = $this->findAuthorizedSession($tenantId, $branchId, $sessionId);

        return ApiResponse::success($this->presentCart($session));
    }

    public function addCartItem(Request $request): JsonResponse
    {
        $tenantId = (int) $request->user()->tenant_id;
        $branchId = (int) app('currentBranchId');
        $validated = $request->validate([
            'pos_session_id' => ['required', 'integer'],
            'product_id' => ['required', Rule::exists('products', 'id')->where('tenant_id', $tenantId)],
            'product_variant_id' => ['nullable', Rule::exists('product_variants', 'id')->where('tenant_id', $tenantId)],
            'quantity' => ['nullable', 'numeric', 'gt:0'],
        ]);

        $session = $this->findAuthorizedSession($tenantId, $branchId, (int) $validated['pos_session_id']);
        $product = Product::query()->withoutGlobalScope('tenant')->where('tenant_id', $tenantId)->findOrFail((int) $validated['product_id']);
        $variant = ! empty($validated['product_variant_id'])
            ? ProductVariant::query()->withoutGlobalScope('tenant')->where('tenant_id', $tenantId)->findOrFail((int) $validated['product_variant_id'])
            : null;

        $qty = (float) ($validated['quantity'] ?? 1);
        $unitPrice = (float) ($variant?->price ?? $product->price);

        $cart = DB::transaction(function () use ($session, $product, $variant, $qty, $unitPrice, $request) {
            $item = DB::table('pos_session_cart_items')
                ->where('pos_session_id', $session->id)
                ->where('product_id', $product->id)
                ->when($variant, fn ($q) => $q->where('product_variant_id', $variant->id), fn ($q) => $q->whereNull('product_variant_id'))
                ->first();

            if ($item) {
                DB::table('pos_session_cart_items')->where('id', $item->id)->update([
                    'quantity' => (float) $item->quantity + $qty,
                    'unit_price' => $unitPrice,
                    'updated_at' => now(),
                ]);
            } else {
                DB::table('pos_session_cart_items')->insert([
                    'pos_session_id' => $session->id,
                    'product_id' => $product->id,
                    'product_variant_id' => $variant?->id,
                    'quantity' => $qty,
                    'unit_price' => $unitPrice,
                    'line_discount' => 0,
                    'added_by' => $request->user()->id,
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
            }

            DB::table('pos_sessions')->where('id', $session->id)->increment('cart_version');

            return $this->presentCart(DB::table('pos_sessions')->where('id', $session->id)->first());
        });

        $this->broadcast($tenantId, $branchId, (int) $session->id, 'pos.cart_updated', ['cart_version' => $cart['cart_version']]);

        return ApiResponse::success($cart, 'Cart updated.');
    }

    public function updateCartItem(Request $request, int $id): JsonResponse
    {
        $tenantId = (int) $request->user()->tenant_id;
        $branchId = (int) app('currentBranchId');
        $validated = $request->validate([
            'quantity' => ['required', 'numeric', 'gt:0'],
            'line_discount' => ['nullable', 'numeric', 'min:0'],
        ]);

        $item = DB::table('pos_session_cart_items')->where('id', $id)->first();
        if (! $item) {
            return ApiResponse::error('Cart item not found.', 404);
        }

        $session = $this->findAuthorizedSession($tenantId, $branchId, (int) $item->pos_session_id);

        DB::table('pos_session_cart_items')->where('id', $item->id)->update([
            'quantity' => (float) $validated['quantity'],
            'line_discount' => (float) ($validated['line_discount'] ?? $item->line_discount),
            'updated_at' => now(),
        ]);
        DB::table('pos_sessions')->where('id', $session->id)->increment('cart_version');

        $cart = $this->presentCart(DB::table('pos_sessions')->where('id', $session->id)->first());
        $this->broadcast($tenantId, $branchId, (int) $session->id, 'pos.cart_updated', ['cart_version' => $cart['cart_version']]);

        return ApiResponse::success($cart, 'Cart item updated.');
    }

    public function removeCartItem(Request $request, int $id): JsonResponse
    {
        $tenantId = (int) $request->user()->tenant_id;
        $branchId = (int) app('currentBranchId');
        $item = DB::table('pos_session_cart_items')->where('id', $id)->first();
        if (! $item) {
            return ApiResponse::error('Cart item not found.', 404);
        }

        $session = $this->findAuthorizedSession($tenantId, $branchId, (int) $item->pos_session_id);
        DB::table('pos_session_cart_items')->where('id', $item->id)->delete();
        DB::table('pos_sessions')->where('id', $session->id)->increment('cart_version');

        $cart = $this->presentCart(DB::table('pos_sessions')->where('id', $session->id)->first());
        $this->broadcast($tenantId, $branchId, (int) $session->id, 'pos.cart_updated', ['cart_version' => $cart['cart_version']]);

        return ApiResponse::success($cart, 'Item removed from cart.');
    }

    public function clearCart(Request $request): JsonResponse
    {
        $tenantId = (int) $request->user()->tenant_id;
        $branchId = (int) app('currentBranchId');
        $validated = $request->validate([
            'pos_session_id' => ['required', 'integer'],
        ]);

        $session = $this->findAuthorizedSession($tenantId, $branchId, (int) $validated['pos_session_id']);
        DB::table('pos_session_cart_items')->where('pos_session_id', $session->id)->delete();
        DB::table('pos_sessions')->where('id', $session->id)->increment('cart_version');

        $cart = $this->presentCart(DB::table('pos_sessions')->where('id', $session->id)->first());
        $this->broadcast($tenantId, $branchId, (int) $session->id, 'pos.cart_updated', ['cart_version' => $cart['cart_version']]);

        return ApiResponse::success($cart, 'Cart cleared.');
    }

    public function completeCheckout(Request $request): JsonResponse
    {
        $tenantId = (int) $request->user()->tenant_id;
        $branchId = (int) app('currentBranchId');
        $validated = $request->validate([
            'pos_session_id' => ['required', 'integer'],
            'idempotency_key' => ['required', 'string', 'max:100'],
            'customer_id' => ['nullable', 'integer'],
            'tax_mode' => ['nullable', Rule::in(['inclusive', 'exclusive'])],
            'discount_amount' => ['nullable', 'numeric', 'min:0'],
            'allow_credit' => ['nullable', 'boolean'],
            'payments' => ['nullable', 'array'],
            'payments.*.method' => ['required_with:payments', 'string', 'max:40'],
            'payments.*.amount' => ['required_with:payments', 'numeric', 'gt:0'],
            'payments.*.reference' => ['nullable', 'string', 'max:120'],
        ]);

        $session = $this->findAuthorizedSession($tenantId, $branchId, (int) $validated['pos_session_id']);

        $existingDoc = DB::table('sales_documents')
            ->where('tenant_id', $tenantId)
            ->where('idempotency_key', $validated['idempotency_key'])
            ->first();

        if ($existingDoc) {
            return ApiResponse::success(
                $this->checkoutService->loadDocument($tenantId, (int) $existingDoc->id),
                'Checkout already completed.',
            );
        }

        $cartItems = DB::table('pos_session_cart_items')
            ->where('pos_session_id', $session->id)
            ->get();

        if ($cartItems->isEmpty()) {
            return ApiResponse::error('Cannot checkout an empty POS cart.', 422);
        }

        $payload = [
            'idempotency_key' => $validated['idempotency_key'],
            'source_type' => 'mobile_scanner_pos',
            'source_id' => $session->id,
            'customer_id' => $validated['customer_id'] ?? $session->customer_id,
            'tax_mode' => $validated['tax_mode'] ?? $session->tax_mode,
            'discount_amount' => $validated['discount_amount'] ?? $session->discount_amount,
            'allow_credit' => (bool) ($validated['allow_credit'] ?? false),
            'payments' => $validated['payments'] ?? [],
            // Prices are resolved server-side from Product/ProductVariant inside SalesCheckoutService.
            'items' => $cartItems->map(fn ($row) => [
                'product_id' => (int) $row->product_id,
                'product_variant_id' => $row->product_variant_id ? (int) $row->product_variant_id : null,
                'quantity' => (float) $row->quantity,
                'discount_amount' => (float) $row->line_discount,
            ])->all(),
        ];

        $doc = $this->checkoutService->checkout($tenantId, $branchId, $payload, $request->user()->id);

        DB::table('pos_session_cart_items')->where('pos_session_id', $session->id)->delete();
        DB::table('pos_sessions')->where('id', $session->id)->increment('cart_version');

        $this->broadcast($tenantId, $branchId, (int) $session->id, 'pos.checkout_completed', [
            'sales_document_id' => $doc['id'] ?? null,
            'document_no' => $doc['document_no'] ?? null,
        ]);

        return ApiResponse::created($doc, 'Sale completed from mobile scanner.');
    }

    public function requestPrint(Request $request, int $salesDocumentId): JsonResponse
    {
        $tenantId = (int) $request->user()->tenant_id;
        $branchId = (int) app('currentBranchId');
        $validated = $request->validate([
            'pos_session_id' => ['required', 'integer'],
            'print_type' => ['nullable', Rule::in(['thermal_58mm', 'thermal_80mm', 'a4'])],
        ]);

        $session = $this->findAuthorizedSession($tenantId, $branchId, (int) $validated['pos_session_id']);
        $docExists = DB::table('sales_documents')
            ->where('tenant_id', $tenantId)
            ->where('id', $salesDocumentId)
            ->exists();

        if (! $docExists) {
            return ApiResponse::error('Sales document not found.', 404);
        }

        $jobId = DB::table('pos_print_jobs')->insertGetId([
            'tenant_id' => $tenantId,
            'branch_id' => $branchId,
            'pos_session_id' => $session->id,
            'sales_document_id' => $salesDocumentId,
            'requested_by' => $request->user()->id,
            'print_type' => $validated['print_type'] ?? 'thermal_80mm',
            'status' => 'pending',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $job = DB::table('pos_print_jobs')->where('id', $jobId)->first();
        $this->broadcast($tenantId, $branchId, (int) $session->id, 'pos.print_requested', [
            'print_job_id' => $jobId,
            'sales_document_id' => $salesDocumentId,
            'print_type' => $job->print_type,
        ]);

        return ApiResponse::created($job, 'Print job sent to desktop POS.');
    }

    private function findAuthorizedSession(int $tenantId, int $branchId, int $sessionId): object
    {
        $session = DB::table('pos_sessions')
            ->where('id', $sessionId)
            ->where('tenant_id', $tenantId)
            ->where('branch_id', $branchId)
            ->where('status', 'open')
            ->first();

        if (! $session) {
            abort(404, 'Active POS session not found for this branch.');
        }

        return $session;
    }

    private function lookupProductOrVariant(int $tenantId, string $code): ?array
    {
        $barcodeRow = ProductBarcode::query()
            ->withoutGlobalScope('tenant')
            ->where('tenant_id', $tenantId)
            ->where('barcode', $code)
            ->with(['product', 'variant'])
            ->first();

        if ($barcodeRow && $barcodeRow->product) {
            return ['product' => $barcodeRow->product, 'variant' => $barcodeRow->variant];
        }

        $variant = ProductVariant::query()
            ->withoutGlobalScope('tenant')
            ->where('tenant_id', $tenantId)
            ->where(fn ($q) => $q->where('barcode', $code)->orWhere('sku', $code))
            ->with('product')
            ->first();

        if ($variant && $variant->product) {
            return ['product' => $variant->product, 'variant' => $variant];
        }

        $product = Product::query()
            ->withoutGlobalScope('tenant')
            ->where('tenant_id', $tenantId)
            ->where(fn ($q) => $q->where('barcode', $code)->orWhere('sku', $code))
            ->first();

        if ($product) {
            return ['product' => $product, 'variant' => null];
        }

        return null;
    }

    private function presentSession(object $session): array
    {
        $pairings = DB::table('pos_mobile_pairings')
            ->where('pos_session_id', $session->id)
            ->where('status', 'paired')
            ->select('id', 'device_name', 'device_type', 'paired_at', 'last_active_at', 'user_id')
            ->get();

        return [
            'id' => (int) $session->id,
            'tenant_id' => (int) $session->tenant_id,
            'branch_id' => (int) $session->branch_id,
            'counter_name' => $session->counter_name,
            'status' => $session->status,
            'cart_version' => (int) $session->cart_version,
            'paired_devices' => $pairings,
            'cart' => $this->presentCart($session),
        ];
    }

    private function presentCart(object $session): array
    {
        $items = DB::table('pos_session_cart_items')
            ->join('products', 'products.id', '=', 'pos_session_cart_items.product_id')
            ->leftJoin('product_variants', 'product_variants.id', '=', 'pos_session_cart_items.product_variant_id')
            ->where('pos_session_cart_items.pos_session_id', $session->id)
            ->select(
                'pos_session_cart_items.*',
                'products.name as product_name',
                'products.sku as product_sku',
                'products.barcode as product_barcode',
                'products.image_path',
                'products.tax_rate',
                'product_variants.name as variant_name',
            )
            ->orderBy('pos_session_cart_items.id')
            ->get()
            ->map(function ($row) {
                $qty = (float) $row->quantity;
                $unitPrice = (float) $row->unit_price;
                $discount = (float) $row->line_discount;
                return [
                    'id' => (int) $row->id,
                    'product_id' => (int) $row->product_id,
                    'product_variant_id' => $row->product_variant_id ? (int) $row->product_variant_id : null,
                    'product_name' => $row->product_name,
                    'variant_name' => $row->variant_name,
                    'sku' => $row->product_sku,
                    'barcode' => $row->product_barcode,
                    'image_url' => $row->image_path ? asset('storage/'.$row->image_path) : null,
                    'quantity' => $qty,
                    'unit_price' => $unitPrice,
                    'line_discount' => $discount,
                    'tax_rate' => (float) ($row->tax_rate ?? 0),
                    'line_total' => round(max($qty * $unitPrice - $discount, 0), 2),
                ];
            })
            ->values();

        $subtotal = round($items->sum('line_total'), 2);

        return [
            'pos_session_id' => (int) $session->id,
            'cart_version' => (int) $session->cart_version,
            'items' => $items,
            'item_count' => $items->count(),
            'total_quantity' => round($items->sum('quantity'), 3),
            'subtotal' => $subtotal,
        ];
    }

    private function broadcast(int $tenantId, int $branchId, int $sessionId, string $eventType, array $payload): void
    {
        if (config('broadcasting.default') === 'null') {
            return;
        }

        try {
            broadcast(new PosSessionUpdated($tenantId, $branchId, $sessionId, $eventType, $payload))->toOthers();
        } catch (\Throwable) {
            // Do not fail operational POS requests if WebSocket daemon is unreachable.
        }
    }
}
