<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Str;

class RestaurantTable extends Model
{
    use BelongsToTenant, SoftDeletes;

    protected $table = 'restaurant_tables';

    protected $fillable = [
        'tenant_id', 'branch_id', 'dining_area_id', 'number', 'name', 'capacity',
        'status', 'qr_token',
    ];

    protected $appends = ['qr_url'];

    protected $hidden = ['qr_token'];

    protected static function booted(): void
    {
        static::creating(function (RestaurantTable $table) {
            $table->qr_token ??= Str::random(48);
        });
    }

    public function branch()
    {
        return $this->belongsTo(Branch::class);
    }

    public function diningArea()
    {
        return $this->belongsTo(DiningArea::class);
    }

    public function activeOrder()
    {
        return $this->hasOne(Order::class, 'table_id')
            ->whereNotIn('status', ['completed', 'cancelled'])
            ->latestOfMany();
    }

    public function getQrUrlAttribute(): ?string
    {
        $branch = $this->relationLoaded('branch') ? $this->branch : $this->branch()->first();
        $tenant = $branch?->tenant;

        if (! $branch || ! $tenant) {
            return null;
        }

        return url("/menu/{$tenant->slug}/{$branch->slug}/{$this->qr_token}");
    }
}
