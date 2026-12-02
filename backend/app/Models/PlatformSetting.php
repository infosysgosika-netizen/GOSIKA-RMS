<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class PlatformSetting extends Model
{
    protected $fillable = ['key', 'value', 'group'];

    protected function casts(): array
    {
        return ['value' => 'array'];
    }

    public static function allAsArray(): array
    {
        return static::query()->get()->mapWithKeys(fn ($setting) => [$setting->key => $setting->value])->all();
    }
}
