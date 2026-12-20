<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ModuleRegistry extends Model
{
    protected $table = 'module_registry';

    protected $fillable = [
        'module_key',
        'name',
        'description',
        'category',
        'version',
        'dependencies',
        'status',
        'is_core',
        'is_regulated',
        'default_enabled',
        'sort_order',
    ];

    protected function casts(): array
    {
        return [
            'dependencies' => 'array',
            'is_core' => 'boolean',
            'is_regulated' => 'boolean',
            'default_enabled' => 'boolean',
            'sort_order' => 'integer',
        ];
    }
}
