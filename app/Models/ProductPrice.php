<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Model;

class ProductPrice extends Model
{
    use BelongsToTenant;

    protected $fillable = [
        'tenant_id', 'product_id', 'product_variant_id', 'price_tier',
        'min_qty', 'price', 'effective_from', 'effective_to',
    ];

    protected function casts(): array
    {
        return [
            'min_qty' => 'decimal:3',
            'price' => 'decimal:2',
            'effective_from' => 'date',
            'effective_to' => 'date',
        ];
    }
}
