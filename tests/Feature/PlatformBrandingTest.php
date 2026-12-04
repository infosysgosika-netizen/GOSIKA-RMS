<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class PlatformBrandingTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->fakeTransactionalEmailTransport();
        $this->seed(DatabaseSeeder::class);
        Storage::fake('public');
        $admin = User::query()->where('email', 'admin@gosika.test')->firstOrFail();
        $this->actingAs($admin);
    }

    public function test_super_admin_can_upload_and_publish_the_company_logo(): void
    {
        $response = $this->postJson('/api/v1/platform/settings/logo', [
            'logo' => UploadedFile::fake()->image('company-logo.png'),
        ]);

        $response->assertOk()
            ->assertJsonPath('success', true);

        $logoUrl = $response->json('data.logo_url');
        $logoPath = str_replace('/storage/', '', $logoUrl);

        Storage::disk('public')->assertExists($logoPath);

        $this->getJson('/api/v1/public/branding')
            ->assertOk()
            ->assertJsonPath('data.logo_url', $logoUrl);

        $this->getJson('/api/v1/platform/settings')
            ->assertOk()
            ->assertJsonPath('data.company.logo_url', $logoUrl);
    }

    public function test_super_admin_can_reset_the_company_logo_to_the_default(): void
    {
        $this->postJson('/api/v1/platform/settings/logo', [
            'logo' => UploadedFile::fake()->image('company-logo.png'),
        ])->assertOk();

        $logoPath = str_replace('/storage/', '', $this->getJson('/api/v1/public/branding')->json('data.logo_url'));

        $this->deleteJson('/api/v1/platform/settings/logo')
            ->assertOk()
            ->assertJsonPath('data.logo_url', null);

        Storage::disk('public')->assertMissing($logoPath);
        $this->getJson('/api/v1/platform/settings')
            ->assertOk()
            ->assertJsonPath('data.company.logo_url', null);
    }

    public function test_public_branding_does_not_expose_platform_settings(): void
    {
        $response = $this->getJson('/api/v1/public/branding');

        $response->assertOk()
            ->assertExactJson([
                'success' => true,
                'message' => 'OK',
                'data' => ['logo_url' => null],
            ]);
    }

    public function test_restaurant_staff_cannot_change_the_platform_logo(): void
    {
        $owner = User::query()->where('email', 'owner@spicegarden.test')->firstOrFail();
        $this->actingAs($owner)
            ->postJson('/api/v1/platform/settings/logo', [
                'logo' => UploadedFile::fake()->image('company-logo.png'),
            ])
            ->assertForbidden();
    }
}
