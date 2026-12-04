<?php

declare(strict_types=1);

namespace Database\Seeders;

use App\Models\AuditLog;
use App\Models\Branch;
use App\Models\Category;
use App\Models\Customer;
use App\Models\DiningArea;
use App\Models\Ingredient;
use App\Models\InventoryStock;
use App\Models\Modifier;
use App\Models\ModifierGroup;
use App\Models\Order;
use App\Models\OrderPayment;
use App\Models\Permission;
use App\Models\PlanFeature;
use App\Models\PlatformPayment;
use App\Models\PlatformSetting;
use App\Models\Product;
use App\Models\ProductVariant;
use App\Models\PurchaseOrder;
use App\Models\PurchaseOrderItem;
use App\Models\Recipe;
use App\Models\RecipeItem;
use App\Models\RestaurantSetting;
use App\Models\RestaurantTable;
use App\Models\Role;
use App\Models\Shift;
use App\Models\StockMovement;
use App\Models\Subscription;
use App\Models\SubscriptionInvoice;
use App\Models\SubscriptionPlan;
use App\Models\Supplier;
use App\Models\SupportTicket;
use App\Models\SupportTicketReply;
use App\Models\Tenant;
use App\Models\Unit;
use App\Models\User;
use App\Models\WastageRecord;
use App\Notifications\InAppNotification;
use App\Services\InventoryService;
use App\Services\OrderService;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

class DemoSeeder extends Seeder
{
    public function run(): void
    {
        $password = Hash::make('Password123!');

        $admin = User::query()->updateOrCreate(
            ['email' => 'admin@gosika.test'],
            [
                'name' => 'GOSIKA Platform Admin',
                'phone' => '+977-9800000000',
                'password' => $password,
                'is_platform_admin' => true,
                'is_active' => true,
            ],
        );

        $tenant = Tenant::query()->updateOrCreate(
            ['slug' => 'spice-garden'],
            [
                'name' => 'Spice Garden',
                'owner_name' => 'Aarav Sharma',
                'owner_email' => 'owner@spicegarden.test',
                'phone' => '+977-9812345678',
                'address' => 'Lazimpat Road',
                'city' => 'Kathmandu',
                'country' => 'Nepal',
                'currency' => 'NPR',
                'timezone' => 'Asia/Kathmandu',
                'status' => 'active',
                'trial_ends_at' => now()->addDays(10),
                'approved_at' => now()->subMonths(3),
                'settings' => ['tax_inclusive' => false],
            ],
        );

        $businessPlan = SubscriptionPlan::query()->where('slug', 'business')->firstOrFail();

        $subscription = Subscription::query()->updateOrCreate(
            ['tenant_id' => $tenant->id, 'status' => 'active'],
            [
                'subscription_plan_id' => $businessPlan->id,
                'billing_cycle' => 'monthly',
                'starts_at' => now()->subMonth(),
                'ends_at' => now()->addDays(12),
                'amount' => $businessPlan->monthly_price,
                'currency' => 'NPR',
                'auto_renew' => true,
            ],
        );

        $this->seedInvoices($tenant, $subscription, $businessPlan);
        $this->seedPlatformPayments($tenant, $subscription);

        $thamel = Branch::query()->updateOrCreate(
            ['tenant_id' => $tenant->id, 'code' => 'THM'],
            [
                'name' => 'Spice Garden · Thamel',
                'slug' => 'thamel',
                'phone' => '+977-9812345678',
                'email' => 'thamel@spicegarden.test',
                'address' => 'Thamel Marg, Ward 26',
                'city' => 'Kathmandu',
                'country' => 'Nepal',
                'opening_hours' => ['mon' => '10:00-22:00', 'tue' => '10:00-22:00', 'wed' => '10:00-22:00', 'thu' => '10:00-22:00', 'fri' => '10:00-23:00', 'sat' => '10:00-23:00', 'sun' => '10:00-22:00'],
                'is_active' => true,
            ],
        );

        $lakeside = Branch::query()->updateOrCreate(
            ['tenant_id' => $tenant->id, 'code' => 'LKS'],
            [
                'name' => 'Spice Garden · Lakeside',
                'slug' => 'lakeside',
                'phone' => '+977-9865432100',
                'email' => 'lakeside@spicegarden.test',
                'address' => 'Lakeside Road, Ward 6',
                'city' => 'Pokhara',
                'country' => 'Nepal',
                'opening_hours' => ['mon' => '11:00-22:00', 'tue' => '11:00-22:00', 'wed' => '11:00-22:00', 'thu' => '11:00-22:00', 'fri' => '11:00-23:00', 'sat' => '11:00-23:00', 'sun' => '11:00-22:00'],
                'is_active' => true,
            ],
        );

        $roles = $this->seedRoles($tenant);
        $owner = $this->seedUser($tenant, $roles, [$thamel, $lakeside], 'owner', 'Aarav Sharma', 'owner@spicegarden.test', $password);
        $manager = $this->seedUser($tenant, $roles, [$thamel, $lakeside], 'admin', 'Nisha Adhikari', 'manager@spicegarden.test', $password);
        $cashier = $this->seedUser($tenant, $roles, [$thamel], 'cashier', 'Bikash Thapa', 'cashier@spicegarden.test', $password);
        $waiter = $this->seedUser($tenant, $roles, [$thamel], 'waiter', 'Sita Gurung', 'waiter@spicegarden.test', $password);
        $kitchen = $this->seedUser($tenant, $roles, [$thamel], 'kitchen', 'Ramesh Karki', 'kitchen@spicegarden.test', $password);

        $thamel->update(['manager_id' => $manager->id]);
        $lakeside->update(['manager_id' => $owner->id]);

        $categories = $this->seedCategories($tenant);
        $products = $this->seedProducts($tenant, $categories);
        $this->seedModifiers($tenant, $products);
        $tables = $this->seedFloor($tenant, [$thamel, $lakeside]);
        $customers = $this->seedCustomers($tenant);
        $ingredients = $this->seedInventory($tenant, [$thamel, $lakeside], $products);

        $shift = Shift::query()->create([
            'tenant_id' => $tenant->id,
            'branch_id' => $thamel->id,
            'user_id' => $cashier->id,
            'opening_float' => 5000,
            'cash_sales' => 0,
            'card_sales' => 0,
            'digital_sales' => 0,
            'status' => 'open',
            'opened_at' => now()->setTime(9, 30),
        ]);

        $closedShift = Shift::query()->create([
            'tenant_id' => $tenant->id,
            'branch_id' => $thamel->id,
            'user_id' => $cashier->id,
            'opening_float' => 5000,
            'closing_count' => 18560,
            'expected_cash' => 18480,
            'cash_sales' => 9340,
            'card_sales' => 3100,
            'digital_sales' => 1040,
            'variance' => 80,
            'status' => 'closed',
            'opened_at' => now()->subDay()->setTime(9, 30),
            'closed_at' => now()->subDay()->setTime(22, 45),
            'notes' => 'Balanced with a small overage.',
        ]);

        $this->seedSettings($tenant, $thamel);
        $this->seedOrders($tenant, $thamel, $lakeside, $products, $tables, $customers, $owner, $cashier, $waiter, $shift);
        $this->seedSupport($tenant, $owner, $admin);
        $this->seedNotifications($tenant, [$owner, $manager, $cashier]);
        $this->seedAuditLogs($tenant, $owner, $admin);
        $this->seedPlatformSettings();

        // Keep the seeder idempotent-ish for the demo data created above.
        SubscriptionPlan::query()->where('slug', 'starter')->first()?->update(['is_active' => true]);
    }

