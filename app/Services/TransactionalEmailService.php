<?php

declare(strict_types=1);

namespace App\Services;

use App\Jobs\SendTransactionalEmail;
use App\Models\PlatformSetting;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use InvalidArgumentException;
use Throwable;

class TransactionalEmailService
{
    public function queue(
        string $templateKey,
        string $recipient,
        array $variables = [],
        ?string $actionUrl = null,
        array $details = [],
        array $items = [],
    ): void {
        dispatch($this->makeJob(
            $templateKey,
            $recipient,
            $variables,
            $actionUrl,
            $details,
            $items,
        ));
    }

    public function sendNow(
        string $templateKey,
        string $recipient,
        array $variables = [],
        ?string $actionUrl = null,
        array $details = [],
        array $items = [],
    ): void {
        app(\Illuminate\Contracts\Bus\Dispatcher::class)->dispatchSync($this->makeJob(
            $templateKey,
            $recipient,
            $variables,
            $actionUrl,
            $details,
            $items,
        ));
    }

    private function makeJob(
        string $templateKey,
        string $recipient,
        array $variables,
        ?string $actionUrl,
        array $details,
        array $items,
    ): SendTransactionalEmail {
        $defaults = EmailTemplateDefaults::all();

        if (! isset($defaults[$templateKey])) {
            throw new InvalidArgumentException("Unknown transactional email template: {$templateKey}");
        }

        if (filter_var($recipient, FILTER_VALIDATE_EMAIL) === false) {
            throw new InvalidArgumentException('A valid email address is required to queue a transactional email.');
        }

        $savedTemplates = PlatformSetting::query()->where('key', 'section_email_templates')->first()?->value;
        $savedTemplates = is_array($savedTemplates) ? $savedTemplates : [];
        $template = array_merge($defaults[$templateKey], is_array($savedTemplates[$templateKey] ?? null) ? $savedTemplates[$templateKey] : []);
        $replacements = [];

        foreach ($variables as $key => $value) {
            $replacements['{{'.$key.'}}'] = str_replace(["\r", "\n"], ' ', (string) $value);
        }

        $logoSetting = PlatformSetting::query()->where('key', 'brand_logo')->first()?->value;
        $logoPath = is_array($logoSetting) ? ($logoSetting['path'] ?? null) : null;
        $logoUrl = is_string($logoPath) ? Storage::disk('public')->url($logoPath) : null;

        return new SendTransactionalEmail(
            $recipient,
            strtr((string) $template['subject'], $replacements),
            strtr((string) $template['heading'], $replacements),
            strtr((string) $template['body'], $replacements),
            $actionUrl,
            (string) $template['action_label'],
            $logoUrl,
            $details,
            $items,
        );
    }

    public function queueOnce(
        string $eventKey,
        string $templateKey,
        string $recipient,
        array $variables = [],
        ?string $actionUrl = null,
        array $details = [],
        array $items = [],
    ): bool {
        $now = now();
        $inserted = DB::table('email_dispatches')->insertOrIgnore([
            'event_key' => $eventKey,
            'recipient' => $recipient,
            'status' => 'pending',
            'created_at' => $now,
            'updated_at' => $now,
        ]);

        if ($inserted === 0) {
            $retryingFailedDispatch = DB::table('email_dispatches')
                ->where('event_key', $eventKey)
                ->where('status', 'failed')
                ->update([
                    'status' => 'pending',
                    'last_error' => null,
                    'updated_at' => $now,
                ]);

            if ($retryingFailedDispatch === 0) {
                return false;
            }
        }

        DB::afterCommit(function () use ($eventKey, $templateKey, $recipient, $variables, $actionUrl, $details, $items): void {
            try {
                $this->queue($templateKey, $recipient, $variables, $actionUrl, $details, $items);
                DB::table('email_dispatches')->where('event_key', $eventKey)->update([
                    'status' => 'queued',
                    'updated_at' => now(),
                ]);
            } catch (Throwable $exception) {
                DB::table('email_dispatches')->where('event_key', $eventKey)->update([
                    'status' => 'failed',
                    'last_error' => mb_substr($exception->getMessage(), 0, 4000),
                    'updated_at' => now(),
                ]);

                throw $exception;
            }
        });

        return true;
    }
}
