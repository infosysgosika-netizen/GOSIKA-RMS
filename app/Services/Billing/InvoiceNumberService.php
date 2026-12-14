<?php

declare(strict_types=1);

namespace App\Services\Billing;

use App\Models\InvoiceSequence;
use App\Models\PlatformSetting;
use Carbon\CarbonInterface;
use Illuminate\Support\Facades\DB;

class InvoiceNumberService
{
    public const DEFAULT_FORMAT = 'GOS-INV-{YYYY}-{NNNNNN}';
    public const DEFAULT_PREFIX = 'GOS-INV';

    public function generate(?CarbonInterface $date = null, ?string $prefixOverride = null): string
    {
        $now = $date ?? now();
        $year = (int) $now->format('Y');

        [$prefix, $format] = $this->resolveSettings($prefixOverride);

        $sequenceNumber = DB::transaction(function () use ($prefix, $year): int {
            $sequence = InvoiceSequence::query()
                ->where('prefix', $prefix)
                ->where('year', $year)
                ->lockForUpdate()
                ->first();

            if (! $sequence) {
                DB::table('invoice_sequences')->insertOrIgnore([
                    'prefix' => $prefix,
                    'year' => $year,
                    'last_number' => 0,
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);

                $sequence = InvoiceSequence::query()
                    ->where('prefix', $prefix)
                    ->where('year', $year)
                    ->lockForUpdate()
                    ->firstOrFail();
            }

            $nextNumber = (int) $sequence->last_number + 1;
            $sequence->last_number = $nextNumber;
            $sequence->save();

            return $nextNumber;
        });

        return $this->formatNumber($format, $prefix, $year, $sequenceNumber);
    }

    /**
     * @return array{0: string, 1: string}
     */
    private function resolveSettings(?string $prefixOverride): array
    {
        $settings = PlatformSetting::query()
            ->whereIn('key', ['section_payments', 'invoice_prefix', 'invoice_format'])
            ->get()
            ->keyBy('key');

        $paymentsSection = $settings->get('section_payments')?->value;
        $paymentsSection = is_array($paymentsSection) ? $paymentsSection : [];

        $configuredPrefix = $prefixOverride
            ?? ($paymentsSection['invoice_prefix'] ?? null)
            ?? ($settings->get('invoice_prefix')?->value ?? null);

        $prefix = is_string($configuredPrefix) && trim($configuredPrefix) !== ''
            ? substr(strtoupper(trim($configuredPrefix)), 0, 24)
            : self::DEFAULT_PREFIX;

        $configuredFormat = ($paymentsSection['invoice_format'] ?? null)
            ?? ($settings->get('invoice_format')?->value ?? null);

        if (is_string($configuredFormat) && trim($configuredFormat) !== '') {
            $format = trim($configuredFormat);
        } elseif ($prefix !== self::DEFAULT_PREFIX) {
            $format = '{PREFIX}-{YYYY}-{NNNNNN}';
        } else {
            $format = self::DEFAULT_FORMAT;
        }

        return [$prefix, $format];
    }

    private function formatNumber(string $format, string $prefix, int $year, int $sequenceNumber): string
    {
        $formatted = str_replace(
            ['{PREFIX}', '{YYYY}', '{YY}'],
            [$prefix, sprintf('%04d', $year), substr(sprintf('%04d', $year), -2)],
            $format
        );

        $formatted = preg_replace_callback(
            '/\{(N+)\}/',
            fn (array $matches): string => str_pad((string) $sequenceNumber, strlen($matches[1]), '0', STR_PAD_LEFT),
            $formatted
        ) ?? $formatted;

        return $formatted;
    }
}
