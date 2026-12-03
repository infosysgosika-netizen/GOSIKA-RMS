<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\Branch;
use App\Models\Ingredient;
use App\Models\InventoryStock;
use App\Models\Order;
use App\Models\PurchaseOrder;
use App\Models\StockMovement;
use App\Models\User;
use App\Models\WastageRecord;
use Illuminate\Support\Facades\DB;

class InventoryService
{
    public function stock(int $tenantId, int $branchId, int $ingredientId): InventoryStock
    {
        return InventoryStock::query()->firstOrCreate(
            ['tenant_id' => $tenantId, 'branch_id' => $branchId, 'ingredient_id' => $ingredientId],
            ['quantity' => 0, 'avg_cost' => 0],
        );
    }

    public function adjust(
        int $tenantId,
        int $branchId,
        int $ingredientId,
        float $quantity,
        string $type,
        ?string $notes = null,
        ?string $referenceType = null,
        ?int $referenceId = null,
        ?User $user = null,
        ?float $unitCost = null,
    ): StockMovement {
        return DB::transaction(function () use ($tenantId, $branchId, $ingredientId, $quantity, $type, $notes, $referenceType, $referenceId, $user, $unitCost) {
            $stock = $this->stock($tenantId, $branchId, $ingredientId);
            $stock->quantity = (float) $stock->quantity + $quantity;
            $stock->save();

            return StockMovement::query()->create([
                'tenant_id' => $tenantId,
                'branch_id' => $branchId,
                'ingredient_id' => $ingredientId,
                'type' => $type,
                'quantity' => $quantity,
                'unit_cost' => $unitCost,
                'reference_type' => $referenceType,
                'reference_id' => $referenceId,
                'notes' => $notes,
                'created_by' => $user?->id,
                'created_at' => now(),
            ]);
        });
    }

    public function receivePurchaseOrder(PurchaseOrder $order, User $user): PurchaseOrder
    {
        return DB::transaction(function () use ($order, $user) {
            $order->load('items');

            foreach ($order->items as $item) {
                $outstanding = (float) $item->quantity - (float) $item->received_quantity;

                if ($outstanding <= 0) {
                    continue;
                }

                $stock = $this->stock((int) $order->tenant_id, (int) $order->branch_id, (int) $item->ingredient_id);
                $oldQty = (float) $stock->quantity;
                $oldValue = $oldQty * (float) $stock->avg_cost;
                $newValue = $outstanding * (float) $item->unit_cost;
                $newQty = $oldQty + $outstanding;

                $stock->quantity = $newQty;
                $stock->avg_cost = $newQty > 0 ? ($oldValue + $newValue) / $newQty : (float) $item->unit_cost;
                $stock->save();

                $item->received_quantity = (float) $item->received_quantity + $outstanding;
                $item->save();

                StockMovement::query()->create([
                    'tenant_id' => $order->tenant_id,
                    'branch_id' => $order->branch_id,
                    'ingredient_id' => $item->ingredient_id,
                    'type' => 'purchase',
                    'quantity' => $outstanding,
                    'unit_cost' => $item->unit_cost,
                    'reference_type' => PurchaseOrder::class,
                    'reference_id' => $order->id,
                    'notes' => 'Received against '.$order->number,
                    'created_by' => $user->id,
                    'created_at' => now(),
                ]);
            }

            $order->status = 'received';
            $order->received_at = now();
            $order->save();

            return $order->refresh();
        });
    }

    public function recordWastage(
        int $tenantId,
        int $branchId,
        int $ingredientId,
        float $quantity,
        string $reason,
        ?User $user = null,
    ): WastageRecord {
        return DB::transaction(function () use ($tenantId, $branchId, $ingredientId, $quantity, $reason, $user) {
            $ingredient = Ingredient::query()->withoutGlobalScope('tenant')->findOrFail($ingredientId);
            $cost = $quantity * (float) $ingredient->cost_per_unit;
            $stock = $this->stock($tenantId, $branchId, $ingredientId);
            $stock->quantity = (float) $stock->quantity - $quantity;
            $stock->save();

            StockMovement::query()->create([
                'tenant_id' => $tenantId,
                'branch_id' => $branchId,
                'ingredient_id' => $ingredientId,
                'type' => 'wastage',
                'quantity' => -$quantity,
                'unit_cost' => $ingredient->cost_per_unit,
                'notes' => $reason,
                'created_by' => $user?->id,
                'created_at' => now(),
            ]);

            return WastageRecord::query()->create([
                'tenant_id' => $tenantId,
                'branch_id' => $branchId,
                'ingredient_id' => $ingredientId,
                'quantity' => $quantity,
                'reason' => $reason,
                'cost' => $cost,
                'recorded_by' => $user?->id,
                'created_at' => now(),
            ]);
        });
    }

    public function consumeOrder(Order $order, ?User $user = null): void
    {
        if (StockMovement::query()
            ->withoutGlobalScope('tenant')
            ->where('reference_type', Order::class)
            ->where('reference_id', $order->id)
            ->exists()) {
            return;
        }

        $order->load('items.product.recipe.items.ingredient');

        DB::transaction(function () use ($order, $user) {
            foreach ($order->items as $item) {
                $recipe = $item->product?->recipe;

                if (! $recipe) {
                    continue;
                }

                $yield = max(0.0001, (float) $recipe->yield_quantity);

                foreach ($recipe->items as $recipeItem) {
                    $required = (float) $recipeItem->quantity * (float) $item->quantity / $yield;
                    $stock = $this->stock((int) $order->tenant_id, (int) $order->branch_id, (int) $recipeItem->ingredient_id);
                    $stock->quantity = (float) $stock->quantity - $required;
                    $stock->save();

                    StockMovement::query()->create([
                        'tenant_id' => $order->tenant_id,
                        'branch_id' => $order->branch_id,
                        'ingredient_id' => $recipeItem->ingredient_id,
                        'type' => 'sale',
                        'quantity' => -$required,
                        'unit_cost' => $recipeItem->ingredient?->cost_per_unit,
                        'reference_type' => Order::class,
                        'reference_id' => $order->id,
                        'notes' => 'Consumed for '.$order->number,
                        'created_by' => $user?->id,
                        'created_at' => now(),
                    ]);
                }
            }
        });
    }
}
