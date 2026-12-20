<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\Branch;
use App\Models\Category;
use App\Models\Product;
use App\Models\ProductVariant;
use App\Models\Role;
use App\Models\SubscriptionPlan;
use App\Models\Tenant;
use App\Models\User;
use Database\Seeders\BusinessModuleSeeder;
use Database\Seeders\PermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class SharedCatalogExtensionsTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(PermissionSeeder::class);
        $this->seed(BusinessModuleSeeder::class);
    }

    private function createTenantOwner(string $slug): array
    {
        $tenant = Tenant::query()->create([
            'name' => ucfirst($slug),
            'slug' => $slug,
            'owner_name' => 'Owner',
            'owner_email' => "owner@{$slug}.test",
            'currency' => 'NPR',
            'timezone' => 'Asia/Kathmandu',
            'status' => 'active',
        ]);
        $branch = Branch::query()->withoutGlobalScope('tenant')->create([
            'tenant_id' => $tenant->id, 'name' => 'Main', 'code' => 'MAIN', 'slug' => 'main', 'is_active' => true,
        ]);
        $plan = SubscriptionPlan::query()->create([
            'name' => 'Pro', 'slug' => "pro-{$slug}", 'monthly_price' => 2000, 'yearly_price' => 20000, 'currency' => 'NPR', 'is_active' => true, 'features_configured' => false,
        ]);
        $tenant->subscriptions()->create([
            'subscription_plan_id' => $plan->id, 'billing_cycle' => 'monthly', 'status' => 'active', 'starts_at' => now()->subDay(), 'ends_at' => now()->addMonth(), 'amount' => 2000, 'currency' => 'NPR',
        ]);
        $role = Role::query()->withoutGlobalScope('tenant')->create([
            'tenant_id' => $tenant->id, 'name' => 'Owner', 'slug' => 'owner', 'is_system' => true,
        ]);
        $user = User::query()->create([
            'tenant_id' => $tenant->id, 'name' => 'Owner', 'email' => "owner@{$slug}.test", 'password' => bcrypt('password'), 'is_active' => true,
        ]);
        $user->roles()->attach($role->id, ['tenant_id' => $tenant->id]);
        $user->branches()->attach($branch->id, ['tenant_id' => $tenant->id]);

        return [$tenant, $branch, $user];
    }

    public function test_brands_attributes_conversions_barcodes_and_pricing(): void
    {
        [$tenant, , $user] = $this->createTenantOwner('retail-a');
        $category = Category::query()->withoutGlobalScope('tenant')->create([
            'tenant_id' => $tenant->id, 'name' => 'Beverages', 'slug' => 'beverages',
        ]);
        $product = Product::query()->withoutGlobalScope('tenant')->create([
            'tenant_id' => $tenant->id, 'category_id' => $category->id, 'name' => 'Mineral Water', 'slug' => 'mineral-water', 'price' => 25, 'cost_price' => 15, 'product_type' => 'physical', 'track_stock' => true,
        ]);
        $variant = ProductVariant::query()->withoutGlobalScope('tenant')->create([
            'tenant_id' => $tenant->id, 'product_id' => $product->id, 'name' => '1 Litre', 'sku' => 'MW-1L', 'barcode' => '8901234567890', 'price' => 25, 'cost_price' => 15,
        ]);

        $this->actingAs($user, 'sanctum')
            ->postJson('/api/v1/catalog/brands', ['name' => 'Himalayan'])
            ->assertCreated();

        $this->actingAs($user, 'sanctum')
            ->postJson('/api/v1/catalog/attributes', ['name' => 'Size', 'values' => ['S', 'M', 'L']])
            ->assertCreated()
            ->assertJsonCount(3, 'data.values');

        $this->actingAs($user, 'sanctum')
            ->postJson('/api/v1/catalog/unit-conversions', [
                'from_unit_code' => 'box', 'to_unit_code' => 'pcs', 'factor' => 12,
            ])
            ->assertCreated();

        $this->actingAs($user, 'sanctum')
            ->getJson('/api/v1/catalog/barcode-lookup?barcode=8901234567890')
            ->assertOk()
            ->assertJsonPath('data.variant.id', $variant->id)
            ->assertJsonPath('data.matched_by', 'variant_barcode');

        $this->actingAs($user, 'sanctum')
            ->postJson('/api/v1/catalog/prices', [
                'product_id' => $product->id,
                'product_variant_id' => $variant->id,
                'price_tier' => 'wholesale',
                'min_qty' => 12,
                'price' => 20,
            ])
            ->assertCreated();
    }

    public function test_barcode_lookup_is_tenant_isolated(): void
    {
        [$tenantA] = $this->createTenantOwner('shop-a');
        [, , $userB] = $this->createTenantOwner('shop-b');
        $cat = Category::query()->withoutGlobalScope('tenant')->create([
            'tenant_id' => $tenantA->id, 'name' => 'General', 'slug' => 'general',
        ]);
        Product::query()->withoutGlobalScope('tenant')->create([
            'tenant_id' => $tenantA->id, 'category_id' => $cat->id, 'name' => 'Secret Item', 'slug' => 'secret-item', 'barcode' => '9999888877776', 'price' => 100,
        ]);

        $this->actingAs($userB, 'sanctum')
            ->getJson('/api/v1/catalog/barcode-lookup?barcode=9999888877776')
            ->assertStatus(404);
    }
}
