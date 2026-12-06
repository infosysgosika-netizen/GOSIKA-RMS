<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class EsewaPaymentAttempt extends Model
{
    protected $fillable = [
        'transaction_id',
        'attempt_number',
        'transaction_uuid',
        'status',
        'failure_reason',
        'gateway_response',
    ];

    protected function casts(): array
    {
        return ['gateway_response' => 'array'];
    }

    public function transaction()
    {
        return $this->belongsTo(EsewaPaymentTransaction::class, 'transaction_id');
    }
}
