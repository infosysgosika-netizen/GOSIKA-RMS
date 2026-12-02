<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Model;

class RestaurantSetting extends Model
{
    use BelongsToTenant;

    protected $fillable = ['tenant_id', 'branch_id', 'group', 'key', 'value'];

    protected function casts(): array
    {
        return ['value' => 'array'];
    }

    public static function valuesFor(?int $branchId = null): array
    {
        return static::query()
            ->where(fn ($query) => $query->whereNull('branch_id')->orWhere('branch_id', $branchId))
            ->get()
            ->sortBy(fn (self $setting) => $setting->branch_id ? 1 : 0)
            ->mapWithKeys(fn (self $setting) => [$setting->key => $setting->value])
            ->all();
    }
}
