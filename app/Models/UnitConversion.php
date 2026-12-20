<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Model;

class UnitConversion extends Model
{
    use BelongsToTenant;

    protected $fillable = ['tenant_id', 'from_unit_code', 'to_unit_code', 'factor'];

    protected function casts(): array
    {
        return ['factor' => 'decimal:6'];
    }
}