    private function seedRoles(Tenant $tenant): array
    {
        $permissionKeys = Permission::query()->pluck('key')->all();
        $roles = [
            'owner' => ['name' => 'Owner', 'description' => 'Full access to the restaurant workspace.', 'permissions' => $permissionKeys],
            'admin' => ['name' => 'Administrator', 'description' => 'Operational administration across all modules.', 'permissions' => array_values(array_diff($permissionKeys, ['audit.view']))],
            'manager' => ['name' => 'Manager', 'description' => 'Day-to-day operations and reporting.', 'permissions' => ['dashboard.view', 'branches.view', 'staff.view', 'roles.view', 'products.view', 'products.manage', 'categories.view', 'categories.manage', 'tables.view', 'tables.manage', 'orders.view', 'orders.create', 'orders.update', 'orders.cancel', 'orders.discount', 'kitchen.view', 'customers.view', 'customers.manage', 'inventory.view', 'inventory.manage', 'suppliers.view', 'suppliers.manage', 'purchase-orders.view', 'purchase-orders.manage', 'payments.view', 'payments.process', 'payments.refund', 'shifts.view', 'shifts.manage', 'reports.view', 'reports.export', 'reports.financial', 'settings.view']],
            'cashier' => ['name' => 'Cashier', 'description' => 'Front desk billing and payment handling.', 'permissions' => ['dashboard.view', 'orders.view', 'orders.create', 'orders.update', 'orders.cancel', 'products.view', 'categories.view', 'tables.view', 'customers.view', 'customers.manage', 'payments.view', 'payments.process', 'shifts.view', 'shifts.manage', 'kitchen.view']],
            'waiter' => ['name' => 'Waiter', 'description' => 'Table service and order taking.', 'permissions' => ['dashboard.view', 'orders.view', 'orders.create', 'orders.update', 'products.view', 'categories.view', 'tables.view', 'customers.view', 'kitchen.view']],
            'kitchen' => ['name' => 'Kitchen Staff', 'description' => 'Kitchen display and ticket preparation.', 'permissions' => ['dashboard.view', 'orders.view', 'kitchen.view', 'kitchen.manage']],
        ];

        $result = [];

        foreach ($roles as $slug => $data) {
            $role = Role::query()->updateOrCreate(
                ['tenant_id' => $tenant->id, 'slug' => $slug],
                ['name' => $data['name'], 'description' => $data['description'], 'is_system' => true],
            );

            $ids = Permission::query()->whereIn('key', $data['permissions'])->pluck('id');
            $role->permissions()->sync($ids);
            $result[$slug] = $role;
        }

        return $result;
    }

