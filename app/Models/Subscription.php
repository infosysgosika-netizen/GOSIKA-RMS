<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

class Subscription extends Model
{
    use SoftDeletes;

    protected $fillable = [
        'tenant_id', 'subscription_plan_id', 'status', 'billing_cycle', 'starts_at',
        'ends_at', 'trial_ends_at', 'grace_ends_at', 'past_due_at', 'expired_at', 'suspended_at',
        'cancelled_at', 'cancel_reason', 'amount', 'currency', 'auto_renew',
        'pending_plan_id', 'pending_billing_cycle', 'pending_effective_at', 'last_renewed_at',
    ];

    protected function casts(): array
    {
        return [
            'starts_at' => 'datetime',
            'ends_at' => 'datetime',
            'trial_ends_at' => 'datetime',
            'grace_ends_at' => 'datetime',
            'past_due_at' => 'datetime',
            'expired_at' => 'datetime',
            'suspended_at' => 'datetime',
            'cancelled_at' => 'datetime',
            'pending_effective_at' => 'datetime',
            'last_renewed_at' => 'datetime',
            'auto_renew' => 'boolean',
            'amount' => 'decimal:2',
        ];
    }

    public function tenant()
    {
        return $this->belongsTo(Tenant::class);
    }

    public function plan()
    {
        return $this->belongsTo(SubscriptionPlan::class, 'subscription_plan_id');
    }

    public function pendingPlan()
    {
        return $this->belongsTo(SubscriptionPlan::class, 'pending_plan_id');
    }

    public function invoices()
    {
        return $this->hasMany(SubscriptionInvoice::class);
    }

    public function histories()
    {
        return $this->hasMany(SubscriptionHistory::class);
    }

    public function changeRequests()
    {
        return $this->hasMany(SubscriptionChangeRequest::class);
    }

    public function payments()
    {
        return $this->hasMany(PlatformPayment::class);
    }

    public function billingNotifications()
    {
        return $this->hasMany(BillingNotification::class);
    }
}
