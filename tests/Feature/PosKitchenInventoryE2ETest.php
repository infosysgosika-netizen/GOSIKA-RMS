<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\Ingredient;
use App\Models\InventoryStock;
use App\Models\Product;
use App\Models\RestaurantTable;
use App\Models\Shift;
use App\Models\StockMovement;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class PosKitchenInventoryE2ETest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->fakeTransactionalEmailTransport();
        $this->seed(DatabaseSeeder::class);
    }

    public function test_seeded_products_use_existing_local_photos(): void
    {
        $products = Product::query()->withoutGlobalScope('tenant')->get();

        $this->assertCount(19, $products);

        foreach ($products as $product) {
            $this->assertStringStartsWith('/images/product-photos/', $product->image_path);
            $this->assertFileExists(public_path($product->image_path));
        }
    }

    public function test_end_to_end_pos_kitchen_checkout_stock_deduction_and_reporting_workflow(): void
    {
        $owner = User::query()->where('email', 'owner@spicegarden.test')->firstOrFail();
        $branchId = $owner->branches()->firstOrFail()->id;
        Sanctum::actingAs($owner);

        // Close any open demo shift first, then open a fresh cashier shift
        $existingShift = Shift::query()->where('branch_id', $branchId)->where('status', 'open')->first();
        if ($existingShift) {
            $this->withHeader('X-Branch-Id', (string) $branchId)
                ->postJson("/api/v1/shifts/{$existingShift->id}/close", ['closing_count' => 5000])
                ->assertOk();
        }

        $shiftResponse = $this->withHeader('X-Branch-Id', (string) $branchId)
            ->postJson('/api/v1/shifts', ['opening_float' => 5000]);
        $shiftResponse->assertStatus(201);
        $shiftId = $shiftResponse->json('data.id');

        $momo = Product::query()->withoutGlobalScope('tenant')->where('name', 'Chicken Momo')->firstOrFail();
        $chicken = Ingredient::query()->withoutGlobalScope('tenant')->where('name', 'Chicken')->firstOrFail();
        $stockBefore = (float) InventoryStock::query()
            ->where('branch_id', $branchId)
            ->where('ingredient_id', $chicken->id)
            ->value('quantity');

        $table = RestaurantTable::query()
            ->withoutGlobalScope('tenant')
            ->where('branch_id', $branchId)
            ->where('status', 'available')
            ->firstOrFail();

        // 1. Create POS order (server calculates pricing; ignore tampered fields)
        $orderRes = $this->withHeader('X-Branch-Id', (string) $branchId)
            ->postJson('/api/v1/pos/orders', [
                'type' => 'dine_in',
                'table_id' => $table->id,
                'customer_name' => 'Receipt Guest',
                'customer_phone' => '+9779800000000',
                'customer_email' => 'receipt.guest@example.test',
                'items' => [
                    ['product_id' => $momo->id, 'quantity' => 2],
                ],
            ]);

        $orderRes->assertStatus(201);
        $orderId = $orderRes->json('data.id');
        $expectedTotal = (float) $orderRes->json('data.total');
        $this->assertGreaterThan(600, $expectedTotal);

        // 2. Hold & resume order
        $this->withHeader('X-Branch-Id', (string) $branchId)
            ->postJson("/api/v1/pos/orders/{$orderId}/hold")
            ->assertOk()
            ->assertJsonPath('data.status', 'held');

        $this->withHeader('X-Branch-Id', (string) $branchId)
            ->postJson("/api/v1/pos/orders/{$orderId}/resume")
            ->assertOk()
            ->assertJsonPath('data.status', 'pending');

        // 3. Kitchen transitions
        $this->withHeader('X-Branch-Id', (string) $branchId)
            ->postJson("/api/v1/kitchen/orders/{$orderId}/accept")
            ->assertOk()
            ->assertJsonPath('data.items.0.image_url', '/images/product-photos/chicken-momo.jpg');
        $this->withHeader('X-Branch-Id', (string) $branchId)->postJson("/api/v1/kitchen/orders/{$orderId}/start")->assertOk();
        $this->withHeader('X-Branch-Id', (string) $branchId)->postJson("/api/v1/kitchen/orders/{$orderId}/ready")->assertOk();

        // 4. Split-method POS checkout
        $half = round($expectedTotal / 2, 2);
        $rest = round($expectedTotal - $half, 2);

        $checkout = $this->withHeader('X-Branch-Id', (string) $branchId)
            ->postJson("/api/v1/pos/orders/{$orderId}/checkout", [
                'payments' => [
                    ['method' => 'cash', 'amount' => $half, 'tendered' => $half],
                    ['method' => 'esewa', 'amount' => $rest, 'reference' => 'ESEWA-123'],
                ],
            ]);

        $checkout->assertOk()
            ->assertJsonPath('data.order.status', 'completed')
            ->assertJsonPath('data.order.payment_status', 'paid')
            ->assertJsonPath('data.order.items.0.image_url', '/images/product-photos/chicken-momo.jpg')
            ->assertJsonStructure([
                'data' => [
                    'receipt' => [
                        'order_number',
                        'tracking_token',
                        'tracking_url',
                        'restaurant',
                        'logo_url',
                        'show_logo',
                    ],
                ],
            ])
            ->assertJsonStructure(['data' => ['order', 'payment', 'receipt']]);
        $this->assertDatabaseHas('customers', [
            'tenant_id' => $owner->tenant_id,
            'email' => 'receipt.guest@example.test',
        ]);
        $this->assertDatabaseHas('email_dispatches', [
            'event_key' => "order:{$orderId}:receipt",
            'recipient' => 'receipt.guest@example.test',
        ]);

        $dashboard = $this->withHeader('X-Branch-Id', (string) $branchId)
            ->getJson('/api/v1/dashboard')
            ->assertOk();
        $bestSeller = collect($dashboard->json('data.best_sellers'))->firstWhere('id', $momo->id);
        $this->assertSame('/images/product-photos/chicken-momo.jpg', $bestSeller['image_url'] ?? null);

        // Table should be released
        $this->assertSame('available', $table->refresh()->status);

        // 5. Verify recipe stock deduction happened exactly once (0.12 kg * 2 = 0.24 kg)
        $stockAfter = (float) InventoryStock::query()
            ->where('branch_id', $branchId)
            ->where('ingredient_id', $chicken->id)
            ->value('quantity');

        $this->assertEqualsWithDelta($stockBefore - 0.24, $stockAfter, 0.001);
        $this->assertSame(1, StockMovement::query()
            ->where('reference_type', \App\Models\Order::class)
            ->where('reference_id', $orderId)
            ->where('ingredient_id', $chicken->id)
            ->count());

        // 6. Close shift and verify cash drawer expected = 5000 + $half
        $close = $this->withHeader('X-Branch-Id', (string) $branchId)
            ->postJson("/api/v1/shifts/{$shiftId}/close", [
                'closing_count' => 5000 + $half,
            ]);
        $close->assertOk()
            ->assertJsonPath('data.status', 'closed');
        $this->assertEqualsWithDelta(0, (float) $close->json('data.variance'), 0.01);

        // 7. Sales report & CSV export
        $this->withHeader('X-Branch-Id', (string) $branchId)
            ->getJson('/api/v1/reports/sales')
            ->assertOk()
            ->assertJsonStructure(['data' => ['title', 'tax_note', 'summary', 'columns', 'rows']]);

        $this->withHeader('X-Branch-Id', (string) $branchId)
            ->get('/api/v1/reports/sales/export')
            ->assertOk();
    }
}
