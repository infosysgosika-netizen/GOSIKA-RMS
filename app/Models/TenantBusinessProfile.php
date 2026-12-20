<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Model;

class TenantBusinessProfile extends Model
{
    use BelongsToTenant;

    protected $fillable = [
        'tenant_id',
        'business_type_id',
        'is_primary',
        'legal_name',
        'registration_number',
        'pan_number',
        'vat_registered',
        'vat_number',
        'status',
        'onboarding_completed_at',
        'effective_from',
        'effective_to',
        'settings',
    ];

    protected function casts(): array
    {
        return [
            'is_primary' => 'boolean',
            'vat_registered' => 'boolean',
            'onboarding_completed_at' => 'datetime',
            'effective_from' => 'date',
            'effective_to' => 'date',
            'settings' => 'array',
        ];
    }

    public function businessType()
    {
        return $this->belongsTo(BusinessType::class);
    }

    public function tenant()
    {
        return $this->belongsTo(Tenant::class);
    }
}
