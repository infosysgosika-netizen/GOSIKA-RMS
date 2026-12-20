<?php

declare(strict_types=1);

namespace App\Services;

/**
 * Single server-authoritative tax calculation engine for both
 * tax-inclusive and tax-exclusive pricing modes.
 */
class TaxCalculationService
{
    /**
     * @return array{base: float, discount: float, taxable: float, tax: float, total: float}
     */
    public function calculateLine(
        float $unitPrice,
        float $quantity,
        float $taxRatePercent,
        float $lineDiscount = 0.0,
        string $taxMode = 'exclusive',
    ): array {
        $grossBase = round(max($unitPrice, 0) * max($quantity, 0), 2);
        $discount = round(min(max($lineDiscount, 0), $grossBase), 2);
        $afterDiscount = round($grossBase - $discount, 2);
        $rate = max($taxRatePercent, 0) / 100;

        if ($taxMode === 'inclusive' && $rate > 0) {
            $taxable = round($afterDiscount / (1 + $rate), 2);
            $tax = round($afterDiscount - $taxable, 2);
            $total = $afterDiscount;
        } else {
            $taxable = $afterDiscount;
            $tax = 0.0;
            $total = $afterDiscount;
        }

        return [
            'base' => $grossBase,
            'discount' => $discount,
            'taxable' => $taxable,
            'tax' => $tax,
            'total' => $total,
        ];
    }
}
