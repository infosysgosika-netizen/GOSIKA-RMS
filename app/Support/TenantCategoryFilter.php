<?php

declare(strict_types=1);

namespace App\Support;

use App\Models\BusinessType;
use App\Models\Tenant;
use App\Models\TenantBusinessProfile;
use Illuminate\Database\Eloquent\Builder;

class TenantCategoryFilter
{
    /**
     * Apply a ?business_type=<code> filter to a query that has a `tenant_id` column.
     */
    public static function apply(Builder $query, ?string $businessTypeCode, string $column = 'tenant_id'): Builder
    {
        $code = trim((string) $businessTypeCode);
        if ($code === '') {
            return $query;
        }

        $matchingTenantIds = TenantBusinessProfile::query()
            ->withoutGlobalScope('tenant')
            ->where('is_primary', true)
            ->whereHas('businessType', fn ($q) => $q->where('code', $code))
            ->pluck('tenant_id')
            ->all();

        if ($code === 'restaurant') {
            $tenantsWithAnyProfile = TenantBusinessProfile::query()
                ->withoutGlobalScope('tenant')
                ->where('is_primary', true)
                ->pluck('tenant_id')
                ->all();

            $legacyRestaurantIds = Tenant::query()
                ->whereNotIn('id', $tenantsWithAnyProfile ?: [-1])
                ->pluck('id')
                ->all();

            $allIds = array_values(array_unique(array_merge($matchingTenantIds, $legacyRestaurantIds)));

            return $query->whereIn($column, $allIds ?: [-1]);
        }

        return $query->whereIn($column, $matchingTenantIds ?: [-1]);
    }

    /**
     * Map tenant_id => ['code' => string, 'name' => string] for a collection of tenant IDs.
     *
     * @param  array<int, int>  $tenantIds
     * @return array<int, array{code: string, name: string}>
     */
    public static function mapForTenants(array $tenantIds): array
    {
        $ids = array_values(array_unique(array_filter($tenantIds)));
        if (empty($ids)) {
            return [];
        }

        $profiles = TenantBusinessProfile::query()
            ->withoutGlobalScope('tenant')
            ->with('businessType:id,code,name')
            ->where('is_primary', true)
            ->whereIn('tenant_id', $ids)
            ->get()
            ->keyBy('tenant_id');

        $result = [];
        foreach ($ids as $id) {
            $type = $profiles->get($id)?->businessType;
            $result[$id] = [
                'code' => $type?->code ?? 'restaurant',
                'name' => $type?->name ?? 'Restaurant & Cafe',
            ];
        }

        return $result;
    }

    /**
     * @return array<int, array{code: string, name: string, count: int, color: string}>
     */
    public static function distribution(): array
    {
        $colors = ['#2563EB', '#16A34A', '#D97706', '#7C3AED', '#DC2626', '#0284C7', '#0D9488'];
        $tenantIds = Tenant::query()->pluck('id')->all();
        $map = self::mapForTenants($tenantIds);

        $counts = [];
        foreach ($map as $info) {
            $key = $info['code'];
            if (! isset($counts[$key])) {
                $counts[$key] = ['code' => $info['code'], 'name' => $info['name'], 'count' => 0];
            }
            $counts[$key]['count']++;
        }

        // Sort descending by count
        usort($counts, fn ($a, $b) => $b['count'] <=> $a['count']);

        $result = [];
        foreach (array_values($counts) as $idx => $item) {
            $result[] = [
                'code' => $item['code'],
                'name' => $item['name'],
                'count' => $item['count'],
                'color' => $colors[$idx % count($colors)],
            ];
        }

        return $result;
    }
}
