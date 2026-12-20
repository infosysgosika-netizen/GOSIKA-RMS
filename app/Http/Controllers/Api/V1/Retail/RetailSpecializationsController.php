<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Retail;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class RetailSpecializationsController extends Controller
{
    public function batches(Request $request): JsonResponse
    {
        $tenantId = (int) $request->user()->tenant_id;
        $window = $request->query('expiry_window'); // 7, 30, 60, 90, expired, quarantined

        $query = DB::table('stock_batches')
            ->join('products', 'products.id', '=', 'stock_batches.product_id')
            ->leftJoin('product_variants', 'product_variants.id', '=', 'stock_batches.product_variant_id')
            ->leftJoin('suppliers', 'suppliers.id', '=', 'stock_batches.supplier_id')
            ->where('stock_batches.tenant_id', $tenantId)
            ->select(
                'stock_batches.*',
                'products.name as product_name',
                'products.sku as product_sku',
                'product_variants.name as variant_name',
                'suppliers.name as supplier_name',
            );

        $today = now()->toDateString();
        if ($window === 'expired') {
            $query->where(fn ($q) => $q->where('stock_batches.expiry_date', '<', $today)->orWhere('stock_batches.status', 'expired'));
        } elseif ($window === 'quarantined') {
            $query->where('stock_batches.status', 'quarantined');
        } elseif (in_array($window, ['7', '30', '60', '90'], true)) {
            $cutoff = now()->addDays((int) $window)->toDateString();
            $query->whereBetween('stock_batches.expiry_date', [$today, $cutoff]);
        }

        // FEFO order: earliest expiry first
        return ApiResponse::success($query->orderBy('stock_batches.expiry_date')->paginate(50));
    }

    public function storeBatch(Request $request): JsonResponse
    {
        $tenantId = (int) $request->user()->tenant_id;
        $branchId = (int) app('currentBranchId');
        $validated = $request->validate([
            'product_id' => ['required', Rule::exists('products', 'id')->where('tenant_id', $tenantId)],
            'product_variant_id' => ['nullable', Rule::exists('product_variants', 'id')->where('tenant_id', $tenantId)],
            'supplier_id' => ['nullable', Rule::exists('suppliers', 'id')->where('tenant_id', $tenantId)],
            'warehouse_id' => ['nullable', Rule::exists('warehouses', 'id')->where('tenant_id', $tenantId)],
            'batch_number' => [
                'required',
                'string',
                'max:80',
                Rule::unique('stock_batches', 'batch_number')
                    ->where('tenant_id', $tenantId)
                    ->where('product_id', (int) $request->input('product_id')),
            ],
            'manufactured_date' => ['nullable', 'date'],
            'expiry_date' => ['required', 'date', 'after:manufactured_date'],
            'unit_cost' => ['nullable', 'numeric', 'min:0'],
            'selling_price' => ['nullable', 'numeric', 'min:0'],
            'received_qty' => ['required', 'numeric', 'gt:0'],
            'notes' => ['nullable', 'string'],
        ]);

        $expiry = $validated['expiry_date'];
        $status = $expiry < now()->toDateString()
            ? 'expired'
            : ($expiry <= now()->addDays(30)->toDateString() ? 'near_expiry' : 'eligible');

        $id = DB::table('stock_batches')->insertGetId([
            'tenant_id' => $tenantId,
            'branch_id' => $branchId,
            'warehouse_id' => $validated['warehouse_id'] ?? null,
            'product_id' => $validated['product_id'],
            'product_variant_id' => $validated['product_variant_id'] ?? null,
            'supplier_id' => $validated['supplier_id'] ?? null,
            'batch_number' => trim($validated['batch_number']),
            'manufactured_date' => $validated['manufactured_date'] ?? null,
            'expiry_date' => $expiry,
            'unit_cost' => $validated['unit_cost'] ?? 0,
            'selling_price' => $validated['selling_price'] ?? 0,
            'received_qty' => $validated['received_qty'],
            'available_qty' => $validated['received_qty'],
            'status' => $status,
            'notes' => $validated['notes'] ?? null,
            'created_by' => $request->user()->id,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        return ApiResponse::created(DB::table('stock_batches')->where('id', $id)->first(), 'Batch registered.');
    }

    public function updateBatchStatus(Request $request, int $id): JsonResponse
    {
        $tenantId = (int) $request->user()->tenant_id;
        $validated = $request->validate([
            'status' => ['required', Rule::in(['eligible', 'near_expiry', 'expired', 'quarantined', 'returned', 'written_off'])],
            'notes' => ['nullable', 'string'],
        ]);

        $batch = DB::table('stock_batches')->where('tenant_id', $tenantId)->where('id', $id)->first();
        if (! $batch) {
            return ApiResponse::error('Batch not found.', 404);
        }

        // Prevent marking an already past-expiry batch as eligible for sale.
        if ($validated['status'] === 'eligible' && $batch->expiry_date < now()->toDateString()) {
            throw ValidationException::withMessages([
                'status' => ['Expired batches cannot be restored to eligible stock.'],
            ]);
        }

        DB::table('stock_batches')->where('id', $id)->update([
            'status' => $validated['status'],
            'notes' => $validated['notes'] ?? $batch->notes,
            'updated_at' => now(),
        ]);

        return ApiResponse::success(DB::table('stock_batches')->where('id', $id)->first(), 'Batch status updated.');
    }

    public function loyalty(Request $request, int $customerId): JsonResponse
    {
        $tenantId = (int) $request->user()->tenant_id;
        $entries = DB::table('loyalty_ledger_entries')
            ->where('tenant_id', $tenantId)
            ->where('customer_id', $customerId)
            ->orderBy('id')
            ->get();

        return ApiResponse::success([
            'customer_id' => $customerId,
            'points_balance' => (float) ($entries->last()?->running_points ?? 0),
            'entries' => $entries,
        ]);
    }

    public function postLoyalty(Request $request, int $customerId): JsonResponse
    {
        $tenantId = (int) $request->user()->tenant_id;
        $validated = $request->validate([
            'entry_type' => ['required', Rule::in(['earn', 'redeem', 'adjust'])],
            'points' => ['required', 'numeric', 'gt:0'],
            'description' => ['nullable', 'string', 'max:255'],
        ]);

        $balance = DB::transaction(function () use ($tenantId, $customerId, $validated, $request) {
            $last = DB::table('loyalty_ledger_entries')
                ->where('tenant_id', $tenantId)
                ->where('customer_id', $customerId)
                ->orderByDesc('id')
                ->lockForUpdate()
                ->first();

            $prev = $last ? (float) $last->running_points : 0.0;
            $pts = round((float) $validated['points'], 2);

            if ($validated['entry_type'] === 'redeem' && $pts > $prev) {
                throw ValidationException::withMessages([
                    'points' => ["Cannot redeem {$pts} points; available balance is {$prev}."],
                ]);
            }

            $delta = $validated['entry_type'] === 'redeem' ? -$pts : $pts;
            $next = round($prev + $delta, 2);

            DB::table('loyalty_ledger_entries')->insert([
                'tenant_id' => $tenantId,
                'customer_id' => $customerId,
                'entry_type' => $validated['entry_type'],
                'points' => $pts,
                'running_points' => $next,
                'description' => $validated['description'] ?? ucfirst($validated['entry_type']).' loyalty points',
                'created_by' => $request->user()->id,
                'created_at' => now(),
                'updated_at' => now(),
            ]);

            return $next;
        });

        return ApiResponse::created(['customer_id' => $customerId, 'points_balance' => $balance], 'Loyalty points updated.');
    }

    public function exchanges(Request $request): JsonResponse
    {
        $tenantId = (int) $request->user()->tenant_id;
        $rows = DB::table('sales_exchanges')
            ->join('sales_documents', 'sales_documents.id', '=', 'sales_exchanges.original_sales_document_id')
            ->leftJoin('customers', 'customers.id', '=', 'sales_exchanges.customer_id')
            ->where('sales_exchanges.tenant_id', $tenantId)
            ->select(
                'sales_exchanges.*',
                'sales_documents.document_no as original_invoice_no',
                'customers.name as customer_name',
            )
            ->orderByDesc('sales_exchanges.id')
            ->paginate(30);

        return ApiResponse::success($rows);
    }

    public function storeExchange(Request $request): JsonResponse
    {
        $tenantId = (int) $request->user()->tenant_id;
        $branchId = (int) app('currentBranchId');
        $validated = $request->validate([
            'original_sales_document_id' => ['required', Rule::exists('sales_documents', 'id')->where('tenant_id', $tenantId)],
            'exchange_type' => ['required', Rule::in(['size', 'colour', 'model', 'other'])],
            'returned_amount' => ['required', 'numeric', 'min:0'],
            'replacement_amount' => ['required', 'numeric', 'min:0'],
            'notes' => ['nullable', 'string', 'max:255'],
        ]);

        $doc = DB::table('sales_documents')
            ->where('tenant_id', $tenantId)
            ->where('id', (int) $validated['original_sales_document_id'])
            ->firstOrFail();

        $diff = round((float) $validated['replacement_amount'] - (float) $validated['returned_amount'], 2);
        $exchangeNo = sprintf('EXG-%s-%s', now()->format('Ymd'), strtoupper(Str::random(5)));

        $id = DB::table('sales_exchanges')->insertGetId([
            'tenant_id' => $tenantId,
            'branch_id' => $branchId,
            'exchange_no' => $exchangeNo,
            'original_sales_document_id' => $doc->id,
            'customer_id' => $doc->customer_id,
            'exchange_type' => $validated['exchange_type'],
            'returned_amount' => round((float) $validated['returned_amount'], 2),
            'replacement_amount' => round((float) $validated['replacement_amount'], 2),
            'price_difference' => $diff,
            'status' => 'completed',
            'notes' => $validated['notes'] ?? null,
            'created_by' => $request->user()->id,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        return ApiResponse::created(DB::table('sales_exchanges')->where('id', $id)->first(), 'Exchange recorded.');
    }

    public function purchasePriceHistory(Request $request): JsonResponse
    {
        $tenantId = (int) $request->user()->tenant_id;
        $rows = DB::table('purchase_receipt_lines')
            ->join('purchase_receipts', 'purchase_receipts.id', '=', 'purchase_receipt_lines.purchase_receipt_id')
            ->join('purchase_documents', 'purchase_documents.id', '=', 'purchase_receipts.purchase_document_id')
            ->join('purchase_document_lines', 'purchase_document_lines.id', '=', 'purchase_receipt_lines.purchase_document_line_id')
            ->join('products', 'products.id', '=', 'purchase_document_lines.product_id')
            ->leftJoin('suppliers', 'suppliers.id', '=', 'purchase_documents.supplier_id')
            ->where('purchase_documents.tenant_id', $tenantId)
            ->select(
                'purchase_receipt_lines.id',
                'purchase_receipts.received_at',
                'purchase_receipts.receipt_no',
                'purchase_documents.document_no',
                'products.name as product_name',
                'suppliers.name as supplier_name',
                'purchase_receipt_lines.received_qty',
                'purchase_receipt_lines.unit_cost',
            )
            ->orderByDesc('purchase_receipts.received_at')
            ->paginate(40);

        return ApiResponse::success($rows);
    }

    public function reorderSuggestions(Request $request): JsonResponse
    {
        $tenantId = (int) $request->user()->tenant_id;
        $rows = DB::table('products')
            ->leftJoin('location_stock', function ($join) {
                $join->on('location_stock.product_id', '=', 'products.id')
                    ->whereNull('location_stock.product_variant_id');
            })
            ->where('products.tenant_id', $tenantId)
            ->where('products.min_stock_level', '>', 0)
            ->groupBy('products.id', 'products.name', 'products.sku', 'products.min_stock_level')
            ->select(
                'products.id',
                'products.name',
                'products.sku',
                'products.min_stock_level',
                DB::raw('COALESCE(SUM(location_stock.quantity_on_hand), 0) as on_hand'),
            )
            ->havingRaw('COALESCE(SUM(location_stock.quantity_on_hand), 0) <= products.min_stock_level')
            ->orderBy('products.name')
            ->get()
            ->map(function ($row) {
                $onHand = (float) $row->on_hand;
                $min = (float) $row->min_stock_level;
                $desired = $min * 2;
                return [
                    'product_id' => (int) $row->id,
                    'product_name' => $row->name,
                    'sku' => $row->sku,
                    'on_hand' => $onHand,
                    'min_stock_level' => $min,
                    'suggested_qty' => round(max(0, $desired - $onHand), 2),
                    'status' => $onHand <= 0 ? 'out_of_stock' : 'low_stock',
                ];
            })
            ->values();

        return ApiResponse::success($rows);
    }
}
