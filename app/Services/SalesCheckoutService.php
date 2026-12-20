<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\Product;
use App\Models\ProductVariant;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class SalesCheckoutService
{
    public function __construct(
        private readonly TaxCalculationService $tax,
        private readonly ProductInventoryService $inventory,
    ) {}

    public function checkout(int $tenantId, int $branchId, array $payload, ?int $actorId = null): array
    {
        $idempotencyKey = $payload['idempotency_key'] ?? null;
        if ($idempotencyKey) {
            $existing = DB::table('sales_documents')
                ->where('tenant_id', $tenantId)
                ->where('idempotency_key', $idempotencyKey)
                ->first();
            if ($existing) {
                return $this->loadDocument($tenantId, (int) $existing->id);
            }
        }

        return DB::transaction(function () use ($tenantId, $branchId, $payload, $actorId, $idempotencyKey): array {
            $taxMode = $payload['tax_mode'] ?? null;
            if (! in_array($taxMode, ['inclusive', 'exclusive'], true)) {
                $settingRow = DB::table('restaurant_settings')
                    ->where('tenant_id', $tenantId)
                    ->where('key', 'tax_inclusive')
                    ->where(fn ($q) => $q->whereNull('branch_id')->orWhere('branch_id', $branchId))
                    ->orderByRaw('branch_id IS NULL ASC')
                    ->first();
                $isInclusive = $settingRow ? (bool) json_decode((string) $settingRow->value, true) : false;
                $taxMode = $isInclusive ? 'inclusive' : 'exclusive';
            }
            $subtotal = 0.0;
            $discountTotal = 0.0;
            $taxableTotal = 0.0;
            $taxTotal = 0.0;
            $grandTotal = 0.0;
            $computedLines = [];

            foreach ($payload['items'] as $item) {
                $product = Product::query()
                    ->withoutGlobalScope('tenant')
                    ->where('tenant_id', $tenantId)
                    ->findOrFail((int) $item['product_id']);

                $variant = null;
                if (! empty($item['product_variant_id'])) {
                    $variant = ProductVariant::query()
                        ->withoutGlobalScope('tenant')
                        ->where('tenant_id', $tenantId)
                        ->where('product_id', $product->id)
                        ->findOrFail((int) $item['product_variant_id']);
                }

                $unitPrice = isset($item['unit_price'])
                    ? (float) $item['unit_price']
                    : (float) ($variant?->price ?? $product->price);
                $qty = (float) $item['quantity'];
                $lineDiscount = (float) ($item['discount_amount'] ?? 0);
                $taxRate = (float) ($product->tax_rate ?? 0);

                $calc = $this->tax->calculateLine($unitPrice, $qty, $taxRate, $lineDiscount, $taxMode);
                $subtotal += $calc['base'];
                $discountTotal += $calc['discount'];
                $taxableTotal += $calc['taxable'];
                $taxTotal += $calc['tax'];
                $grandTotal += $calc['total'];

                $computedLines[] = [
                    'product' => $product,
                    'variant' => $variant,
                    'qty' => $qty,
                    'unit_price' => $unitPrice,
                    'tax_rate' => $taxRate,
                    'calc' => $calc,
                ];
            }

            $orderDiscount = round((float) ($payload['discount_amount'] ?? 0), 2);
            if ($orderDiscount > 0) {
                $discountTotal = round($discountTotal + $orderDiscount, 2);
                $grandTotal = round(max($grandTotal - $orderDiscount, 0), 2);
            }

            $paidInput = 0.0;
            foreach ($payload['payments'] ?? [] as $pay) {
                $paidInput += (float) $pay['amount'];
            }
            $paidInput = round($paidInput, 2);

            $allowCredit = (bool) ($payload['allow_credit'] ?? false);
            if ($paidInput < $grandTotal && ! $allowCredit) {
                throw ValidationException::withMessages([
                    'payments' => ["Payment total ({$paidInput}) is less than grand total ({$grandTotal})."],
                ]);
            }

            $appliedPaid = min($paidInput, $grandTotal);
            $dueAmount = round(max($grandTotal - $appliedPaid, 0), 2);
            $changeDue = round(max($paidInput - $grandTotal, 0), 2);
            $paymentStatus = $dueAmount <= 0 ? 'paid' : ($appliedPaid > 0 ? 'partial' : 'unpaid');

            $docNo = sprintf('INV-%s-%s', now()->format('Ymd'), strtoupper(Str::random(5)));
            $docId = DB::table('sales_documents')->insertGetId([
                'tenant_id' => $tenantId,
                'branch_id' => $branchId,
                'source_type' => $payload['source_type'] ?? 'retail_pos',
                'source_id' => $payload['source_id'] ?? null,
                'document_no' => $docNo,
                'idempotency_key' => $idempotencyKey,
                'customer_id' => $payload['customer_id'] ?? null,
                'status' => 'finalized',
                'payment_status' => $paymentStatus,
                'tax_mode' => $taxMode,
                'subtotal' => round($subtotal, 2),
                'discount_amount' => $discountTotal,
                'taxable_amount' => round($taxableTotal, 2),
                'tax_amount' => round($taxTotal, 2),
                'total_amount' => round($grandTotal, 2),
                'paid_amount' => $appliedPaid,
                'due_amount' => $dueAmount,
                'change_due' => $changeDue,
                'notes' => $payload['notes'] ?? null,
                'finalized_at' => now(),
                'created_by' => $actorId,
                'created_at' => now(),
                'updated_at' => now(),
            ]);

            $warehouse = $this->inventory->getOrCreateDefaultWarehouse($tenantId, $branchId);
            $deductStock = (bool) ($payload['deduct_stock'] ?? true);

            foreach ($computedLines as $line) {
                $p = $line['product'];
                $v = $line['variant'];
                DB::table('sales_document_lines')->insert([
                    'sales_document_id' => $docId,
                    'product_id' => $p->id,
                    'product_variant_id' => $v?->id,
                    'product_name' => $p->name,
                    'variant_name' => $v?->name,
                    'sku' => $v?->sku ?? $p->sku,
                    'barcode' => $v?->barcode ?? $p->barcode,
                    'unit_code' => $p->unit_code,
                    'quantity' => $line['qty'],
                    'unit_price' => $line['unit_price'],
                    'discount_amount' => $line['calc']['discount'],
                    'tax_rate' => $line['tax_rate'],
                    'taxable_amount' => $line['calc']['taxable'],
                    'tax_amount' => $line['calc']['tax'],
                    'line_total' => $line['calc']['total'],
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);

                if ($deductStock && $p->track_stock) {
                    $this->inventory->recordMovement(
                        $tenantId,
                        $branchId,
                        (int) $warehouse->id,
                        (int) $p->id,
                        $v?->id,
                        'sale',
                        -$line['qty'],
                        (float) ($v?->cost_price ?? $p->cost_price ?? 0),
                        'sales_document',
                        $docId,
                        "Sale {$docNo}",
                        $actorId,
                    );
                }
            }

            foreach ($payload['payments'] ?? [] as $pay) {
                $amount = round((float) $pay['amount'], 2);
                if ($amount <= 0) {
                    continue;
                }
                $payId = DB::table('sales_payments')->insertGetId([
                    'tenant_id' => $tenantId,
                    'branch_id' => $branchId,
                    'sales_document_id' => $docId,
                    'method' => $pay['method'],
                    'amount' => $amount,
                    'reference' => $pay['reference'] ?? null,
                    'status' => 'completed',
                    'paid_at' => now(),
                    'created_by' => $actorId,
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);

                DB::table('sales_payment_allocations')->insert([
                    'tenant_id' => $tenantId,
                    'sales_payment_id' => $payId,
                    'sales_document_id' => $docId,
                    'amount' => min($amount, $appliedPaid),
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
            }

            return $this->loadDocument($tenantId, $docId);
        });
    }

    public function loadDocument(int $tenantId, int $docId): array
    {
        $doc = DB::table('sales_documents')
            ->where('tenant_id', $tenantId)
            ->where('id', $docId)
            ->firstOrFail();

        $lines = DB::table('sales_document_lines')->where('sales_document_id', $docId)->get();
        $payments = DB::table('sales_payments')->where('sales_document_id', $docId)->get();

        return [
            ...(array) $doc,
            'lines' => $lines,
            'payments' => $payments,
        ];
    }
}
