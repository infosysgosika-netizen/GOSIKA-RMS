<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Platform;

use App\Http\Controllers\Controller;
use App\Mail\TransactionalEmail;
use App\Models\PlatformSetting;
use App\Services\EmailTemplateDefaults;
use App\Services\PlatformMailSettings;
use App\Support\ApiResponse;
use App\Support\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Storage;
use RuntimeException;

class PlatformSettingsController extends Controller
{
    public function __construct(private readonly PlatformMailSettings $mailSettings)
    {
    }

    public function show(): JsonResponse
    {
        return ApiResponse::success($this->grouped());
    }

    private function isManagedLogoPath(mixed $path): bool
    {
        return is_string($path) && str_starts_with($path, 'platform/branding/');
    }

    public function update(Request $request): JsonResponse
    {
        $sections = $request->validate([
            'company' => ['sometimes', 'array'],
            'subscription_defaults' => ['sometimes', 'array'],
            'email' => ['sometimes', 'array'],
            'subscription_defaults.email_reminder_days' => ['sometimes', 'array', 'max:10'],
            'subscription_defaults.email_reminder_days.*' => ['integer', 'min:1', 'max:90', 'distinct'],
            'email.from_name' => ['sometimes', 'string', 'max:120'],
            'email.from_email' => ['sometimes', 'nullable', 'email', 'max:254'],
            'email.reply_to' => ['nullable', 'email', 'max:254'],
            'email.smtp_host' => ['sometimes', 'nullable', 'string', 'max:255'],
            'email.smtp_port' => ['sometimes', 'integer', 'min:1', 'max:65535'],
            'email.smtp_username' => ['nullable', 'string', 'max:255'],
            'email.smtp_password' => ['nullable', 'string', 'max:1000'],
            'email.smtp_password_configured' => ['sometimes', 'boolean'],
            'email.clear_smtp_password' => ['sometimes', 'boolean'],
            'email.encryption' => ['sometimes', 'in:tls,ssl,none'],
            'email_templates' => ['sometimes', 'array'],
            'email_templates.*.label' => ['sometimes', 'string', 'max:100'],
            'email_templates.*.subject' => ['sometimes', 'string', 'min:1', 'max:180', 'not_regex:/[\r\n]/'],
            'email_templates.*.heading' => ['sometimes', 'string', 'min:1', 'max:180'],
            'email_templates.*.body' => ['sometimes', 'string', 'max:5000'],
            'email_templates.*.action_label' => ['sometimes', 'string', 'min:1', 'max:100'],
            'payments' => ['sometimes', 'array'],
            'notifications' => ['sometimes', 'array'],
        ]);

        foreach ($sections as $group => $values) {
            if ($group === 'email') {
                $this->mailSettings->update($values);
                continue;
            }

            PlatformSetting::query()->updateOrCreate(
                ['key' => "section_{$group}"],
                ['group' => $group, 'value' => $values],
            );
        }

        AuditLogger::log('platform_settings.updated', 'Updated platform configuration', null, ['sections' => array_keys($sections)], $request);

        return ApiResponse::success($this->grouped(), 'Platform settings saved.');
    }

