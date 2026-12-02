<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Permission extends Model
{
    protected $fillable = ['key', 'label', 'group'];

    public function roles()
    {
        return $this->belongsToMany(Role::class, 'role_permissions');
    }
}
