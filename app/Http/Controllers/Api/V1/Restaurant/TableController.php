<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Restaurant;

use App\Events\TableStatusUpdated;
use App\Http\Controllers\Controller;
use App\Models\RestaurantTable;
use App\Support\ApiResponse;
use App\Support\Presenters;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class TableController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $branchId = (int) app('currentBranchId');

        $query = RestaurantTable::query()
            ->with(['diningArea:id,name', 'activeOrder', 'branch.tenant'])
            ->where('tenant_id', $tenantId)
            ->where('branch_id', $branchId);

        if ($areaId = $request->integer('dining_area_id')) {
            $query->where('dining_area_id', $areaId);
        }

        if ($status = $request->string('status')->trim()->value()) {
            $query->where('status', $status);
        }

        if ($search = $request->string('search')->trim()->value()) {
            $query->where(fn ($q) => $q->where('number', 'like', "%{$search}%")->orWhere('name', 'like', "%{$search}%"));
        }

        $castType = \Illuminate\Support\Facades\DB::getDriverName() === 'sqlite' ? 'INTEGER' : 'UNSIGNED';

        $paginator = $query->orderByRaw("CAST(number AS {$castType}) ASC, number ASC")
            ->paginate(min(100, max(1, $request->integer('per_page', 100))));

        $paginator->getCollection()->transform(fn (RestaurantTable $t) => Presenters::table($t));

        return ApiResponse::paginated($paginator);
    }

    public function store(Request $request): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $branchId = (int) app('currentBranchId');

        $validated = $request->validate([
            'dining_area_id' => ['required', 'integer'],
            'number' => ['required', 'string', 'max:24', Rule::unique('restaurant_tables')->where('branch_id', $branchId)],
            'name' => ['nullable', 'string', 'max:80'],
            'capacity' => ['required', 'integer', 'min:1', 'max:40'],
            'status' => ['sometimes', 'in:available,occupied,reserved,cleaning'],
        ]);

        $table = RestaurantTable::query()->create([
            'tenant_id' => $tenantId,
            'branch_id' => $branchId,
            'dining_area_id' => $validated['dining_area_id'],
            'number' => $validated['number'],
            'name' => $validated['name'] ?? null,
            'capacity' => $validated['capacity'],
            'status' => $validated['status'] ?? 'available',
        ]);

        return ApiResponse::created(Presenters::table($table));
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $branchId = (int) app('currentBranchId');
        $table = RestaurantTable::query()->where('tenant_id', $tenantId)->where('branch_id', $branchId)->findOrFail($id);

        $validated = $request->validate([
            'dining_area_id' => ['sometimes', 'integer'],
            'number' => ['sometimes', 'string', 'max:24', Rule::unique('restaurant_tables')->where('branch_id', $branchId)->ignore($table->id)],
            'name' => ['nullable', 'string', 'max:80'],
            'capacity' => ['sometimes', 'integer', 'min:1', 'max:40'],
            'status' => ['sometimes', 'in:available,occupied,reserved,cleaning'],
        ]);

        $table->update($validated);

        return ApiResponse::success(Presenters::table($table->refresh()));
    }

    public function setStatus(Request $request, int $id): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $branchId = (int) app('currentBranchId');
        $table = RestaurantTable::query()->where('tenant_id', $tenantId)->where('branch_id', $branchId)->findOrFail($id);

        $validated = $request->validate([
            'status' => ['required', 'in:available,occupied,reserved,cleaning'],
        ]);

        $table->update(['status' => $validated['status']]);
        try {
            broadcast(new TableStatusUpdated($table))->toOthers();
        } catch (\Throwable) {
        }

        return ApiResponse::success(Presenters::table($table->refresh()));
    }

    public function destroy(int $id): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $branchId = (int) app('currentBranchId');
        $table = RestaurantTable::query()->where('tenant_id', $tenantId)->where('branch_id', $branchId)->findOrFail($id);
        $table->delete();

        return ApiResponse::success(['message' => 'Table deleted.']);
    }
}
