<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Str;

class Product extends Model
{
    use BelongsToTenant, SoftDeletes;

    protected $fillable = [
        'tenant_id', 'category_id', 'product_type', 'brand_id', 'name', 'slug', 'sku', 'barcode', 'description',
        'image_path', 'price', 'cost_price', 'wholesale_price', 'tax_rate', 'preparation_time', 'station',
        'is_available', 'track_stock', 'min_stock_level', 'unit_code', 'tracking_mode', 'is_featured', 'sort_order',
    ];

    protected function casts(): array
    {
        return [
            'price' => 'decimal:2',
            'cost_price' => 'decimal:2',
            'wholesale_price' => 'decimal:2',
            'tax_rate' => 'decimal:2',
            'min_stock_level' => 'decimal:3',
            'is_available' => 'boolean',
            'track_stock' => 'boolean',
            'is_featured' => 'boolean',
        ];
    }

    protected static function booted(): void
    {
        static::creating(function (Product $product) {
            $product->slug ??= Str::slug($product->name);
        });
    }

    public function category()
    {
        return $this->belongsTo(Category::class);
    }

    public function variants()
    {
        return $this->hasMany(ProductVariant::class)->orderBy('sort_order');
    }

    public function modifierGroups()
    {
        return $this->hasMany(ModifierGroup::class)->orderBy('sort_order');
    }

    public function recipe()
    {
        return $this->hasOne(Recipe::class)->latestOfMany();
    }

    public function brand()
    {
        return $this->belongsTo(Brand::class);
    }

    public function barcodes()
    {
        return $this->hasMany(ProductBarcode::class);
    }

    public function prices()
    {
        return $this->hasMany(ProductPrice::class);
    }
}
