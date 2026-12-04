<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\RestaurantSetting;
use App\Models\Tenant;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class MediaUploadTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->fakeTransactionalEmailTransport();
        $this->seed(DatabaseSeeder::class);
        Storage::fake('public');
    }

    public function test_manager_can_upload_a_tenant_scoped_image_with_a_server_generated_extension(): void
    {
        $owner = User::query()->where('email', 'owner@spicegarden.test')->firstOrFail();
        Sanctum::actingAs($owner);
        $response = $this->postJson('/api/v1/uploads', [
            'folder' => 'products',
            'file' => UploadedFile::fake()->image('dish.jpg'),
        ]);

        $response->assertCreated();
        $path = $response->json('data.path');
        $this->assertStringStartsWith("tenants/{$owner->tenant_id}/products/", $path);
        $this->assertMatchesRegularExpression('/\.(jpe?g|png|webp|gif)$/i', $path);
        Storage::disk('public')->assertExists($path);
    }

    public function test_upload_rejects_non_images_and_users_without_the_folder_permission(): void
    {
        $owner = User::query()->where('email', 'owner@spicegarden.test')->firstOrFail();
        Sanctum::actingAs($owner);

        $this->postJson('/api/v1/uploads', [
            'folder' => 'products',
            'file' => UploadedFile::fake()->create('notes.txt', 10, 'text/plain'),
        ])->assertUnprocessable()->assertJsonValidationErrors('file');

        $waiter = User::query()->where('email', 'waiter@spicegarden.test')->firstOrFail();
        Sanctum::actingAs($waiter);

        $this->postJson('/api/v1/uploads', [
            'folder' => 'logos',
            'file' => UploadedFile::fake()->image('logo.png'),
        ])->assertForbidden();
    }

    public function test_restaurant_logo_upload_path_is_shared_with_public_menu(): void
    {
        $owner = User::query()->where('email', 'owner@spicegarden.test')->firstOrFail();
        $tenant = Tenant::query()->findOrFail($owner->tenant_id);
        Sanctum::actingAs($owner);
        $logoPath = "tenants/{$tenant->id}/logos/restaurant-logo.webp";

        $this->putJson('/api/v1/settings', [
            'restaurant' => ['logo_url' => $logoPath],
        ])
            ->assertOk()
            ->assertJsonPath('data.restaurant.logo_url', asset('storage/'.$logoPath));

        $this->assertDatabaseHas('tenants', [
            'id' => $tenant->id,
            'logo_path' => $logoPath,
        ]);

        $this->getJson('/api/v1/public/menu/spice-garden/thamel')
            ->assertOk()
            ->assertJsonPath('data.restaurant.logo_url', asset('storage/'.$logoPath));
    }

    public function test_platform_admin_can_upload_and_save_a_restaurant_logo_from_its_profile(): void
    {
        $admin = User::query()->where('email', 'admin@gosika.test')->firstOrFail();
        $tenant = Tenant::query()->where('slug', 'spice-garden')->firstOrFail();
        Sanctum::actingAs($admin);
        RestaurantSetting::query()->create([
            'tenant_id' => $tenant->id,
            'branch_id' => null,
            'group' => 'general',
            'key' => 'logo_url',
            'value' => 'https://images.example.test/old-logo.png',
        ]);

        $upload = $this->postJson("/api/v1/platform/restaurants/{$tenant->id}/uploads", [
            'file' => UploadedFile::fake()->image('restaurant-logo.png'),
        ])->assertCreated();

        $logoPath = $upload->json('data.path');
        $this->assertStringStartsWith("tenants/{$tenant->id}/logos/", $logoPath);
        Storage::disk('public')->assertExists($logoPath);

        $this->patchJson("/api/v1/platform/restaurants/{$tenant->id}", [
            'logo_url' => 'tenants/999/logos/other-restaurant.png',
        ])->assertUnprocessable()->assertJsonValidationErrors('logo_url');

        $this->patchJson("/api/v1/platform/restaurants/{$tenant->id}", [
            'logo_url' => $logoPath,
        ])
            ->assertOk()
            ->assertJsonPath('data.logo_url', asset('storage/'.$logoPath));

        $this->assertDatabaseHas('tenants', [
            'id' => $tenant->id,
            'logo_path' => $logoPath,
        ]);

        $this->getJson('/api/v1/public/menu/spice-garden/thamel')
            ->assertOk()
            ->assertJsonPath('data.restaurant.logo_url', asset('storage/'.$logoPath));

        $this->patchJson("/api/v1/platform/restaurants/{$tenant->id}", [
            'logo_url' => null,
        ])
            ->assertOk()
            ->assertJsonPath('data.logo_url', null);

        $this->assertNull(
            RestaurantSetting::query()
                ->where('tenant_id', $tenant->id)
                ->where('key', 'logo_url')
                ->value('value'),
        );
        $this->getJson('/api/v1/public/menu/spice-garden/thamel')
            ->assertOk()
            ->assertJsonPath('data.restaurant.logo_url', null);
    }

    public function test_public_menu_uses_a_legacy_restaurant_logo_setting_when_tenant_logo_is_empty(): void
    {
        $tenant = Tenant::query()->where('slug', 'spice-garden')->firstOrFail();
        $tenant->update(['logo_path' => null]);
        RestaurantSetting::query()->create([
            'tenant_id' => $tenant->id,
            'branch_id' => null,
            'group' => 'general',
            'key' => 'logo_url',
            'value' => 'https://images.example.test/restaurant.png',
        ]);

        $this->getJson('/api/v1/public/menu/spice-garden/thamel')
            ->assertOk()
            ->assertJsonPath('data.restaurant.logo_url', 'https://images.example.test/restaurant.png');
    }
}
