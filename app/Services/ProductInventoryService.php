<?php

declare(strict_types=1);

namespace App\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * Transaction-safe general product/variant inventory & supplier ledger service.
 * Keeps existing restaurant ingredient InventoryService untouched.
 */
class ProductInventoryService
{
    public function getOrCreateDefaultWarehouse(int $tenantId, int $branchId): object
    {
        $wh = DB::table('warehouses')
            ->where('tenant_id', $tenantId)
            ->where('branch_id', $branchId)
            ->where('is_default', true)
            ->first();

        if ($wh) {
            return $wh;
        }

        $id = DB::table('warehouses')->insertGetId([
            'tenant_id' => $tenantId,
            'branch_id' => $branchId,
            'name' => 'Main Store',
            'code' => 'WH-B'.$branchId.'-MAIN',
            'is_default' => true,
            'is_active' => true,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        return DB::table('warehouses')->where('id', $id)->first();
    }

    /**
     * Append-only stock movement + atomic balance projection inside a DB transaction.
     */
    public function recordMovement(
        int $tenantId,
        int $branchId,
        int $warehouseId,
        int $productId,
        ?int $variantId,
        string $movementType,
        float $quantityDelta,
        float $unitCost = 0,
        ?string $referenceType = null,
        ?int $referenceId = null,
        ?string $reason = null,
        ?int $actorId = null,
        bool $allowNegative = false,
    ): float {
        return DB::transaction(function () use (
            $tenantId, $branchId, $warehouseId, $productId, $variantId,
            $movementType, $quantityDelta, $unitCost, $referenceType,
            $referenceId, $reason, $actorId, $allowNegative
        ): float {
            $query = DB::table('location_stock')
                ->where('tenant_id', $tenantId)
                ->where('warehouse_id', $warehouseId)
                ->where('product_id', $productId);

            if ($variantId === null) {
                $query->whereNull('product_variant_id');
            } else {
                $query->where('product_variant_id', $variantId);
            }

            $stock = $query->lockForUpdate()->first();
            $currentOnHand = $stock ? (float) $stock->on_hand : 0.0;
            $newOnHand = round($currentOnHand + $quantityDelta, 3);

            if (! $allowNegative && $newOnHand < 0) {
                throw ValidationException::withMessages([
                    'quantity' => ["Insufficient stock. Available: {$currentOnHand}, requested change: {$quantityDelta}."],
                ]);
            }

            $newAvgCost = $stock ? (float) $stock->avg_cost : $unitCost;
            if ($quantityDelta > 0 && $unitCost > 0) {
                $totalQty = max($currentOnHand, 0) + $quantityDelta;
                $newAvgCost = $totalQty > 0
                    ? round(((max($currentOnHand, 0) * $newAvgCost) + ($quantityDelta * $unitCost)) / $totalQty, 4)
                    : $unitCost;
            }

            if ($stock) {
                DB::table('location_stock')->where('id', $stock->id)->update([
                    'on_hand' => $newOnHand,
                    'avg_cost' => $newAvgCost,
                    'updated_at' => now(),
                ]);
            } else {
                DB::table('location_stock')->insert([
                    'tenant_id' => $tenantId,
                    'branch_id' => $branchId,
                    'warehouse_id' => $warehouseId,
                    'product_id' => $productId,
                    'product_variant_id' => $variantId,
                    'on_hand' => $newOnHand,
                    'reserved' => 0,
                    'avg_cost' => $newAvgCost,
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
            }

            DB::table('product_stock_movements')->insert([
                'tenant_id' => $tenantId,
                'branch_id' => $branchId,
                'warehouse_id' => $warehouseId,
                'product_id' => $productId,
                'product_variant_id' => $variantId,
                'movement_type' => $movementType,
                'quantity' => $quantityDelta,
                'unit_cost' => $unitCost > 0 ? $unitCost : $newAvgCost,
                'balance_after' => $newOnHand,
                'reference_type' => $referenceType,
                'reference_id' => $referenceId,
                'reason' => $reason,
                'created_by' => $actorId,
                'created_at' => now(),
                'updated_at' => now(),
            ]);

            return $newOnHand;
        });
    }

    public function postSupplierLedger(
        int $tenantId,
        int $supplierId,
        string $entryType,
        string $description,
        float $debit,
        float $credit,
        ?string $referenceType = null,
        ?int $referenceId = null,
        ?string $referenceNo = null,
        ?int $actorId = null,
    ): float {
        return DB::transaction(function () use (
            $tenantId, $supplierId, $entryType, $description, $debit,
            $credit, $referenceType, $referenceId, $referenceNo, $actorId
        ): float {
            $last = DB::table('supplier_ledger_entries')
                ->where('tenant_id', $tenantId)
                ->where('supplier_id', $supplierId)
                ->orderByDesc('id')
                ->lockForUpdate()
                ->first();

            $prevBalance = $last ? (float) $last->running_balance : 0.0;
            // Credit increases payable to supplier; Debit reduces payable (payment/return)
            $runningBalance = round($prevBalance + $credit - $debit, 2);

            DB::table('supplier_ledger_entries')->insert([
                'tenant_id' => $tenantId,
                'supplier_id' => $supplierId,
                'entry_type' => $entryType,
                'reference_type' => $referenceType,
                'reference_id' => $referenceId,
                'reference_no' => $referenceNo,
                'description' => $description,
                'debit' => $debit,
                'credit' => $credit,
                'running_balance' => $runningBalance,
                'created_by' => $actorId,
                'created_at' => now(),
                'updated_at' => now(),
            ]);

            return $runningBalance;
        });
    }

    public function generateDocNumber(string $prefix): string
    {
        return sprintf('%s-%s-%s', $prefix, now()->format('Ymd'), strtoupper(Str::random(5)));
    }
}
