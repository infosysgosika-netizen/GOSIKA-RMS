<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class BusinessType extends Model
{
    protected $fillable = [
        'code',
        'name',
        'description',
        'icon',
        'default_modules',
        'available_modules',
        'status',
        'sort_order',
    ];

    protected function casts(): array
    {
        return [
            'default_modules' => 'array',
            'available_modules' => 'array',
            'sort_order' => 'integer',
        ];
    }

    public function tenantProfiles()
    {
        return $this->hasMany(TenantBusinessProfile::class);
    }
}