    private function seedUser(Tenant $tenant, array $roles, array $branches, string $roleSlug, string $name, string $email, string $password): User
    {
        $user = User::query()->updateOrCreate(
            ['email' => $email],
            [
                'tenant_id' => $tenant->id,
                'name' => $name,
                'phone' => '+977-98'.random_int(10000000, 99999999),
                'password' => $password,
                'is_active' => true,
                'last_login_at' => now()->subHours(random_int(1, 30)),
            ],
        );

        $user->roles()->syncWithoutDetaching([
            $roles[$roleSlug]->id => ['tenant_id' => $tenant->id],
        ]);

        $branchSync = collect($branches)->mapWithKeys(fn (Branch $branch) => [$branch->id => ['tenant_id' => $tenant->id]])->all();
        $user->branches()->syncWithoutDetaching($branchSync);

        return $user;
    }

    private function seedCategories(Tenant $tenant): array
    {
        $items = [
            ['Starters', 'Small plates and sharing bites', 1],
            ['Mains', 'Signature Nepali and Indian mains', 2],
            ['Pizza', 'Hand-stretched stone-baked pizzas', 3],
            ['Burgers', 'House burgers with seasoned fries', 4],
            ['Drinks', 'Coffee, tea and fresh juices', 5],
            ['Desserts', 'Sweet finishes', 6],
        ];

        $result = [];

        foreach ($items as [$name, $description, $sort]) {
            $result[$name] = Category::query()->updateOrCreate(
                ['tenant_id' => $tenant->id, 'slug' => Str::slug($name)],
                ['name' => $name, 'description' => $description, 'sort_order' => $sort, 'is_active' => true],
            );
        }

        return $result;
    }

    private function seedProducts(Tenant $tenant, array $categories): array
    {
        $items = [
            ['Chicken Momo', 'Starters', 320, 110, 12, 'kitchen', true],
            ['Veg Momo', 'Starters', 260, 80, 12, 'kitchen', true],
            ['Chilli Chicken', 'Starters', 480, 190, 15, 'kitchen', true],
            ['Paneer Tikka', 'Starters', 420, 170, 15, 'grill', true],
            ['Chicken Biryani', 'Mains', 520, 210, 20, 'kitchen', true],
            ['Butter Chicken', 'Mains', 580, 240, 18, 'kitchen', true],
            ['Dal Bhat Set', 'Mains', 450, 140, 15, 'kitchen', true],
            ['Paneer Butter Masala', 'Mains', 480, 180, 18, 'kitchen', true],
            ['Grilled Trout', 'Mains', 720, 320, 22, 'grill', true],
            ['Margherita Pizza', 'Pizza', 550, 210, 16, 'kitchen', true],
            ['Chicken BBQ Pizza', 'Pizza', 750, 310, 18, 'kitchen', true],
            ['Classic Beef Burger', 'Burgers', 480, 190, 14, 'grill', true],
            ['Crispy Chicken Burger', 'Burgers', 460, 170, 14, 'kitchen', true],
            ['Masala Tea', 'Drinks', 120, 25, 5, 'bar', false],
            ['Fresh Lime Soda', 'Drinks', 180, 40, 4, 'bar', false],
            ['Cappuccino', 'Drinks', 220, 60, 5, 'bar', false],
            ['Mango Lassi', 'Drinks', 250, 70, 5, 'bar', false],
            ['Gulab Jamun', 'Desserts', 180, 50, 6, 'kitchen', false],
            ['Chocolate Brownie', 'Desserts', 280, 90, 6, 'kitchen', false],
        ];

        $result = [];

        foreach ($items as [$name, $category, $price, $cost, $prep, $station, $track]) {
            $product = Product::query()->updateOrCreate(
                ['tenant_id' => $tenant->id, 'slug' => Str::slug($name)],
                [
                    'category_id' => $categories[$category]->id,
                    'name' => $name,
                    'sku' => 'SG-'.strtoupper(Str::slug($name, '')),
                    'description' => 'Prepared fresh to order with house-selected ingredients.',
                    'price' => $price,
                    'cost_price' => $cost,
                    'tax_rate' => 13,
                    'preparation_time' => $prep,
                    'station' => $station,
                    'is_available' => true,
                    'track_stock' => $track,
                    'is_featured' => in_array($name, ['Chicken Momo', 'Butter Chicken', 'Chicken Biryani'], true),
                    'sort_order' => 0,
                ],
            );
            if (! $product->image_path || Str::startsWith($product->image_path, '/images/demo-products/')) {
                $product->update(['image_path' => '/images/product-photos/'.Str::slug($name).'.jpg']);
            }
            $result[$name] = $product;
        }

        return $result;
    }

