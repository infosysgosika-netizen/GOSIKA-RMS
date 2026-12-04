<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Restaurant;

use App\Http\Controllers\Controller;
use App\Models\RestaurantSetting;
use App\Models\Tenant;
use App\Support\ApiResponse;
use App\Support\Presenters;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class SettingsController extends Controller
{
    public function show(): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $tenant = Tenant::query()->findOrFail($tenantId);

        return ApiResponse::success($this->buildSettings($tenant));
    }

    public function update(Request $request): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $tenant = Tenant::query()->findOrFail($tenantId);

        $validated = $request->validate([
            'restaurant' => ['sometimes', 'array'],
            'restaurant.logo_url' => ['sometimes', 'nullable', 'string', 'max:500'],
            'receipt' => ['sometimes', 'array'],
            'tax' => ['sometimes', 'array'],
            'qr' => ['sometimes', 'array'],
            'notifications' => ['sometimes', 'array'],
        ]);

        if (isset($validated['restaurant'])) {
            $r = $validated['restaurant'];
            $tenant->update(array_filter([
                'name' => $r['name'] ?? null,
                'phone' => $r['phone'] ?? null,
                'owner_email' => $r['email'] ?? null,
                'address' => $r['address'] ?? null,
                'currency' => $r['currency'] ?? null,
                'timezone' => $r['timezone'] ?? null,
            ], fn ($v) => $v !== null));

            foreach (['restaurant_name' => 'name', 'phone' => 'phone', 'email' => 'email', 'address' => 'address', 'currency' => 'currency', 'timezone' => 'timezone'] as $key => $field) {
                if (array_key_exists($field, $r)) {
                    $this->putSetting($tenantId, 'general', $key, $r[$field]);
                }
            }

            if (array_key_exists('logo_url', $r)) {
                $logoPath = Presenters::normalizeMediaPath((string) ($r['logo_url'] ?? ''));
                $tenant->update(['logo_path' => $logoPath]);
                $this->putSetting($tenantId, 'general', 'logo_url', $logoPath);
            }
        }

        if (isset($validated['receipt'])) {
            foreach ($validated['receipt'] as $k => $v) {
                $this->putSetting($tenantId, 'receipt', $k, $v);
            }
        }

        if (isset($validated['tax'])) {
            $t = $validated['tax'];
            if (array_key_exists('tax_inclusive', $t)) {
                $this->putSetting($tenantId, 'tax', 'tax_inclusive', (bool) $t['tax_inclusive']);
            }
            if (array_key_exists('default_tax_percent', $t)) {
                $this->putSetting($tenantId, 'tax', 'default_tax_rate', (float) $t['default_tax_percent']);
            }
            if (array_key_exists('service_charge_percent', $t)) {
                $this->putSetting($tenantId, 'tax', 'service_charge_percent', (float) $t['service_charge_percent']);
            }
        }

        if (isset($validated['qr'])) {
            $q = $validated['qr'];
            if (array_key_exists('enabled', $q)) {
                $this->putSetting($tenantId, 'qr', 'enabled', (bool) $q['enabled']);
            }
            if (array_key_exists('require_customer_phone', $q)) {
                $this->putSetting($tenantId, 'qr', 'require_customer_phone', (bool) $q['require_customer_phone']);
            }
            if (array_key_exists('payment_options', $q)) {
                $this->putSetting($tenantId, 'qr', 'payment_methods', (array) $q['payment_options']);
            }
        }

        if (isset($validated['notifications'])) {
            $n = $validated['notifications'];
            if (array_key_exists('email_notifications', $n)) {
                $this->putSetting($tenantId, 'notifications', 'email', (bool) $n['email_notifications']);
            }
            if (array_key_exists('in_app_notifications', $n)) {
                $this->putSetting($tenantId, 'notifications', 'in_app', (bool) $n['in_app_notifications']);
            }
            if (array_key_exists('order_notifications', $n)) {
                $this->putSetting($tenantId, 'notifications', 'order_notifications', (bool) $n['order_notifications']);
            }
            if (array_key_exists('inventory_notifications', $n)) {
                $this->putSetting($tenantId, 'notifications', 'inventory_notifications', (bool) $n['inventory_notifications']);
            }
        }

        return ApiResponse::success($this->buildSettings($tenant->refresh()), 'Settings updated.');
    }

    private function putSetting(int $tenantId, string $group, string $key, mixed $value): void
    {
        RestaurantSetting::query()->updateOrCreate(
            ['tenant_id' => $tenantId, 'branch_id' => null, 'key' => $key],
            ['group' => $group, 'value' => $value],
        );
    }

    private function buildSettings(Tenant $tenant): array
    {
        $rows = RestaurantSetting::query()
            ->where('tenant_id', $tenant->id)
            ->whereNull('branch_id')
            ->get()
            ->keyBy('key');

        $val = fn (string $key, mixed $default = null) => $rows->get($key)?->value ?? $default;

        return [
            'restaurant' => [
                'name' => (string) $val('restaurant_name', $tenant->name),
                'logo_url' => Presenters::mediaUrl((string) $val('logo_url', $tenant->logo_path)) ?? '',
                'phone' => (string) $val('phone', $tenant->phone ?? ''),
                'email' => (string) $val('email', $tenant->owner_email),
                'address' => (string) $val('address', $tenant->address ?? ''),
                'currency' => (string) $val('currency', $tenant->currency),
                'timezone' => (string) $val('timezone', $tenant->timezone),
            ],
            'receipt' => [
                'header' => (string) $val('header', $tenant->name),
                'footer' => (string) $val('footer', 'Thank you for dining with us.'),
                'show_logo' => (bool) $val('show_logo', true),
                'show_tax' => (bool) $val('show_tax', true),
                'paper_size' => (string) $val('paper_size', '80mm'),
            ],
            'tax' => [
                'tax_inclusive' => (bool) $val('tax_inclusive', false),
                'default_tax_percent' => (float) $val('default_tax_rate', 13),
                'service_charge_percent' => (float) $val('service_charge_percent', 0),
            ],
            'qr' => [
                'enabled' => (bool) $val('enabled', true),
                'payment_options' => (array) $val('payment_methods', ['cash', 'esewa', 'khalti']),
                'require_customer_phone' => (bool) $val('require_customer_phone', true),
            ],
            'notifications' => [
                'email_notifications' => (bool) $val('email', true),
                'in_app_notifications' => (bool) $val('in_app', true),
                'order_notifications' => (bool) $val('order_notifications', true),
                'inventory_notifications' => (bool) $val('inventory_notifications', true),
            ],
        ];
    }
}
