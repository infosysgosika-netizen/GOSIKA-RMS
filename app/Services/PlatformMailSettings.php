<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\PlatformSetting;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\Crypt;
use RuntimeException;

class PlatformMailSettings
{
    public function present(): array
    {
        $stored = $this->stored();

        return [
            'from_name' => $stored['from_name'] ?? 'GOSIKA RMS',
            'from_email' => $stored['from_email'] ?? '',
            'reply_to' => $stored['reply_to'] ?? '',
            'smtp_host' => $stored['smtp_host'] ?? '',
            'smtp_port' => (int) ($stored['smtp_port'] ?? 587),
            'smtp_username' => $stored['smtp_username'] ?? '',
            'smtp_password' => '',
            'smtp_password_configured' => is_string($stored['smtp_password_encrypted'] ?? null)
                && $stored['smtp_password_encrypted'] !== '',
            'encryption' => $stored['encryption'] ?? 'tls',
            'clear_smtp_password' => false,
        ];
    }

    public function update(array $values): void
    {
        $stored = $this->stored();
        $password = $stored['smtp_password_encrypted'] ?? null;

        if (($values['clear_smtp_password'] ?? false) === true) {
            $password = null;
        } elseif (is_string($values['smtp_password'] ?? null) && $values['smtp_password'] !== '') {
            $password = Crypt::encryptString($values['smtp_password']);
        }

        PlatformSetting::query()->updateOrCreate(
            ['key' => 'section_email'],
            [
                'group' => 'email',
                'value' => [
                    'from_name' => $values['from_name'] ?? ($stored['from_name'] ?? 'GOSIKA RMS'),
                    'from_email' => $values['from_email'] ?? ($stored['from_email'] ?? ''),
                    'reply_to' => $values['reply_to'] ?? ($stored['reply_to'] ?? ''),
                    'smtp_host' => $values['smtp_host'] ?? ($stored['smtp_host'] ?? ''),
                    'smtp_port' => (int) ($values['smtp_port'] ?? ($stored['smtp_port'] ?? 587)),
                    'smtp_username' => $values['smtp_username'] ?? ($stored['smtp_username'] ?? ''),
                    'smtp_password_encrypted' => $password,
                    'encryption' => $values['encryption'] ?? ($stored['encryption'] ?? 'tls'),
                ],
            ],
        );
    }

    public function configure(): array
    {
        $stored = $this->stored();
        $host = trim((string) ($stored['smtp_host'] ?? ''));
        $fromAddress = trim((string) ($stored['from_email'] ?? ''));
        $username = trim((string) ($stored['smtp_username'] ?? ''));
        $encryptedPassword = $stored['smtp_password_encrypted'] ?? null;

        if ($host === '' || filter_var($fromAddress, FILTER_VALIDATE_EMAIL) === false) {
            throw new RuntimeException('Configure the SMTP host and a valid sender email in Platform Settings before sending email.');
        }

        if ($username !== '' && (! is_string($encryptedPassword) || $encryptedPassword === '')) {
            throw new RuntimeException('Configure the SMTP password in Platform Settings before sending email.');
        }

        $password = is_string($encryptedPassword) && $encryptedPassword !== ''
            ? Crypt::decryptString($encryptedPassword)
            : null;
        $encryption = $stored['encryption'] ?? 'tls';
        $scheme = $encryption === 'ssl' ? 'smtps' : 'smtp';

        Config::set('mail.default', 'smtp');
        Config::set('mail.from', [
            'address' => $fromAddress,
            'name' => (string) ($stored['from_name'] ?? 'GOSIKA RMS'),
        ]);
        Config::set('mail.mailers.smtp', [
            'transport' => 'smtp',
            'scheme' => $scheme,
            'auto_tls' => $encryption === 'tls',
            'require_tls' => $encryption === 'tls',
            'url' => null,
            'host' => $host,
            'port' => (int) ($stored['smtp_port'] ?? 587),
            'username' => $username !== '' ? $username : null,
            'password' => $password,
            'timeout' => 15,
            'local_domain' => parse_url((string) config('app.url'), PHP_URL_HOST),
        ]);
        app('mail.manager')->purge('smtp');

        return [
            'reply_to' => filter_var($stored['reply_to'] ?? null, FILTER_VALIDATE_EMAIL)
                ? $stored['reply_to']
                : null,
        ];
    }

    private function stored(): array
    {
        $stored = PlatformSetting::query()->where('key', 'section_email')->first()?->value;

        return is_array($stored) ? $stored : [];
    }
}
