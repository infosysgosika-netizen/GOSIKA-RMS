<?php

declare(strict_types=1);

namespace App\Support;

class PlanFeatureCatalog
{
    private const FEATURES = [
        [
            'key' => 'dashboard',
            'label' => 'Dashboard',
            'description' => 'Restaurant overview and key metrics.',
            'permissions' => ['dashboard.view'],
        ],
        [
            'key' => 'branches',
            'label' => 'Branches',
            'description' => 'Branch locations and branch management.',
            'permissions' => ['branches.view', 'branches.manage'],
        ],
        [
            'key' => 'staff',
            'label' => 'Staff & roles',
            'description' => 'Staff accounts and role permissions.',
            'permissions' => ['staff.view', 'staff.manage', 'roles.view', 'roles.manage'],
        ],
        [
            'key' => 'catalog',
            'label' => 'Products & categories',
            'description' => 'Restaurant products, menus and categories.',
            'permissions' => ['products.view', 'products.manage', 'categories.view', 'categories.manage'],
        ],
        [
            'key' => 'floor',
            'label' => 'Tables & floor',
            'description' => 'Dining tables and floor management.',
            'permissions' => ['tables.view', 'tables.manage'],
        ],
        [
            'key' => 'orders',
            'label' => 'POS & orders',
            'description' => 'Point of sale, order processing and discounts. Enable catalog and floor for full POS access.',
            'permissions' => ['orders.view', 'orders.create', 'orders.update', 'orders.cancel', 'orders.discount'],
        ],
        [
            'key' => 'kitchen',
            'label' => 'Kitchen display',
            'description' => 'Kitchen tickets and preparation workflow.',
            'permissions' => ['kitchen.view', 'kitchen.manage'],
        ],
        [
            'key' => 'customers',
            'label' => 'Customers',
            'description' => 'Customer records and customer management.',
            'permissions' => ['customers.view', 'customers.manage'],
        ],
        [
            'key' => 'inventory',
            'label' => 'Inventory & purchasing',
            'description' => 'Stock, suppliers, purchase orders and wastage.',
            'permissions' => [
                'inventory.view',
                'inventory.manage',
                'suppliers.view',
                'suppliers.manage',
                'purchase-orders.view',
                'purchase-orders.manage',
            ],
        ],
        [
            'key' => 'finance',
            'label' => 'Payments & shifts',
            'description' => 'Payment processing, refunds and cash shifts.',
            'permissions' => [
                'payments.view',
                'payments.process',
                'payments.refund',
                'shifts.view',
                'shifts.manage',
            ],
        ],
        [
            'key' => 'reports',
            'label' => 'Reports',
            'description' => 'Operational, financial and exportable reports.',
            'permissions' => ['reports.view', 'reports.export', 'reports.financial'],
        ],
        [
            'key' => 'settings',
            'label' => 'Settings',
            'description' => 'Restaurant workspace settings.',
            'permissions' => ['settings.view', 'settings.manage'],
        ],
        [
            'key' => 'subscription',
            'label' => 'Subscription',
            'description' => 'Subscription and billing management.',
            'permissions' => ['subscription.view', 'subscription.manage'],
        ],
        [
            'key' => 'audit',
            'label' => 'Audit logs',
            'description' => 'Restaurant activity and audit history.',
            'permissions' => ['audit.view'],
        ],
    ];

    public static function all(): array
    {
        return array_map(
            fn (array $feature) => [
                'key' => $feature['key'],
                'label' => $feature['label'],
                'description' => $feature['description'],
            ],
            self::FEATURES,
        );
    }

    public static function keys(): array
    {
        return array_column(self::FEATURES, 'key');
    }

    public static function featureForPermission(string $permission): ?string
    {
        foreach (self::FEATURES as $feature) {
            if (in_array($permission, $feature['permissions'], true)) {
                return $feature['key'];
            }
        }

        return null;
    }
}
