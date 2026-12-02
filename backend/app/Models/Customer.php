<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

class Customer extends Model
{
    use BelongsToTenant, SoftDeletes;

    protected $fillable = [
        'tenant_id', 'name', 'phone', 'email', 'address', 'date_of_birth',
        'loyalty_points', 'notes', 'total_orders', 'total_spent', 'last_order_at',
    ];

    protected function casts(): array
    {
        return [
            'date_of_birth' => 'date',
            'last_order_at' => 'datetime',
            'total_spent' => 'decimal:2',
        ];
    }

    public function orders()
    {
        return $this->hasMany(Order::class);
    }
}
