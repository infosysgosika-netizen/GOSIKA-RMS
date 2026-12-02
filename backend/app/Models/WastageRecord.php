<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Model;

class WastageRecord extends Model
{
    use BelongsToTenant;

    public $timestamps = false;

    protected $fillable = [
        'tenant_id', 'branch_id', 'ingredient_id', 'quantity', 'reason', 'cost', 'recorded_by', 'created_at',
    ];

    protected function casts(): array
    {
        return ['quantity' => 'decimal:3', 'cost' => 'decimal:2', 'created_at' => 'datetime'];
    }

    public function ingredient()
    {
        return $this->belongsTo(Ingredient::class);
    }

    public function branch()
    {
        return $this->belongsTo(Branch::class);
    }

    public function recordedBy()
    {
        return $this->belongsTo(User::class, 'recorded_by');
    }
}
