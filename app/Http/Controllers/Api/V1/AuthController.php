<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Branch;
use App\Models\User;
use App\Services\BusinessModuleService;
use App\Support\ApiResponse;
use App\Support\AuditLogger;
use App\Support\Presenters;
use Illuminate\Auth\Events\PasswordReset;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Illuminate\Validation\Rule;
use Laravel\Sanctum\PersonalAccessToken;

class AuthController extends Controller
{
    public function login(Request $request): JsonResponse
    {
        $credentials = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required', 'string'],
        ]);

        $user = User::query()->where('email', $credentials['email'])->first();

        if (! $user || ! Hash::check($credentials['password'], $user->password)) {
            throw ValidationException::withMessages([
                'email' => ['The provided credentials are incorrect.'],
            ]);
        }

        if ($user->password_setup_required) {
            throw ValidationException::withMessages([
                'email' => ['Please use the secure link sent to your email to set a password and verify your account.'],
            ]);
        }

        if (! $user->is_active) {
            throw ValidationException::withMessages([
                'email' => ['This account has been deactivated. Contact your administrator.'],
            ]);
        }

        if ($user->tenant && $user->tenant->status !== 'active') {
            throw ValidationException::withMessages([
                'email' => ['This restaurant workspace is not active. Contact GOSIKA support.'],
            ]);
        }

        $user->forceFill(['last_login_at' => now()])->save();
        $token = $user->createToken('gosika-rms')->plainTextToken;

        AuditLogger::log('auth.login', 'Signed in to GOSIKA RMS', $user, [], $request);

        return ApiResponse::success([
            'token' => $token,
            'user' => $this->presentUser($user),
        ], 'Signed in successfully.');
    }

    public function logout(Request $request): JsonResponse
    {
        $request->user()?->currentAccessToken()?->delete();

        return ApiResponse::success(null, 'Signed out successfully.');
    }

    public function me(Request $request): JsonResponse
    {
        return ApiResponse::success($this->presentUser($request->user()->load('tenant', 'branches', 'roles.permissions')));
    }

    public function updateProfile(Request $request): JsonResponse
    {
        $user = $request->user();
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'email' => ['required', 'email', 'max:255', Rule::unique('users', 'email')->ignore($user->id)],
            'phone' => ['nullable', 'string', 'max:32'],
            'avatar_url' => ['nullable', 'string', 'max:500'],
            'current_password' => ['nullable', 'string'],
        ]);

        if ($validated['email'] !== $user->email) {
            if (! Hash::check($validated['current_password'] ?? '', $user->password)) {
                throw ValidationException::withMessages([
                    'current_password' => ['Enter your current password to change your email address.'],
                ]);
            }
            $validated['email_verified_at'] = null;
        }

        $fields = collect($validated)->only(['name', 'email', 'phone', 'email_verified_at'])->all();
        if (array_key_exists('avatar_url', $validated)) {
            $fields['avatar_path'] = $validated['avatar_url']
                ? Presenters::normalizeMediaPath($validated['avatar_url'])
                : null;
        }

        $user->forceFill($fields)->save();
        AuditLogger::log('auth.profile_updated', 'Updated account profile', $user, [], $request);

        return ApiResponse::success($this->presentUser($user->refresh()));
    }

    public function uploadAvatar(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'file' => ['required', 'file', 'image', 'mimes:jpeg,jpg,png,webp,gif', 'max:4096'],
        ]);
        $user = $request->user();
        $file = $validated['file'];
        $extension = strtolower((string) $file->extension());
        if (! in_array($extension, ['jpg', 'jpeg', 'png', 'webp', 'gif'], true)) {
            return ApiResponse::error('Upload a JPEG, PNG, WebP or GIF image.', 422);
        }

        $path = $file->storeAs(
            "users/{$user->id}/avatars",
            Str::uuid()->toString().'.'.$extension,
            'public',
        );

        return ApiResponse::created([
            'path' => $path,
            'url' => Storage::disk('public')->url($path),
        ], 'Profile photo uploaded.');
    }

    public function changePassword(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'current_password' => ['required', 'string'],
            'password' => ['required', 'string', 'min:8', 'confirmed'],
        ]);
        $user = $request->user();

        if (! Hash::check($validated['current_password'], $user->password)) {
            throw ValidationException::withMessages([
                'current_password' => ['The current password is incorrect.'],
            ]);
        }

        $user->forceFill(['password' => Hash::make($validated['password'])])->save();
        $currentToken = $user->currentAccessToken();
        if ($currentToken instanceof PersonalAccessToken) {
            $user->tokens()->where('id', '!=', $currentToken->getKey())->delete();
        }
        AuditLogger::log('auth.password_changed', 'Changed account password', $user, [], $request);

        return ApiResponse::success(['message' => 'Password changed successfully.']);
    }

    public function forgotPassword(Request $request): JsonResponse
    {
        $request->validate(['email' => ['required', 'email']]);

        Password::sendResetLink($request->only('email'));

        return ApiResponse::success(['message' => 'If an account exists, a reset link has been sent.']);
    }

    public function resetPassword(Request $request): JsonResponse
    {
        $credentials = $request->validate([
            'email' => ['required', 'email'],
            'token' => ['required', 'string'],
            'password' => ['required', 'string', 'min:8', 'confirmed'],
        ]);

        $status = Password::reset($credentials, function (User $user, string $password) use ($request): void {
            $user->forceFill([
                'password' => Hash::make($password),
                'remember_token' => Str::random(60),
                'email_verified_at' => now(),
                'password_setup_required' => false,
            ])->save();
            $user->tokens()->delete();

            event(new PasswordReset($user));
            AuditLogger::log('auth.password_reset', 'Reset account password', $user, [], $request);
        });

        if ($status !== Password::PASSWORD_RESET) {
            $message = __($status);
            $httpStatus = $status === Password::RESET_THROTTLED ? 429 : 422;

            return ApiResponse::error($message, $httpStatus, ['email' => [$message]]);
        }

        return ApiResponse::success(['message' => 'Your password has been set successfully.']);
    }

    private function presentUser(User $user): array
    {
        $user->loadMissing('tenant', 'branches', 'roles.permissions');

        $branches = $user->branches;

        if ($user->tenant_id && $branches->isEmpty()) {
            $branches = Branch::query()
                ->withoutGlobalScope('tenant')
                ->where('tenant_id', $user->tenant_id)
                ->where('is_active', true)
                ->get();
        }

        $activeBranchId = $branches->first()?->id;
        $tenant = $user->tenant;
        $plan = null;

        if ($tenant) {
            $subscription = $tenant->subscriptions()->with('plan')->whereIn('status', ['active', 'trialing'])->latest('starts_at')->first();
            $plan = $subscription?->plan ? [
                'id' => $subscription->plan->id,
                'name' => $subscription->plan->name,
                'slug' => $subscription->plan->slug,
            ] : null;

            $moduleService = app(BusinessModuleService::class);
            $businessProfile = $moduleService->primaryProfile($tenant);
            $enabledModules = $moduleService->enabledModuleKeys($tenant);

            $tenant = [
                'id' => $tenant->id,
                'uuid' => $tenant->uuid,
                'name' => $tenant->name,
                'slug' => $tenant->slug,
                'logo_url' => $tenant->logo_path ? asset('storage/'.$tenant->logo_path) : null,
                'currency' => $tenant->currency,
                'timezone' => $tenant->timezone,
                'status' => $tenant->status,
                'plan' => $plan,
                'business_type' => $businessProfile?->businessType?->code ?? 'restaurant',
                'enabled_modules' => $enabledModules,
            ];
        }

        return [
            'id' => $user->id,
            'name' => $user->name,
            'email' => $user->email,
            'phone' => $user->phone,
            'avatar_url' => $user->avatar_path ? asset('storage/'.$user->avatar_path) : null,
            'is_platform_admin' => (bool) $user->is_platform_admin,
            'tenant_id' => $user->tenant_id,
            'tenant' => $tenant,
            'branches' => $branches->map(fn (Branch $branch) => [
                'id' => $branch->id,
                'name' => $branch->name,
                'code' => $branch->code,
                'slug' => $branch->slug,
                'is_active' => (bool) $branch->is_active,
            ])->values(),
            'roles' => ($user->is_platform_admin ? $user->platformRoles : $user->roles)
                ->pluck('slug')
                ->values(),
            'permissions' => $user->permissionKeys(),
            'active_branch_id' => $activeBranchId,
        ];
    }
}
