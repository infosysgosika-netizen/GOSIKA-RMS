<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class SubscriptionInvoiceItem extends Model
{
    protected $fillable = [
        'subscription_invoice_id',
        'description',
        'item_type',
        'quantity',
        'unit_price',
        'amount',
        'meta',
        'sort_order',
    ];

    protected function casts(): array
    {
        return [
            'quantity' => 'decimal:2',
            'unit_price' => 'decimal:2',
            'amount' => 'decimal:2',
            'meta' => 'array',
            'sort_order' => 'integer',
        ];
    }

    public function invoice()
    {
        return $this->belongsTo(SubscriptionInvoice::class, 'subscription_invoice_id');
    }
}
