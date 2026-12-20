<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('taxpayer_profiles', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
            $table->foreignId('branch_id')->nullable()->constrained('branches')->cascadeOnDelete();
            $table->string('legal_name', 180);
            $table->string('pan_number', 50)->nullable()->index();
            $table->boolean('vat_registered')->default(false);
            $table->string('vat_number', 50)->nullable();
            $table->string('address', 255)->nullable();
            $table->string('status', 30)->default('draft');
            $table->string('compliance_status', 40)->default('unverified_pending_ird');
            $table->timestamps();

            $table->index(['tenant_id', 'branch_id']);
        });

        Schema::create('tax_categories', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
            $table->string('code', 40);
            $table->string('name', 100);
            $table->decimal('default_rate', 5, 2)->default(13.00);
            $table->boolean('is_vat_exempt')->default(false);
            $table->date('effective_from')->nullable();
            $table->date('effective_to')->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamps();

            $table->unique(['tenant_id', 'code'], 'tax_cat_tenant_code_unique');
        });

        Schema::create('fiscal_years', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
            $table->string('label', 30);
            $table->date('start_date');
            $table->date('end_date');
            $table->boolean('is_active')->default(true);
            $table->timestamps();

            $table->unique(['tenant_id', 'label'], 'fiscal_years_tenant_label_unique');
        });

        Schema::create('fiscal_invoice_sequences', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
            $table->foreignId('branch_id')->constrained('branches')->cascadeOnDelete();
            $table->foreignId('fiscal_year_id')->constrained('fiscal_years')->cascadeOnDelete();
            $table->string('document_type', 40)->default('sales_invoice');
            $table->string('prefix', 30)->default('TI');
            $table->unsignedBigInteger('last_number')->default(0);
            $table->timestamps();

            $table->unique(['tenant_id', 'branch_id', 'fiscal_year_id', 'document_type'], 'fiscal_seq_unique');
        });

        Schema::create('electronic_invoices', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
            $table->foreignId('branch_id')->constrained('branches')->cascadeOnDelete();
            $table->foreignId('sales_document_id')->constrained('sales_documents')->restrictOnDelete();
            $table->foreignId('fiscal_year_id')->constrained('fiscal_years')->restrictOnDelete();
            $table->string('fiscal_number', 80);
            $table->string('seller_name', 180);
            $table->string('seller_pan', 50)->nullable();
            $table->string('buyer_name', 180)->nullable();
            $table->string('buyer_pan', 50)->nullable();
            $table->decimal('taxable_amount', 14, 2)->default(0);
            $table->decimal('tax_amount', 14, 2)->default(0);
            $table->decimal('total_amount', 14, 2)->default(0);
            $table->string('status', 30)->default('finalized');
            $table->string('payload_hash', 64);
            $table->string('cbms_status', 40)->default('not_submitted_mock');
            $table->unsignedInteger('print_count')->default(0);
            $table->timestamp('finalized_at');
            $table->foreignId('finalized_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->unique('sales_document_id', 'einvoice_sales_doc_unique');
            $table->unique(['tenant_id', 'fiscal_year_id', 'fiscal_number'], 'einvoice_fiscal_num_unique');
        });

        Schema::create('electronic_invoice_lines', function (Blueprint $table) {
            $table->id();
            $table->foreignId('electronic_invoice_id')->constrained('electronic_invoices')->cascadeOnDelete();
            $table->string('description', 200);
            $table->decimal('quantity', 14, 3);
            $table->decimal('unit_price', 14, 2);
            $table->decimal('tax_rate', 5, 2)->default(0);
            $table->decimal('taxable_amount', 14, 2)->default(0);
            $table->decimal('tax_amount', 14, 2)->default(0);
            $table->decimal('line_total', 14, 2);
            $table->timestamps();
        });

        Schema::create('cbms_submissions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
            $table->foreignId('electronic_invoice_id')->constrained('electronic_invoices')->cascadeOnDelete();
            $table->string('environment', 30)->default('mock');
            $table->string('idempotency_key', 100);
            $table->string('status', 40)->default('pending_official_spec');
            $table->text('response_summary')->nullable();
            $table->unsignedInteger('attempts_count')->default(0);
            $table->timestamp('last_attempt_at')->nullable();
            $table->timestamps();

            $table->unique(['tenant_id', 'idempotency_key'], 'cbms_sub_idem_unique');
        });

        Schema::create('invoice_reprints', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
            $table->foreignId('electronic_invoice_id')->constrained('electronic_invoices')->cascadeOnDelete();
            $table->unsignedInteger('copy_number');
            $table->string('reason', 255)->nullable();
            $table->foreignId('printed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });

        Schema::create('invoice_audit_events', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
            $table->foreignId('electronic_invoice_id')->constrained('electronic_invoices')->cascadeOnDelete();
            $table->string('event_type', 60);
            $table->foreignId('actor_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('previous_hash', 64)->nullable();
            $table->string('event_hash', 64);
            $table->json('metadata')->nullable();
            $table->timestamps();

            $table->index(['electronic_invoice_id', 'id'], 'inv_audit_chain_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('invoice_audit_events');
        Schema::dropIfExists('invoice_reprints');
        Schema::dropIfExists('cbms_submissions');
        Schema::dropIfExists('electronic_invoice_lines');
        Schema::dropIfExists('electronic_invoices');
        Schema::dropIfExists('fiscal_invoice_sequences');
        Schema::dropIfExists('fiscal_years');
        Schema::dropIfExists('tax_categories');
        Schema::dropIfExists('taxpayer_profiles');
    }
};