    private function seedModifiers(Tenant $tenant, array $products): void
    {
        $spice = ModifierGroup::query()->create([
            'tenant_id' => $tenant->id,
            'product_id' => $products['Chicken Biryani']->id,
            'name' => 'Spice level',
            'selection_type' => 'single',
            'is_required' => true,
            'min_selections' => 1,
            'max_selections' => 1,
        ]);

        foreach ([['Mild', 0], ['Medium', 0], ['Hot', 0]] as $index => [$name, $price]) {
            Modifier::query()->create([
                'tenant_id' => $tenant->id,
                'modifier_group_id' => $spice->id,
                'name' => $name,
                'price' => $price,
                'is_available' => true,
                'sort_order' => $index,
            ]);
        }

        $extras = ModifierGroup::query()->create([
            'tenant_id' => $tenant->id,
            'product_id' => $products['Margherita Pizza']->id,
            'name' => 'Add extras',
            'selection_type' => 'multiple',
            'is_required' => false,
            'min_selections' => 0,
            'max_selections' => 3,
        ]);

        foreach ([['Extra cheese', 80], ['Extra veggies', 50], ['Chilli flakes', 0]] as $index => [$name, $price]) {
            Modifier::query()->create([
                'tenant_id' => $tenant->id,
                'modifier_group_id' => $extras->id,
                'name' => $name,
                'price' => $price,
                'is_available' => true,
                'sort_order' => $index,
            ]);
        }

        foreach (['Margherita Pizza', 'Chicken BBQ Pizza'] as $name) {
            foreach ([['Regular', 0, true], ['Large', 200, false]] as $index => [$variant, $price, $default]) {
                ProductVariant::query()->create([
                    'tenant_id' => $tenant->id,
                    'product_id' => $products[$name]->id,
                    'name' => $variant,
                    'sku' => strtoupper(Str::slug($name, '')).'-'.strtoupper(Str::slug($variant, '')),
                    'price' => $products[$name]->price + $price,
                    'cost_price' => $products[$name]->cost_price,
                    'is_default' => $default,
                    'is_available' => true,
                    'sort_order' => $index,
                ]);
            }
        }

        foreach (['Chicken Momo', 'Veg Momo'] as $name) {
            foreach ([['Steamed', 0, true], ['Fried', 30, false]] as $index => [$variant, $price, $default]) {
                ProductVariant::query()->create([
                    'tenant_id' => $tenant->id,
                    'product_id' => $products[$name]->id,
                    'name' => $variant,
                    'sku' => strtoupper(Str::slug($name, '')).'-'.strtoupper(Str::slug($variant, '')),
                    'price' => $products[$name]->price + $price,
                    'cost_price' => $products[$name]->cost_price,
                    'is_default' => $default,
                    'is_available' => true,
                    'sort_order' => $index,
                ]);
            }
        }
    }

    private function seedFloor(Tenant $tenant, array $branches): array
    {
        $tables = [];

        foreach ($branches as $branch) {
            $areas = [
                ['Main Hall', 0],
                ['Terrace', 1],
                ['Private Room', 2],
            ];

            $createdAreas = [];

            foreach ($areas as [$name, $sort]) {
                $createdAreas[$name] = DiningArea::query()->create([
                    'tenant_id' => $tenant->id,
                    'branch_id' => $branch->id,
                    'name' => $name,
                    'description' => $name === 'Terrace' ? 'Open-air seating with garden views.' : null,
                    'sort_order' => $sort,
                    'is_active' => true,
                ]);
            }

            $number = 1;

            foreach (['Main Hall' => 6, 'Terrace' => 4, 'Private Room' => 2] as $area => $count) {
                for ($i = 0; $i < $count; $i++) {
                    $tables[] = RestaurantTable::query()->create([
                        'tenant_id' => $tenant->id,
                        'branch_id' => $branch->id,
                        'dining_area_id' => $createdAreas[$area]->id,
                        'number' => (string) $number,
                        'name' => $area.' '.$number,
                        'capacity' => $area === 'Private Room' ? 8 : ($number % 3 === 0 ? 6 : 4),
                        'status' => 'available',
                    ]);
                    $number++;
                }
            }
        }

        return $tables;
    }

    private function seedCustomers(Tenant $tenant): array
    {
        $customers = [
            ['Priya Shrestha', '9801112233', 'priya@example.com', 320],
            ['Rohan Mehta', '9812223344', 'rohan@example.com', 180],
            ['Anisha Rai', '9823334455', 'anisha@example.com', 260],
            ['Kiran Basnet', '9834445566', 'kiran@example.com', 90],
            ['Maya Tamang', '9845556677', 'maya@example.com', 410],
            ['Sujit Koirala', '9856667788', 'sujit@example.com', 130],
            ['Laxmi Poudel', '9867778899', 'laxmi@example.com', 220],
            ['Deepak Joshi', '9878889900', 'deepak@example.com', 60],
        ];

        return collect($customers)->map(fn (array $row) => Customer::query()->create([
            'tenant_id' => $tenant->id,
            'name' => $row[0],
            'phone' => $row[1],
            'email' => $row[2],
            'loyalty_points' => $row[3],
            'total_orders' => random_int(1, 12),
            'total_spent' => random_int(1200, 9000),
            'last_order_at' => now()->subDays(random_int(1, 20)),
        ]))->all();
    }

