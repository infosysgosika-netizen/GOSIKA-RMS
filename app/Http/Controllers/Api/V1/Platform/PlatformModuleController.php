<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Platform;

use App\Http\Controllers\Controller;
use App\Models\BusinessType;
use App\Models\ModuleRegistry;
use App\Models\Tenant;
use App\Models\TenantModule;
use App\Support\ApiResponse;
use App\Support\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class PlatformModuleController extends Controller
{
    public function businessCategories(): JsonResponse
    {
        $categories = BusinessType::query()
            ->withCount('tenantProfiles')
            ->orderBy('sort_order')
            ->get();

        return ApiResponse::success($categories);
    }

    public function storeBusinessCategory(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'code' => ['required', 'string', 'max:60', 'unique:business_types,code'],
            'name' => ['required', 'string', 'max:120'],
            'description' => ['nullable', 'string'],
            'icon' => ['nullable', 'string', 'max:60'],
            'default_modules' => ['nullable', 'array'],
            'available_modules' => ['nullable', 'array'],
            'status' => [Rule::in(['active', 'inactive'])],
            'sort_order' => ['integer', 'min:0'],
        ]);

        $category = BusinessType::query()->create($validated);
        AuditLogger::log('platform.business_category_created', "Created business category {$category->name}", $category, [], $request);

        return ApiResponse::created($category, 'Business category created.');
    }

    public function updateBusinessCategory(Request $request, int $id): JsonResponse
    {
        $category = BusinessType::query()->findOrFail($id);
        $validated = $request->validate([
            'name' => ['sometimes', 'string', 'max:120'],
            'description' => ['nullable', 'string'],
            'icon' => ['nullable', 'string', 'max:60'],
            'default_modules' => ['nullable', 'array'],
            'available_modules' => ['nullable', 'array'],
            'status' => [Rule::in(['active', 'inactive'])],
            'sort_order' => ['integer', 'min:0'],
        ]);

        $category->fill($validated)->save();
        AuditLogger::log('platform.business_category_updated', "Updated business category {$category->name}", $category, $validated, $request);

        return ApiResponse::success($category->refresh(), 'Business category updated.');
    }

    public function moduleRegistry(): JsonResponse
    {
        $counts = TenantModule::query()
            ->withoutGlobalScope('tenant')
            ->where('status', 'enabled')
            ->selectRaw('module_key, COUNT(*) as tenant_count')
            ->groupBy('module_key')
            ->pluck('tenant_count', 'module_key');

        $modules = ModuleRegistry::query()->orderBy('sort_order')->get()->map(function (ModuleRegistry $mod) use ($counts) {
            return [
                ...$mod->toArray(),
                'active_tenants' => (int) ($counts[$mod->module_key] ?? 0),
            ];
        });

        return ApiResponse::success($modules);
    }

    public function updateModule(Request $request, string $moduleKey): JsonResponse
    {
        $module = ModuleRegistry::query()->where('module_key', $moduleKey)->firstOrFail();
        $validated = $request->validate([
            'name' => ['sometimes', 'string', 'max:120'],
            'description' => ['nullable', 'string'],
            'version' => ['sometimes', 'string', 'max:20'],
            'status' => [Rule::in(['development', 'testing', 'available', 'deprecated', 'disabled'])],
            'dependencies' => ['nullable', 'array'],
            'default_enabled' => ['boolean'],
        ]);

        $module->fill($validated)->save();
        AuditLogger::log('platform.module_updated', "Updated module {$module->module_key}", $module, $validated, $request);

        return ApiResponse::success($module->refresh(), 'Module updated.');
    }

    public function systemHealth(): JsonResponse
    {
        $dbStatus = 'ok';
        try {
            DB::select('SELECT 1');
        } catch (\Throwable) {
            $dbStatus = 'error';
        }

        $cacheStatus = 'ok';
        try {
            $key = 'gosika_health_check';
            Cache::put($key, 'ok', 10);
            $cacheStatus = Cache::get($key) === 'ok' ? 'ok' : 'error';
        } catch (\Throwable) {
            $cacheStatus = 'error';
        }

        return ApiResponse::success([
            'status' => ($dbStatus === 'ok' && $cacheStatus === 'ok') ? 'healthy' : 'degraded',
            'checked_at' => now()->toIso8601String(),
            'checks' => [
                'database' => ['status' => $dbStatus],
                'cache' => ['status' => $cacheStatus],
                'storage' => ['status' => is_writable(storage_path()) ? 'ok' : 'error'],
                'queue' => ['connection' => config('queue.default')],
            ],
            'summary' => [
                'total_tenants' => Tenant::query()->count(),
                'active_tenants' => Tenant::query()->where('status', 'active')->count(),
                'business_categories' => BusinessType::query()->where('status', 'active')->count(),
                'registered_modules' => ModuleRegistry::query()->count(),
            ],
        ]);
    }
}
