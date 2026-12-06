<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class EsewaGatewayConfiguration extends Model
{
    protected $fillable = [
        'owner_type',
        'owner_id',
        'owner_key',
        'environment',
        'product_code',
        'intent_product_code',
        'epay_secret_key',
        'intent_access_key',
        'enabled',
        'epay_enabled',
        'intent_enabled',
        'verification_status',
        'verified_at',
        'last_connection_test_at',
    ];

    protected function casts(): array
    {
        return [
            'epay_secret_key' => 'encrypted',
            'intent_access_key' => 'encrypted',
            'enabled' => 'boolean',
            'epay_enabled' => 'boolean',
            'intent_enabled' => 'boolean',
            'verified_at' => 'datetime',
            'last_connection_test_at' => 'datetime',
        ];
    }

    public function transactions()
    {
        return $this->hasMany(EsewaPaymentTransaction::class, 'configuration_id');
    }
}
