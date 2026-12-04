<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\OrderPayment;
use App\Models\Product;
use App\Models\RestaurantTable;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class PublicQrOrderingAndPaymentsTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->fakeTransactionalEmailTransport();
        $this->seed(DatabaseSeeder::class);
    }

    public function test_each_table_has_a_distinct_qr_link(): void
    {
        $tables = RestaurantTable::query()
            ->withoutGlobalScope('tenant')
            ->with('branch.tenant')
            ->get();

        $this->assertNotEmpty($tables);
        $this->assertCount($tables->count(), $tables->pluck('qr_token')->unique());
        $this->assertCount($tables->count(), $tables->map(fn (RestaurantTable $table) => $table->qr_url)->filter()->unique());
    }

    public function test_public_qr_menu_ordering_and_tracking_without_pii(): void
    {
        $table = RestaurantTable::query()->withoutGlobalScope('tenant')->firstOrFail();
        $product = Product::query()->withoutGlobalScope('tenant')->where('name', 'Chicken Momo')->firstOrFail();

        $this->getJson("/api/v1/public/menu/spice-garden/thamel?table={$table->qr_token}")
            ->assertOk()
            ->assertJsonPath('data.table_valid', true)
            ->assertJsonPath('data.table.number', $table->number);

        $this->getJson('/api/v1/public/menu/spice-garden/thamel?table=invalid-token-xyz')
            ->assertOk()
            ->assertJsonPath('data.table_valid', false)
            ->assertJsonPath('data.table', null);

        // Invalid token on order placement must fail
        $this->postJson('/api/v1/public/orders', [
            'restaurant' => 'spice-garden',
            'branch' => 'thamel',
            'table_token' => 'bogus-token',
            'type' => 'dine_in',
            'customer' => ['name' => 'Priya', 'phone' => '9800001122'],
            'items' => [['product_id' => $product->id, 'quantity' => 1]],
        ])->assertStatus(422);

        // Valid QR order
        $orderRes = $this->postJson('/api/v1/public/orders', [
            'restaurant' => 'spice-garden',
            'branch' => 'thamel',
            'table_token' => $table->qr_token,
            'type' => 'dine_in',
            'customer' => ['name' => 'Priya Shrestha', 'phone' => '9800001122'],
            'items' => [['product_id' => $product->id, 'quantity' => 2]],
        ]);

        $orderRes->assertStatus(201)->assertJsonPath('data.status', 'pending');
        $trackingToken = $orderRes->json('data.tracking_token');

        $track = $this->getJson("/api/v1/public/orders/{$trackingToken}/status");
        $track->assertOk()
            ->assertJsonPath('data.customer_name', 'Priya')
            ->assertJsonPath('data.items.0.image_url', '/images/product-photos/chicken-momo.jpg')
            ->assertJsonMissing(['9800001122']);
    }

    public function test_payment_idempotency_refund_and_webhook_signature(): void
    {
        $owner = User::query()->where('email', 'owner@spicegarden.test')->firstOrFail();
        $branchId = $owner->branches()->firstOrFail()->id;
        Sanctum::actingAs($owner);

        $product = Product::query()->withoutGlobalScope('tenant')->where('name', 'Masala Tea')->firstOrFail();
        $orderRes = $this->withHeader('X-Branch-Id', (string) $branchId)->postJson('/api/v1/orders', [
            'type' => 'takeaway',
            'items' => [['product_id' => $product->id, 'quantity' => 1]],
        ]);
        $orderId = $orderRes->json('data.id');
        $total = (float) $orderRes->json('data.total');

        $first = $this->withHeader('X-Branch-Id', (string) $branchId)->postJson('/api/v1/payments', [
            'order_id' => $orderId,
            'method' => 'esewa',
            'amount' => $total,
            'reference' => 'IDEMP-KEY-001',
        ]);
        $first->assertStatus(201);

        // Repeat with same reference must not create a second payment
        $second = $this->withHeader('X-Branch-Id', (string) $branchId)->postJson('/api/v1/payments', [
            'order_id' => $orderId,
            'method' => 'esewa',
            'amount' => $total,
            'reference' => 'IDEMP-KEY-001',
        ]);
        $second->assertOk();
        $this->assertSame(1, OrderPayment::query()->withoutGlobalScope('tenant')->where('gateway_reference', 'IDEMP-KEY-001')->count());

        // Refund
        $paymentId = $first->json('data.id');
        $this->withHeader('X-Branch-Id', (string) $branchId)
            ->postJson("/api/v1/payments/{$paymentId}/refund", ['amount' => $total, 'reason' => 'Guest cancelled'])
            ->assertOk();

        // Unsigned webhook rejected
        $this->postJson('/api/v1/payments/webhooks/esewa', [
            'reference' => 'NOPE',
            'status' => 'completed',
        ])->assertStatus(401);
    }
}
