<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\Branch;
use App\Models\Role;
use App\Models\SubscriptionPlan;
use App\Models\Tenant;
use App\Models\User;
use Database\Seeders\BusinessModuleSeeder;
use Database\Seeders\PermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class BusinessModuleFoundationTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(PermissionSeeder::class);
        $this->seed(BusinessModuleSeeder::class);
    }

    private function createTenantOwner(string $slug = 'acme-shop'): array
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
            'tenant_id' => $tenant->id,
            'name' => 'Main Branch',
            'code' => 'MAIN',
            'slug' => 'main',
            'is_active' => true,
        ]);

        $plan = SubscriptionPlan::query()->create([
            'name' => 'Standard',
            'slug' => "standard-{$slug}",
            'monthly_price' => 1000,
            'yearly_price' => 10000,
            'currency' => 'NPR',
            'is_active' => true,
            'features_configured' => false,
        ]);

        $tenant->subscriptions()->create([
            'subscription_plan_id' => $plan->id,
            'billing_cycle' => 'monthly',
            'status' => 'active',
            'starts_at' => now()->subDay(),
            'ends_at' => now()->addMonth(),
            'amount' => 1000,
            'currency' => 'NPR',
        ]);

        $role = Role::query()->withoutGlobalScope('tenant')->create([
            'tenant_id' => $tenant->id,
            'name' => 'Owner',
            'slug' => 'owner',
            'is_system' => true,
        ]);

        $user = User::query()->create([
            'tenant_id' => $tenant->id,
            'name' => 'Owner User',
            'email' => "owner@{$slug}.test",
            'password' => bcrypt('password'),
            'is_active' => true,
        ]);
        $user->roles()->attach($role->id, ['tenant_id' => $tenant->id]);
        $user->branches()->attach($branch->id, ['tenant_id' => $tenant->id]);

        return [$tenant, $branch, $user];
    }

    public function test_categories_and_default_restaurant_modules_are_returned(): void
    {
        [, , $user] = $this->createTenantOwner();

        $this->actingAs($user, 'sanctum')
            ->getJson('/api/v1/business/categories')
            ->assertOk()
            ->assertJsonCount(14, 'data');

        $this->actingAs($user, 'sanctum')
            ->getJson('/api/v1/business/profile')
            ->assertOk()
            ->assertJsonPath('data.onboarding_completed', false)
            ->assertJsonFragment(['restaurant']);
    }

    public function test_onboarding_configures_general_store_and_enforces_module_dependencies(): void
    {
        [, , $user] = $this->createTenantOwner('nepal-mart');

        // Missing required fields rejected with 422
        $this->actingAs($user, 'sanctum')
            ->postJson('/api/v1/business/onboarding', [
                'business_type_code' => 'general_store',
                'legal_name' => 'Nepal Mart Pvt. Ltd.',
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['registration_number', 'pan_number', 'vat_registered', 'phone', 'address', 'city']);

        $this->actingAs($user, 'sanctum')
            ->postJson('/api/v1/business/onboarding', [
                'business_type_code' => 'general_store',
                'legal_name' => 'Nepal Mart Pvt. Ltd.',
                'registration_number' => 'OCR-12345',
                'pan_number' => '123456789',
                'vat_registered' => true,
                'vat_number' => '123456789',
                'phone' => '+9779800000000',
                'address' => 'Gramthan-07',
                'city' => 'Netachowk',
            ])
            ->assertOk()
            ->assertJsonPath('data.profile.business_type.code', 'general_store')
            ->assertJsonFragment(['retail']);

        // Cannot disable core module
        $this->actingAs($user, 'sanctum')
            ->putJson('/api/v1/business/modules/core', ['enabled' => false])
            ->assertStatus(422);

        // Cannot disable catalog while retail/inventory/sales depend on it
        $this->actingAs($user, 'sanctum')
            ->putJson('/api/v1/business/modules/catalog', ['enabled' => false])
            ->assertStatus(422);

        // Can enable compatible optional module
        $this->actingAs($user, 'sanctum')
            ->putJson('/api/v1/business/modules/wholesale', ['enabled' => true])
            ->assertOk()
            ->assertJsonFragment(['wholesale']);
    }

    public function test_branch_pos_profile_is_tenant_isolated(): void
    {
        [, $branchA, $userA] = $this->createTenantOwner('store-a');
        [, $branchB] = $this->createTenantOwner('store-b');

        $this->actingAs($userA, 'sanctum')
            ->putJson("/api/v1/business/branches/{$branchA->id}/pos-profile", [
                'pos_mode' => 'retail',
                'barcode_enabled' => true,
                'tax_mode' => 'inclusive',
                'allow_credit_sale' => true,
                'printer_paper_size' => '80mm',
            ])
            ->assertOk()
            ->assertJsonPath('data.pos_mode', 'retail')
            ->assertJsonPath('data.tax_mode', 'inclusive');

        // Cross-tenant branch access denied
        $this->actingAs($userA, 'sanctum')
            ->putJson("/api/v1/business/branches/{$branchB->id}/pos-profile", [
                'pos_mode' => 'retail',
            ])
            ->assertStatus(404);
    }

    public function test_platform_admin_can_manage_categories_modules_and_view_health(): void
    {
        $admin = User::query()->create([
            'name' => 'Platform Admin',
            'email' => 'platform@gosika.test',
            'password' => bcrypt('password'),
            'is_platform_admin' => true,
            'is_active' => true,
        ]);

        $this->actingAs($admin, 'sanctum')
            ->getJson('/api/v1/platform/business-categories')
            ->assertOk()
            ->assertJsonCount(14, 'data');

        $this->actingAs($admin, 'sanctum')
            ->getJson('/api/v1/platform/modules')
            ->assertOk()
            ->assertJsonFragment(['module_key' => 'retail']);

        $this->actingAs($admin, 'sanctum')
            ->patchJson('/api/v1/platform/modules/fashion', [
                'status' => 'available',
            ])
            ->assertOk()
            ->assertJsonPath('data.status', 'available');

        $this->actingAs($admin, 'sanctum')
            ->getJson('/api/v1/platform/system-health')
            ->assertOk()
            ->assertJsonPath('data.status', 'healthy');
    }
}
