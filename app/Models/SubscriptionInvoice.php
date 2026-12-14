<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class SubscriptionInvoice extends Model
{
    protected $fillable = [
        'tenant_id', 'subscription_id', 'subscription_plan_id', 'number', 'type',
        'billing_cycle', 'period_start', 'period_end',
        'subtotal', 'discount_amount', 'proration_credit',
        'amount', 'tax_amount', 'total', 'amount_paid', 'balance_due',
        'currency', 'status', 'issued_at', 'due_at', 'paid_at',
        'cancelled_at', 'cancel_reason', 'unique_renewal_key',
        'line_items', 'notes', 'terms', 'metadata', 'created_by',
    ];

    protected function casts(): array
    {
        return [
            'issued_at' => 'datetime',
            'due_at' => 'datetime',
            'paid_at' => 'datetime',
            'cancelled_at' => 'datetime',
            'period_start' => 'datetime',
            'period_end' => 'datetime',
            'line_items' => 'array',
            'metadata' => 'array',
            'subtotal' => 'decimal:2',
            'discount_amount' => 'decimal:2',
            'proration_credit' => 'decimal:2',
            'amount' => 'decimal:2',
            'tax_amount' => 'decimal:2',
            'total' => 'decimal:2',
            'amount_paid' => 'decimal:2',
            'balance_due' => 'decimal:2',
        ];
    }

    public function tenant()
    {
        return $this->belongsTo(Tenant::class);
    }

    public function subscription()
    {
        return $this->belongsTo(Subscription::class);
    }

    public function plan()
    {
        return $this->belongsTo(SubscriptionPlan::class, 'subscription_plan_id');
    }

    public function creator()
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function items()
    {
        return $this->hasMany(SubscriptionInvoiceItem::class)->orderBy('sort_order');
    }

    public function payments()
    {
        return $this->hasMany(PlatformPayment::class);
    }

    public function creditNotes()
    {
        return $this->hasMany(CreditNote::class);
    }

    public function billingNotifications()
    {
        return $this->hasMany(BillingNotification::class);
    }
}
