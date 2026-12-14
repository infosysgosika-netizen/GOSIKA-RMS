<?php

declare(strict_types=1);

namespace App\Support;

class PlatformPermissionCatalog
{
    public static function all(): array
    {
        return [
            ['platform.dashboard.view', 'View platform dashboard', 'Dashboard'],
            ['platform.restaurants.view', 'View restaurants', 'Restaurants'],
            ['platform.restaurants.manage', 'Manage restaurants', 'Restaurants'],
            ['platform.billing.view', 'View billing and plans', 'Billing'],
            ['platform.billing.manage', 'Manage billing and plans', 'Billing'],
            ['platform.subscriptions.view', 'View subscriptions', 'Subscriptions'],
            ['platform.subscriptions.manage', 'Manage subscriptions', 'Subscriptions'],
            ['platform.payments.view', 'View payments', 'Payments'],
            ['platform.payments.manage', 'Manage payments', 'Payments'],
            ['platform.analytics.view', 'View analytics', 'Analytics'],
            ['platform.support.view', 'View support tickets', 'Support'],
            ['platform.support.manage', 'Manage support tickets', 'Support'],
            ['platform.settings.view', 'View platform settings', 'Settings'],
            ['platform.settings.manage', 'Manage platform settings', 'Settings'],
            ['platform.audit.view', 'View audit logs', 'Audit'],
            ['platform.roles.view', 'View platform roles', 'Access control'],
            ['platform.roles.manage', 'Manage platform roles', 'Access control'],
            ['platform.users.view', 'View platform users', 'Access control'],
            ['platform.users.manage', 'Assign platform roles', 'Access control'],
        ];
    }

    public static function keys(): array
    {
        return array_column(self::all(), 0);
    }
}
