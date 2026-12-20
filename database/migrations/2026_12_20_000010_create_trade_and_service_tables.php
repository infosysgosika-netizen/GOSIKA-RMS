<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('stock_serial_numbers', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
            $table->foreignId('branch_id')->constrained('branches')->cascadeOnDelete();
            $table->foreignId('product_id')->constrained('products')->cascadeOnDelete();
            $table->foreignId('supplier_id')->nullable()->constrained('suppliers')->nullOnDelete();
            $table->foreignId('customer_id')->nullable()->constrained('customers')->nullOnDelete();
            $table->foreignId('sales_document_id')->nullable()->constrained('sales_documents')->nullOnDelete();
            $table->string('serial_number', 100);
            $table->string('imei_1', 60)->nullable();
            $table->string('imei_2', 60)->nullable();
            $table->decimal('unit_cost', 12, 2)->default(0);
            $table->unsignedSmallInteger('warranty_months')->default(0);
            $table->date('warranty_start_date')->nullable();
            $table->date('warranty_end_date')->nullable();
            $table->string('status', 30)->default('in_stock'); // in_stock, reserved, sold, returned, under_repair, damaged
            $table->text('notes')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->unique(['tenant_id', 'serial_number'], 'serial_unique_per_tenant');
            $table->index(['tenant_id', 'imei_1']);
            $table->index(['tenant_id', 'status']);
        });

        Schema::create('service_repair_jobs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
            $table->foreignId('branch_id')->constrained('branches')->cascadeOnDelete();
            $table->string('job_no', 60)->unique();
            $table->string('job_type', 30)->default('repair'); // repair, installation, service
            $table->foreignId('customer_id')->nullable()->constrained('customers')->nullOnDelete();
            $table->foreignId('stock_serial_id')->nullable()->constrained('stock_serial_numbers')->nullOnDelete();
            $table->foreignId('assigned_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('device_label', 160);
            $table->text('reported_issue');
            $table->text('diagnosis')->nullable();
            $table->string('address', 255)->nullable();
            $table->date('scheduled_date')->nullable();
            $table->decimal('estimated_cost', 12, 2)->default(0);
            $table->decimal('final_cost', 12, 2)->default(0);
            $table->string('status', 30)->default('received'); // received, inspection, diagnosis, waiting_approval, waiting_parts, repairing, quality_check, ready, delivered, cancelled
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index(['tenant_id', 'branch_id', 'status']);
        });

        Schema::create('trade_orders', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
            $table->foreignId('branch_id')->constrained('branches')->cascadeOnDelete();
            $table->string('order_no', 60)->unique();
            $table->string('order_kind', 30)->default('sales_order'); // quotation, sales_order, custom_order
            $table->foreignId('customer_id')->nullable()->constrained('customers')->nullOnDelete();
            $table->decimal('total_amount', 12, 2)->default(0);
            $table->decimal('advance_amount', 12, 2)->default(0);
            $table->string('production_stage', 40)->nullable(); // confirmed, material_prep, cutting, assembly, finishing, qc, ready_for_delivery
            $table->string('status', 30)->default('draft'); // draft, confirmed, partially_fulfilled, fulfilled, invoiced, cancelled
            $table->date('expected_date')->nullable();
            $table->string('delivery_address', 255)->nullable();
            $table->json('specs')->nullable(); // custom dimensions, finish, measurement metadata, lines
            $table->text('notes')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index(['tenant_id', 'branch_id', 'order_kind', 'status']);
        });

        Schema::create('trade_deliveries', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
            $table->foreignId('branch_id')->constrained('branches')->cascadeOnDelete();
            $table->foreignId('trade_order_id')->constrained('trade_orders')->cascadeOnDelete();
            $table->string('delivery_no', 60)->unique();
            $table->string('vehicle_number', 60)->nullable();
            $table->string('driver_name', 120)->nullable();
            $table->string('site_address', 255)->nullable();
            $table->date('dispatch_date')->nullable();
            $table->decimal('delivery_charge', 12, 2)->default(0);
            $table->string('status', 30)->default('pending'); // pending, dispatched, delivered, cancelled
            $table->text('notes')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index(['tenant_id', 'trade_order_id', 'status']);
        });

        Schema::create('service_bookings', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
            $table->foreignId('branch_id')->constrained('branches')->cascadeOnDelete();
            $table->string('booking_no', 60)->unique();
            $table->foreignId('customer_id')->nullable()->constrained('customers')->nullOnDelete();
            $table->foreignId('product_id')->nullable()->constrained('products')->nullOnDelete();
            $table->foreignId('assigned_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->date('booking_date');
            $table->string('start_time', 10); // HH:MM
            $table->string('end_time', 10);   // HH:MM
            $table->decimal('price', 12, 2)->default(0);
            $table->string('status', 30)->default('pending'); // pending, confirmed, in_progress, completed, cancelled, no_show
            $table->text('notes')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index(['tenant_id', 'branch_id', 'booking_date', 'assigned_user_id'], 'service_bookings_schedule_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('service_bookings');
        Schema::dropIfExists('trade_deliveries');
        Schema::dropIfExists('trade_orders');
        Schema::dropIfExists('service_repair_jobs');
        Schema::dropIfExists('stock_serial_numbers');
    }
};
