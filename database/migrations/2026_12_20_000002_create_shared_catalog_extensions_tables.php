<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('brands', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
            $table->string('name', 120);
            $table->string('slug', 140);
            $table->text('description')->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamps();
            $table->softDeletes();

            $table->unique(['tenant_id', 'slug'], 'brands_tenant_slug_unique');
        });

        Schema::table('products', function (Blueprint $table) {
            $table->string('product_type', 30)->default('physical')->after('category_id')->index();
            $table->foreignId('brand_id')->nullable()->after('product_type')->constrained('brands')->nullOnDelete();
            $table->decimal('wholesale_price', 12, 2)->nullable()->after('cost_price');
            $table->decimal('min_stock_level', 12, 3)->default(0)->after('track_stock');
            $table->string('unit_code', 30)->nullable()->after('min_stock_level');
            $table->string('tracking_mode', 20)->default('none')->after('unit_code');
        });

        Schema::table('product_variants', function (Blueprint $table) {
            $table->string('barcode', 100)->nullable()->after('sku')->index();
            $table->decimal('wholesale_price', 12, 2)->nullable()->after('cost_price');
            $table->decimal('min_stock_level', 12, 3)->default(0)->after('wholesale_price');
            $table->boolean('is_active')->default(true)->after('is_available');
        });

        Schema::create('product_attribute_definitions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
            $table->string('name', 100);
            $table->string('code', 60);
            $table->string('display_type', 30)->default('select');
            $table->timestamps();

            $table->unique(['tenant_id', 'code'], 'prod_attr_def_tenant_code_unique');
        });

        Schema::create('product_attribute_values', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
            $table->foreignId('attribute_definition_id')->constrained('product_attribute_definitions')->cascadeOnDelete();
            $table->string('value', 100);
            $table->string('code', 60);
            $table->unsignedInteger('sort_order')->default(0);
            $table->timestamps();

            $table->unique(['attribute_definition_id', 'code'], 'prod_attr_val_def_code_unique');
        });

        Schema::create('product_variant_attributes', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
            $table->foreignId('product_variant_id')->constrained('product_variants')->cascadeOnDelete();
            $table->foreignId('attribute_definition_id')->constrained('product_attribute_definitions')->cascadeOnDelete();
            $table->foreignId('attribute_value_id')->constrained('product_attribute_values')->cascadeOnDelete();
            $table->timestamps();

            $table->unique(['product_variant_id', 'attribute_definition_id'], 'prod_var_attr_unique');
        });

        Schema::create('product_barcodes', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
            $table->foreignId('product_id')->constrained('products')->cascadeOnDelete();
            $table->foreignId('product_variant_id')->nullable()->constrained('product_variants')->cascadeOnDelete();
            $table->string('barcode', 120);
            $table->string('barcode_type', 30)->default('EAN13');
            $table->boolean('is_primary')->default(false);
            $table->timestamps();

            $table->unique(['tenant_id', 'barcode'], 'product_barcodes_tenant_unique');
        });

        Schema::create('unit_conversions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
            $table->string('from_unit_code', 30);
            $table->string('to_unit_code', 30);
            $table->decimal('factor', 18, 6);
            $table->timestamps();

            $table->unique(['tenant_id', 'from_unit_code', 'to_unit_code'], 'unit_conv_tenant_pair_unique');
        });

        Schema::create('product_prices', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
            $table->foreignId('product_id')->constrained('products')->cascadeOnDelete();
            $table->foreignId('product_variant_id')->nullable()->constrained('product_variants')->cascadeOnDelete();
            $table->string('price_tier', 40)->default('retail');
            $table->decimal('min_qty', 12, 3)->default(1);
            $table->decimal('price', 12, 2);
            $table->date('effective_from')->nullable();
            $table->date('effective_to')->nullable();
            $table->timestamps();

            $table->index(['tenant_id', 'product_id', 'price_tier'], 'prod_prices_lookup_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('product_prices');
        Schema::dropIfExists('unit_conversions');
        Schema::dropIfExists('product_barcodes');
        Schema::dropIfExists('product_variant_attributes');
        Schema::dropIfExists('product_attribute_values');
        Schema::dropIfExists('product_attribute_definitions');

        Schema::table('product_variants', function (Blueprint $table) {
            $table->dropColumn(['barcode', 'wholesale_price', 'min_stock_level', 'is_active']);
        });

        Schema::table('products', function (Blueprint $table) {
            $table->dropConstrainedForeignId('brand_id');
            $table->dropColumn(['product_type', 'wholesale_price', 'min_stock_level', 'unit_code', 'tracking_mode']);
        });

        Schema::dropIfExists('brands');
    }
};
