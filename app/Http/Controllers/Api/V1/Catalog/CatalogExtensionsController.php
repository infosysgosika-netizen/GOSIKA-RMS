<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Catalog;

use App\Http\Controllers\Controller;
use App\Models\Brand;
use App\Models\Product;
use App\Models\ProductAttributeDefinition;
use App\Models\ProductAttributeValue;
use App\Models\ProductBarcode;
use App\Models\ProductPrice;
use App\Models\ProductVariant;
use App\Models\UnitConversion;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class CatalogExtensionsController extends Controller
{
    public function brands(): JsonResponse
    {
        return ApiResponse::success(Brand::query()->orderBy('name')->get());
    }

    public function storeBrand(Request $request): JsonResponse
    {
        $tenantId = (int) $request->user()->tenant_id;
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'description' => ['nullable', 'string'],
            'is_active' => ['boolean'],
        ]);

        $slug = Str::slug($validated['name']);
        $brand = Brand::query()->create([
            'tenant_id' => $tenantId,
            'name' => $validated['name'],
            'slug' => $slug,
            'description' => $validated['description'] ?? null,
            'is_active' => (bool) ($validated['is_active'] ?? true),
        ]);

        return ApiResponse::created($brand, 'Brand created.');
    }

    public function attributes(): JsonResponse
    {
        return ApiResponse::success(
            ProductAttributeDefinition::query()->with('values')->orderBy('name')->get()
        );
    }

    public function storeAttribute(Request $request): JsonResponse
    {
        $tenantId = (int) $request->user()->tenant_id;
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:100'],
            'code' => [
                'nullable',
                'string',
                'max:60',
                Rule::unique('product_attribute_definitions', 'code')->where('tenant_id', $tenantId),
            ],
            'display_type' => [Rule::in(['select', 'color', 'text'])],
            'values' => ['nullable', 'array'],
            'values.*' => ['string', 'max:100'],
        ]);

        $code = $validated['code'] ?? Str::slug($validated['name'], '_');
        $def = ProductAttributeDefinition::query()->create([
            'tenant_id' => $tenantId,
            'name' => $validated['name'],
            'code' => $code,
            'display_type' => $validated['display_type'] ?? 'select',
        ]);

        foreach ($validated['values'] ?? [] as $idx => $val) {
            ProductAttributeValue::query()->create([
                'tenant_id' => $tenantId,
                'attribute_definition_id' => $def->id,
                'value' => $val,
                'code' => Str::slug($val, '_'),
                'sort_order' => $idx,
            ]);
        }

        return ApiResponse::created($def->load('values'), 'Attribute created.');
    }

    public function unitConversions(): JsonResponse
    {
        return ApiResponse::success(UnitConversion::query()->orderBy('from_unit_code')->get());
    }

    public function storeUnitConversion(Request $request): JsonResponse
    {
        $tenantId = (int) $request->user()->tenant_id;
        $validated = $request->validate([
            'from_unit_code' => ['required', 'string', 'max:30'],
            'to_unit_code' => ['required', 'string', 'max:30', 'different:from_unit_code'],
            'factor' => ['required', 'numeric', 'gt:0'],
        ]);

        $conversion = UnitConversion::query()->updateOrCreate(
            [
                'tenant_id' => $tenantId,
                'from_unit_code' => strtolower($validated['from_unit_code']),
                'to_unit_code' => strtolower($validated['to_unit_code']),
            ],
            ['factor' => $validated['factor']],
        );

        return ApiResponse::created($conversion, 'Unit conversion saved.');
    }

    public function lookupBarcode(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'barcode' => ['required', 'string', 'max:120'],
        ]);

        $code = trim($validated['barcode']);
        $tenantId = (int) $request->user()->tenant_id;

        $barcodeRow = ProductBarcode::query()
            ->where('tenant_id', $tenantId)
            ->where('barcode', $code)
            ->with(['product', 'variant'])
            ->first();

        if ($barcodeRow) {
            return ApiResponse::success([
                'product' => $barcodeRow->product,
                'variant' => $barcodeRow->variant,
                'matched_by' => 'product_barcodes',
            ]);
        }

        $variant = ProductVariant::query()
            ->where('tenant_id', $tenantId)
            ->where('barcode', $code)
            ->with('product')
            ->first();

        if ($variant) {
            return ApiResponse::success([
                'product' => $variant->product,
                'variant' => $variant,
                'matched_by' => 'variant_barcode',
            ]);
        }

        $product = Product::query()
            ->where('tenant_id', $tenantId)
            ->where('barcode', $code)
            ->first();

        if ($product) {
            return ApiResponse::success([
                'product' => $product,
                'variant' => null,
                'matched_by' => 'product_barcode',
            ]);
        }

        return ApiResponse::error('No product found for this barcode.', 404);
    }

    public function storePrice(Request $request): JsonResponse
    {
        $tenantId = (int) $request->user()->tenant_id;
        $validated = $request->validate([
            'product_id' => ['required', Rule::exists('products', 'id')->where('tenant_id', $tenantId)],
            'product_variant_id' => ['nullable', Rule::exists('product_variants', 'id')->where('tenant_id', $tenantId)],
            'price_tier' => ['required', Rule::in(['retail', 'wholesale', 'customer'])],
            'min_qty' => ['numeric', 'gt:0'],
            'price' => ['required', 'numeric', 'min:0'],
            'effective_from' => ['nullable', 'date'],
            'effective_to' => ['nullable', 'date', 'after_or_equal:effective_from'],
        ]);

        $price = ProductPrice::query()->create([
            ...$validated,
            'tenant_id' => $tenantId,
            'min_qty' => $validated['min_qty'] ?? 1,
        ]);

        return ApiResponse::created($price, 'Product price tier saved.');
    }
}