    private function seedInventory(Tenant $tenant, array $branches, array $products): array
    {
        foreach ([['Kilogram', 'kg'], ['Gram', 'g'], ['Litre', 'l'], ['Piece', 'pcs'], ['Plate', 'plate']] as [$name, $abbr]) {
            Unit::query()->updateOrCreate(['abbreviation' => $abbr], ['name' => $name]);
        }

        $ingredients = [
            ['Chicken', 'kg', 8, 450],
            ['Buff Meat', 'kg', 6, 520],
            ['Basmati Rice', 'kg', 15, 95],
            ['All Purpose Flour', 'kg', 10, 70],
            ['Paneer', 'kg', 5, 650],
            ['Tomato', 'kg', 8, 80],
            ['Onion', 'kg', 10, 65],
            ['Butter', 'kg', 4, 900],
            ['Milk', 'l', 12, 110],
            ['Coffee Beans', 'kg', 2, 1800],
            ['Mango Pulp', 'l', 3, 450],
            ['Cooking Oil', 'l', 10, 220],
            ['Mixed Spices', 'kg', 2, 1200],
            ['Mozzarella Cheese', 'kg', 4, 1100],
        ];

        $result = [];

        foreach ($ingredients as [$name, $unit, $stock, $cost]) {
            $ingredient = Ingredient::query()->updateOrCreate(
                ['tenant_id' => $tenant->id, 'name' => $name],
                ['unit' => $unit, 'reorder_level' => 3, 'cost_per_unit' => $cost, 'is_active' => true],
            );

            $result[$name] = $ingredient;

            foreach ($branches as $branch) {
                InventoryStock::query()->updateOrCreate(
                    ['tenant_id' => $tenant->id, 'branch_id' => $branch->id, 'ingredient_id' => $ingredient->id],
                    ['quantity' => $stock, 'avg_cost' => $cost],
                );

                StockMovement::query()->create([
                    'tenant_id' => $tenant->id,
                    'branch_id' => $branch->id,
                    'ingredient_id' => $ingredient->id,
                    'type' => 'opening',
                    'quantity' => $stock,
                    'unit_cost' => $cost,
                    'notes' => 'Opening stock',
                    'created_at' => now()->subDays(30),
                ]);
            }
        }

        $recipes = [
            ['Chicken Momo', [['All Purpose Flour', 0.18], ['Chicken', 0.12], ['Onion', 0.04], ['Mixed Spices', 0.005]]],
            ['Veg Momo', [['All Purpose Flour', 0.18], ['Paneer', 0.06], ['Onion', 0.05], ['Mixed Spices', 0.004]]],
            ['Butter Chicken', [['Chicken', 0.22], ['Butter', 0.04], ['Tomato', 0.12], ['Mixed Spices', 0.008]]],
            ['Chicken Biryani', [['Chicken', 0.2], ['Basmati Rice', 0.18], ['Onion', 0.06], ['Mixed Spices', 0.006]]],
            ['Margherita Pizza', [['All Purpose Flour', 0.2], ['Tomato', 0.1], ['Mozzarella Cheese', 0.12]]],
        ];

        foreach ($recipes as [$productName, $rows]) {
            $recipe = Recipe::query()->create([
                'tenant_id' => $tenant->id,
                'product_id' => $products[$productName]->id,
                'name' => $productName.' recipe',
                'yield_quantity' => 1,
                'instructions' => 'Follow the standard kitchen preparation card.',
                'version' => 1,
                'is_active' => true,
            ]);

            foreach ($rows as [$ingredient, $quantity]) {
                RecipeItem::query()->create([
                    'tenant_id' => $tenant->id,
                    'recipe_id' => $recipe->id,
                    'ingredient_id' => $result[$ingredient]->id,
                    'quantity' => $quantity,
                    'unit' => $result[$ingredient]->unit,
                ]);
            }
        }

        $suppliers = [
            ['Kathmandu Fresh Produce', 'Prakash Shrestha', '9801234567', 'fresh@kgp.test', 'Net 15'],
            ['Everest Dairy Supply', 'Sunita Rai', '9812345670', 'orders@everestdairy.test', 'Net 7'],
            ['Himalayan Dry Goods', 'Bishal Gurung', '9823456781', 'sales@himalayandry.test', 'Net 30'],
        ];

        $supplierModels = [];

        foreach ($suppliers as [$name, $contact, $phone, $email, $terms]) {
            $supplierModels[] = Supplier::query()->create([
                'tenant_id' => $tenant->id,
                'name' => $name,
                'contact_name' => $contact,
                'phone' => $phone,
                'email' => $email,
                'payment_terms' => $terms,
                'is_active' => true,
            ]);
        }

        $po = PurchaseOrder::query()->create([
            'tenant_id' => $tenant->id,
            'branch_id' => $branches[0]->id,
            'supplier_id' => $supplierModels[0]->id,
            'number' => 'PO-'.now()->format('Ymd').'-001',
            'status' => 'received',
            'ordered_at' => now()->subDays(5),
            'received_at' => now()->subDays(4),
            'subtotal' => 16800,
            'tax_amount' => 2184,
            'total' => 18984,
            'notes' => 'Weekly produce replenishment.',
            'created_by' => null,
        ]);

        foreach ([['Chicken', 20, 450], ['Tomato', 15, 80], ['Onion', 20, 65]] as [$name, $quantity, $cost]) {
            PurchaseOrderItem::query()->create([
                'tenant_id' => $tenant->id,
                'purchase_order_id' => $po->id,
                'ingredient_id' => $result[$name]->id,
                'quantity' => $quantity,
                'unit_cost' => $cost,
                'received_quantity' => $quantity,
            ]);
        }

        WastageRecord::query()->create([
            'tenant_id' => $tenant->id,
            'branch_id' => $branches[0]->id,
            'ingredient_id' => $result['Tomato']->id,
            'quantity' => 2.5,
            'reason' => 'Spoiled in storage',
            'cost' => 200,
            'recorded_by' => null,
            'created_at' => now()->subDays(1),
        ]);

        return $result;
    }

