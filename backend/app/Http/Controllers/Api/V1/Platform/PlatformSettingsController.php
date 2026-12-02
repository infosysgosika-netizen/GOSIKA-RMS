<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Platform;

use App\Http\Controllers\Controller;
use App\Models\PlatformSetting;
use App\Support\ApiResponse;
use App\Support\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PlatformSettingsController extends Controller
{
    public function show(): JsonResponse
    {
        return ApiResponse::success($this->grouped());
    }

    public function update(Request $request): JsonResponse
    {
        $sections = $request->validate([
            'company' => ['sometimes', 'array'],
            'subscription_defaults' => ['sometimes', 'array'],
            'email' => ['sometimes', 'array'],
            'payments' => ['sometimes', 'array'],
            'notifications' => ['sometimes', 'array'],
        ]);

        foreach ($sections as $group => $values) {
            PlatformSetting::query()->updateOrCreate(
                ['key' => "section_{$group}"],
                ['group' => $group, 'value' => $values],
            );
        }

        AuditLogger::log('platform_settings.updated', 'Updated platform configuration', null, ['sections' => array_keys($sections)], $request);

        return ApiResponse::success($this->grouped(), 'Platform settings saved.');
    }

    private function grouped(): array
    {
        $rows = PlatformSetting::query()->get()->keyBy('key');

        $defaults = [
            'company' => [
                'name' => $rows->get('company_name')?->value ?? 'GOSIKA INFOSYS PVT. LTD.',
                'legal_name' => 'Gosika Infosys Pvt. Ltd.',
                'email' => $rows->get('support_email')?->value ?? 'support@gosika.com',
                'phone' => $rows->get('support_phone')?->value ?? '+977-1-4000000',
                'website' => 'https://gosika.com',
                'address' => 'Kathmandu, Nepal',
                'city' => 'Kathmandu',
                'country' => 'Nepal',
            ],
            'subscription_defaults' => [
                'trial_days' => (int) ($rows->get('default_trial_days')?->value ?? 14),
                'grace_period_days' => (int) ($rows->get('grace_period_days')?->value ?? 7),
                'billing_cycle' => 'monthly',
                'currency' => 'NPR',
                'auto_renew' => true,
                'prorate_upgrades' => true,
            ],
            'email' => [
                'from_name' => $rows->get('email_from_name')?->value ?? 'GOSIKA RMS',
                'from_email' => $rows->get('email_from_address')?->value ?? 'billing@gosika.com',
                'reply_to' => 'support@gosika.com',
                'smtp_host' => '',
                'smtp_port' => 587,
                'smtp_username' => '',
                'smtp_password' => '',
                'encryption' => 'tls',
            ],
            'payments' => [
                'currency' => 'NPR',
                'tax_percent' => 13,
                'invoice_prefix' => 'INV',
                'auto_generate_invoices' => true,
                'payment_terms_days' => (int) ($rows->get('invoice_due_days')?->value ?? 7),
                'accepted_methods' => implode(', ', (array) ($rows->get('payment_methods')?->value ?? ['bank_transfer', 'esewa', 'khalti', 'fonepay'])),
            ],
            'notifications' => [
                'new_restaurant' => (bool) ($rows->get('notify_on_signup')?->value ?? true),
                'subscription_renewal' => true,
                'payment_received' => (bool) ($rows->get('notify_on_payment')?->value ?? true),
                'payment_failed' => true,
                'ticket_created' => true,
                'weekly_digest' => false,
            ],
        ];

        foreach (array_keys($defaults) as $group) {
            $stored = $rows->get("section_{$group}")?->value;
            if (is_array($stored)) {
                $defaults[$group] = array_merge($defaults[$group], $stored);
            }
        }

        return $defaults;
    }
}
