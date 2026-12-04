<?php

declare(strict_types=1);

namespace App\Services;

class EmailTemplateDefaults
{
    public static function all(): array
    {
        return [
            'owner_setup' => [
                'label' => 'Restaurant owner account setup',
                'subject' => 'Set up your {{restaurant_name}} account',
                'heading' => 'Welcome to {{restaurant_name}}',
                'body' => "Hello {{owner_name}},\n\nYour restaurant workspace is ready. Set a password and verify your email to activate your owner account.\n\nThis secure link expires in 60 minutes.",
                'action_label' => 'Set password and verify email',
            ],
            'password_reset' => [
                'label' => 'Password reset',
                'subject' => 'Reset your GOSIKA RMS password',
                'heading' => 'Reset your password',
                'body' => "Hello {{user_name}},\n\nWe received a request to reset your GOSIKA RMS password.\n\nIf you did not request this, you can ignore this email. This link expires in 60 minutes.",
                'action_label' => 'Reset password',
            ],
            'subscription_expiring' => [
                'label' => 'Subscription expiring',
                'subject' => '{{restaurant_name}} subscription expires soon',
                'heading' => 'Subscription ending soon',
                'body' => "Hello {{owner_name}},\n\nYour {{plan_name}} subscription for {{restaurant_name}} expires on {{ends_at}} (in {{days_remaining}} days). Renew before then to avoid interruption.",
                'action_label' => 'View subscription',
            ],
            'subscription_expired' => [
                'label' => 'Subscription expired',
                'subject' => '{{restaurant_name}} subscription has expired',
                'heading' => 'Subscription expired',
                'body' => "Hello {{owner_name}},\n\nThe {{plan_name}} subscription for {{restaurant_name}} expired on {{ends_at}}. Contact GOSIKA support or renew your subscription to continue service.",
                'action_label' => 'View subscription',
            ],
            'order_receipt' => [
                'label' => 'Completed order receipt',
                'subject' => 'Receipt for order {{order_number}} at {{restaurant_name}}',
                'heading' => 'Thank you for your order',
                'body' => "Hello {{customer_name}},\n\nYour order {{order_number}} at {{restaurant_name}} is complete. Your receipt is below.",
                'action_label' => 'View order',
            ],
        ];
    }
}
