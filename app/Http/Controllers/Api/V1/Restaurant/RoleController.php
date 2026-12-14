<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Restaurant;

use App\Http\Controllers\Controller;
use App\Models\Permission;
use App\Models\Role;
use App\Models\Tenant;
use App\Services\PlanEntitlementService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class RoleController extends Controller
{
    public function __construct(private readonly PlanEntitlementService $entitlements)
    {
    }

    public function index(): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $allowedPermissions = $this->entitlements->availablePermissionKeys(
            Tenant::query()->findOrFail($tenantId),
        );

        $roles = Role::query()
            ->where('tenant_id', $tenantId)
            ->with('permissions:id,key')
            ->withCount('users')
            ->orderBy('id')
            ->get()
            ->map(fn (Role $r) => $this->present($r, $allowedPermissions));

        return ApiResponse::success($roles);
    }

    public function permissions(): JsonResponse
    {
        $allowedPermissions = array_flip($this->entitlements->availablePermissionKeys(
            Tenant::query()->findOrFail((int) app('currentTenantId')),
        ));
        $groups = Permission::query()
            ->orderBy('group')
            ->orderBy('id')
            ->get()
            ->filter(fn (Permission $permission) => isset($allowedPermissions[$permission->key]))
            ->groupBy('group')
            ->map(fn ($items, $group) => [
                'group' => $group,
                'permissions' => $items->map(fn (Permission $p) => [
                    'key' => $p->key,
                    'label' => $p->label,
                ])->values(),
            ])
            ->values();

        return ApiResponse::success($groups);
    }

    public function store(Request $request): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $allowedPermissions = $this->entitlements->availablePermissionKeys(
            Tenant::query()->findOrFail($tenantId),
        );
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:80'],
            'slug' => ['nullable', 'string', 'max:80', Rule::unique('roles')->where('tenant_id', $tenantId)],
            'description' => ['nullable', 'string', 'max:255'],
            'permissions' => ['array'],
            'permissions.*' => ['string', Rule::in($allowedPermissions)],
        ]);

        $role = Role::query()->create([
            'tenant_id' => $tenantId,
            'name' => $validated['name'],
            'slug' => $validated['slug'] ?? Str::slug($validated['name']),
            'description' => $validated['description'] ?? null,
            'is_system' => false,
        ]);

        if (! empty($validated['permissions'])) {
            $ids = Permission::query()->whereIn('key', $validated['permissions'])->pluck('id');
            $role->permissions()->sync($ids);
        }

        return ApiResponse::created($this->present(
            $role->load('permissions:id,key')->loadCount('users'),
            $allowedPermissions,
        ));
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $allowedPermissions = $this->entitlements->availablePermissionKeys(
            Tenant::query()->findOrFail($tenantId),
        );
        $role = Role::query()->where('tenant_id', $tenantId)->findOrFail($id);

        $validated = $request->validate([
            'name' => ['sometimes', 'string', 'max:80'],
            'description' => ['nullable', 'string', 'max:255'],
            'permissions' => ['sometimes', 'array'],
            'permissions.*' => ['string', Rule::in($allowedPermissions)],
        ]);

        if (! $role->is_system) {
            $role->update(collect($validated)->only(['name', 'description'])->all());
        }

        if (array_key_exists('permissions', $validated) && $role->slug !== 'owner') {
            $ids = Permission::query()->whereIn('key', $validated['permissions'] ?? [])->pluck('id');
            $role->permissions()->sync($ids);
        }

        return ApiResponse::success($this->present(
            $role->refresh()->load('permissions:id,key')->loadCount('users'),
            $allowedPermissions,
        ));
    }

    public function destroy(int $id): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $role = Role::query()->where('tenant_id', $tenantId)->findOrFail($id);

        if ($role->is_system) {
            return ApiResponse::error('System roles cannot be deleted.', 422);
        }

        $role->delete();

        return ApiResponse::success(['message' => 'Role deleted.']);
    }

    private function present(Role $role, ?array $allowedPermissions = null): array
    {
        return [
            'id' => $role->id,
            'name' => $role->name,
            'slug' => $role->slug,
            'description' => $role->description,
            'is_system' => (bool) $role->is_system,
            'users_count' => (int) ($role->users_count ?? 0),
            'permissions' => $role->permissions
                ->pluck('key')
                ->when($allowedPermissions !== null, fn ($keys) => $keys->filter(
                    fn (string $key) => in_array($key, $allowedPermissions, true),
                ))
                ->values(),
        ];
    }
}
