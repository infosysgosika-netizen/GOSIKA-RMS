<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;
use App\Services\PlanEntitlementService;
use App\Services\TransactionalEmailService;

class User extends Authenticatable
{
    /** @use HasFactory<\Database\Factories\UserFactory> */
    use HasApiTokens, HasFactory, Notifiable, SoftDeletes;

    protected $fillable = [
        'tenant_id',
        'name',
        'email',
        'phone',
        'avatar_path',
        'password',
        'is_platform_admin',
        'platform_roles_configured',
        'is_active',
        'password_setup_required',
        'last_login_at',
    ];

    protected $hidden = [
        'password',
        'remember_token',
    ];

    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'last_login_at' => 'datetime',
            'password' => 'hashed',
            'is_platform_admin' => 'boolean',
            'platform_roles_configured' => 'boolean',
            'is_active' => 'boolean',
            'password_setup_required' => 'boolean',
        ];
    }

    public function sendPasswordResetNotification($token): void
    {
        $query = http_build_query(['token' => $token, 'email' => $this->email]);
        $url = url('/reset-password?'.$query);

        app(TransactionalEmailService::class)->sendNow(
            'password_reset',
            $this->email,
            ['user_name' => $this->name],
            $url,
        );
    }

    public function tenant()
    {
        return $this->belongsTo(Tenant::class);
    }

    public function branches()
    {
        return $this->belongsToMany(Branch::class, 'user_branches')
            ->withPivot('tenant_id')
            ->withTimestamps();
    }

    public function roles()
    {
        return $this->belongsToMany(Role::class, 'user_roles')
            ->withPivot('tenant_id')
            ->withTimestamps();
    }

    public function platformRoles()
    {
        return $this->belongsToMany(PlatformRole::class, 'platform_user_roles')->withTimestamps();
    }

    public function scopeActive($query)
    {
        return $query->where('is_active', true);
    }

    public function isOwner(): bool
    {
        return $this->roles->contains(fn (Role $role) => $role->slug === 'owner');
    }

    public function permissionKeys(): array
    {
        if ($this->is_platform_admin) {
            if (! $this->platform_roles_configured) {
                return ['*'];
            }

            $this->loadMissing('platformRoles.permissions');

            return $this->platformRoles
                ->flatMap(fn (PlatformRole $role) => $role->permissions->pluck('key'))
                ->unique()
                ->values()
                ->all();
        }

        $this->loadMissing('roles.permissions');
        $tenant = $this->tenant;
        $entitlements = app(PlanEntitlementService::class);

        if ($this->roles->contains(fn (Role $role) => $role->slug === 'owner')) {
            $permissions = Permission::query()->pluck('key')->all();
        } else {
            $permissions = $this->roles
                ->flatMap(fn (Role $role) => $role->permissions->pluck('key'))
                ->unique()
                ->values()
                ->all();
        }

        if (! $tenant) {
            return [];
        }

        return $entitlements->filterPermissions($tenant, $permissions);
    }

    public function hasPermission(string $permission): bool
    {
        $permissions = $this->permissionKeys();

        return in_array('*', $permissions, true) || in_array($permission, $permissions, true);
    }
}
