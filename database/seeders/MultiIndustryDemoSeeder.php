<?php

declare(strict_types=1);

namespace Database\Seeders;

use App\Models\Branch;
use App\Models\BusinessType;
use App\Models\Category;
use App\Models\Permission;
use App\Models\PlanFeature;
use App\Models\PlatformPayment;
use App\Models\Product;
use App\Models\Role;
use App\Models\Subscription;
use App\Models\SubscriptionInvoice;
use App\Models\SubscriptionPlan;
use App\Models\Tenant;
use App\Models\User;
use App\Services\BusinessModuleService;
use App\Services\ProductInventoryService;
use App\Support\PlanFeatureCatalog;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

class MultiIndustryDemoSeeder extends Seeder
{
    public function run(): void
    {
        $this->call(BusinessModuleSeeder::class);

        $moduleService = app(BusinessModuleService::class);
        $inventoryService = app(ProductInventoryService::class);
        $password = Hash::make('Password123!');
        $allPermissionIds = Permission::query()->pluck('id')->all();

        // 1. Ensure existing Spice Garden tenant has explicit Restaurant business profile + modules
        $spiceGarden = Tenant::query()->where('slug', 'spice-garden')->first();
        $restaurantType = BusinessType::query()->where('code', 'restaurant')->first();
        if ($spiceGarden && $restaurantType) {
            $moduleService->setPrimaryBusinessType($spiceGarden, $restaurantType, [
                'legal_name' => 'Spice Garden Hospitality Pvt. Ltd.',
                'pan_number' => '600112233',
                'vat_registered' => true,
                'vat_number' => '600112233',
                'onboarding_completed_at' => now(),
            ]);
        }

        // 2. Seed category-specific plans so Plans page showcases dynamic modules per category
        $planConfigs = [
            [
                'slug' => 'retail-starter',
                'name' => 'Retail Starter',
                'business_type_code' => 'general_store',
                'description' => 'Fast barcode POS, stock alerts, and daily billing for general stores.',
                'monthly_price' => 1500,
                'annual_price' => 15000,
                'trial_days' => 14,
                'max_branches' => 2,
                'max_staff' => 5,
            ],
            [
                'slug' => 'fashion-pro',
                'name' => 'Fashion Pro',
                'business_type_code' => 'fashion',
                'description' => 'Size/color variant matrix, barcode labels, and returns management.',
                'monthly_price' => 2500,
                'annual_price' => 25000,
                'trial_days' => 14,
                'max_branches' => 5,
                'max_staff' => 15,
            ],
            [
                'slug' => 'electronics-suite',
                'name' => 'Electronics Suite',
                'business_type_code' => 'electronics',
                'description' => 'Serial/IMEI tracking, warranty records, and multi-branch POS.',
                'monthly_price' => 3200,
                'annual_price' => 32000,
                'trial_days' => 14,
                'max_branches' => 5,
                'max_staff' => 20,
            ],
            [
                'slug' => 'wholesale-enterprise',
                'name' => 'Wholesale Enterprise',
                'business_type_code' => 'wholesale',
                'description' => 'Bulk units, credit limits, receivables ledger, and warehouse control.',
                'monthly_price' => 4500,
                'annual_price' => 45000,
                'trial_days' => 14,
                'max_branches' => 10,
                'max_staff' => 50,
            ],
        ];

        $seededPlans = [];
        foreach ($planConfigs as $idx => $cfg) {
            $plan = SubscriptionPlan::query()->updateOrCreate(
                ['slug' => $cfg['slug']],
                [
                    ...$cfg,
                    'is_active' => true,
                    'is_visible' => true,
                    'is_archived' => false,
                    'features_configured' => true,
                    'sort_order' => 10 + $idx,
                ],
            );

            $plan->features()->delete();
            foreach (PlanFeatureCatalog::forBusinessType($cfg['business_type_code']) as $fIdx => $feat) {
                PlanFeature::query()->create([
                    'subscription_plan_id' => $plan->id,
                    'key' => $feat['key'],
                    'label' => $feat['label'],
                    'limit_type' => 'boolean',
                    'limit_value' => null,
                    'sort_order' => $fIdx,
                ]);
            }

            $seededPlans[$cfg['business_type_code']] = $plan;
        }

        // 3. Seed 4 realistic multi-industry businesses with users, branches, stock, invoices & payments
        $businesses = [
            [
                'slug' => 'everest-mart',
                'name' => 'Everest Mart',
                'legal_name' => 'Everest Mart Pvt. Ltd.',
                'business_type' => 'general_store',
                'owner_name' => 'Suman Shrestha',
                'owner_email' => 'owner@everestmart.test',
                'phone' => '+977-9841000101',
                'city' => 'Kathmandu',
                'address' => 'New Baneshwor',
                'pan' => '601234567',
                'branch_name' => 'Baneshwor Main',
                'branch_code' => 'BNW',
                'category' => 'Groceries & Staples',
                'products' => [
                    ['name' => 'Basmati Rice 5kg', 'sku' => 'EV-RICE-5', 'barcode' => '8901000000011', 'price' => 950, 'cost' => 810, 'tax' => 0, 'qty' => 45],
                    ['name' => 'Sunflower Oil 1L', 'sku' => 'EV-OIL-1L', 'barcode' => '8901000000028', 'price' => 280, 'cost' => 240, 'tax' => 13, 'qty' => 60],
                    ['name' => 'Himalayan Tea 500g', 'sku' => 'EV-TEA-500', 'barcode' => '8901000000035', 'price' => 420, 'cost' => 330, 'tax' => 13, 'qty' => 30],
                    ['name' => 'Mineral Water 1L', 'sku' => 'EV-H2O-1L', 'barcode' => '8901000000042', 'price' => 25, 'cost' => 15, 'tax' => 13, 'qty' => 150],
                ],
            ],
            [
                'slug' => 'himalayan-threads',
                'name' => 'Himalayan Threads',
                'legal_name' => 'Himalayan Threads Apparel Pvt. Ltd.',
                'business_type' => 'fashion',
                'owner_name' => 'Priya Tamang',
                'owner_email' => 'owner@himalayanthreads.test',
                'phone' => '+977-9841000202',
                'city' => 'Lalitpur',
                'address' => 'Jhamsikhel',
                'pan' => '602345678',
                'branch_name' => 'Jhamsikhel Flagship',
                'branch_code' => 'JHM',
                'category' => 'Apparel',
                'products' => [
                    ['name' => 'Pashmina Shawl Classic', 'sku' => 'HT-PSH-01', 'barcode' => '8902000000018', 'price' => 3500, 'cost' => 2200, 'tax' => 13, 'qty' => 25],
                    ['name' => 'Cotton Kurta - Navy (M)', 'sku' => 'HT-KRT-NV-M', 'barcode' => '8902000000025', 'price' => 1850, 'cost' => 1100, 'tax' => 13, 'qty' => 18],
                    ['name' => 'Denim Jacket - Stone (L)', 'sku' => 'HT-DNM-ST-L', 'barcode' => '8902000000032', 'price' => 4200, 'cost' => 2700, 'tax' => 13, 'qty' => 12],
                ],
            ],
            [
                'slug' => 'techzone-nepal',
                'name' => 'TechZone Nepal',
                'legal_name' => 'TechZone Electronics Pvt. Ltd.',
                'business_type' => 'electronics',
                'owner_name' => 'Rohan Karki',
                'owner_email' => 'owner@techzone.test',
                'phone' => '+977-9841000303',
                'city' => 'Kathmandu',
                'address' => 'Putalisadak',
                'pan' => '603456789',
                'branch_name' => 'Putalisadak Showroom',
                'branch_code' => 'PTL',
                'category' => 'Accessories & Devices',
                'products' => [
                    ['name' => 'USB-C Fast Charger 65W', 'sku' => 'TZ-CHG-65W', 'barcode' => '8903000000015', 'price' => 2800, 'cost' => 1950, 'tax' => 13, 'qty' => 35],
                    ['name' => 'Wireless Earbuds Pro', 'sku' => 'TZ-EAR-PRO', 'barcode' => '8903000000022', 'price' => 4500, 'cost' => 3100, 'tax' => 13, 'qty' => 20],
                    ['name' => 'Mechanical Keyboard RGB', 'sku' => 'TZ-KBD-RGB', 'barcode' => '8903000000039', 'price' => 6200, 'cost' => 4300, 'tax' => 13, 'qty' => 10],
                ],
            ],
            [
                'slug' => 'koshi-wholesale',
                'name' => 'Koshi Wholesale',
                'legal_name' => 'Koshi Trading & Distribution Pvt. Ltd.',
                'business_type' => 'wholesale',
                'owner_name' => 'Dipendra Yadav',
                'owner_email' => 'owner@koshiwholesale.test',
                'phone' => '+977-9841000404',
                'city' => 'Biratnagar',
                'address' => 'Main Road',
                'pan' => '604567890',
                'branch_name' => 'Biratnagar Depot',
                'branch_code' => 'BRT',
                'category' => 'Bulk Distribution',
                'products' => [
                    ['name' => 'Cooking Oil Carton (12×1L)', 'sku' => 'KW-OIL-CTN', 'barcode' => '8904000000012', 'price' => 3050, 'cost' => 2760, 'tax' => 13, 'qty' => 120],
                    ['name' => 'Noodles Master Case (30pk)', 'sku' => 'KW-NDL-CS', 'barcode' => '8904000000029', 'price' => 690, 'cost' => 610, 'tax' => 13, 'qty' => 200],
                ],
            ],
        ];

        foreach ($businesses as $biz) {
            $type = BusinessType::query()->where('code', $biz['business_type'])->first();
            $plan = $seededPlans[$biz['business_type']] ?? SubscriptionPlan::query()->first();

            $tenant = Tenant::query()->updateOrCreate(
                ['slug' => $biz['slug']],
                [
                    'name' => $biz['name'],
                    'owner_name' => $biz['owner_name'],
                    'owner_email' => $biz['owner_email'],
                    'phone' => $biz['phone'],
                    'address' => $biz['address'],
                    'city' => $biz['city'],
                    'country' => 'Nepal',
                    'currency' => 'NPR',
                    'timezone' => 'Asia/Kathmandu',
                    'status' => 'active',
                    'approved_at' => now()->subDays(15),
                    'tax_number' => $biz['pan'],
                    'settings' => ['tax_inclusive' => false],
                ],
            );

            if ($type) {
                $moduleService->setPrimaryBusinessType($tenant, $type, [
                    'legal_name' => $biz['legal_name'],
                    'pan_number' => $biz['pan'],
                    'vat_registered' => true,
                    'vat_number' => $biz['pan'],
                    'onboarding_completed_at' => now()->subDays(15),
                ]);
            }

            $branch = Branch::query()->withoutGlobalScope('tenant')->updateOrCreate(
                ['tenant_id' => $tenant->id, 'code' => $biz['branch_code']],
                [
                    'name' => $biz['branch_name'],
                    'slug' => Str::slug($biz['branch_name']),
                    'phone' => $biz['phone'],
                    'address' => $biz['address'],
                    'city' => $biz['city'],
                    'country' => 'Nepal',
                    'is_active' => true,
                ],
            );

            $role = Role::query()->withoutGlobalScope('tenant')->updateOrCreate(
                ['tenant_id' => $tenant->id, 'slug' => 'owner'],
                ['name' => 'Owner', 'description' => 'Full business workspace access.', 'is_system' => true],
            );
            $role->permissions()->sync($allPermissionIds);

            $user = User::query()->updateOrCreate(
                ['email' => $biz['owner_email']],
                [
                    'tenant_id' => $tenant->id,
                    'name' => $biz['owner_name'],
                    'phone' => $biz['phone'],
                    'password' => $password,
                    'is_active' => true,
                    'email_verified_at' => now(),
                    'password_setup_required' => false,
                ],
            );
            $user->roles()->syncWithoutDetaching([$role->id => ['tenant_id' => $tenant->id]]);
            $user->branches()->syncWithoutDetaching([$branch->id => ['tenant_id' => $tenant->id]]);

            if ($plan) {
                $sub = Subscription::query()->updateOrCreate(
                    ['tenant_id' => $tenant->id, 'status' => 'active'],
                    [
                        'subscription_plan_id' => $plan->id,
                        'billing_cycle' => 'monthly',
                        'starts_at' => now()->subDays(15),
                        'ends_at' => now()->addDays(15),
                        'amount' => $plan->monthly_price,
                        'currency' => 'NPR',
                        'auto_renew' => true,
                    ],
                );

                $invNo = 'GOS-'.strtoupper(substr($biz['branch_code'], 0, 3)).'-2026';
                $inv = SubscriptionInvoice::query()->updateOrCreate(
                    ['number' => $invNo],
                    [
                        'tenant_id' => $tenant->id,
                        'subscription_id' => $sub->id,
                        'subscription_plan_id' => $plan->id,
                        'type' => 'subscription',
                        'status' => 'paid',
                        'billing_cycle' => 'monthly',
                        'subtotal' => $plan->monthly_price,
                        'tax_amount' => 0,
                        'total' => $plan->monthly_price,
                        'amount_paid' => $plan->monthly_price,
                        'balance_due' => 0,
                        'currency' => 'NPR',
                        'issued_at' => now()->subDays(15),
                        'due_at' => now()->subDays(10),
                        'paid_at' => now()->subDays(14),
                    ],
                );

                PlatformPayment::query()->updateOrCreate(
                    ['reference' => 'PAY-'.$invNo],
                    [
                        'tenant_id' => $tenant->id,
                        'subscription_id' => $sub->id,
                        'subscription_invoice_id' => $inv->id,
                        'amount' => $plan->monthly_price,
                        'currency' => 'NPR',
                        'method' => 'esewa',
                        'status' => 'paid',
                        'paid_at' => now()->subDays(14),
                    ],
                );
            }

            $cat = Category::query()->withoutGlobalScope('tenant')->updateOrCreate(
                ['tenant_id' => $tenant->id, 'slug' => Str::slug($biz['category'])],
                ['name' => $biz['category'], 'is_active' => true],
            );

            $wh = $inventoryService->getOrCreateDefaultWarehouse($tenant->id, $branch->id);

            foreach ($biz['products'] as $p) {
                $product = Product::query()->withoutGlobalScope('tenant')->updateOrCreate(
                    ['tenant_id' => $tenant->id, 'slug' => Str::slug($p['name'])],
                    [
                        'category_id' => $cat->id,
                        'product_type' => 'physical',
                        'name' => $p['name'],
                        'sku' => $p['sku'],
                        'barcode' => $p['barcode'],
                        'price' => $p['price'],
                        'cost_price' => $p['cost'],
                        'tax_rate' => $p['tax'],
                        'is_available' => true,
                        'track_stock' => true,
                        'min_stock_level' => 5,
                    ],
                );

                $hasMovement = \Illuminate\Support\Facades\DB::table('product_stock_movements')
                    ->where('tenant_id', $tenant->id)
                    ->where('product_id', $product->id)
                    ->exists();

                if (! $hasMovement) {
                    $inventoryService->recordMovement(
                        $tenant->id,
                        $branch->id,
                        (int) $wh->id,
                        $product->id,
                        null,
                        'opening',
                        (float) $p['qty'],
                        (float) $p['cost'],
                        'seed',
                        null,
                        'Opening demo stock',
                        $user->id,
                    );
                }
            }
        }
    }
}