    public function sendTestEmail(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'recipient' => ['required', 'email', 'max:254'],
        ]);

        try {
            $settings = $this->mailSettings->configure();
        } catch (RuntimeException $exception) {
            return ApiResponse::error($exception->getMessage(), 422);
        }

        Mail::mailer('smtp')->to($validated['recipient'])->send(new TransactionalEmail(
            'GOSIKA RMS SMTP test',
            'Your email settings are working',
            'This test email confirms that GOSIKA RMS can send mail using the SMTP settings saved in Platform Settings.',
            null,
            'Open GOSIKA RMS',
            null,
            [],
            [],
            $settings['reply_to'],
        ));

        AuditLogger::log('platform_settings.email_tested', 'Sent an SMTP test email', null, [], $request);

        return ApiResponse::success(['recipient' => $validated['recipient']], 'Test email sent.');
    }

    public function uploadLogo(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'logo' => ['required', 'image', 'mimes:jpg,jpeg,png,webp', 'max:2048'],
        ]);

        $disk = Storage::disk('public');
        $existing = PlatformSetting::query()->where('key', 'brand_logo')->first();
        $oldPath = is_array($existing?->value) ? ($existing->value['path'] ?? null) : null;
        $path = $disk->putFile('platform/branding', $validated['logo']);

        if (! is_string($path)) {
            throw new RuntimeException('Could not store the platform logo.');
        }

        PlatformSetting::query()->updateOrCreate(
            ['key' => 'brand_logo'],
            ['group' => 'company', 'value' => ['path' => $path]],
        );

        if ($this->isManagedLogoPath($oldPath) && $oldPath !== $path) {
            $disk->delete($oldPath);
        }

        AuditLogger::log('platform_branding.logo_updated', 'Updated platform logo', null, [], $request);

        return ApiResponse::success(['logo_url' => $disk->url($path)], 'Platform logo updated.');
    }

    public function deleteLogo(Request $request): JsonResponse
    {
        $setting = PlatformSetting::query()->where('key', 'brand_logo')->first();
        $path = is_array($setting?->value) ? ($setting->value['path'] ?? null) : null;

        if ($this->isManagedLogoPath($path)) {
            Storage::disk('public')->delete($path);
        }

        $setting?->delete();
        AuditLogger::log('platform_branding.logo_removed', 'Removed platform logo', null, [], $request);

        return ApiResponse::success(['logo_url' => null], 'Platform logo removed.');
    }

    private function grouped(): array
    {
        $rows = PlatformSetting::query()->get()->keyBy('key');
        $logoSetting = $rows->get('brand_logo')?->value;
        $logoPath = is_array($logoSetting) ? ($logoSetting['path'] ?? null) : null;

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
                'logo_url' => is_string($logoPath) ? Storage::disk('public')->url($logoPath) : null,
            ],
            'subscription_defaults' => [
                'trial_days' => (int) ($rows->get('default_trial_days')?->value ?? 14),
                'grace_period_days' => (int) ($rows->get('grace_period_days')?->value ?? 7),
                'billing_cycle' => 'monthly',
                'currency' => 'NPR',
                'auto_renew' => true,
                'prorate_upgrades' => true,
                'email_reminder_days' => [7, 3, 1],
                'expiry_access_policy' => 'grace_full',
                'default_upgrade_policy' => 'prorate',
                'default_downgrade_policy' => 'end_of_period',
            ],
            'email' => $this->mailSettings->present(),
            'email_templates' => EmailTemplateDefaults::all(),
            'payments' => [
                'currency' => 'NPR',
                'tax_percent' => 13,
                'tax_registration_number' => '',
                'invoice_prefix' => 'GOS-INV',
                'invoice_number_format' => '{PREFIX}-{YYYY}-{NNNNNN}',
                'invoice_terms' => 'Payment is due by the due date. Subscriptions renew according to the selected billing cycle.',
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

        foreach (['company', 'subscription_defaults', 'email_templates', 'payments', 'notifications'] as $group) {
            $stored = $rows->get("section_{$group}")?->value;
            if (is_array($stored)) {
                if ($group === 'email_templates') {
                    foreach ($stored as $templateKey => $templateValues) {
                        if (isset($defaults[$group][$templateKey]) && is_array($templateValues)) {
                            $defaults[$group][$templateKey] = array_merge($defaults[$group][$templateKey], $templateValues);
                        }
                    }
                } else {
                    $defaults[$group] = array_merge($defaults[$group], $stored);
                }
            }
        }

        $defaults['company']['logo_url'] = is_string($logoPath)
            ? Storage::disk('public')->url($logoPath)
            : null;

        return $defaults;
    }
}