    private function seedSettings(Tenant $tenant, Branch $branch): void
    {
        $settings = [
            ['general', 'restaurant_name', $tenant->name],
            ['general', 'phone', $tenant->phone],
            ['general', 'email', $tenant->owner_email],
            ['general', 'address', $tenant->address],
            ['general', 'currency', 'NPR'],
            ['general', 'timezone', 'Asia/Kathmandu'],
            ['tax', 'tax_inclusive', false],
            ['tax', 'default_tax_rate', 13],
            ['tax', 'service_charge_percent', 0],
            ['receipt', 'header', 'Spice Garden · Kathmandu'],
            ['receipt', 'footer', 'Thank you for dining with us.'],
            ['receipt', 'show_logo', true],
            ['receipt', 'show_tax', true],
            ['receipt', 'paper_size', '80mm'],
            ['qr', 'enabled', true],
            ['qr', 'require_customer_phone', true],
            ['qr', 'payment_methods', ['cash', 'esewa', 'khalti', 'fonepay']],
            ['notifications', 'email', true],
            ['notifications', 'in_app', true],
        ];

        foreach ($settings as [$group, $key, $value]) {
            RestaurantSetting::query()->updateOrCreate(
                ['tenant_id' => $tenant->id, 'branch_id' => null, 'key' => $key],
                ['group' => $group, 'value' => $value],
            );
        }

        RestaurantSetting::query()->updateOrCreate(
            ['tenant_id' => $tenant->id, 'branch_id' => $branch->id, 'key' => 'opening_hours'],
            ['group' => 'general', 'value' => $branch->opening_hours],
        );
    }

