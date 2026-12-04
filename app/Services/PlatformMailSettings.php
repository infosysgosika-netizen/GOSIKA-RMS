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
        $environment = $this->environmentSettings();
        $settings = $this->resolvedSettings($stored, $environment);
        $platformPasswordConfigured = \is_string($stored['smtp_password_encrypted'] ?? null)
            && $stored['smtp_password_encrypted'] !== '';
        $environmentPasswordConfigured = $environment['smtp_password'] !== '';

        return [
            'from_name' => $settings['from_name'],
            'from_email' => $settings['from_email'],
            'reply_to' => $settings['reply_to'],
            'smtp_host' => $settings['smtp_host'],
            'smtp_port' => $settings['smtp_port'],
            'smtp_username' => $settings['smtp_username'],
            'smtp_password' => '',
            'smtp_password_configured' => $platformPasswordConfigured || $environmentPasswordConfigured,
            'smtp_password_source' => $platformPasswordConfigured
                ? 'platform'
                : ($environmentPasswordConfigured ? 'environment' : null),
            'encryption' => $settings['encryption'],
            'clear_smtp_password' => false,
        ];
    }

    public function update(array $values): void
    {
        $stored = $this->stored();
        $settings = $this->resolvedSettings($stored, $this->environmentSettings());
        $password = $stored['smtp_password_encrypted'] ?? null;

        if (($values['clear_smtp_password'] ?? false) === true) {
            $password = null;
        } elseif (\is_string($values['smtp_password'] ?? null) && $values['smtp_password'] !== '') {
            $password = Crypt::encryptString($values['smtp_password']);
        }

        PlatformSetting::query()->updateOrCreate(
            ['key' => 'section_email'],
            [
                'group' => 'email',
                'value' => [
                    'from_name' => $values['from_name'] ?? $settings['from_name'],
                    'from_email' => $values['from_email'] ?? $settings['from_email'],
                    'reply_to' => $values['reply_to'] ?? $settings['reply_to'],
                    'smtp_host' => $values['smtp_host'] ?? $settings['smtp_host'],
                    'smtp_port' => (int) ($values['smtp_port'] ?? $settings['smtp_port']),
                    'smtp_username' => $values['smtp_username'] ?? $settings['smtp_username'],
                    'smtp_password_encrypted' => $password,
                    'encryption' => $values['encryption'] ?? $settings['encryption'],
                ],
            ],
        );
    }

    public function configure(): array
    {
        $stored = $this->stored();
        $environment = $this->environmentSettings();
        $settings = $this->resolvedSettings($stored, $environment);
        $host = trim($settings['smtp_host']);
        $fromAddress = trim($settings['from_email']);
        $username = trim($settings['smtp_username']);
        $encryptedPassword = $stored['smtp_password_encrypted'] ?? null;

        if ($host === '' || filter_var($fromAddress, FILTER_VALIDATE_EMAIL) === false) {
            throw new RuntimeException('Configure the SMTP host and a valid sender email in Platform Settings or the server mail environment before sending email.');
        }

        if ($username !== '' && (! \is_string($encryptedPassword) || $encryptedPassword === '') && $environment['smtp_password'] === '') {
            throw new RuntimeException('Configure the SMTP password in Platform Settings or the server mail environment before sending email.');
        }

        $password = \is_string($encryptedPassword) && $encryptedPassword !== ''
            ? Crypt::decryptString($encryptedPassword)
            : ($environment['smtp_password'] !== '' ? $environment['smtp_password'] : null);
        $encryption = $settings['encryption'];
        $scheme = $encryption === 'ssl' ? 'smtps' : 'smtp';

        Config::set('mail.default', 'smtp');
        Config::set('mail.from', [
            'address' => $fromAddress,
            'name' => $settings['from_name'],
        ]);
        Config::set('mail.mailers.smtp', [
            'transport' => 'smtp',
            'scheme' => $scheme,
            'auto_tls' => $encryption === 'tls',
            'require_tls' => $encryption === 'tls',
            'url' => null,
            'host' => $host,
            'port' => $settings['smtp_port'],
            'username' => $username !== '' ? $username : null,
            'password' => $password,
            'timeout' => 15,
            'local_domain' => parse_url((string) config('app.url'), PHP_URL_HOST),
        ]);
        app('mail.manager')->purge('smtp');

        return [
            'reply_to' => filter_var($settings['reply_to'], FILTER_VALIDATE_EMAIL)
                ? $settings['reply_to']
                : null,
        ];
    }

    private function environmentSettings(): array
    {
        $mailer = (array) config('mail.mailers.smtp', []);
        $port = (int) ($mailer['port'] ?? 587);
        $configuredEncryption = $mailer['encryption'] ?? null;
        $scheme = $mailer['scheme'] ?? null;
        $encryption = \in_array($configuredEncryption, ['tls', 'ssl', 'none'], true)
            ? $configuredEncryption
            : (\in_array($scheme, ['smtps', 'ssl'], true) || $port === 465 ? 'ssl' : 'tls');

        return [
            'from_name' => (string) config('mail.from.name', 'GOSIKA RMS'),
            'from_email' => (string) config('mail.from.address', ''),
            'reply_to' => '',
            'smtp_host' => (string) ($mailer['host'] ?? ''),
            'smtp_port' => $port,
            'smtp_username' => (string) ($mailer['username'] ?? ''),
            'smtp_password' => (string) ($mailer['password'] ?? ''),
            'encryption' => $encryption,
        ];
    }

    private function resolvedSettings(array $stored, array $environment): array
    {
        $settings = [];

        foreach (['from_name', 'from_email', 'reply_to', 'smtp_host', 'smtp_port', 'smtp_username', 'encryption'] as $key) {
            $storedValue = $stored[$key] ?? null;
            $settings[$key] = $storedValue === null || $storedValue === ''
                ? $environment[$key]
                : $storedValue;
        }

        return $settings;
    }

    private function stored(): array
    {
        $stored = PlatformSetting::query()->where('key', 'section_email')->first()?->value;

        return \is_array($stored) ? $stored : [];
    }
}
