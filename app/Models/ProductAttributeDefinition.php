<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Model;

class ProductAttributeDefinition extends Model
{
    use BelongsToTenant;

    protected $fillable = ['tenant_id', 'name', 'code', 'display_type'];

    public function values()
    {
        return $this->hasMany(ProductAttributeValue::class, 'attribute_definition_id')->orderBy('sort_order');
    }
}