    private function seedOrders(Tenant $tenant, Branch $thamel, Branch $lakeside, array $products, array $tables, array $customers, User $owner, User $cashier, User $waiter, Shift $shift): void
    {
        $service = app(OrderService::class);
        $menu = [
            ['Chicken Momo', 2], ['Chicken Biryani', 1], ['Butter Chicken', 1], ['Masala Tea', 2],
            ['Margherita Pizza', 1], ['Chicken BBQ Pizza', 1], ['Classic Beef Burger', 1], ['Cappuccino', 2],
            ['Dal Bhat Set', 1], ['Grilled Trout', 1], ['Mango Lassi', 2], ['Chocolate Brownie', 1],
        ];

        $thamelTables = array_values(array_filter($tables, fn (RestaurantTable $table) => $table->branch_id === $thamel->id));
        $lakesideTables = array_values(array_filter($tables, fn (RestaurantTable $table) => $table->branch_id === $lakeside->id));

        $plans = [
            ['completed', 'dine_in', 0, 'paid'],
            ['completed', 'takeaway', 0, 'paid'],
            ['completed', 'delivery', 0, 'paid'],
            ['completed', 'dine_in', 1, 'paid'],
            ['completed', 'dine_in', 0, 'paid'],
            ['completed', 'takeaway', 0, 'paid'],
            ['completed', 'dine_in', 2, 'paid'],
            ['completed', 'dine_in', 0, 'paid'],
            ['ready', 'dine_in', 0, 'unpaid'],
            ['preparing', 'dine_in', 1, 'unpaid'],
            ['confirmed', 'takeaway', 0, 'unpaid'],
            ['pending', 'delivery', 0, 'unpaid'],
            ['pending', 'dine_in', 2, 'unpaid'],
            ['served', 'dine_in', 0, 'paid'],
            ['cancelled', 'dine_in', 1, 'unpaid'],
            ['completed', 'dine_in', 0, 'paid'],
            ['completed', 'dine_in', 0, 'paid'],
            ['completed', 'takeaway', 0, 'paid'],
        ];

        foreach ($plans as $index => [$status, $type, $dayOffset, $paymentStatus]) {
            $branch = $index % 4 === 0 ? $lakeside : $thamel;
            $tableList = $branch->id === $thamel->id ? $thamelTables : $lakesideTables;
            $table = $type === 'dine_in' ? $tableList[$index % count($tableList)] : null;
            $customer = $customers[$index % count($customers)];
            $itemCount = 2 + ($index % 4);
            $items = [];
            $used = [];

            for ($i = 0; $i < $itemCount; $i++) {
                $menuItem = $menu[($index + $i) % count($menu)];
                $name = $menuItem[0];

                if (isset($used[$name])) {
                    continue;
                }

                $used[$name] = true;
                $items[] = [
                    'product_id' => $products[$name]->id,
                    'quantity' => $menuItem[1],
                    'notes' => $i === 0 && $index % 5 === 0 ? 'No coriander, please.' : null,
                ];
            }

            $order = $service->create($tenant->id, $branch->id, [
                'type' => $type,
                'source' => $type === 'dine_in' ? 'pos' : ($index % 3 === 0 ? 'qr' : 'pos'),
                'table_id' => $table?->id,
                'customer_id' => $customer?->id,
                'waiter_id' => $type === 'dine_in' ? $waiter->id : null,
                'shift_id' => $branch->id === $thamel->id ? $shift->id : null,
                'items' => $items,
                'notes' => $index % 6 === 0 ? 'Birthday celebration — bring dessert with candle.' : null,
                'allow_occupied_table' => true,
            ], $cashier);

            $date = now()->subDays($dayOffset)->setTime(11 + ($index % 10), ($index * 7) % 60);

            if ($status === 'completed') {
                $service->checkout($order, [[
                    'method' => $index % 3 === 0 ? 'card' : 'cash',
                    'amount' => (float) $order->total,
                    'tendered' => $index % 3 === 0 ? null : (float) $order->total + 100,
                ]], $cashier);
            } elseif (in_array($status, ['served', 'ready', 'preparing', 'confirmed'], true)) {
                $service->transition($order, 'confirmed', $cashier);

                if (in_array($status, ['served', 'ready', 'preparing'], true)) {
                    $service->transition($order, 'preparing', $cashier);
                }

                if (in_array($status, ['served', 'ready'], true)) {
                    $service->transition($order, 'ready', $cashier);
                }

                if ($status === 'served') {
                    $service->transition($order, 'served', $cashier);
                }
            } elseif ($status === 'cancelled') {
                $service->cancel($order, 'Guest changed their mind before preparation started.', $cashier);
            }

            $order->refresh();
            $order->created_at = $date->copy()->subMinutes(30);
            $order->placed_at = $date->copy()->subMinutes(30);
            $order->updated_at = $date;

            if ($status === 'completed') {
                $order->completed_at = $date;
            }

            $order->save();

            OrderPayment::query()->where('order_id', $order->id)->update([
                'paid_at' => $date,
                'created_at' => $date,
                'updated_at' => $date,
            ]);
        }
    }

    private function seedInvoices(Tenant $tenant, Subscription $subscription, SubscriptionPlan $plan): void
    {
        for ($i = 3; $i >= 1; $i--) {
            $issued = now()->subMonths($i)->startOfMonth();
            $invoice = SubscriptionInvoice::query()->create([
                'tenant_id' => $tenant->id,
                'subscription_id' => $subscription->id,
                'number' => 'INV-'.$issued->format('Ym').'-'.str_pad((string) $tenant->id, 4, '0', STR_PAD_LEFT),
                'amount' => $plan->monthly_price,
                'tax_amount' => 0,
                'total' => $plan->monthly_price,
                'currency' => 'NPR',
                'status' => 'paid',
                'issued_at' => $issued,
                'due_at' => $issued->copy()->addDays(7),
                'paid_at' => $issued->copy()->addDays(2),
                'line_items' => [['description' => $plan->name.' plan — monthly', 'amount' => (float) $plan->monthly_price]],
            ]);

            PlatformPayment::query()->create([
                'tenant_id' => $tenant->id,
                'subscription_id' => $subscription->id,
                'subscription_invoice_id' => $invoice->id,
                'reference' => 'PLT-'.$issued->format('Ym').'-'.$tenant->id,
                'amount' => $plan->monthly_price,
                'currency' => 'NPR',
                'method' => $i % 2 === 0 ? 'bank_transfer' : 'esewa',
                'status' => 'paid',
                'paid_at' => $issued->copy()->addDays(2),
            ]);
        }

        SubscriptionInvoice::query()->create([
            'tenant_id' => $tenant->id,
            'subscription_id' => $subscription->id,
            'number' => 'INV-'.now()->format('Ym').'-'.str_pad((string) $tenant->id, 4, '0', STR_PAD_LEFT),
            'amount' => $plan->monthly_price,
            'tax_amount' => 0,
            'total' => $plan->monthly_price,
            'currency' => 'NPR',
            'status' => 'open',
            'issued_at' => now(),
            'due_at' => now()->addDays(7),
            'line_items' => [['description' => $plan->name.' plan — monthly', 'amount' => (float) $plan->monthly_price]],
        ]);
    }

