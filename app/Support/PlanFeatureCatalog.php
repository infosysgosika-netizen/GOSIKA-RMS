<?php

declare(strict_types=1);

namespace App\Support;

use App\Models\BusinessType;
use App\Models\ModuleRegistry;

class PlanFeatureCatalog
{
    private const FEATURES = [
        [
            'key' => 'dashboard',
            'label' => 'Dashboard',
            'description' => 'Business overview and key operational metrics.',
            'module_key' => 'core',
            'permissions' => ['dashboard.view'],
        ],
        [
            'key' => 'branches',
            'label' => 'Branches',
            'description' => 'Branch locations and branch management.',
            'module_key' => 'core',
            'permissions' => ['branches.view', 'branches.manage'],
        ],
        [
            'key' => 'staff',
            'label' => 'Staff & roles',
            'description' => 'Staff accounts and role permissions.',
            'module_key' => 'core',
            'permissions' => ['staff.view', 'staff.manage', 'roles.view', 'roles.manage'],
        ],
        [
            'key' => 'catalog',
            'label' => 'Products & categories',
            'description' => 'Products, services, variants, units, barcodes and categories.',
            'module_key' => 'catalog',
            'permissions' => ['products.view', 'products.manage', 'categories.view', 'categories.manage'],
        ],
        [
            'key' => 'floor',
            'label' => 'Tables & floor',
            'description' => 'Dining tables and floor management (Restaurant module).',
            'module_key' => 'restaurant',
            'permissions' => ['tables.view', 'tables.manage'],
        ],
        [
            'key' => 'orders',
            'label' => 'POS & orders',
            'description' => 'Point of sale, billing, order processing and discounts.',
            'module_key' => 'sales',
            'permissions' => ['orders.view', 'orders.create', 'orders.update', 'orders.cancel', 'orders.discount'],
        ],
        [
            'key' => 'kitchen',
            'label' => 'Kitchen display',
            'description' => 'Kitchen tickets, KOT and preparation workflow (Restaurant module).',
            'module_key' => 'restaurant',
            'permissions' => ['kitchen.view', 'kitchen.manage'],
        ],
        [
            'key' => 'customers',
            'label' => 'Customers & ledger',
            'description' => 'Customer profiles, credit limits and customer ledger.',
            'module_key' => 'sales',
            'permissions' => ['customers.view', 'customers.manage'],
        ],
        [
            'key' => 'inventory',
            'label' => 'Inventory & purchasing',
            'description' => 'Warehouses, stock levels, suppliers, purchase orders and adjustments.',
            'module_key' => 'inventory',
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
            'label' => 'Payments, shifts & expenses',
            'description' => 'Payment processing, refunds, cash shifts and expenses.',
            'module_key' => 'finance',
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
            'module_key' => 'core',
            'permissions' => ['reports.view', 'reports.export', 'reports.financial'],
        ],
        [
            'key' => 'settings',
            'label' => 'Settings',
            'description' => 'Business workspace settings.',
            'module_key' => 'core',
            'permissions' => ['settings.view', 'settings.manage'],
        ],
        [
            'key' => 'subscription',
            'label' => 'Subscription',
            'description' => 'Subscription and billing management.',
            'module_key' => 'core',
            'permissions' => ['subscription.view', 'subscription.manage'],
        ],
        [
            'key' => 'audit',
            'label' => 'Audit logs',
            'description' => 'Business activity and audit history.',
            'module_key' => 'core',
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
                'module_key' => $feature['module_key'],
            ],
            self::FEATURES,
        );
    }

    /**
     * Return features relevant to the selected business category, driven dynamically
     * by `business_types.default_modules` and `available_modules`.
     */
    public static function forBusinessType(?string $businessTypeCode): array
    {
        if (! $businessTypeCode) {
            return self::all();
        }

        $category = BusinessType::query()->where('code', $businessTypeCode)->first();
        if (! $category) {
            return self::all();
        }

        $allowedModules = array_values(array_unique(array_merge(
            ['core'],
            $category->default_modules ?? [],
            $category->available_modules ?? [],
        )));

        $filtered = array_values(array_filter(
            self::FEATURES,
            fn (array $feature) => in_array($feature['module_key'], $allowedModules, true),
        ));

        return array_map(
            fn (array $feature) => [
                'key' => $feature['key'],
                'label' => $feature['label'],
                'description' => $feature['description'],
                'module_key' => $feature['module_key'],
                'is_default' => in_array($feature['module_key'], $category->default_modules ?? ['core'], true),
            ],
            $filtered,
        );
    }

    /**
     * Return registered modules applicable to a business category.
     */
    public static function modulesForBusinessType(?string $businessTypeCode): array
    {
        $all = ModuleRegistry::query()->orderBy('sort_order')->get();

        if (! $businessTypeCode) {
            return $all->map(fn (ModuleRegistry $m) => [
                'module_key' => $m->module_key,
                'name' => $m->name,
                'description' => $m->description,
                'category' => $m->category,
                'status' => $m->status,
                'is_core' => (bool) $m->is_core,
                'is_default' => (bool) $m->default_enabled,
            ])->all();
        }

        $category = BusinessType::query()->where('code', $businessTypeCode)->first();
        if (! $category) {
            return [];
        }

        $default = $category->default_modules ?? [];
        $available = $category->available_modules ?? [];
        $allowed = array_values(array_unique(array_merge(['core'], $default, $available)));

        return $all
            ->filter(fn (ModuleRegistry $m) => in_array($m->module_key, $allowed, true))
            ->map(fn (ModuleRegistry $m) => [
                'module_key' => $m->module_key,
                'name' => $m->name,
                'description' => $m->description,
                'category' => $m->category,
                'status' => $m->status,
                'is_core' => (bool) $m->is_core,
                'is_default' => in_array($m->module_key, $default, true),
            ])
            ->values()
            ->all();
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
