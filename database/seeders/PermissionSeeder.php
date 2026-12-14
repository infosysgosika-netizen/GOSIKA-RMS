<?php

declare(strict_types=1);

namespace Database\Seeders;

use App\Models\Permission;
use App\Support\PlatformPermissionCatalog;
use Illuminate\Database\Seeder;

class PermissionSeeder extends Seeder
{
    public function run(): void
    {
        $permissions = [
            ['dashboard.view', 'View dashboard', 'Dashboard'],
            ['branches.view', 'View branches', 'Branches'],
            ['branches.manage', 'Manage branches', 'Branches'],
            ['staff.view', 'View staff', 'Staff'],
            ['staff.manage', 'Manage staff', 'Staff'],
            ['roles.view', 'View roles', 'Staff'],
            ['roles.manage', 'Manage roles & permissions', 'Staff'],
            ['products.view', 'View products', 'Catalog'],
            ['products.manage', 'Manage products', 'Catalog'],
            ['categories.view', 'View categories', 'Catalog'],
            ['categories.manage', 'Manage categories', 'Catalog'],
            ['tables.view', 'View tables & floor', 'Floor'],
            ['tables.manage', 'Manage tables & floor', 'Floor'],
            ['orders.view', 'View orders', 'Orders'],
            ['orders.create', 'Create orders', 'Orders'],
            ['orders.update', 'Update order status', 'Orders'],
            ['orders.cancel', 'Cancel orders', 'Orders'],
            ['orders.discount', 'Apply discounts', 'Orders'],
            ['kitchen.view', 'View kitchen display', 'Kitchen'],
            ['kitchen.manage', 'Manage kitchen tickets', 'Kitchen'],
            ['customers.view', 'View customers', 'Customers'],
            ['customers.manage', 'Manage customers', 'Customers'],
            ['inventory.view', 'View inventory', 'Inventory'],
            ['inventory.manage', 'Manage inventory', 'Inventory'],
            ['suppliers.view', 'View suppliers', 'Inventory'],
            ['suppliers.manage', 'Manage suppliers', 'Inventory'],
            ['purchase-orders.view', 'View purchase orders', 'Inventory'],
            ['purchase-orders.manage', 'Manage purchase orders', 'Inventory'],
            ['payments.view', 'View payments', 'Finance'],
            ['payments.process', 'Process payments', 'Finance'],
            ['payments.refund', 'Refund payments', 'Finance'],
            ['shifts.view', 'View shifts', 'Finance'],
            ['shifts.manage', 'Manage shifts', 'Finance'],
            ['reports.view', 'View reports', 'Reports'],
            ['reports.export', 'Export reports', 'Reports'],
            ['reports.financial', 'View financial reports', 'Reports'],
            ['settings.view', 'View settings', 'Settings'],
            ['settings.manage', 'Manage settings', 'Settings'],
            ['subscription.view', 'View subscription', 'Subscription'],
            ['subscription.manage', 'Manage subscription', 'Subscription'],
            ['audit.view', 'View audit logs', 'Audit'],
        ];

        foreach (array_merge($permissions, PlatformPermissionCatalog::all()) as [$key, $label, $group]) {
            Permission::query()->updateOrCreate(['key' => $key], ['label' => $label, 'group' => $group]);
        }
    }
}
