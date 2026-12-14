<?php

declare(strict_types=1);

namespace App\Services\Billing;

final class BillingStatuses
{
    // Subscription statuses
    public const SUBSCRIPTION_PENDING = 'pending';
    public const SUBSCRIPTION_TRIALING = 'trialing';
    public const SUBSCRIPTION_ACTIVE = 'active';
    public const SUBSCRIPTION_PAST_DUE = 'past_due';
    public const SUBSCRIPTION_GRACE_PERIOD = 'grace_period';
    public const SUBSCRIPTION_EXPIRED = 'expired';
    public const SUBSCRIPTION_SUSPENDED = 'suspended';
    public const SUBSCRIPTION_CANCELLED = 'cancelled';

    // Invoice statuses
    public const INVOICE_DRAFT = 'draft';
    public const INVOICE_OPEN = 'open';
    public const INVOICE_UNPAID = 'unpaid';
    public const INVOICE_PENDING = 'pending';
    public const INVOICE_PARTIALLY_PAID = 'partially_paid';
    public const INVOICE_PAID = 'paid';
    public const INVOICE_OVERDUE = 'overdue';
    public const INVOICE_CANCELLED = 'cancelled';
    public const INVOICE_REFUNDED = 'refunded';

    // Payment statuses
    public const PAYMENT_INITIATED = 'initiated';
    public const PAYMENT_PENDING = 'pending';
    public const PAYMENT_PAID = 'paid';
    public const PAYMENT_FAILED = 'failed';
    public const PAYMENT_CANCELLED = 'cancelled';
    public const PAYMENT_EXPIRED = 'expired';
    public const PAYMENT_REFUNDED = 'refunded';
    public const PAYMENT_PARTIALLY_REFUNDED = 'partially_refunded';

    /**
     * @return list<string>
     */
    public static function subscriptionStatuses(): array
    {
        return [
            self::SUBSCRIPTION_PENDING,
            self::SUBSCRIPTION_TRIALING,
            self::SUBSCRIPTION_ACTIVE,
            self::SUBSCRIPTION_PAST_DUE,
            self::SUBSCRIPTION_GRACE_PERIOD,
            self::SUBSCRIPTION_EXPIRED,
            self::SUBSCRIPTION_SUSPENDED,
            self::SUBSCRIPTION_CANCELLED,
        ];
    }

    /**
     * @return list<string>
     */
    public static function invoiceStatuses(): array
    {
        return [
            self::INVOICE_DRAFT,
            self::INVOICE_OPEN,
            self::INVOICE_UNPAID,
            self::INVOICE_PENDING,
            self::INVOICE_PARTIALLY_PAID,
            self::INVOICE_PAID,
            self::INVOICE_OVERDUE,
            self::INVOICE_CANCELLED,
            self::INVOICE_REFUNDED,
        ];
    }

    /**
     * @return list<string>
     */
    public static function paymentStatuses(): array
    {
        return [
            self::PAYMENT_INITIATED,
            self::PAYMENT_PENDING,
            self::PAYMENT_PAID,
            self::PAYMENT_FAILED,
            self::PAYMENT_CANCELLED,
            self::PAYMENT_EXPIRED,
            self::PAYMENT_REFUNDED,
            self::PAYMENT_PARTIALLY_REFUNDED,
        ];
    }
}
