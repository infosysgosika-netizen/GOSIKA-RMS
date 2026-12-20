<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Model;

class ProductAttributeValue extends Model
{
    use BelongsToTenant;

    protected $fillable = ['tenant_id', 'attribute_definition_id', 'value', 'code', 'sort_order'];

    public function definition()
    {
        return $this->belongsTo(ProductAttributeDefinition::class, 'attribute_definition_id');
    }
}
