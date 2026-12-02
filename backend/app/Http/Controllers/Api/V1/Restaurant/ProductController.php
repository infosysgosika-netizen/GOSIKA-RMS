<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Restaurant;

use App\Http\Controllers\Controller;
use App\Models\Modifier;
use App\Models\ModifierGroup;
use App\Models\Product;
use App\Models\ProductVariant;
use App\Support\ApiResponse;
use App\Support\Presenters;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class ProductController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $query = Product::query()
            ->with(['category:id,name', 'variants', 'modifierGroups.modifiers'])
            ->where('tenant_id', $tenantId);

        if ($search = $request->string('search')->trim()->value()) {
            $query->where(fn ($q) => $q->where('name', 'like', "%{$search}%")
                ->orWhere('sku', 'like', "%{$search}%")
                ->orWhere('barcode', 'like', "%{$search}%"));
        }

        if ($categoryId = $request->integer('category_id')) {
            $query->where('category_id', $categoryId);
        }

        if ($request->has('is_available')) {
            $query->where('is_available', $request->boolean('is_available'));
        }

        $sortBy = in_array($request->string('sort_by')->value(), ['name', 'price', 'created_at', 'sort_order'], true)
            ? $request->string('sort_by')->value()
            : 'sort_order';
        $sortDir = $request->string('sort_dir')->value() === 'desc' ? 'desc' : 'asc';

        $paginator = $query->orderBy($sortBy, $sortDir)->orderBy('name')->paginate(min(100, max(1, $request->integer('per_page', 15))));
        $paginator->getCollection()->transform(fn (Product $p) => Presenters::product($p));

        return ApiResponse::paginated($paginator);
    }

    public function show(int $id): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $product = Product::query()
            ->with(['category:id,name', 'variants', 'modifierGroups.modifiers'])
            ->where('tenant_id', $tenantId)
            ->findOrFail($id);

        return ApiResponse::success(Presenters::product($product));
    }

    public function store(Request $request): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $validated = $this->validateProduct($request);

        $product = DB::transaction(function () use ($tenantId, $validated) {
            $slug = Str::slug($validated['name']);
            $base = $slug;
            $i = 1;
            while (Product::withoutGlobalScope('tenant')->withTrashed()->where('tenant_id', $tenantId)->where('slug', $slug)->exists()) {
                $slug = "{$base}-{$i}";
                $i++;
            }

            $product = Product::query()->create([
                'tenant_id' => $tenantId,
                'category_id' => $validated['category_id'],
                'name' => $validated['name'],
                'slug' => $slug,
                'sku' => $validated['sku'] ?? null,
                'barcode' => $validated['barcode'] ?? null,
                'description' => $validated['description'] ?? null,
                'image_path' => $validated['image_url'] ?? null,
                'price' => $validated['price'],
                'cost_price' => $validated['cost_price'] ?? 0,
                'tax_rate' => $validated['tax_rate'] ?? 13,
                'preparation_time' => $validated['preparation_time'] ?? 10,
                'station' => $validated['station'] ?? 'kitchen',
                'is_available' => $validated['is_available'] ?? true,
                'track_stock' => $validated['track_stock'] ?? false,
                'is_featured' => $validated['is_featured'] ?? false,
            ]);

            $this->syncVariantsAndModifiers($product, $validated);

            return $product->load(['category:id,name', 'variants', 'modifierGroups.modifiers']);
        });

        return ApiResponse::created(Presenters::product($product));
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $product = Product::query()->where('tenant_id', $tenantId)->findOrFail($id);
        $validated = $this->validateProduct($request, true);

        DB::transaction(function () use ($product, $validated) {
            $fields = collect($validated)->only([
                'category_id', 'name', 'sku', 'barcode', 'description',
                'price', 'cost_price', 'tax_rate', 'preparation_time', 'station',
                'is_available', 'track_stock', 'is_featured',
            ])->all();

            if (array_key_exists('image_url', $validated)) {
                $fields['image_path'] = $validated['image_url'];
            }

            $product->update($fields);
            $this->syncVariantsAndModifiers($product, $validated);
        });

        return ApiResponse::success(Presenters::product($product->refresh()->load(['category:id,name', 'variants', 'modifierGroups.modifiers'])));
    }

    public function destroy(int $id): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $product = Product::query()->where('tenant_id', $tenantId)->findOrFail($id);
        $product->delete();

        return ApiResponse::success(['message' => 'Product deleted.']);
    }

    private function validateProduct(Request $request, bool $partial = false): array
    {
        $req = $partial ? 'sometimes' : 'required';

        return $request->validate([
            'name' => [$req, 'string', 'max:150'],
            'category_id' => [$req, 'integer'],
            'sku' => ['nullable', 'string', 'max:64'],
            'barcode' => ['nullable', 'string', 'max:64'],
            'description' => ['nullable', 'string'],
            'image_url' => ['nullable', 'string', 'max:500'],
            'price' => [$req, 'numeric', 'min:0'],
            'cost_price' => ['nullable', 'numeric', 'min:0'],
            'tax_rate' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'preparation_time' => ['nullable', 'integer', 'min:0'],
            'station' => ['nullable', 'string', 'max:32'],
            'is_available' => ['boolean'],
            'track_stock' => ['boolean'],
            'is_featured' => ['boolean'],
            'variants' => ['array'],
            'modifiers' => ['array'],
        ]);
    }

    private function syncVariantsAndModifiers(Product $product, array $validated): void
    {
        if (array_key_exists('variants', $validated)) {
            $product->variants()->delete();
            foreach ($validated['variants'] ?? [] as $index => $variant) {
                ProductVariant::query()->create([
                    'tenant_id' => $product->tenant_id,
                    'product_id' => $product->id,
                    'name' => $variant['name'],
                    'sku' => $variant['sku'] ?? null,
                    'price' => $variant['price'] ?? $product->price,
                    'cost_price' => $variant['cost_price'] ?? 0,
                    'is_default' => (bool) ($variant['is_default'] ?? $index === 0),
                    'is_available' => (bool) ($variant['is_available'] ?? true),
                    'sort_order' => $index,
                ]);
            }
        }

        if (array_key_exists('modifiers', $validated)) {
            $product->modifierGroups()->delete();
            foreach ($validated['modifiers'] ?? [] as $index => $group) {
                $createdGroup = ModifierGroup::query()->create([
                    'tenant_id' => $product->tenant_id,
                    'product_id' => $product->id,
                    'name' => $group['name'],
                    'selection_type' => ($group['type'] ?? 'single') === 'multiple' ? 'multiple' : 'single',
                    'is_required' => (bool) ($group['is_required'] ?? false),
                    'min_selections' => (int) ($group['min_select'] ?? 0),
                    'max_selections' => (int) ($group['max_select'] ?? 1),
                    'sort_order' => $index,
                ]);

                foreach ($group['options'] ?? [] as $optIndex => $option) {
                    Modifier::query()->create([
                        'tenant_id' => $product->tenant_id,
                        'modifier_group_id' => $createdGroup->id,
                        'name' => $option['name'],
                        'price' => $option['price'] ?? 0,
                        'is_available' => (bool) ($option['is_available'] ?? true),
                        'sort_order' => $optIndex,
                    ]);
                }
            }
        }
    }
}
