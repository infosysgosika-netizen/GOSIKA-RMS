<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('business_types', function (Blueprint $table) {
            $table->id();
            $table->string('code', 60)->unique();
            $table->string('name', 120);
            $table->text('description')->nullable();
            $table->string('icon', 60)->nullable();
            $table->json('default_modules')->nullable();
            $table->json('available_modules')->nullable();
            $table->string('status', 30)->default('active')->index();
            $table->unsignedInteger('sort_order')->default(0);
            $table->timestamps();
        });

        Schema::create('module_registry', function (Blueprint $table) {
            $table->id();
            $table->string('module_key', 60)->unique();
            $table->string('name', 120);
            $table->text('description')->nullable();
            $table->string('category', 60)->default('core')->index();
            $table->string('version', 20)->default('1.0.0');
            $table->json('dependencies')->nullable();
            $table->string('status', 30)->default('available')->index();
            $table->boolean('is_core')->default(false);
            $table->boolean('is_regulated')->default(false);
            $table->boolean('default_enabled')->default(false);
            $table->unsignedInteger('sort_order')->default(0);
            $table->timestamps();
        });

        Schema::create('tenant_business_profiles', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
            $table->foreignId('business_type_id')->constrained('business_types')->restrictOnDelete();
            $table->boolean('is_primary')->default(true);
            $table->string('legal_name', 180)->nullable();
            $table->string('registration_number', 100)->nullable();
            $table->string('pan_number', 50)->nullable()->index();
            $table->boolean('vat_registered')->default(false);
            $table->string('vat_number', 50)->nullable();
            $table->string('status', 30)->default('active')->index();
            $table->timestamp('onboarding_completed_at')->nullable();
            $table->date('effective_from')->nullable();
            $table->date('effective_to')->nullable();
            $table->json('settings')->nullable();
            $table->timestamps();

            $table->unique(['tenant_id', 'business_type_id'], 'tenant_biz_profile_unique');
        });

        Schema::create('tenant_modules', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
            $table->string('module_key', 60)->index();
            $table->string('status', 30)->default('enabled')->index();
            $table->timestamp('enabled_at')->nullable();
            $table->timestamp('disabled_at')->nullable();
            $table->foreignId('configured_by')->nullable()->constrained('users')->nullOnDelete();
            $table->json('configuration')->nullable();
            $table->timestamps();

            $table->unique(['tenant_id', 'module_key'], 'tenant_module_unique');
        });

        Schema::create('branch_module_settings', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
            $table->foreignId('branch_id')->constrained('branches')->cascadeOnDelete();
            $table->string('module_key', 60)->index();
            $table->boolean('is_enabled')->default(true);
            $table->json('configuration')->nullable();
            $table->timestamps();

            $table->unique(['branch_id', 'module_key'], 'branch_module_unique');
            $table->index(['tenant_id', 'branch_id']);
        });

        Schema::create('branch_pos_profiles', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
            $table->foreignId('branch_id')->constrained('branches')->cascadeOnDelete();
            $table->string('pos_mode', 40)->default('restaurant');
            $table->boolean('barcode_enabled')->default(true);
            $table->boolean('auto_increment_scan')->default(true);
            $table->string('default_unit_code', 30)->default('pcs');
            $table->string('tax_mode', 20)->default('exclusive');
            $table->boolean('allow_credit_sale')->default(false);
            $table->boolean('allow_discount')->default(true);
            $table->boolean('allow_negative_stock')->default(false);
            $table->string('printer_paper_size', 20)->default('80mm');
            $table->boolean('offline_enabled')->default(false);
            $table->json('settings')->nullable();
            $table->timestamps();

            $table->unique('branch_id', 'branch_pos_profile_branch_unique');
            $table->index(['tenant_id', 'pos_mode']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('branch_pos_profiles');
        Schema::dropIfExists('branch_module_settings');
        Schema::dropIfExists('tenant_modules');
        Schema::dropIfExists('tenant_business_profiles');
        Schema::dropIfExists('module_registry');
        Schema::dropIfExists('business_types');
    }
};
