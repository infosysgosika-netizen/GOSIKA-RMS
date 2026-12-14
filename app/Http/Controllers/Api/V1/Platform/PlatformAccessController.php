<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Platform;

use App\Http\Controllers\Controller;
use App\Models\Permission;
use App\Models\PlatformRole;
use App\Models\User;
use App\Support\ApiResponse;
use App\Support\AuditLogger;
use App\Support\PlatformPermissionCatalog;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Support\Facades\Password;
use Illuminate\Validation\Rule;

class PlatformAccessController extends Controller
{
    public function roles(): JsonResponse
    {
        $roles = PlatformRole::query()
            ->with('permissions:id,key,label,group')
            ->withCount('users')
            ->orderBy('name')
            ->get()
            ->map(fn (PlatformRole $role) => $this->presentRole($role));

        return ApiResponse::success($roles);
    }

    public function permissions(): JsonResponse
    {
        $permissions = Permission::query()
            ->whereIn('key', PlatformPermissionCatalog::keys())
            ->orderBy('group')
            ->orderBy('label')
            ->get(['key', 'label', 'group'])
            ->groupBy('group')
            ->map(fn ($items, $group) => [
                'module' => $group,
                'permissions' => $items->map(fn (Permission $permission) => [
                    'key' => $permission->key,
                    'label' => $permission->label,
                ])->values(),
            ])
            ->values();

        return ApiResponse::success($permissions);
    }

    public function storeRole(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:80'],
            'slug' => ['nullable', 'string', 'max:80', Rule::unique('platform_roles', 'slug')],
            'description' => ['nullable', 'string', 'max:255'],
            'permissions' => ['required', 'array', 'min:1'],
            'permissions.*' => ['string', Rule::in(PlatformPermissionCatalog::keys())],
        ]);

        $role = PlatformRole::query()->create([
            'name' => $validated['name'],
            'slug' => $validated['slug'] ?? Str::slug($validated['name']),
            'description' => $validated['description'] ?? null,
        ]);
        $role->permissions()->sync(
            Permission::query()->whereIn('key', $validated['permissions'])->pluck('id'),
        );

        AuditLogger::log('platform.role_created', "Created platform role {$role->name}", $role, [], $request);

        return ApiResponse::created($this->presentRole(
            $role->load('permissions:id,key,label,group')->loadCount('users'),
        ));
    }

    public function updateRole(Request $request, int $id): JsonResponse
    {
        $role = PlatformRole::query()->findOrFail($id);
        $validated = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:80'],
            'description' => ['sometimes', 'nullable', 'string', 'max:255'],
            'permissions' => ['sometimes', 'required', 'array', 'min:1'],
            'permissions.*' => ['string', Rule::in(PlatformPermissionCatalog::keys())],
        ]);

        $role->fill(collect($validated)->only(['name', 'description'])->all())->save();
        if (array_key_exists('permissions', $validated)) {
            $role->permissions()->sync(
                Permission::query()->whereIn('key', $validated['permissions'])->pluck('id'),
            );
        }

        AuditLogger::log('platform.role_updated', "Updated platform role {$role->name}", $role, [], $request);

        return ApiResponse::success($this->presentRole(
            $role->refresh()->load('permissions:id,key,label,group')->loadCount('users'),
        ));
    }

    public function destroyRole(Request $request, int $id): JsonResponse
    {
        $role = PlatformRole::query()->withCount('users')->findOrFail($id);
        if ($role->users_count > 0) {
            return ApiResponse::error('Reassign users before deleting this role.', 422);
        }

        $role->delete();
        AuditLogger::log('platform.role_deleted', "Deleted platform role {$role->name}", $role, [], $request);

        return ApiResponse::success(['message' => 'Platform role deleted.']);
    }

    public function users(): JsonResponse
    {
        $users = User::query()
            ->where('is_platform_admin', true)
            ->with('platformRoles:id,name,slug')
            ->orderBy('name')
            ->get()
            ->map(fn (User $user) => $this->presentPlatformUser($user));

        return ApiResponse::success($users);
    }

    public function updateUserRoles(Request $request, int $id): JsonResponse
    {
        $actor = $request->user();
        if ($actor->id === $id) {
            return ApiResponse::error('Ask another Super Admin to change your own role assignment.', 422);
        }

        $user = User::query()
            ->where('is_platform_admin', true)
            ->findOrFail($id);
        $validated = $request->validate([
            'roles' => ['required', 'array', 'min:1'],
            'roles.*' => ['integer', Rule::exists('platform_roles', 'id')],
        ]);

        $user->platformRoles()->sync($validated['roles']);
        $user->forceFill(['platform_roles_configured' => true])->save();
        $user->tokens()->delete();
        AuditLogger::log('platform.user_roles_updated', "Updated platform roles for {$user->email}", $user, [
            'role_ids' => $validated['roles'],
        ], $request);

        return ApiResponse::success($this->presentPlatformUser(
            $user->refresh()->load('platformRoles:id,name,slug'),
        ));
    }

    public function sendPasswordResetLink(Request $request, int $id): JsonResponse
    {
        $user = User::query()->where('is_platform_admin', true)->findOrFail($id);
        $status = Password::sendResetLink(['email' => $user->email]);
        if ($status !== Password::RESET_LINK_SENT) {
            return ApiResponse::error(__($status), 422);
        }

        AuditLogger::log('platform.user_password_reset_requested', "Sent password reset link to {$user->email}", $user, [], $request);

        return ApiResponse::success(['email' => $user->email], 'Password reset link sent.');
    }

    private function presentRole(PlatformRole $role): array
    {
        return [
            'id' => $role->id,
            'name' => $role->name,
            'slug' => $role->slug,
            'description' => $role->description,
            'permissions' => $role->permissions->pluck('key')->values(),
            'users_count' => (int) ($role->users_count ?? 0),
        ];
    }

    private function presentPlatformUser(User $user): array
    {
        return [
            'id' => $user->id,
            'name' => $user->name,
            'email' => $user->email,
            'roles' => $user->platformRoles->map(fn (PlatformRole $role) => [
                'id' => $role->id,
                'name' => $role->name,
                'slug' => $role->slug,
            ])->values(),
            'roles_configured' => (bool) $user->platform_roles_configured,
        ];
    }
}
