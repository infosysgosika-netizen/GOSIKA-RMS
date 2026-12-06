<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Crypt;

class EsewaPaymentTransaction extends Model
{
    protected $fillable = [
        'configuration_id',
        'payment_owner_type',
        'payment_owner_id',
        'payable_type',
        'payable_id',
        'gateway',
        'gateway_flow',
        'transaction_uuid',
        'booking_id',
        'correlation_id',
        'gateway_reference',
        'expected_amount',
        'paid_amount',
        'currency',
        'status',
        'credential_snapshot',
        'gateway_response',
        'verified_at',
    ];

    protected function casts(): array
    {
        return [
            'expected_amount' => 'decimal:2',
            'paid_amount' => 'decimal:2',
            'gateway_response' => 'array',
            'verified_at' => 'datetime',
        ];
    }

    public function getCredentialSnapshotAttribute(string $value): array
    {
        return json_decode(Crypt::decryptString($value), true, 512, JSON_THROW_ON_ERROR);
    }

    public function setCredentialSnapshotAttribute(array $value): void
    {
        $this->attributes['credential_snapshot'] = Crypt::encryptString(json_encode($value, JSON_THROW_ON_ERROR));
    }

    public function configuration()
    {
        return $this->belongsTo(EsewaGatewayConfiguration::class, 'configuration_id');
    }

    public function attempts()
    {
        return $this->hasMany(EsewaPaymentAttempt::class, 'transaction_id');
    }
}
