<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Model;

class InventoryStock extends Model
{
    use BelongsToTenant;

    protected $table = 'inventory_stock';

    protected $fillable = ['tenant_id', 'branch_id', 'ingredient_id', 'quantity', 'avg_cost'];

    protected function casts(): array
    {
        return ['quantity' => 'decimal:3', 'avg_cost' => 'decimal:4'];
    }

    public function ingredient()
    {
        return $this->belongsTo(Ingredient::class);
    }

    public function branch()
    {
        return $this->belongsTo(Branch::class);
    }
}
