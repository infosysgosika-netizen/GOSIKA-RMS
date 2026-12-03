<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Restaurant;

use App\Http\Controllers\Controller;
use App\Models\Branch;
use App\Models\Tenant;
use App\Services\PlanEntitlementService;
use App\Support\ApiResponse;
use App\Support\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class BranchController extends Controller
{
    public function __construct(private readonly PlanEntitlementService $entitlements)
    {
    }

    public function index(Request $request): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $query = Branch::query()->with('manager:id,name')->where('tenant_id', $tenantId);

        if ($search = $request->string('search')->trim()->value()) {
            $query->where(fn ($q) => $q->where('name', 'like', "%{$search}%")
                ->orWhere('code', 'like', "%{$search}%")
                ->orWhere('city', 'like', "%{$search}%"));
        }

        if ($request->has('is_active')) {
            $query->where('is_active', $request->boolean('is_active'));
        }

        $paginator = $query->orderBy('name')->paginate(min(100, max(1, $request->integer('per_page', 15))));
        $paginator->getCollection()->transform(fn (Branch $b) => $this->present($b));

        return ApiResponse::paginated($paginator);
    }

    public function store(Request $request): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $tenant = Tenant::query()->findOrFail($tenantId);
        $this->entitlements->ensureCanAddBranch($tenant);

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'code' => ['required', 'string', 'max:24', Rule::unique('branches')->where('tenant_id', $tenantId)],
            'phone' => ['nullable', 'string', 'max:32'],
            'email' => ['nullable', 'email', 'max:150'],
            'address' => ['nullable', 'string', 'max:255'],
            'city' => ['nullable', 'string', 'max:80'],
            'opening_hours' => ['nullable'],
            'is_active' => ['boolean'],
        ]);

        $slug = Str::slug($validated['name']);
        $base = $slug;
        $i = 1;
        while (Branch::withoutGlobalScope('tenant')->withTrashed()->where('tenant_id', $tenantId)->where('slug', $slug)->exists()) {
            $slug = "{$base}-{$i}";
            $i++;
        }

        $branch = Branch::query()->create([
            'tenant_id' => $tenantId,
            'name' => $validated['name'],
            'code' => strtoupper($validated['code']),
            'slug' => $slug,
            'phone' => $validated['phone'] ?? null,
            'email' => $validated['email'] ?? null,
            'address' => $validated['address'] ?? null,
            'city' => $validated['city'] ?? null,
            'opening_hours' => is_string($validated['opening_hours'] ?? null)
                ? ['summary' => $validated['opening_hours']]
                : ($validated['opening_hours'] ?? null),
            'is_active' => $validated['is_active'] ?? true,
        ]);

        $request->user()->branches()->syncWithoutDetaching([$branch->id => ['tenant_id' => $tenantId]]);
        AuditLogger::log('branch.created', "Created branch {$branch->name}", $branch, [], $request);

        return ApiResponse::created($this->present($branch->load('manager:id,name')));
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $branch = Branch::query()->where('tenant_id', $tenantId)->findOrFail($id);

        $validated = $request->validate([
            'name' => ['sometimes', 'string', 'max:120'],
            'code' => ['sometimes', 'string', 'max:24', Rule::unique('branches')->where('tenant_id', $tenantId)->ignore($branch->id)],
            'phone' => ['nullable', 'string', 'max:32'],
            'email' => ['nullable', 'email', 'max:150'],
            'address' => ['nullable', 'string', 'max:255'],
            'city' => ['nullable', 'string', 'max:80'],
            'opening_hours' => ['nullable'],
            'is_active' => ['boolean'],
        ]);

        if (array_key_exists('opening_hours', $validated) && is_string($validated['opening_hours'])) {
            $validated['opening_hours'] = ['summary' => $validated['opening_hours']];
        }
        if (isset($validated['code'])) {
            $validated['code'] = strtoupper($validated['code']);
        }

        $branch->update($validated);
        AuditLogger::log('branch.updated', "Updated branch {$branch->name}", $branch, [], $request);

        return ApiResponse::success($this->present($branch->refresh()->load('manager:id,name')));
    }

    public function destroy(Request $request, int $id): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $branch = Branch::query()->where('tenant_id', $tenantId)->findOrFail($id);

        if (Branch::query()->where('tenant_id', $tenantId)->where('is_active', true)->count() <= 1 && $branch->is_active) {
            return ApiResponse::error('At least one active branch is required.', 422);
        }

        $branch->update(['is_active' => false]);
        AuditLogger::log('branch.deactivated', "Deactivated branch {$branch->name}", $branch, [], $request);

        return ApiResponse::success(['message' => 'Branch deactivated.']);
    }

    private function present(Branch $branch): array
    {
        $hours = $branch->opening_hours;
        $hoursString = is_array($hours)
            ? ($hours['summary'] ?? collect($hours)->map(fn ($v, $k) => ucfirst((string) $k).": {$v}")->implode(', '))
            : ($hours ? (string) $hours : null);

        return [
            'id' => $branch->id,
            'tenant_id' => $branch->tenant_id,
            'name' => $branch->name,
            'code' => $branch->code,
            'slug' => $branch->slug,
            'phone' => $branch->phone,
            'email' => $branch->email,
            'address' => $branch->address,
            'city' => $branch->city,
            'opening_hours' => $hoursString,
            'manager_name' => $branch->manager?->name,
            'is_active' => (bool) $branch->is_active,
            'settings' => $branch->settings ?? [],
            'created_at' => $branch->created_at?->toIso8601String(),
        ];
    }
}
