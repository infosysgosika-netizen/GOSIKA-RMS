<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Model;

class BranchPosProfile extends Model
{
    use BelongsToTenant;

    protected $fillable = [
        'tenant_id',
        'branch_id',
        'pos_mode',
        'barcode_enabled',
        'auto_increment_scan',
        'default_unit_code',
        'tax_mode',
        'allow_credit_sale',
        'allow_discount',
        'allow_negative_stock',
        'printer_paper_size',
        'offline_enabled',
        'settings',
    ];

    protected function casts(): array
    {
        return [
            'barcode_enabled' => 'boolean',
            'auto_increment_scan' => 'boolean',
            'allow_credit_sale' => 'boolean',
            'allow_discount' => 'boolean',
            'allow_negative_stock' => 'boolean',
            'offline_enabled' => 'boolean',
            'settings' => 'array',
        ];
    }

    public function branch()
    {
        return $this->belongsTo(Branch::class);
    }
}
