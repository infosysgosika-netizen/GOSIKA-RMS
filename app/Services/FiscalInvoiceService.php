<?php

declare(strict_types=1);

namespace App\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Internal immutable fiscal invoice foundation & hash-chained audit service.
 * Live IRD CBMS submission is intentionally NOT implemented until official
 * IRD specifications and sandbox credentials are verified.
 */
class FiscalInvoiceService
{
    public function getOrCreateActiveFiscalYear(int $tenantId): object
    {
        $fy = DB::table('fiscal_years')
            ->where('tenant_id', $tenantId)
            ->where('is_active', true)
            ->orderByDesc('id')
            ->first();

        if ($fy) {
            return $fy;
        }

        $label = now()->format('Y').'/'.now()->addYear()->format('y');
        $id = DB::table('fiscal_years')->insertGetId([
            'tenant_id' => $tenantId,
            'label' => $label,
            'start_date' => now()->startOfYear()->toDateString(),
            'end_date' => now()->endOfYear()->toDateString(),
            'is_active' => true,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        return DB::table('fiscal_years')->where('id', $id)->first();
    }

    public function finalizeFromSalesDocument(int $tenantId, int $branchId, int $salesDocumentId, ?int $actorId = null): array
    {
        return DB::transaction(function () use ($tenantId, $branchId, $salesDocumentId, $actorId): array {
            $existing = DB::table('electronic_invoices')
                ->where('tenant_id', $tenantId)
                ->where('sales_document_id', $salesDocumentId)
                ->first();

            if ($existing) {
                return (array) $existing;
            }

            $doc = DB::table('sales_documents')
                ->where('tenant_id', $tenantId)
                ->where('id', $salesDocumentId)
                ->firstOrFail();

            $lines = DB::table('sales_document_lines')->where('sales_document_id', $doc->id)->get();
            $fy = $this->getOrCreateActiveFiscalYear($tenantId);

            $seq = DB::table('fiscal_invoice_sequences')
                ->where('tenant_id', $tenantId)
                ->where('branch_id', $branchId)
                ->where('fiscal_year_id', $fy->id)
                ->where('document_type', 'sales_invoice')
                ->lockForUpdate()
                ->first();

            if (! $seq) {
                $seqId = DB::table('fiscal_invoice_sequences')->insertGetId([
                    'tenant_id' => $tenantId,
                    'branch_id' => $branchId,
                    'fiscal_year_id' => $fy->id,
                    'document_type' => 'sales_invoice',
                    'prefix' => 'TI',
                    'last_number' => 1,
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
                $nextNum = 1;
                $prefix = 'TI';
            } else {
                $nextNum = (int) $seq->last_number + 1;
                $prefix = $seq->prefix;
                DB::table('fiscal_invoice_sequences')->where('id', $seq->id)->update([
                    'last_number' => $nextNum,
                    'updated_at' => now(),
                ]);
            }

            $fiscalNumber = sprintf('%s-%s-%06d', $prefix, str_replace('/', '-', $fy->label), $nextNum);

            $profile = DB::table('taxpayer_profiles')
                ->where('tenant_id', $tenantId)
                ->orderByDesc('id')
                ->first();
            $tenant = DB::table('tenants')->where('id', $tenantId)->first();

            $snapshotPayload = [
                'fiscal_number' => $fiscalNumber,
                'seller_pan' => $profile?->pan_number ?? $tenant?->tax_number,
                'taxable_amount' => (float) $doc->taxable_amount,
                'tax_amount' => (float) $doc->tax_amount,
                'total_amount' => (float) $doc->total_amount,
                'lines' => $lines->map(fn ($l) => [
                    'description' => $l->product_name,
                    'qty' => (float) $l->quantity,
                    'unit_price' => (float) $l->unit_price,
                    'line_total' => (float) $l->line_total,
                ])->all(),
            ];
            $payloadHash = hash('sha256', json_encode($snapshotPayload, JSON_THROW_ON_ERROR));

            $invoiceId = DB::table('electronic_invoices')->insertGetId([
                'tenant_id' => $tenantId,
                'branch_id' => $branchId,
                'sales_document_id' => $doc->id,
                'fiscal_year_id' => $fy->id,
                'fiscal_number' => $fiscalNumber,
                'seller_name' => $profile?->legal_name ?? $tenant?->name ?? 'Business',
                'seller_pan' => $profile?->pan_number ?? $tenant?->tax_number,
                'buyer_name' => null,
                'buyer_pan' => null,
                'taxable_amount' => $doc->taxable_amount,
                'tax_amount' => $doc->tax_amount,
                'total_amount' => $doc->total_amount,
                'status' => 'finalized',
                'payload_hash' => $payloadHash,
                'cbms_status' => 'not_submitted_mock',
                'print_count' => 1,
                'finalized_at' => now(),
                'finalized_by' => $actorId,
                'created_at' => now(),
                'updated_at' => now(),
            ]);

            foreach ($lines as $line) {
                DB::table('electronic_invoice_lines')->insert([
                    'electronic_invoice_id' => $invoiceId,
                    'description' => $line->product_name.($line->variant_name ? " ({$line->variant_name})" : ''),
                    'quantity' => $line->quantity,
                    'unit_price' => $line->unit_price,
                    'tax_rate' => $line->tax_rate,
                    'taxable_amount' => $line->taxable_amount,
                    'tax_amount' => $line->tax_amount,
                    'line_total' => $line->line_total,
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
            }

            $this->appendAuditEvent($tenantId, $invoiceId, 'invoice.finalized', $actorId, [
                'fiscal_number' => $fiscalNumber,
                'payload_hash' => $payloadHash,
            ]);

            DB::table('cbms_submissions')->insert([
                'tenant_id' => $tenantId,
                'electronic_invoice_id' => $invoiceId,
                'environment' => 'mock',
                'idempotency_key' => 'cbms-'.Str::uuid()->toString(),
                'status' => 'pending_official_spec',
                'response_summary' => 'Awaiting verified official IRD CBMS specification before live submission.',
                'attempts_count' => 0,
                'created_at' => now(),
                'updated_at' => now(),
            ]);

            return (array) DB::table('electronic_invoices')->where('id', $invoiceId)->first();
        });
    }

    public function logReprint(int $tenantId, int $invoiceId, ?int $actorId, ?string $reason = null): array
    {
        return DB::transaction(function () use ($tenantId, $invoiceId, $actorId, $reason): array {
            $invoice = DB::table('electronic_invoices')
                ->where('tenant_id', $tenantId)
                ->where('id', $invoiceId)
                ->lockForUpdate()
                ->firstOrFail();

            $copyNumber = (int) $invoice->print_count + 1;
            DB::table('electronic_invoices')->where('id', $invoice->id)->update([
                'print_count' => $copyNumber,
                'updated_at' => now(),
            ]);

            DB::table('invoice_reprints')->insert([
                'tenant_id' => $tenantId,
                'electronic_invoice_id' => $invoice->id,
                'copy_number' => $copyNumber,
                'reason' => $reason,
                'printed_by' => $actorId,
                'created_at' => now(),
                'updated_at' => now(),
            ]);

            $this->appendAuditEvent($tenantId, $invoice->id, 'invoice.reprinted', $actorId, [
                'copy_number' => $copyNumber,
                'reason' => $reason,
            ]);

            return ['copy_number' => $copyNumber, 'fiscal_number' => $invoice->fiscal_number];
        });
    }

    private function appendAuditEvent(int $tenantId, int $invoiceId, string $eventType, ?int $actorId, array $metadata = []): void
    {
        $prev = DB::table('invoice_audit_events')
            ->where('electronic_invoice_id', $invoiceId)
            ->orderByDesc('id')
            ->first();

        $previousHash = $prev?->event_hash;
        $hashInput = json_encode([$previousHash, $invoiceId, $eventType, $actorId, $metadata], JSON_THROW_ON_ERROR);
        $eventHash = hash('sha256', $hashInput);

        DB::table('invoice_audit_events')->insert([
            'tenant_id' => $tenantId,
            'electronic_invoice_id' => $invoiceId,
            'event_type' => $eventType,
            'actor_id' => $actorId,
            'previous_hash' => $previousHash,
            'event_hash' => $eventHash,
            'metadata' => json_encode($metadata, JSON_THROW_ON_ERROR),
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }
}
