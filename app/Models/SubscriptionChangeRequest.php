<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class SubscriptionChangeRequest extends Model
{
    protected $fillable = [
        'tenant_id',
        'subscription_id',
        'from_plan_id',
        'to_plan_id',
        'from_billing_cycle',
        'to_billing_cycle',
        'change_type',
        'status',
        'effective_at',
        'proration_credit',
        'payable_amount',
        'subscription_invoice_id',
        'requested_by',
        'applied_at',
        'cancelled_at',
        'reason',
        'meta',
    ];

    protected function casts(): array
    {
        return [
            'effective_at' => 'datetime',
            'applied_at' => 'datetime',
            'cancelled_at' => 'datetime',
            'proration_credit' => 'decimal:2',
            'payable_amount' => 'decimal:2',
            'meta' => 'array',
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

    public function fromPlan()
    {
        return $this->belongsTo(SubscriptionPlan::class, 'from_plan_id');
    }

    public function toPlan()
    {
        return $this->belongsTo(SubscriptionPlan::class, 'to_plan_id');
    }

    public function invoice()
    {
        return $this->belongsTo(SubscriptionInvoice::class, 'subscription_invoice_id');
    }

    public function requester()
    {
        return $this->belongsTo(User::class, 'requested_by');
    }
}
