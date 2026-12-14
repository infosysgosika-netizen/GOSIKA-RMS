<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class PlatformRole extends Model
{
    protected $fillable = ['name', 'slug', 'description'];

    public function permissions()
    {
        return $this->belongsToMany(Permission::class, 'platform_role_permissions');
    }

    public function users()
    {
        return $this->belongsToMany(User::class, 'platform_user_roles')->withTimestamps();
    }
}
