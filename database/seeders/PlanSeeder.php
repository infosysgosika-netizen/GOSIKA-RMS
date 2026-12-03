<?php

declare(strict_types=1);

namespace Database\Seeders;

use App\Models\PlanFeature;
use App\Models\SubscriptionPlan;
use Illuminate\Database\Seeder;

class PlanSeeder extends Seeder
{
    public function run(): void
    {
        $plans = [
            [
                'name' => 'Starter',
                'slug' => 'starter',
                'description' => 'For single-outlet restaurants getting started with digital operations.',
                'monthly_price' => 2500,
                'annual_price' => 25000,
                'trial_days' => 14,
                'max_branches' => 1,
                'max_staff' => 10,
                'sort_order' => 1,
                'features' => [
                    ['pos', 'Point of sale', 'boolean', null],
                    ['orders', 'Order management', 'boolean', null],
                    ['kitchen', 'Kitchen display', 'boolean', null],
                    ['basic_reports', 'Basic sales reports', 'boolean', null],
                    ['inventory', 'Inventory & recipes', 'boolean', null],
                    ['qr_ordering', 'QR self-ordering', 'boolean', null],
                    ['multi_branch', 'Multi-branch management', 'boolean', null],
                ],
            ],
            [
                'name' => 'Business',
                'slug' => 'business',
                'description' => 'Complete operations for growing multi-branch restaurants.',
                'monthly_price' => 6500,
                'annual_price' => 65000,
                'trial_days' => 14,
                'max_branches' => 5,
                'max_staff' => 50,
                'sort_order' => 2,
                'features' => [
                    ['pos', 'Point of sale', 'boolean', null],
                    ['orders', 'Order management', 'boolean', null],
                    ['kitchen', 'Kitchen display', 'boolean', null],
                    ['basic_reports', 'Advanced sales reports', 'boolean', null],
                    ['inventory', 'Inventory & recipes', 'boolean', null],
                    ['qr_ordering', 'QR self-ordering', 'boolean', null],
                    ['multi_branch', 'Multi-branch management', 'boolean', null],
                    ['suppliers', 'Supplier & purchase orders', 'boolean', null],
                    ['loyalty', 'Customer loyalty', 'boolean', null],
                ],
            ],
            [
                'name' => 'Enterprise',
                'slug' => 'enterprise',
                'description' => 'Unlimited scale with priority support and custom onboarding.',
                'monthly_price' => 15000,
                'annual_price' => 150000,
                'trial_days' => 30,
                'max_branches' => null,
                'max_staff' => null,
                'sort_order' => 3,
                'features' => [
                    ['pos', 'Point of sale', 'boolean', null],
                    ['orders', 'Order management', 'boolean', null],
                    ['kitchen', 'Kitchen display', 'boolean', null],
                    ['basic_reports', 'Enterprise analytics', 'boolean', null],
                    ['inventory', 'Inventory & recipes', 'boolean', null],
                    ['qr_ordering', 'QR self-ordering', 'boolean', null],
                    ['multi_branch', 'Unlimited branches', 'boolean', null],
                    ['suppliers', 'Supplier & purchase orders', 'boolean', null],
                    ['loyalty', 'Customer loyalty', 'boolean', null],
                    ['priority_support', 'Priority support & SLA', 'boolean', null],
                    ['api_access', 'API access', 'boolean', null],
                ],
            ],
        ];

        foreach ($plans as $planData) {
            $features = $planData['features'];
            unset($planData['features']);

            $plan = SubscriptionPlan::query()->updateOrCreate(['slug' => $planData['slug']], $planData);

            foreach ($features as $index => [$key, $label, $type, $limit]) {
                PlanFeature::query()->updateOrCreate(
                    ['subscription_plan_id' => $plan->id, 'key' => $key],
                    ['label' => $label, 'limit_type' => $type, 'limit_value' => $limit, 'sort_order' => $index],
                );
            }
        }
    }
}
