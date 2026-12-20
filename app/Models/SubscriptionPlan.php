<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

class SubscriptionPlan extends Model
{
    use SoftDeletes;

    protected $fillable = [
        'name', 'slug', 'business_type_code', 'description', 'monthly_price', 'annual_price',
        'promo_monthly_price', 'promo_annual_price', 'promo_label',
        'trial_days', 'allow_trial',
        'max_branches', 'max_staff', 'is_active', 'features_configured', 'is_visible', 'is_archived',
        'sort_order', 'upgrade_policy', 'downgrade_policy',
    ];

    protected function casts(): array
    {
        return [
            'monthly_price' => 'decimal:2',
            'annual_price' => 'decimal:2',
            'promo_monthly_price' => 'decimal:2',
            'promo_annual_price' => 'decimal:2',
            'trial_days' => 'integer',
            'allow_trial' => 'boolean',
            'max_branches' => 'integer',
            'max_staff' => 'integer',
            'is_active' => 'boolean',
            'features_configured' => 'boolean',
            'is_visible' => 'boolean',
            'is_archived' => 'boolean',
            'sort_order' => 'integer',
        ];
    }

    public function features()
    {
        return $this->hasMany(PlanFeature::class)->orderBy('sort_order');
    }

    public function subscriptions()
    {
        return $this->hasMany(Subscription::class);
    }
}
