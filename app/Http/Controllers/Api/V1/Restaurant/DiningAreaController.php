<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Restaurant;

use App\Http\Controllers\Controller;
use App\Models\DiningArea;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class DiningAreaController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $branchId = (int) app('currentBranchId');

        $paginator = DiningArea::query()
            ->where('tenant_id', $tenantId)
            ->where('branch_id', $branchId)
            ->withCount('tables')
            ->orderBy('sort_order')
            ->orderBy('name')
            ->paginate(min(100, max(1, $request->integer('per_page', 100))));

        $paginator->getCollection()->transform(fn (DiningArea $area) => [
            'id' => $area->id,
            'name' => $area->name,
            'description' => $area->description,
            'sort_order' => (int) $area->sort_order,
            'tables_count' => (int) ($area->tables_count ?? 0),
        ]);

        return ApiResponse::paginated($paginator);
    }

    public function store(Request $request): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $branchId = (int) app('currentBranchId');

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:80'],
            'description' => ['nullable', 'string', 'max:255'],
            'sort_order' => ['nullable', 'integer', 'min:0'],
        ]);

        $area = DiningArea::query()->create([
            'tenant_id' => $tenantId,
            'branch_id' => $branchId,
            'name' => $validated['name'],
            'description' => $validated['description'] ?? null,
            'sort_order' => $validated['sort_order'] ?? 0,
            'is_active' => true,
        ]);

        return ApiResponse::created([
            'id' => $area->id,
            'name' => $area->name,
            'description' => $area->description,
            'sort_order' => (int) $area->sort_order,
            'tables_count' => 0,
        ]);
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $branchId = (int) app('currentBranchId');
        $area = DiningArea::query()->where('tenant_id', $tenantId)->where('branch_id', $branchId)->findOrFail($id);

        $validated = $request->validate([
            'name' => ['sometimes', 'string', 'max:80'],
            'description' => ['nullable', 'string', 'max:255'],
            'sort_order' => ['nullable', 'integer', 'min:0'],
        ]);

        $area->update($validated);

        return ApiResponse::success([
            'id' => $area->id,
            'name' => $area->name,
            'description' => $area->description,
            'sort_order' => (int) $area->sort_order,
            'tables_count' => $area->tables()->count(),
        ]);
    }

    public function destroy(int $id): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $branchId = (int) app('currentBranchId');
        $area = DiningArea::query()->where('tenant_id', $tenantId)->where('branch_id', $branchId)->findOrFail($id);
        $area->delete();

        return ApiResponse::success(['message' => 'Dining area deleted.']);
    }
}
