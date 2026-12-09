<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('esewa_gateway_configurations', function (Blueprint $table) {
            $table->id();
            $table->string('owner_type', 20);
            $table->unsignedBigInteger('owner_id')->nullable();
            $table->string('owner_key', 80)->unique();
            $table->string('environment', 20)->default('sandbox');
            $table->string('product_code', 120);
            $table->string('intent_product_code', 120)->nullable();
            $table->text('epay_secret_key')->nullable();
            $table->text('intent_access_key')->nullable();
            $table->boolean('enabled')->default(false);
            $table->boolean('epay_enabled')->default(true);
            $table->boolean('intent_enabled')->default(false);
            $table->string('verification_status', 20)->default('unverified');
            $table->timestamp('verified_at')->nullable();
            $table->timestamp('last_connection_test_at')->nullable();
            $table->timestamps();

            $table->index(['owner_type', 'owner_id']);
        });

        Schema::create('esewa_payment_transactions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('configuration_id')->constrained('esewa_gateway_configurations')->restrictOnDelete();
            $table->string('payment_owner_type', 20);
            $table->unsignedBigInteger('payment_owner_id')->nullable();
            $table->string('payable_type', 100);
            $table->unsignedBigInteger('payable_id');
            $table->string('gateway', 20)->default('esewa');
            $table->string('gateway_flow', 20);
            $table->string('transaction_uuid', 100)->unique();
            $table->string('booking_id', 150)->nullable()->unique();
            $table->string('correlation_id', 150)->nullable()->index();
            $table->string('gateway_reference', 150)->nullable()->index();
            $table->decimal('expected_amount', 12, 2);
            $table->decimal('paid_amount', 12, 2)->nullable();
            $table->string('currency', 8)->default('NPR');
            $table->string('status', 24)->default('pending');
            $table->text('credential_snapshot');
            $table->json('gateway_response')->nullable();
            $table->timestamp('verified_at')->nullable();
            $table->timestamps();

            $table->index(
                ['payment_owner_type', 'payment_owner_id', 'status'],
                'esewa_tx_owner_status_idx'
            );
            $table->index(['payable_type', 'payable_id']);
        });

        Schema::create('esewa_payment_attempts', function (Blueprint $table) {
            $table->id();
            $table->foreignId('transaction_id')->constrained('esewa_payment_transactions')->cascadeOnDelete();
            $table->unsignedInteger('attempt_number');
            $table->string('transaction_uuid', 100)->unique();
            $table->string('status', 24)->default('pending');
            $table->string('failure_reason', 500)->nullable();
            $table->json('gateway_response')->nullable();
            $table->timestamps();

            $table->unique(['transaction_id', 'attempt_number']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('esewa_payment_attempts');
        Schema::dropIfExists('esewa_payment_transactions');
        Schema::dropIfExists('esewa_gateway_configurations');
    }
};
