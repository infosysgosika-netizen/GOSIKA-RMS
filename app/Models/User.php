<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;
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
            return ['*'];
        }

        static $cache = [];
        $key = $this->getKey();

        if (isset($cache[$key])) {
            return $cache[$key];
        }

        $this->loadMissing('roles.permissions');

        if ($this->roles->contains(fn (Role $role) => $role->slug === 'owner')) {
            return $cache[$key] = ['*'];
        }

        return $cache[$key] = $this->roles
            ->flatMap(fn (Role $role) => $role->permissions->pluck('key'))
            ->unique()
            ->values()
            ->all();
    }

    public function hasPermission(string $permission): bool
    {
        $permissions = $this->permissionKeys();

        return in_array('*', $permissions, true) || in_array($permission, $permissions, true);
    }
}
