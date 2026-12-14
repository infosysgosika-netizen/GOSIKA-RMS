<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Restaurant;

use App\Http\Controllers\Controller;
use App\Models\Branch;
use App\Models\Role;
use App\Models\Tenant;
use App\Models\User;
use App\Services\PlanEntitlementService;
use App\Support\ApiResponse;
use App\Support\AuditLogger;
use App\Support\Presenters;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class StaffController extends Controller
{
    public function __construct(private readonly PlanEntitlementService $entitlements)
    {
    }

    public function index(Request $request): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $query = User::query()
            ->with(['roles:id,name,slug', 'branches:id,name,code,is_active'])
            ->where('tenant_id', $tenantId);

        if ($search = $request->string('search')->trim()->value()) {
            $query->where(fn ($q) => $q->where('name', 'like', "%{$search}%")->orWhere('email', 'like', "%{$search}%"));
        }

        if ($role = $request->string('role')->trim()->value()) {
            $query->whereHas('roles', fn ($q) => $q->where('slug', $role));
        }

        if ($request->has('is_active')) {
            $query->where('is_active', $request->boolean('is_active'));
        }

        $paginator = $query->orderBy('name')->paginate(min(100, max(1, $request->integer('per_page', 15))));
        $paginator->getCollection()->transform(fn (User $u) => $this->present($u));

        return ApiResponse::paginated($paginator);
    }

    public function store(Request $request): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $tenant = Tenant::query()->findOrFail($tenantId);
        $this->entitlements->ensureCanAddStaff($tenant);

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'email' => ['required', 'email', 'unique:users,email'],
            'phone' => ['nullable', 'string', 'max:32'],
            'avatar_url' => ['nullable', 'string', 'max:500'],
            'roles' => ['required', 'array', 'min:1'],
            'roles.*' => ['string'],
            'branches' => ['required', 'array', 'min:1'],
            'branches.*' => ['integer'],
        ]);

        $tempPassword = 'Gosika'.Str::random(6).'!';

        $staff = DB::transaction(function () use ($tenantId, $validated, $tempPassword) {
            $user = User::query()->create([
                'tenant_id' => $tenantId,
                'name' => $validated['name'],
                'email' => $validated['email'],
                'phone' => $validated['phone'] ?? null,
                'avatar_path' => Presenters::normalizeMediaPath($validated['avatar_url'] ?? null),
                'password' => Hash::make($tempPassword),
                'is_active' => true,
            ]);

            $this->syncRolesAndBranches($user, $tenantId, $validated['roles'], $validated['branches']);

            return $user->load(['roles:id,name,slug', 'branches:id,name,code,is_active']);
        });

        AuditLogger::log('staff.invited', "Invited staff member {$staff->email}", $staff, [], $request);

        return ApiResponse::created([
            'staff' => $this->present($staff),
            'temporary_password' => $tempPassword,
        ], 'Staff account created.');
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $staff = User::query()->where('tenant_id', $tenantId)->findOrFail($id);

        $validated = $request->validate([
            'name' => ['sometimes', 'string', 'max:120'],
            'email' => ['sometimes', 'email', Rule::unique('users', 'email')->ignore($staff->id)],
            'phone' => ['nullable', 'string', 'max:32'],
            'avatar_url' => ['nullable', 'string', 'max:500'],
            'roles' => ['sometimes', 'array', 'min:1'],
            'roles.*' => ['string'],
            'branches' => ['sometimes', 'array', 'min:1'],
            'branches.*' => ['integer'],
            'is_active' => ['boolean'],
        ]);

        DB::transaction(function () use ($staff, $tenantId, $validated) {
            $fields = collect($validated)->only(['name', 'email', 'phone', 'is_active'])->all();
            if (array_key_exists('avatar_url', $validated)) {
                $fields['avatar_path'] = Presenters::normalizeMediaPath($validated['avatar_url']);
            }
            $staff->update($fields);
            $this->syncRolesAndBranches(
                $staff,
                $tenantId,
                $validated['roles'] ?? null,
                $validated['branches'] ?? null,
            );
        });

        AuditLogger::log('staff.updated', "Updated staff member {$staff->email}", $staff, [], $request);

        return ApiResponse::success($this->present($staff->refresh()->load(['roles:id,name,slug', 'branches:id,name,code,is_active'])));
    }

    public function destroy(Request $request, int $id): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $staff = User::query()->where('tenant_id', $tenantId)->findOrFail($id);

        if ($staff->id === $request->user()->id) {
            return ApiResponse::error('You cannot deactivate your own account.', 422);
        }

        $staff->update(['is_active' => false]);
        AuditLogger::log('staff.deactivated', "Deactivated staff {$staff->email}", $staff, [], $request);

        return ApiResponse::success(['message' => 'Staff account deactivated.']);
    }

    public function sendPasswordResetLink(Request $request, int $id): JsonResponse
    {
        $staff = User::query()->where('tenant_id', (int) app('currentTenantId'))->findOrFail($id);
        if ($staff->id === $request->user()->id) {
            return ApiResponse::error('Use your account security page to change your own password.', 422);
        }

        $status = Password::sendResetLink(['email' => $staff->email]);
        if ($status !== Password::RESET_LINK_SENT) {
            return ApiResponse::error(__($status), 422);
        }

        AuditLogger::log('staff.password_reset_requested', "Sent password reset link to {$staff->email}", $staff, [], $request);

        return ApiResponse::success(['email' => $staff->email], 'Password reset link sent.');
    }

    private function syncRolesAndBranches(User $user, int $tenantId, ?array $roleSlugs, ?array $branchIds): void
    {
        if ($roleSlugs !== null) {
            $roles = Role::query()->where('tenant_id', $tenantId)->whereIn('slug', $roleSlugs)->pluck('id');
            $sync = $roles->mapWithKeys(fn ($id) => [$id => ['tenant_id' => $tenantId]])->all();
            $user->roles()->sync($sync);
        }

        if ($branchIds !== null) {
            $branches = Branch::query()->where('tenant_id', $tenantId)->whereIn('id', $branchIds)->pluck('id');
            $sync = $branches->mapWithKeys(fn ($id) => [$id => ['tenant_id' => $tenantId]])->all();
            $user->branches()->sync($sync);
        }
    }

    private function present(User $user): array
    {
        return [
            'id' => $user->id,
            'name' => $user->name,
            'email' => $user->email,
            'phone' => $user->phone,
            'avatar_url' => Presenters::mediaUrl($user->avatar_path),
            'is_active' => (bool) $user->is_active,
            'roles' => $user->roles->pluck('slug')->values(),
            'branches' => $user->branches->map(fn (Branch $b) => [
                'id' => $b->id,
                'name' => $b->name,
                'code' => $b->code,
                'is_active' => (bool) $b->is_active,
            ])->values(),
            'last_login_at' => $user->last_login_at?->toIso8601String(),
            'created_at' => $user->created_at?->toIso8601String(),
        ];
    }
}
