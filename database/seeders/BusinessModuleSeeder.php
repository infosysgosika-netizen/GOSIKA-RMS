<?php

declare(strict_types=1);

namespace Database\Seeders;

use App\Models\BusinessType;
use App\Models\ModuleRegistry;
use Illuminate\Database\Seeder;

class BusinessModuleSeeder extends Seeder
{
    public function run(): void
    {
        $modules = [
            // Shared Core
            ['module_key' => 'core', 'name' => 'Business Core', 'description' => 'Workspace, branches, users, roles, and settings.', 'category' => 'core', 'dependencies' => [], 'status' => 'available', 'is_core' => true, 'is_regulated' => false, 'default_enabled' => true, 'sort_order' => 1],
            ['module_key' => 'catalog', 'name' => 'Shared Catalog', 'description' => 'Products, services, categories, brands, variants, units, and barcodes.', 'category' => 'core', 'dependencies' => ['core'], 'status' => 'available', 'is_core' => true, 'is_regulated' => false, 'default_enabled' => true, 'sort_order' => 2],
            ['module_key' => 'inventory', 'name' => 'General Inventory', 'description' => 'Warehouses, location stock, adjustments, transfers, and movement ledger.', 'category' => 'core', 'dependencies' => ['catalog'], 'status' => 'available', 'is_core' => false, 'is_regulated' => false, 'default_enabled' => true, 'sort_order' => 3],
            ['module_key' => 'purchasing', 'name' => 'Purchasing & Suppliers', 'description' => 'Purchase orders, goods receiving, purchase bills, and supplier ledger.', 'category' => 'core', 'dependencies' => ['catalog'], 'status' => 'available', 'is_core' => false, 'is_regulated' => false, 'default_enabled' => true, 'sort_order' => 4],
            ['module_key' => 'sales', 'name' => 'Sales & Billing', 'description' => 'Sales documents, invoices, returns, credit notes, and customer ledger.', 'category' => 'core', 'dependencies' => ['catalog'], 'status' => 'available', 'is_core' => true, 'is_regulated' => false, 'default_enabled' => true, 'sort_order' => 5],
            ['module_key' => 'finance', 'name' => 'Finance & Expenses', 'description' => 'Payments, cash registers, shifts, expenses, and reconciliation.', 'category' => 'core', 'dependencies' => ['sales'], 'status' => 'available', 'is_core' => false, 'is_regulated' => false, 'default_enabled' => true, 'sort_order' => 6],
            ['module_key' => 'fiscal', 'name' => 'Tax & Fiscal Billing', 'description' => 'Taxpayer profile, tax engine, fiscal year numbering, and CBMS adapter.', 'category' => 'core', 'dependencies' => ['sales'], 'status' => 'testing', 'is_core' => false, 'is_regulated' => true, 'default_enabled' => false, 'sort_order' => 7],

            // Industry Modules
            ['module_key' => 'restaurant', 'name' => 'Restaurant & Cafe', 'description' => 'Tables, dining areas, kitchen display, KOT, QR ordering, and recipes.', 'category' => 'industry', 'dependencies' => ['catalog', 'sales'], 'status' => 'available', 'is_core' => false, 'is_regulated' => false, 'default_enabled' => false, 'sort_order' => 10],
            ['module_key' => 'retail', 'name' => 'Retail & General Store', 'description' => 'Fast barcode POS, retail pricing, stock alerts, and returns.', 'category' => 'industry', 'dependencies' => ['catalog', 'inventory', 'sales'], 'status' => 'available', 'is_core' => false, 'is_regulated' => false, 'default_enabled' => false, 'sort_order' => 11],
            ['module_key' => 'fashion', 'name' => 'Fashion & Clothing', 'description' => 'Size, color, material variant matrix and barcode labels.', 'category' => 'industry', 'dependencies' => ['catalog', 'inventory', 'retail'], 'status' => 'testing', 'is_core' => false, 'is_regulated' => false, 'default_enabled' => false, 'sort_order' => 12],
            ['module_key' => 'wholesale', 'name' => 'Wholesale & Distribution', 'description' => 'Customer pricing, bulk units, credit terms, and delivery notes.', 'category' => 'industry', 'dependencies' => ['catalog', 'inventory', 'purchasing', 'sales'], 'status' => 'testing', 'is_core' => false, 'is_regulated' => false, 'default_enabled' => false, 'sort_order' => 13],
            ['module_key' => 'electronics', 'name' => 'Electronics & Mobile', 'description' => 'Serial/IMEI registry, warranty tracking, and service records.', 'category' => 'industry', 'dependencies' => ['catalog', 'inventory', 'retail'], 'status' => 'testing', 'is_core' => false, 'is_regulated' => false, 'default_enabled' => false, 'sort_order' => 14],
            ['module_key' => 'hardware', 'name' => 'Hardware & Building Materials', 'description' => 'Length/weight units, packaging conversions, and bulk inventory.', 'category' => 'industry', 'dependencies' => ['catalog', 'inventory', 'sales'], 'status' => 'development', 'is_core' => false, 'is_regulated' => false, 'default_enabled' => false, 'sort_order' => 15],
            ['module_key' => 'services', 'name' => 'Service Businesses', 'description' => 'Service catalog, bookings, job cards, and non-stock billing.', 'category' => 'industry', 'dependencies' => ['catalog', 'sales'], 'status' => 'development', 'is_core' => false, 'is_regulated' => false, 'default_enabled' => false, 'sort_order' => 16],
            ['module_key' => 'pharmacy', 'name' => 'Pharmacy & Medical Store', 'description' => 'Regulated module requiring batch/expiry and official Nepal compliance verification.', 'category' => 'industry', 'dependencies' => ['catalog', 'inventory', 'purchasing', 'sales'], 'status' => 'development', 'is_core' => false, 'is_regulated' => true, 'default_enabled' => false, 'sort_order' => 17],
        ];

        foreach ($modules as $mod) {
            ModuleRegistry::query()->updateOrCreate(
                ['module_key' => $mod['module_key']],
                $mod,
            );
        }

        $businessTypes = [
            ['code' => 'restaurant', 'name' => 'Restaurant & Cafe', 'description' => 'Dine-in, takeaway, delivery, kitchen display, KOT, and QR ordering.', 'icon' => 'UtensilsCrossed', 'default_modules' => ['core', 'catalog', 'sales', 'finance', 'restaurant'], 'available_modules' => ['inventory', 'purchasing', 'retail', 'fiscal'], 'sort_order' => 1],
            ['code' => 'general_store', 'name' => 'General Store', 'description' => 'Daily retail essentials with fast barcode billing and stock control.', 'icon' => 'Store', 'default_modules' => ['core', 'catalog', 'inventory', 'purchasing', 'sales', 'finance', 'retail'], 'available_modules' => ['wholesale', 'fiscal'], 'sort_order' => 2],
            ['code' => 'grocery', 'name' => 'Grocery & Supermarket', 'description' => 'High-volume barcode checkout, multi-unit goods, and supplier purchasing.', 'icon' => 'ShoppingBasket', 'default_modules' => ['core', 'catalog', 'inventory', 'purchasing', 'sales', 'finance', 'retail'], 'available_modules' => ['wholesale', 'fiscal'], 'sort_order' => 3],
            ['code' => 'fashion', 'name' => 'Fashion & Clothing', 'description' => 'Apparel stores with size/color variant matrices and barcode labels.', 'icon' => 'Shirt', 'default_modules' => ['core', 'catalog', 'inventory', 'purchasing', 'sales', 'finance', 'retail', 'fashion'], 'available_modules' => ['wholesale', 'fiscal'], 'sort_order' => 4],
            ['code' => 'footwear', 'name' => 'Footwear', 'description' => 'Shoe stores managing size/color variants and fast returns.', 'icon' => 'Footprints', 'default_modules' => ['core', 'catalog', 'inventory', 'purchasing', 'sales', 'finance', 'retail', 'fashion'], 'available_modules' => ['wholesale', 'fiscal'], 'sort_order' => 5],
            ['code' => 'electronics', 'name' => 'Electronics & Mobile Shop', 'description' => 'Serial/IMEI tracking, warranty records, and retail billing.', 'icon' => 'Smartphone', 'default_modules' => ['core', 'catalog', 'inventory', 'purchasing', 'sales', 'finance', 'retail', 'electronics'], 'available_modules' => ['wholesale', 'services', 'fiscal'], 'sort_order' => 6],
            ['code' => 'wholesale', 'name' => 'Wholesale & Distribution', 'description' => 'Bulk sales, tiered pricing, credit terms, and receivables ledger.', 'icon' => 'Truck', 'default_modules' => ['core', 'catalog', 'inventory', 'purchasing', 'sales', 'finance', 'wholesale'], 'available_modules' => ['retail', 'fiscal'], 'sort_order' => 7],
            ['code' => 'hardware', 'name' => 'Hardware & Building Materials', 'description' => 'Multi-unit packaging, measurement sales, and warehouse stock.', 'icon' => 'Hammer', 'default_modules' => ['core', 'catalog', 'inventory', 'purchasing', 'sales', 'finance', 'retail', 'hardware'], 'available_modules' => ['wholesale', 'fiscal'], 'sort_order' => 8],
            ['code' => 'cosmetics', 'name' => 'Cosmetics & Beauty', 'description' => 'Beauty retail with variant SKUs, barcode POS, and loyalty.', 'icon' => 'Sparkles', 'default_modules' => ['core', 'catalog', 'inventory', 'purchasing', 'sales', 'finance', 'retail'], 'available_modules' => ['fashion', 'fiscal'], 'sort_order' => 9],
            ['code' => 'furniture', 'name' => 'Furniture', 'description' => 'Showroom sales, orders, delivery tracking, and credit balances.', 'icon' => 'Armchair', 'default_modules' => ['core', 'catalog', 'inventory', 'purchasing', 'sales', 'finance', 'retail'], 'available_modules' => ['wholesale', 'fiscal'], 'sort_order' => 10],
            ['code' => 'appliances', 'name' => 'Home Appliances', 'description' => 'Appliance retail with serial tracking, warranty, and service jobs.', 'icon' => 'Tv', 'default_modules' => ['core', 'catalog', 'inventory', 'purchasing', 'sales', 'finance', 'retail', 'electronics'], 'available_modules' => ['services', 'fiscal'], 'sort_order' => 11],
            ['code' => 'services', 'name' => 'Service-Based Business', 'description' => 'Non-stock service invoicing, bookings, and customer receivables.', 'icon' => 'Briefcase', 'default_modules' => ['core', 'catalog', 'sales', 'finance', 'services'], 'available_modules' => ['retail', 'fiscal'], 'sort_order' => 12],
            ['code' => 'pharmacy', 'name' => 'Pharmacy & Medical Store', 'description' => 'Regulated healthcare module (requires compliance verification).', 'icon' => 'Pill', 'default_modules' => ['core', 'catalog', 'inventory', 'purchasing', 'sales', 'finance', 'pharmacy'], 'available_modules' => ['fiscal'], 'sort_order' => 13],
            ['code' => 'other_retail', 'name' => 'Other Retail Business', 'description' => 'Flexible retail workspace configurable with optional modules.', 'icon' => 'Package', 'default_modules' => ['core', 'catalog', 'inventory', 'purchasing', 'sales', 'finance', 'retail'], 'available_modules' => ['wholesale', 'services', 'fiscal'], 'sort_order' => 14],
        ];

        foreach ($businessTypes as $type) {
            BusinessType::query()->updateOrCreate(
                ['code' => $type['code']],
                [...$type, 'status' => 'active'],
            );
        }
    }
}
