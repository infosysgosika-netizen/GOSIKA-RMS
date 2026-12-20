<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('stock_batches', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
            $table->foreignId('branch_id')->constrained('branches')->cascadeOnDelete();
            $table->foreignId('warehouse_id')->nullable()->constrained('warehouses')->nullOnDelete();
            $table->foreignId('product_id')->constrained('products')->cascadeOnDelete();
            $table->foreignId('product_variant_id')->nullable()->constrained('product_variants')->nullOnDelete();
            $table->foreignId('supplier_id')->nullable()->constrained('suppliers')->nullOnDelete();
            $table->string('batch_number', 80);
            $table->date('manufactured_date')->nullable();
            $table->date('expiry_date');
            $table->decimal('unit_cost', 12, 2)->default(0);
            $table->decimal('selling_price', 12, 2)->default(0);
            $table->decimal('received_qty', 12, 3)->default(0);
            $table->decimal('available_qty', 12, 3)->default(0);
            $table->decimal('reserved_qty', 12, 3)->default(0);
            $table->decimal('damaged_qty', 12, 3)->default(0);
            $table->string('status', 30)->default('eligible'); // eligible, near_expiry, expired, quarantined, returned, written_off
            $table->text('notes')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->unique(['tenant_id', 'product_id', 'batch_number'], 'stock_batches_unique_per_product');
            $table->index(['tenant_id', 'expiry_date', 'status']);
        });

        Schema::create('loyalty_ledger_entries', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
            $table->foreignId('customer_id')->constrained('customers')->cascadeOnDelete();
            $table->string('entry_type', 20); // earn, redeem, adjust
            $table->decimal('points', 12, 2);
            $table->decimal('running_points', 12, 2);
            $table->string('reference_type', 60)->nullable();
            $table->unsignedBigInteger('reference_id')->nullable();
            $table->string('description', 255)->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index(['tenant_id', 'customer_id', 'id']);
        });

        Schema::create('sales_exchanges', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
            $table->foreignId('branch_id')->constrained('branches')->cascadeOnDelete();
            $table->string('exchange_no', 60)->unique();
            $table->foreignId('original_sales_document_id')->constrained('sales_documents')->cascadeOnDelete();
            $table->foreignId('customer_id')->nullable()->constrained('customers')->nullOnDelete();
            $table->string('exchange_type', 30)->default('size'); // size, colour, model, other
            $table->decimal('returned_amount', 12, 2)->default(0);
            $table->decimal('replacement_amount', 12, 2)->default(0);
            $table->decimal('price_difference', 12, 2)->default(0); // positive = customer pays more, negative = refund/credit
            $table->string('status', 30)->default('completed');
            $table->string('notes', 255)->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index(['tenant_id', 'branch_id', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('sales_exchanges');
        Schema::dropIfExists('loyalty_ledger_entries');
        Schema::dropIfExists('stock_batches');
    }
};
