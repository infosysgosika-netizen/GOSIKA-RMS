<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('pos_sessions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
            $table->foreignId('branch_id')->constrained('branches')->cascadeOnDelete();
            $table->string('counter_name', 80)->default('Counter 01');
            $table->foreignId('cashier_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('customer_id')->nullable()->constrained('customers')->nullOnDelete();
            $table->string('tax_mode', 20)->nullable();
            $table->decimal('discount_amount', 12, 2)->default(0);
            $table->unsignedInteger('cart_version')->default(1);
            $table->string('status', 30)->default('open'); // open, closed
            $table->timestamp('opened_at')->useCurrent();
            $table->timestamp('closed_at')->nullable();
            $table->timestamp('expires_at')->nullable();
            $table->timestamps();

            $table->index(['tenant_id', 'branch_id', 'status']);
        });

        Schema::create('pos_session_cart_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('pos_session_id')->constrained('pos_sessions')->cascadeOnDelete();
            $table->foreignId('product_id')->constrained('products')->cascadeOnDelete();
            $table->foreignId('product_variant_id')->nullable()->constrained('product_variants')->nullOnDelete();
            $table->decimal('quantity', 12, 3)->default(1);
            $table->decimal('unit_price', 12, 2);
            $table->decimal('line_discount', 12, 2)->default(0);
            $table->json('metadata')->nullable();
            $table->foreignId('added_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index(['pos_session_id', 'product_id', 'product_variant_id'], 'pos_cart_session_item_idx');
        });

        Schema::create('pos_mobile_pairings', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
            $table->foreignId('branch_id')->constrained('branches')->cascadeOnDelete();
            $table->foreignId('pos_session_id')->constrained('pos_sessions')->cascadeOnDelete();
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('device_name', 120)->nullable();
            $table->string('device_type', 60)->default('mobile_web');
            $table->string('pairing_code', 12);
            $table->string('pairing_token_hash', 64)->unique();
            $table->string('status', 30)->default('pending'); // pending, paired, disconnected, expired
            $table->timestamp('expires_at');
            $table->timestamp('paired_at')->nullable();
            $table->timestamp('last_active_at')->nullable();
            $table->timestamp('disconnected_at')->nullable();
            $table->timestamps();

            $table->index(['tenant_id', 'pairing_code', 'status']);
            $table->index(['pos_session_id', 'status']);
        });

        Schema::create('pos_scan_events', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
            $table->foreignId('branch_id')->constrained('branches')->cascadeOnDelete();
            $table->foreignId('pos_session_id')->constrained('pos_sessions')->cascadeOnDelete();
            $table->foreignId('pairing_id')->nullable()->constrained('pos_mobile_pairings')->nullOnDelete();
            $table->string('scan_event_uuid', 80)->unique();
            $table->string('scanned_value', 160);
            $table->string('scan_type', 40)->default('barcode'); // barcode, qr, manual
            $table->foreignId('product_id')->nullable()->constrained('products')->nullOnDelete();
            $table->foreignId('product_variant_id')->nullable()->constrained('product_variants')->nullOnDelete();
            $table->string('status', 30)->default('matched'); // matched, not_found, duplicate, error
            $table->string('error_message', 255)->nullable();
            $table->timestamp('processed_at')->useCurrent();
            $table->timestamps();

            $table->index(['pos_session_id', 'created_at']);
        });

        Schema::create('pos_print_jobs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
            $table->foreignId('branch_id')->constrained('branches')->cascadeOnDelete();
            $table->foreignId('pos_session_id')->constrained('pos_sessions')->cascadeOnDelete();
            $table->foreignId('sales_document_id')->constrained('sales_documents')->cascadeOnDelete();
            $table->foreignId('requested_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('print_type', 30)->default('thermal_80mm'); // thermal_58mm, thermal_80mm, a4
            $table->string('status', 30)->default('pending'); // pending, printing, completed, failed
            $table->string('error_message', 255)->nullable();
            $table->timestamp('completed_at')->nullable();
            $table->timestamps();

            $table->index(['pos_session_id', 'status']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('pos_print_jobs');
        Schema::dropIfExists('pos_scan_events');
        Schema::dropIfExists('pos_mobile_pairings');
        Schema::dropIfExists('pos_session_cart_items');
        Schema::dropIfExists('pos_sessions');
    }
};