    private function seedPlatformPayments(Tenant $tenant, Subscription $subscription): void
    {
        PlatformPayment::query()->create([
            'tenant_id' => $tenant->id,
            'subscription_id' => $subscription->id,
            'reference' => 'PLT-PENDING-'.$tenant->id,
            'amount' => 6500,
            'currency' => 'NPR',
            'method' => 'bank_transfer',
            'status' => 'pending',
            'gateway' => 'nabil_bank',
            'meta' => ['note' => 'Awaiting bank reconciliation'],
        ]);
    }

    private function seedSupport(Tenant $tenant, User $owner, User $admin): void
    {
        $tickets = [
            ['Receipt printer not printing item modifiers', 'The 80mm receipt in the Thamel branch is missing modifier lines for pizza extras.', 'technical', 'high', 'in_progress'],
            ['Request to add a third branch', 'We are opening a new outlet in Boudha next month and need to add it to our workspace.', 'billing', 'medium', 'open'],
            ['Kitchen display unreadable on older tablet', 'The ticket text is too small on our 10-inch kitchen tablet.', 'technical', 'medium', 'resolved'],
            ['Monthly invoice clarification', 'The latest invoice includes a prorated plan change that we would like explained.', 'billing', 'low', 'closed'],
        ];

        foreach ($tickets as $index => [$subject, $description, $category, $priority, $status]) {
            $ticket = SupportTicket::query()->create([
                'tenant_id' => $tenant->id,
                'created_by' => $owner->id,
                'assigned_to' => $index % 2 === 0 ? $admin->id : null,
                'subject' => $subject,
                'description' => $description,
                'category' => $category,
                'priority' => $priority,
                'status' => $status,
                'resolved_at' => in_array($status, ['resolved', 'closed'], true) ? now()->subDays($index) : null,
            ]);

            SupportTicketReply::query()->create([
                'support_ticket_id' => $ticket->id,
                'user_id' => $admin->id,
                'body' => 'Thanks for reaching out. Our support team is reviewing this and will update you shortly.',
                'is_internal' => false,
            ]);

            if ($index === 0) {
                SupportTicketReply::query()->create([
                    'support_ticket_id' => $ticket->id,
                    'user_id' => $admin->id,
                    'body' => 'Reproduced on 80mm Epson TM-T82. Escalating to the POS team.',
                    'is_internal' => true,
                ]);
            }
        }
    }

    private function seedNotifications(Tenant $tenant, array $users): void
    {
        $items = [
            ['New order received', 'Order ORD-'.now()->format('Ymd').'-A1B2C has been placed from the Thamel QR menu.', 'order'],
            ['Low stock alert', 'Tomato stock is below the reorder level at Spice Garden · Thamel.', 'inventory'],
            ['Subscription renewal', 'Your Business plan renews in 12 days. Manage billing to update payment details.', 'billing'],
        ];

        foreach ($users as $user) {
            foreach ($items as [$title, $message, $type]) {
                $user->notify(new InAppNotification($title, $message, $type));
            }
        }
    }

    private function seedAuditLogs(Tenant $tenant, User $owner, User $admin): void
    {
        $logs = [
            ['tenant.approved', 'Restaurant workspace approved', $owner, now()->subMonths(3)],
            ['plan.changed', 'Subscription changed to Business plan', $owner, now()->subMonth()],
            ['branch.created', 'Lakeside branch created', $admin, now()->subWeeks(3)],
            ['staff.invited', 'Cashier invited to Thamel branch', $owner, now()->subDays(6)],
            ['impersonation.started', 'Support impersonation started for ticket #1', $admin, now()->subDays(2)],
        ];

        foreach ($logs as [$action, $description, $user, $at]) {
            AuditLog::query()->create([
                'tenant_id' => $tenant->id,
                'user_id' => $user->id,
                'action' => $action,
                'description' => $description,
                'ip_address' => '127.0.0.1',
                'user_agent' => 'GOSIKA RMS demo seeder',
                'meta' => ['source' => 'seeder'],
                'created_at' => $at,
            ]);
        }
    }

    private function seedPlatformSettings(): void
    {
        $settings = [
            ['company_name', 'GOSIKA INFOSYS PVT. LTD.', 'company'],
            ['support_email', 'support@gosika.com', 'company'],
            ['support_phone', '+977-1-4000000', 'company'],
            ['default_trial_days', 14, 'subscription'],
            ['grace_period_days', 7, 'subscription'],
            ['invoice_due_days', 7, 'subscription'],
            ['payment_methods', ['bank_transfer', 'esewa', 'khalti', 'fonepay'], 'payments'],
            ['email_from_name', 'GOSIKA RMS', 'email'],
            ['email_from_address', 'billing@gosika.com', 'email'],
            ['notify_on_signup', true, 'notifications'],
            ['notify_on_payment', true, 'notifications'],
        ];

        foreach ($settings as [$key, $value, $group]) {
            PlatformSetting::query()->updateOrCreate(['key' => $key], ['value' => $value, 'group' => $group]);
        }
    }
}
