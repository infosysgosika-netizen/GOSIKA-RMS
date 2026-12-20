<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Model;

class TenantModule extends Model
{
    use BelongsToTenant;

    protected $fillable = [
        'tenant_id',
        'module_key',
        'status',
        'enabled_at',
        'disabled_at',
        'configured_by',
        'configuration',
    ];

    protected function casts(): array
    {
        return [
            'enabled_at' => 'datetime',
            'disabled_at' => 'datetime',
            'configuration' => 'array',
        ];
    }

    public function tenant()
    {
        return $this->belongsTo(Tenant::class);
    }

    public function configuredBy()
    {
        return $this->belongsTo(User::class, 'configured_by');
    }
}
