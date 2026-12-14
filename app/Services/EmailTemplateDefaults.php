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
            'invoice_issued' => [
                'label' => 'Subscription invoice issued',
                'subject' => 'Invoice {{invoice_number}} for {{restaurant_name}}',
                'heading' => 'New subscription invoice',
                'body' => "Hello {{owner_name}},\n\nInvoice {{invoice_number}} for {{plan_name}} ({{amount}}) has been issued for {{restaurant_name}}. Due date: {{due_at}}.",
                'action_label' => 'View & pay invoice',
            ],
            'payment_successful' => [
                'label' => 'Subscription payment successful',
                'subject' => 'Payment receipt for {{invoice_number}} — {{restaurant_name}}',
                'heading' => 'Payment confirmed',
                'body' => "Hello {{owner_name}},\n\nWe received your payment of {{amount}} for invoice {{invoice_number}} ({{reference}}). Thank you for continuing with GOSIKA RMS.",
                'action_label' => 'View receipt',
            ],
            'payment_failed' => [
                'label' => 'Subscription payment failed',
                'subject' => 'Payment unsuccessful for {{invoice_number}}',
                'heading' => 'Payment could not be completed',
                'body' => "Hello {{owner_name}},\n\nYour recent payment attempt for invoice {{invoice_number}} ({{amount}}) was not completed. Please retry from your billing portal.",
                'action_label' => 'Retry payment',
            ],
            'subscription_upgraded' => [
                'label' => 'Subscription upgraded',
                'subject' => '{{restaurant_name}} upgraded to {{plan_name}}',
                'heading' => 'Plan upgraded',
                'body' => "Hello {{owner_name}},\n\nYour subscription for {{restaurant_name}} has been upgraded to {{plan_name}} ({{billing_cycle}}). New features and limits are now active.",
                'action_label' => 'Open billing',
            ],
            'downgrade_scheduled' => [
                'label' => 'Subscription downgrade scheduled',
                'subject' => 'Scheduled plan change for {{restaurant_name}}',
                'heading' => 'Downgrade scheduled',
                'body' => "Hello {{owner_name}},\n\nYour request to change {{restaurant_name}} to {{plan_name}} ({{billing_cycle}}) is scheduled for {{effective_at}}. Your current plan remains active until then.",
                'action_label' => 'Manage subscription',
            ],
            'subscription_renewed' => [
                'label' => 'Subscription renewed',
                'subject' => '{{restaurant_name}} subscription renewed',
                'heading' => 'Subscription renewed',
                'body' => "Hello {{owner_name}},\n\nYour {{plan_name}} subscription for {{restaurant_name}} has been renewed through {{ends_at}}.",
                'action_label' => 'View subscription',
            ],
        ];
    }
}
