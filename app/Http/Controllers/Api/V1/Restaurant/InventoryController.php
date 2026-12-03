<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Restaurant;

use App\Http\Controllers\Controller;
use App\Models\Branch;
use App\Models\Ingredient;
use App\Models\InventoryStock;
use App\Models\Product;
use App\Models\PurchaseOrder;
use App\Models\PurchaseOrderItem;
use App\Models\Recipe;
use App\Models\RecipeItem;
use App\Models\StockMovement;
use App\Models\Supplier;
use App\Models\Unit;
use App\Models\WastageRecord;
use App\Services\InventoryService;
use App\Services\NotificationService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class InventoryController extends Controller
{
    public function __construct(
        private readonly InventoryService $inventory,
        private readonly NotificationService $notifications,
    ) {
    }

    public function ingredients(Request $request): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $branchId = (int) app('currentBranchId');

        $query = Ingredient::query()->where('tenant_id', $tenantId);

        if ($search = $request->string('search')->trim()->value()) {
            $query->where(fn ($q) => $q->where('name', 'like', "%{$search}%")->orWhere('sku', 'like', "%{$search}%"));
        }

        if ($request->boolean('low_stock')) {
            $query->whereHas('stocks', fn ($sq) => $sq->where('branch_id', $branchId)->whereColumn('quantity', '<=', 'ingredients.reorder_level'));
        }

        $paginator = $query->orderBy('name')->paginate(min(100, max(1, $request->integer('per_page', 20))));
        $stocks = InventoryStock::query()
            ->where('tenant_id', $tenantId)
            ->where('branch_id', $branchId)
            ->whereIn('ingredient_id', $paginator->getCollection()->pluck('id'))
            ->get()
            ->keyBy('ingredient_id');

        $paginator->getCollection()->transform(function (Ingredient $ing) use ($stocks) {
            $stock = (float) ($stocks->get($ing->id)?->quantity ?? 0);

            return [
                'id' => $ing->id,
                'name' => $ing->name,
                'sku' => $ing->sku,
                'unit' => $ing->unit,
                'current_stock' => round($stock, 3),
                'reorder_level' => (float) $ing->reorder_level,
                'cost_per_unit' => (float) $ing->cost_per_unit,
                'is_low_stock' => $stock <= (float) $ing->reorder_level,
            ];
        });

        return ApiResponse::paginated($paginator);
    }

    public function storeIngredient(Request $request): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'sku' => ['nullable', 'string', 'max:64'],
            'unit' => ['required', 'string', 'max:24'],
            'reorder_level' => ['required', 'numeric', 'min:0'],
            'cost_per_unit' => ['required', 'numeric', 'min:0'],
        ]);

        $ing = Ingredient::query()->create(array_merge($validated, ['tenant_id' => $tenantId, 'is_active' => true]));

        return ApiResponse::created([
            'id' => $ing->id,
            'name' => $ing->name,
            'sku' => $ing->sku,
            'unit' => $ing->unit,
            'current_stock' => 0,
            'reorder_level' => (float) $ing->reorder_level,
            'cost_per_unit' => (float) $ing->cost_per_unit,
            'is_low_stock' => 0 <= (float) $ing->reorder_level,
        ]);
    }

    public function updateIngredient(Request $request, int $id): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $branchId = (int) app('currentBranchId');
        $ing = Ingredient::query()->where('tenant_id', $tenantId)->findOrFail($id);

        $validated = $request->validate([
            'name' => ['sometimes', 'string', 'max:120'],
            'sku' => ['nullable', 'string', 'max:64'],
            'unit' => ['sometimes', 'string', 'max:24'],
            'reorder_level' => ['sometimes', 'numeric', 'min:0'],
            'cost_per_unit' => ['sometimes', 'numeric', 'min:0'],
        ]);

        $ing->update($validated);
        $stock = (float) ($this->inventory->stock($tenantId, $branchId, $ing->id)->quantity ?? 0);

        return ApiResponse::success([
            'id' => $ing->id,
            'name' => $ing->name,
            'sku' => $ing->sku,
            'unit' => $ing->unit,
            'current_stock' => round($stock, 3),
            'reorder_level' => (float) $ing->reorder_level,
            'cost_per_unit' => (float) $ing->cost_per_unit,
            'is_low_stock' => $stock <= (float) $ing->reorder_level,
        ]);
    }

    public function units(): JsonResponse
    {
        return ApiResponse::success(Unit::query()->orderBy('name')->get(['id', 'name', 'abbreviation']));
    }

    public function stock(): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $rows = InventoryStock::query()
            ->with(['branch:id,name', 'ingredient:id,name,unit,reorder_level'])
            ->where('tenant_id', $tenantId)
            ->get()
            ->map(fn (InventoryStock $s) => [
                'id' => $s->id,
                'branch' => $s->branch ? ['id' => $s->branch->id, 'name' => $s->branch->name] : null,
                'ingredient' => $s->ingredient ? ['id' => $s->ingredient->id, 'name' => $s->ingredient->name, 'unit' => $s->ingredient->unit] : null,
                'quantity' => (float) $s->quantity,
                'avg_cost' => (float) $s->avg_cost,
            ]);

        return ApiResponse::success($rows);
    }

    public function adjust(Request $request): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $branchId = (int) app('currentBranchId');

        $validated = $request->validate([
            'ingredient_id' => ['required', 'integer'],
            'quantity' => ['required', 'numeric', 'not_in:0'],
            'notes' => ['required', 'string', 'max:255'],
            'type' => ['sometimes', 'in:adjustment,opening'],
        ]);

        $ingredient = Ingredient::query()->where('tenant_id', $tenantId)->findOrFail($validated['ingredient_id']);

        $movement = $this->inventory->adjust(
            $tenantId,
            $branchId,
            $ingredient->id,
            (float) $validated['quantity'],
            $validated['type'] ?? 'adjustment',
            $validated['notes'],
            null,
            null,
            $request->user(),
            (float) $ingredient->cost_per_unit,
        );

        return ApiResponse::created([
            'id' => $movement->id,
            'type' => $movement->type,
            'quantity' => (float) $movement->quantity,
            'notes' => $movement->notes,
            'created_at' => $movement->created_at?->toIso8601String(),
        ]);
    }

    public function transfer(Request $request): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $fromBranchId = (int) app('currentBranchId');

        $validated = $request->validate([
            'ingredient_id' => ['required', 'integer'],
            'to_branch_id' => ['required', 'integer'],
            'quantity' => ['required', 'numeric', 'min:0.001'],
            'notes' => ['nullable', 'string', 'max:255'],
        ]);

        if ((int) $validated['to_branch_id'] === $fromBranchId) {
            return ApiResponse::error('Destination branch must be different from the active branch.', 422);
        }

        $ingredient = Ingredient::query()->where('tenant_id', $tenantId)->findOrFail($validated['ingredient_id']);
        $toBranch = Branch::query()->where('tenant_id', $tenantId)->findOrFail($validated['to_branch_id']);
        $qty = (float) $validated['quantity'];

        DB::transaction(function () use ($tenantId, $fromBranchId, $toBranch, $ingredient, $qty, $validated, $request) {
            $note = $validated['notes'] ?? "Transfer to {$toBranch->name}";
            $this->inventory->adjust($tenantId, $fromBranchId, $ingredient->id, -$qty, 'transfer_out', $note, Branch::class, $toBranch->id, $request->user(), (float) $ingredient->cost_per_unit);
            $this->inventory->adjust($tenantId, $toBranch->id, $ingredient->id, $qty, 'transfer_in', "Transfer from branch #{$fromBranchId}", Branch::class, $fromBranchId, $request->user(), (float) $ingredient->cost_per_unit);
        });

        return ApiResponse::success(['message' => 'Stock transferred successfully.']);
    }

    public function recipes(Request $request): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $query = Recipe::query()
            ->with(['product:id,name', 'items.ingredient:id,name,unit'])
            ->where('tenant_id', $tenantId)
            ->where('is_active', true);

        if ($search = $request->string('search')->trim()->value()) {
            $query->where(fn ($q) => $q->where('name', 'like', "%{$search}%")
                ->orWhereHas('product', fn ($pq) => $pq->where('name', 'like', "%{$search}%")));
        }

        $paginator = $query->orderBy('name')->paginate(min(100, max(1, $request->integer('per_page', 20))));
        $paginator->getCollection()->transform(fn (Recipe $r) => $this->presentRecipe($r));

        return ApiResponse::paginated($paginator);
    }

    public function storeRecipe(Request $request): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $validated = $request->validate([
            'product_id' => ['required', 'integer'],
            'name' => ['required', 'string', 'max:150'],
            'yield_quantity' => ['required', 'numeric', 'min:0.01'],
            'instructions' => ['nullable', 'string'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.ingredient_id' => ['required', 'integer'],
            'items.*.quantity' => ['required', 'numeric', 'min:0.001'],
            'items.*.unit' => ['required', 'string', 'max:24'],
        ]);

        Product::query()->where('tenant_id', $tenantId)->findOrFail($validated['product_id']);

        $recipe = DB::transaction(function () use ($tenantId, $validated) {
            $latestVersion = (int) Recipe::query()->where('tenant_id', $tenantId)->where('product_id', $validated['product_id'])->max('version');
            Recipe::query()->where('tenant_id', $tenantId)->where('product_id', $validated['product_id'])->update(['is_active' => false]);

            $recipe = Recipe::query()->create([
                'tenant_id' => $tenantId,
                'product_id' => $validated['product_id'],
                'name' => $validated['name'],
                'yield_quantity' => $validated['yield_quantity'],
                'instructions' => $validated['instructions'] ?? null,
                'version' => $latestVersion + 1,
                'is_active' => true,
            ]);

            foreach ($validated['items'] as $row) {
                Ingredient::query()->where('tenant_id', $tenantId)->findOrFail($row['ingredient_id']);
                RecipeItem::query()->create([
                    'tenant_id' => $tenantId,
                    'recipe_id' => $recipe->id,
                    'ingredient_id' => $row['ingredient_id'],
                    'quantity' => $row['quantity'],
                    'unit' => $row['unit'],
                ]);
            }

            return $recipe->load(['product:id,name', 'items.ingredient:id,name,unit']);
        });

        return ApiResponse::created($this->presentRecipe($recipe));
    }

    public function updateRecipe(Request $request, int $id): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $existing = Recipe::query()->where('tenant_id', $tenantId)->findOrFail($id);

        $validated = $request->validate([
            'name' => ['sometimes', 'string', 'max:150'],
            'yield_quantity' => ['sometimes', 'numeric', 'min:0.01'],
            'instructions' => ['nullable', 'string'],
            'items' => ['sometimes', 'array', 'min:1'],
            'items.*.ingredient_id' => ['required', 'integer'],
            'items.*.quantity' => ['required', 'numeric', 'min:0.001'],
            'items.*.unit' => ['required', 'string', 'max:24'],
        ]);

        $recipe = DB::transaction(function () use ($tenantId, $existing, $validated) {
            $existing->update(['is_active' => false]);

            $newRecipe = Recipe::query()->create([
                'tenant_id' => $tenantId,
                'product_id' => $existing->product_id,
                'name' => $validated['name'] ?? $existing->name,
                'yield_quantity' => $validated['yield_quantity'] ?? $existing->yield_quantity,
                'instructions' => $validated['instructions'] ?? $existing->instructions,
                'version' => ((int) $existing->version) + 1,
                'is_active' => true,
            ]);

            $rows = $validated['items'] ?? $existing->items->map(fn ($i) => [
                'ingredient_id' => $i->ingredient_id,
                'quantity' => $i->quantity,
                'unit' => $i->unit,
            ])->all();

            foreach ($rows as $row) {
                RecipeItem::query()->create([
                    'tenant_id' => $tenantId,
                    'recipe_id' => $newRecipe->id,
                    'ingredient_id' => $row['ingredient_id'],
                    'quantity' => $row['quantity'],
                    'unit' => $row['unit'],
                ]);
            }

            return $newRecipe->load(['product:id,name', 'items.ingredient:id,name,unit']);
        });

        return ApiResponse::success($this->presentRecipe($recipe));
    }

    public function suppliers(Request $request): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $query = Supplier::query()->where('tenant_id', $tenantId);

        if ($search = $request->string('search')->trim()->value()) {
            $query->where(fn ($q) => $q->where('name', 'like', "%{$search}%")
                ->orWhere('contact_name', 'like', "%{$search}%")
                ->orWhere('phone', 'like', "%{$search}%"));
        }

        $paginator = $query->orderBy('name')->paginate(min(100, max(1, $request->integer('per_page', 20))));
        $paginator->getCollection()->transform(fn (Supplier $s) => [
            'id' => $s->id,
            'name' => $s->name,
            'contact_person' => $s->contact_name,
            'phone' => $s->phone,
            'email' => $s->email,
            'address' => $s->address,
            'outstanding_balance' => 0,
            'is_active' => (bool) $s->is_active,
            'created_at' => $s->created_at?->toIso8601String(),
        ]);

        return ApiResponse::paginated($paginator);
    }

    public function storeSupplier(Request $request): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:150'],
            'contact_person' => ['nullable', 'string', 'max:120'],
            'phone' => ['nullable', 'string', 'max:32'],
            'email' => ['nullable', 'email', 'max:150'],
            'address' => ['nullable', 'string', 'max:255'],
            'payment_terms' => ['nullable', 'string', 'max:80'],
            'is_active' => ['boolean'],
        ]);

        $supplier = Supplier::query()->create([
            'tenant_id' => $tenantId,
            'name' => $validated['name'],
            'contact_name' => $validated['contact_person'] ?? null,
            'phone' => $validated['phone'] ?? null,
            'email' => $validated['email'] ?? null,
            'address' => $validated['address'] ?? null,
            'payment_terms' => $validated['payment_terms'] ?? null,
            'is_active' => $validated['is_active'] ?? true,
        ]);

        return ApiResponse::created([
            'id' => $supplier->id,
            'name' => $supplier->name,
            'contact_person' => $supplier->contact_name,
            'phone' => $supplier->phone,
            'email' => $supplier->email,
            'address' => $supplier->address,
            'outstanding_balance' => 0,
            'is_active' => (bool) $supplier->is_active,
            'created_at' => $supplier->created_at?->toIso8601String(),
        ]);
    }

    public function updateSupplier(Request $request, int $id): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $supplier = Supplier::query()->where('tenant_id', $tenantId)->findOrFail($id);

        $validated = $request->validate([
            'name' => ['sometimes', 'string', 'max:150'],
            'contact_person' => ['nullable', 'string', 'max:120'],
            'phone' => ['nullable', 'string', 'max:32'],
            'email' => ['nullable', 'email', 'max:150'],
            'address' => ['nullable', 'string', 'max:255'],
            'payment_terms' => ['nullable', 'string', 'max:80'],
            'is_active' => ['boolean'],
        ]);

        $data = collect($validated)->except('contact_person')->all();
        if (array_key_exists('contact_person', $validated)) {
            $data['contact_name'] = $validated['contact_person'];
        }

        $supplier->update($data);

        return ApiResponse::success([
            'id' => $supplier->id,
            'name' => $supplier->name,
            'contact_person' => $supplier->contact_name,
            'phone' => $supplier->phone,
            'email' => $supplier->email,
            'address' => $supplier->address,
            'outstanding_balance' => 0,
            'is_active' => (bool) $supplier->is_active,
            'created_at' => $supplier->created_at?->toIso8601String(),
        ]);
    }

    public function purchaseOrders(Request $request): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $branchId = (int) app('currentBranchId');

        $query = PurchaseOrder::query()
            ->with(['branch:id,name', 'supplier:id,name', 'items.ingredient:id,name,unit'])
            ->where('tenant_id', $tenantId)
            ->when($branchId, fn ($q) => $q->where('branch_id', $branchId));

        if ($status = $request->string('status')->trim()->value()) {
            $query->where('status', $status);
        }

        if ($search = $request->string('search')->trim()->value()) {
            $query->where(fn ($q) => $q->where('number', 'like', "%{$search}%")
                ->orWhereHas('supplier', fn ($sq) => $sq->where('name', 'like', "%{$search}%")));
        }

        $paginator = $query->latest('created_at')->paginate(min(100, max(1, $request->integer('per_page', 15))));
        $paginator->getCollection()->transform(fn (PurchaseOrder $po) => $this->presentPo($po));

        return ApiResponse::paginated($paginator);
    }

    public function storePurchaseOrder(Request $request): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $branchId = (int) app('currentBranchId');

        $validated = $request->validate([
            'supplier_id' => ['required', 'integer'],
            'expected_at' => ['nullable', 'date'],
            'notes' => ['nullable', 'string'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.ingredient_id' => ['required', 'integer'],
            'items.*.quantity' => ['required', 'numeric', 'min:0.001'],
            'items.*.unit_cost' => ['required', 'numeric', 'min:0'],
        ]);

        Supplier::query()->where('tenant_id', $tenantId)->findOrFail($validated['supplier_id']);

        $po = DB::transaction(function () use ($tenantId, $branchId, $validated, $request) {
            $subtotal = collect($validated['items'])->sum(fn ($i) => (float) $i['quantity'] * (float) $i['unit_cost']);
            $po = PurchaseOrder::query()->create([
                'tenant_id' => $tenantId,
                'branch_id' => $branchId,
                'supplier_id' => $validated['supplier_id'],
                'number' => 'PO-'.now()->format('Ymd').'-'.strtoupper(Str::random(4)),
                'status' => 'ordered',
                'ordered_at' => now(),
                'expected_at' => $validated['expected_at'] ?? null,
                'subtotal' => round($subtotal, 2),
                'tax_amount' => 0,
                'total' => round($subtotal, 2),
                'notes' => $validated['notes'] ?? null,
                'created_by' => $request->user()->id,
            ]);

            foreach ($validated['items'] as $row) {
                Ingredient::query()->where('tenant_id', $tenantId)->findOrFail($row['ingredient_id']);
                PurchaseOrderItem::query()->create([
                    'tenant_id' => $tenantId,
                    'purchase_order_id' => $po->id,
                    'ingredient_id' => $row['ingredient_id'],
                    'quantity' => $row['quantity'],
                    'unit_cost' => $row['unit_cost'],
                    'received_quantity' => 0,
                ]);
            }

            return $po->load(['branch:id,name', 'supplier:id,name', 'items.ingredient:id,name,unit']);
        });

        return ApiResponse::created($this->presentPo($po));
    }

    public function receivePurchaseOrder(Request $request, int $id): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $po = PurchaseOrder::query()->where('tenant_id', $tenantId)->findOrFail($id);

        if ($po->status === 'received') {
            return ApiResponse::error('This purchase order has already been received.', 422);
        }

        $received = $this->inventory->receivePurchaseOrder($po, $request->user());

        return ApiResponse::success($this->presentPo($received->load(['branch:id,name', 'supplier:id,name', 'items.ingredient:id,name,unit'])), 'Stock received.');
    }

    public function movements(Request $request): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $branchId = (int) app('currentBranchId');

        $query = StockMovement::query()
            ->with(['ingredient:id,name,unit', 'branch:id,name'])
            ->where('tenant_id', $tenantId)
            ->when($branchId, fn ($q) => $q->where('branch_id', $branchId));

        if ($type = $request->string('type')->trim()->value()) {
            $query->where('type', $type);
        }

        if ($search = $request->string('search')->trim()->value()) {
            $query->where(fn ($q) => $q->where('notes', 'like', "%{$search}%")
                ->orWhereHas('ingredient', fn ($iq) => $iq->where('name', 'like', "%{$search}%")));
        }

        $paginator = $query->latest('created_at')->paginate(min(100, max(1, $request->integer('per_page', 20))));
        $paginator->getCollection()->transform(fn (StockMovement $m) => [
            'id' => $m->id,
            'ingredient' => $m->ingredient ? ['id' => $m->ingredient->id, 'name' => $m->ingredient->name, 'unit' => $m->ingredient->unit] : null,
            'branch' => $m->branch ? ['id' => $m->branch->id, 'name' => $m->branch->name] : null,
            'type' => $m->type,
            'quantity' => (float) $m->quantity,
            'unit_cost' => $m->unit_cost !== null ? (float) $m->unit_cost : null,
            'notes' => $m->notes,
            'created_at' => $m->created_at?->toIso8601String(),
        ]);

        return ApiResponse::paginated($paginator);
    }

    public function wastage(Request $request): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $branchId = (int) app('currentBranchId');

        $query = WastageRecord::query()
            ->with(['ingredient:id,name,unit', 'branch:id,name'])
            ->where('tenant_id', $tenantId)
            ->when($branchId, fn ($q) => $q->where('branch_id', $branchId));

        if ($search = $request->string('search')->trim()->value()) {
            $query->where(fn ($q) => $q->where('reason', 'like', "%{$search}%")
                ->orWhereHas('ingredient', fn ($iq) => $iq->where('name', 'like', "%{$search}%")));
        }

        $paginator = $query->latest('created_at')->paginate(min(100, max(1, $request->integer('per_page', 20))));
        $paginator->getCollection()->transform(fn (WastageRecord $w) => [
            'id' => $w->id,
            'ingredient' => $w->ingredient ? ['id' => $w->ingredient->id, 'name' => $w->ingredient->name, 'unit' => $w->ingredient->unit] : null,
            'branch' => $w->branch ? ['id' => $w->branch->id, 'name' => $w->branch->name] : null,
            'quantity' => (float) $w->quantity,
            'reason' => $w->reason,
            'cost' => (float) $w->cost,
            'created_at' => $w->created_at?->toIso8601String(),
        ]);

        return ApiResponse::paginated($paginator);
    }

    public function recordWastage(Request $request): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $branchId = (int) app('currentBranchId');

        $validated = $request->validate([
            'ingredient_id' => ['required', 'integer'],
            'quantity' => ['required', 'numeric', 'min:0.001'],
            'reason' => ['required', 'string', 'max:255'],
        ]);

        $ingredient = Ingredient::query()->where('tenant_id', $tenantId)->findOrFail($validated['ingredient_id']);
        $record = $this->inventory->recordWastage(
            $tenantId,
            $branchId,
            $ingredient->id,
            (float) $validated['quantity'],
            $validated['reason'],
            $request->user(),
        );

        $stock = $this->inventory->stock($tenantId, $branchId, $ingredient->id);
        if ((float) $stock->quantity <= (float) $ingredient->reorder_level) {
            $this->notifications->tenantAdmins(
                $tenantId,
                'Low stock alert',
                "{$ingredient->name} is at {$stock->quantity} {$ingredient->unit} (below reorder level).",
                'inventory',
                ['ingredient_id' => $ingredient->id],
            );
        }

        $record->load(['ingredient:id,name,unit', 'branch:id,name']);

        return ApiResponse::created([
            'id' => $record->id,
            'ingredient' => $record->ingredient ? ['id' => $record->ingredient->id, 'name' => $record->ingredient->name, 'unit' => $record->ingredient->unit] : null,
            'branch' => $record->branch ? ['id' => $record->branch->id, 'name' => $record->branch->name] : null,
            'quantity' => (float) $record->quantity,
            'reason' => $record->reason,
            'cost' => (float) $record->cost,
            'created_at' => $record->created_at?->toIso8601String(),
        ]);
    }

    private function presentRecipe(Recipe $recipe): array
    {
        return [
            'id' => $recipe->id,
            'product_id' => $recipe->product_id,
            'product' => $recipe->product ? ['id' => $recipe->product->id, 'name' => $recipe->product->name] : null,
            'name' => $recipe->name,
            'yield_quantity' => (float) $recipe->yield_quantity,
            'instructions' => $recipe->instructions,
            'version' => (int) $recipe->version,
            'is_active' => (bool) $recipe->is_active,
            'items' => $recipe->items->map(fn (RecipeItem $i) => [
                'id' => $i->id,
                'ingredient_id' => $i->ingredient_id,
                'ingredient_name' => $i->ingredient?->name,
                'quantity' => (float) $i->quantity,
                'unit' => $i->unit,
            ])->values(),
        ];
    }

    private function presentPo(PurchaseOrder $po): array
    {
        return [
            'id' => $po->id,
            'number' => $po->number,
            'branch' => $po->branch ? ['id' => $po->branch->id, 'name' => $po->branch->name] : null,
            'supplier' => $po->supplier ? ['id' => $po->supplier->id, 'name' => $po->supplier->name] : null,
            'status' => $po->status,
            'ordered_at' => $po->ordered_at?->toIso8601String(),
            'expected_at' => $po->expected_at?->toIso8601String(),
            'received_at' => $po->received_at?->toIso8601String(),
            'subtotal' => (float) $po->subtotal,
            'tax_amount' => (float) $po->tax_amount,
            'total' => (float) $po->total,
            'notes' => $po->notes,
            'items' => $po->items->map(fn (PurchaseOrderItem $i) => [
                'id' => $i->id,
                'ingredient_id' => $i->ingredient_id,
                'ingredient' => $i->ingredient ? ['id' => $i->ingredient->id, 'name' => $i->ingredient->name, 'unit' => $i->ingredient->unit] : null,
                'quantity' => (float) $i->quantity,
                'unit_cost' => (float) $i->unit_cost,
                'received_quantity' => (float) $i->received_quantity,
            ])->values(),
        ];
    }
}
