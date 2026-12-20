<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Inventory;

use App\Http\Controllers\Controller;
use App\Services\ProductInventoryService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class GeneralInventoryController extends Controller
{
    public function __construct(
        private readonly ProductInventoryService $inventory,
    ) {}

    public function warehouses(Request $request): JsonResponse
    {
        $tenantId = (int) $request->user()->tenant_id;
        $rows = DB::table('warehouses')->where('tenant_id', $tenantId)->orderBy('name')->get();

        return ApiResponse::success($rows);
    }

    public function stockOverview(Request $request): JsonResponse
    {
        $tenantId = (int) $request->user()->tenant_id;
        $rows = DB::table('location_stock')
            ->join('products', 'products.id', '=', 'location_stock.product_id')
            ->join('warehouses', 'warehouses.id', '=', 'location_stock.warehouse_id')
            ->leftJoin('product_variants', 'product_variants.id', '=', 'location_stock.product_variant_id')
            ->where('location_stock.tenant_id', $tenantId)
            ->select(
                'location_stock.*',
                'products.name as product_name',
                'products.sku as product_sku',
                'products.barcode as product_barcode',
                'products.min_stock_level as min_stock',
                'product_variants.name as variant_name',
                'warehouses.name as warehouse_name',
            )
            ->orderBy('products.name')
            ->paginate(50);

        return ApiResponse::success($rows);
    }

    public function adjustStock(Request $request): JsonResponse
    {
        $tenantId = (int) $request->user()->tenant_id;
        $branchId = (int) app('currentBranchId');
        $validated = $request->validate([
            'warehouse_id' => ['nullable', Rule::exists('warehouses', 'id')->where('tenant_id', $tenantId)],
            'product_id' => ['required', Rule::exists('products', 'id')->where('tenant_id', $tenantId)],
            'product_variant_id' => ['nullable', Rule::exists('product_variants', 'id')->where('tenant_id', $tenantId)],
            'adjustment_type' => ['required', Rule::in(['increase', 'decrease', 'correction', 'damaged', 'expired', 'opening'])],
            'quantity_delta' => ['required', 'numeric', 'not_in:0'],
            'unit_cost' => ['nullable', 'numeric', 'min:0'],
            'reason' => ['required', 'string', 'max:255'],
        ]);

        $whId = $validated['warehouse_id'] ?? $this->inventory->getOrCreateDefaultWarehouse($tenantId, $branchId)->id;

        $balance = DB::transaction(function () use ($tenantId, $branchId, $whId, $validated, $request) {
            $ref = $this->inventory->generateDocNumber('ADJ');
            $adjId = DB::table('stock_adjustments')->insertGetId([
                'tenant_id' => $tenantId,
                'branch_id' => $branchId,
                'warehouse_id' => $whId,
                'reference_no' => $ref,
                'adjustment_type' => $validated['adjustment_type'],
                'reason' => $validated['reason'],
                'created_by' => $request->user()->id,
                'created_at' => now(),
                'updated_at' => now(),
            ]);

            DB::table('stock_adjustment_lines')->insert([
                'stock_adjustment_id' => $adjId,
                'product_id' => $validated['product_id'],
                'product_variant_id' => $validated['product_variant_id'] ?? null,
                'quantity_delta' => $validated['quantity_delta'],
                'unit_cost' => $validated['unit_cost'] ?? 0,
                'created_at' => now(),
                'updated_at' => now(),
            ]);

            $delta = (float) $validated['quantity_delta'];
            $movementType = $delta >= 0 ? 'adjustment_in' : 'adjustment_out';
            if (in_array($validated['adjustment_type'], ['damaged', 'expired', 'opening'], true)) {
                $movementType = $validated['adjustment_type'];
            }

            return $this->inventory->recordMovement(
                $tenantId,
                $branchId,
                (int) $whId,
                (int) $validated['product_id'],
                $validated['product_variant_id'] ?? null,
                $movementType,
                $delta,
                (float) ($validated['unit_cost'] ?? 0),
                'stock_adjustment',
                $adjId,
                $validated['reason'],
                $request->user()->id,
            );
        });

        return ApiResponse::created(['balance_after' => $balance], 'Stock adjustment posted.');
    }

    public function receivePurchase(Request $request): JsonResponse
    {
        $tenantId = (int) $request->user()->tenant_id;
        $branchId = (int) app('currentBranchId');
        $validated = $request->validate([
            'supplier_id' => ['required', Rule::exists('suppliers', 'id')->where('tenant_id', $tenantId)],
            'warehouse_id' => ['nullable', Rule::exists('warehouses', 'id')->where('tenant_id', $tenantId)],
            'items' => ['required', 'array', 'min:1'],
            'items.*.product_id' => ['required', Rule::exists('products', 'id')->where('tenant_id', $tenantId)],
            'items.*.product_variant_id' => ['nullable', Rule::exists('product_variants', 'id')->where('tenant_id', $tenantId)],
            'items.*.quantity' => ['required', 'numeric', 'gt:0'],
            'items.*.unit_cost' => ['required', 'numeric', 'min:0'],
        ]);

        $whId = $validated['warehouse_id'] ?? $this->inventory->getOrCreateDefaultWarehouse($tenantId, $branchId)->id;

        $result = DB::transaction(function () use ($tenantId, $branchId, $whId, $validated, $request) {
            $docNo = $this->inventory->generateDocNumber('PO');
            $total = 0.0;
            foreach ($validated['items'] as $item) {
                $total += (float) $item['quantity'] * (float) $item['unit_cost'];
            }
            $total = round($total, 2);

            $docId = DB::table('purchase_documents')->insertGetId([
                'tenant_id' => $tenantId,
                'branch_id' => $branchId,
                'warehouse_id' => $whId,
                'supplier_id' => $validated['supplier_id'],
                'document_no' => $docNo,
                'status' => 'received',
                'purchase_date' => now()->toDateString(),
                'subtotal' => $total,
                'total_amount' => $total,
                'created_by' => $request->user()->id,
                'created_at' => now(),
                'updated_at' => now(),
            ]);

            $receiptId = DB::table('purchase_receipts')->insertGetId([
                'tenant_id' => $tenantId,
                'purchase_document_id' => $docId,
                'receipt_no' => $this->inventory->generateDocNumber('GRN'),
                'received_at' => now(),
                'received_by' => $request->user()->id,
                'created_at' => now(),
                'updated_at' => now(),
            ]);

            foreach ($validated['items'] as $item) {
                $lineTotal = round((float) $item['quantity'] * (float) $item['unit_cost'], 2);
                $lineId = DB::table('purchase_document_lines')->insertGetId([
                    'purchase_document_id' => $docId,
                    'product_id' => $item['product_id'],
                    'product_variant_id' => $item['product_variant_id'] ?? null,
                    'ordered_qty' => $item['quantity'],
                    'received_qty' => $item['quantity'],
                    'unit_cost' => $item['unit_cost'],
                    'line_total' => $lineTotal,
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);

                DB::table('purchase_receipt_lines')->insert([
                    'purchase_receipt_id' => $receiptId,
                    'purchase_document_line_id' => $lineId,
                    'received_qty' => $item['quantity'],
                    'unit_cost' => $item['unit_cost'],
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);

                $this->inventory->recordMovement(
                    $tenantId,
                    $branchId,
                    (int) $whId,
                    (int) $item['product_id'],
                    $item['product_variant_id'] ?? null,
                    'purchase_receipt',
                    (float) $item['quantity'],
                    (float) $item['unit_cost'],
                    'purchase_receipt',
                    $receiptId,
                    "Goods received for {$docNo}",
                    $request->user()->id,
                );
            }

            $payableBalance = $this->inventory->postSupplierLedger(
                $tenantId,
                (int) $validated['supplier_id'],
                'purchase_bill',
                "Purchase {$docNo}",
                0,
                $total,
                'purchase_document',
                $docId,
                $docNo,
                $request->user()->id,
            );

            return [
                'purchase_document_id' => $docId,
                'document_no' => $docNo,
                'total_amount' => $total,
                'supplier_balance' => $payableBalance,
            ];
        });

        return ApiResponse::created($result, 'Purchase received and supplier ledger updated.');
    }

    public function supplierLedger(Request $request, int $supplierId): JsonResponse
    {
        $tenantId = (int) $request->user()->tenant_id;
        $entries = DB::table('supplier_ledger_entries')
            ->where('tenant_id', $tenantId)
            ->where('supplier_id', $supplierId)
            ->orderBy('id')
            ->get();

        $balance = $entries->last()?->running_balance ?? 0;

        return ApiResponse::success([
            'supplier_id' => $supplierId,
            'balance' => (float) $balance,
            'entries' => $entries,
        ]);
    }
}
