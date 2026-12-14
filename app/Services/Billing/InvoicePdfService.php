<?php

declare(strict_types=1);

namespace App\Services\Billing;

use App\Models\SubscriptionInvoice;
use Carbon\Carbon;

class InvoicePdfService
{
    public function __construct(private readonly InvoiceService $invoiceService)
    {
    }

    public function renderHtml(SubscriptionInvoice $invoice): string
    {
        $detail = $this->invoiceService->presentInvoiceDetail($invoice);

        return view('billing.invoice-print', [
            'invoice' => $detail['invoice'],
            'issuer' => $detail['issuer'],
            'billTo' => $detail['bill_to'],
            'subscription' => $detail['subscription'],
            'items' => $detail['items'],
            'payments' => $detail['payments'],
            'creditNotes' => $detail['credit_notes'],
        ])->render();
    }

    public function generatePdf(SubscriptionInvoice $invoice): string
    {
        $detail = $this->invoiceService->presentInvoiceDetail($invoice);

        $inv = $detail['invoice'];
        $issuer = $detail['issuer'];
        $billTo = $detail['bill_to'];
        $items = $detail['items'];
        $payments = $detail['payments'];
        $creditNotes = $detail['credit_notes'];
        $currency = (string) ($inv['currency'] ?? 'NPR');

        $pages = [];
        $commands = [];
        $y = 790.0;

        $newPage = function () use (&$pages, &$commands, &$y): void {
            if ($commands !== []) {
                $pages[] = implode("\n", $commands);
            }
            $commands = [];
            $y = 790.0;
        };

        $ensureSpace = function (float $needed) use (&$y, $newPage): void {
            if ($y - $needed < 55.0) {
                $newPage();
            }
        };

        // Header: Issuer (left) & Invoice Title (right)
        $commands[] = $this->text(45, $y, (string) ($issuer['name'] ?? 'GOSIKA INFOSYS PVT. LTD.'), 15, true);
        $title = ($inv['status'] ?? '') === 'paid' ? 'TAX INVOICE / RECEIPT' : 'INVOICE';
        $commands[] = $this->text(380, $y, $title, 15, true);
        $y -= 16;

        if (! empty($issuer['address'])) {
            $commands[] = $this->text(45, $y, (string) $issuer['address'], 9.5);
        }
        $commands[] = $this->text(380, $y, 'Invoice #: ' . (string) ($inv['number'] ?? ''), 10.5, true);
        $y -= 13;

        $issuerContact = trim(implode(' | ', array_filter([
            $issuer['email'] ?? null,
            $issuer['phone'] ?? null,
        ])));
        if ($issuerContact !== '') {
            $commands[] = $this->text(45, $y, $issuerContact, 9.5);
        }
        $commands[] = $this->text(380, $y, 'Status: ' . strtoupper(str_replace('_', ' ', (string) ($inv['status'] ?? 'unpaid'))), 9.5, true);
        $y -= 13;

        if (! empty($issuer['tax_number'])) {
            $commands[] = $this->text(45, $y, 'PAN / VAT: ' . (string) $issuer['tax_number'], 9.5);
            $y -= 13;
        }

        // Divider line
        $y -= 6;
        $commands[] = $this->line(45, $y, 550, $y, 1.2);
        $y -= 20;

        // Bill To (left) & Dates (right)
        $sectionTop = $y;
        $commands[] = $this->text(45, $y, 'BILL TO', 9, true);
        $commands[] = $this->text(330, $y, 'INVOICE DETAILS', 9, true);
        $y -= 14;

        $billLines = array_filter([
            (string) ($billTo['name'] ?? $billTo['tenant_name'] ?? 'Tenant'),
            ! empty($billTo['contact_name']) ? 'Attn: ' . $billTo['contact_name'] : null,
            $billTo['address'] ?? null,
            trim(implode(', ', array_filter([$billTo['city'] ?? null, $billTo['country'] ?? null]))),
            $billTo['email'] ?? null,
            $billTo['phone'] ?? null,
            ! empty($billTo['tax_number']) ? 'PAN / VAT: ' . $billTo['tax_number'] : null,
        ]);

        $leftY = $y;
        foreach ($billLines as $idx => $lineText) {
            $commands[] = $this->text(45, $leftY, (string) $lineText, $idx === 0 ? 10.5 : 9.5, $idx === 0);
            $leftY -= 13;
        }

        $metaLines = [
            'Type: ' . ucfirst(str_replace('_', ' ', (string) ($inv['type'] ?? 'subscription'))),
            'Issued: ' . (! empty($inv['issued_at']) ? Carbon::parse($inv['issued_at'])->format('Y-m-d') : '-'),
            'Due: ' . (! empty($inv['due_at']) ? Carbon::parse($inv['due_at'])->format('Y-m-d') : '-'),
        ];
        if (! empty($inv['paid_at'])) {
            $metaLines[] = 'Paid: ' . Carbon::parse($inv['paid_at'])->format('Y-m-d H:i');
        }
        if (! empty($inv['billing_cycle'])) {
            $metaLines[] = 'Cycle: ' . ucfirst((string) $inv['billing_cycle']);
        }
        if (! empty($inv['period_start']) && ! empty($inv['period_end'])) {
            $metaLines[] = 'Period: '
                . Carbon::parse($inv['period_start'])->format('Y-m-d')
                . ' to '
                . Carbon::parse($inv['period_end'])->format('Y-m-d');
        }

        $rightY = $y;
        foreach ($metaLines as $metaLine) {
            $commands[] = $this->text(330, $rightY, $metaLine, 9.5);
            $rightY -= 13;
        }

        $y = min($leftY, $rightY, $sectionTop - 20) - 12;

        // Items Table Header
        $commands[] = $this->line(45, $y + 10, 550, $y + 10, 0.8);
        $commands[] = $this->text(45, $y - 2, 'Description', 9.5, true);
        $commands[] = $this->text(340, $y - 2, 'Qty', 9.5, true);
        $commands[] = $this->text(400, $y - 2, 'Unit Price', 9.5, true);
        $commands[] = $this->text(475, $y - 2, "Amount ({$currency})", 9.5, true);
        $y -= 10;
        $commands[] = $this->line(45, $y, 550, $y, 0.8);
        $y -= 15;

        foreach ($items as $item) {
            $desc = (string) ($item['description'] ?? 'Subscription item');
            $wrapped = $this->wrapText($desc, 52);
            $ensureSpace(count($wrapped) * 13 + 8);

            foreach ($wrapped as $lineIdx => $descLine) {
                $commands[] = $this->text(45, $y, $descLine, 9.5);
                if ($lineIdx === 0) {
                    $commands[] = $this->text(340, $y, number_format((float) ($item['quantity'] ?? 1), 2), 9.5);
                    $commands[] = $this->text(400, $y, number_format((float) ($item['unit_price'] ?? ($item['amount'] ?? 0)), 2), 9.5);
                    $commands[] = $this->text(475, $y, number_format((float) ($item['amount'] ?? 0), 2), 9.5);
                }
                $y -= 13;
            }
            $y -= 3;
        }

        $ensureSpace(120);
        $commands[] = $this->line(45, $y + 4, 550, $y + 4, 0.6);
        $y -= 14;

        // Totals
        $totalRows = [];
        if ((float) ($inv['proration_credit'] ?? 0) > 0) {
            $totalRows[] = ['Proration Credit:', "-{$currency} " . number_format((float) $inv['proration_credit'], 2), false];
        }
        if ((float) ($inv['discount_amount'] ?? 0) > 0) {
            $totalRows[] = ['Discount:', "-{$currency} " . number_format((float) $inv['discount_amount'], 2), false];
        }
        $totalRows[] = ['Subtotal:', "{$currency} " . number_format((float) ($inv['subtotal'] ?? $inv['amount'] ?? 0), 2), false];
        $totalRows[] = ['Tax / VAT:', "{$currency} " . number_format((float) ($inv['tax_amount'] ?? 0), 2), false];
        $totalRows[] = ['TOTAL:', "{$currency} " . number_format((float) ($inv['total'] ?? 0), 2), true];
        $totalRows[] = ['Amount Paid:', "{$currency} " . number_format((float) ($inv['amount_paid'] ?? 0), 2), false];
        $totalRows[] = ['Balance Due:', "{$currency} " . number_format((float) ($inv['balance_due'] ?? 0), 2), true];

        foreach ($totalRows as [$label, $val, $bold]) {
            $commands[] = $this->text(350, $y, $label, $bold ? 10.5 : 9.5, $bold);
            $commands[] = $this->text(455, $y, $val, $bold ? 10.5 : 9.5, $bold);
            $y -= 15;
        }

        // Payments / Receipts
        if ($payments !== []) {
            $ensureSpace(40 + count($payments) * 14);
            $y -= 8;
            $commands[] = $this->text(45, $y, 'PAYMENT & RECEIPT DETAILS', 9, true);
            $y -= 14;
            foreach ($payments as $payment) {
                $gw = strtoupper((string) ($payment['gateway'] ?? $payment['method'] ?? 'payment'));
                $ref = (string) ($payment['gateway_reference'] ?? $payment['reference'] ?? '-');
                $status = strtoupper((string) ($payment['status'] ?? ''));
                $amt = number_format((float) ($payment['amount'] ?? 0), 2);
                $pCur = (string) ($payment['currency'] ?? $currency);
                $commands[] = $this->text(45, $y, "{$gw} | Ref: {$ref} | Status: {$status} | {$pCur} {$amt}", 9);
                $y -= 13;
            }
        }

        // Credit Notes
        if ($creditNotes !== []) {
            $ensureSpace(40 + count($creditNotes) * 14);
            $y -= 8;
            $commands[] = $this->text(45, $y, 'CREDIT NOTES', 9, true);
            $y -= 14;
            foreach ($creditNotes as $cn) {
                $cnCur = (string) ($cn['currency'] ?? $currency);
                $amt = number_format((float) ($cn['amount'] ?? 0), 2);
                $commands[] = $this->text(45, $y, "{$cn['number']} | {$cn['reason']} | -{$cnCur} {$amt}", 9);
                $y -= 13;
            }
        }

        // Footer
        $commands[] = $this->line(45, 48, 550, 48, 0.5);
        $commands[] = $this->text(45, 34, 'Generated by ' . (string) ($issuer['name'] ?? 'GOSIKA INFOSYS PVT. LTD.') . ' - Thank you for your business.', 8.5);

        $pages[] = implode("\n", $commands);

        return $this->compilePdf($pages);
    }

    /**
     * @param list<string> $pageStreams
     */
    private function compilePdf(array $pageStreams): string
    {
        $objects = [];

        // 1: Catalog, 2: Pages, 3: Font Regular, 4: Font Bold
        $objects[1] = "<< /Type /Catalog /Pages 2 0 R >>";
        $objects[3] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>";
        $objects[4] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>";

        $pageObjectIds = [];
        $nextId = 5;

        foreach ($pageStreams as $stream) {
            $contentId = $nextId++;
            $pageId = $nextId++;
            $length = strlen($stream);

            $objects[$contentId] = "<< /Length {$length} >>\nstream\n{$stream}\nendstream";
            $objects[$pageId] = "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents {$contentId} 0 R >>";
            $pageObjectIds[] = $pageId;
        }

        $kids = implode(' ', array_map(fn (int $id): string => "{$id} 0 R", $pageObjectIds));
        $count = count($pageObjectIds);
        $objects[2] = "<< /Type /Pages /Kids [{$kids}] /Count {$count} >>";

        ksort($objects);

        $pdf = "%PDF-1.4\n";
        $offsets = [0 => 0];

        foreach ($objects as $id => $body) {
            $offsets[$id] = strlen($pdf);
            $pdf .= "{$id} 0 obj\n{$body}\nendobj\n";
        }

        $xrefOffset = strlen($pdf);
        $totalObjects = count($objects) + 1;
        $pdf .= "xref\n0 {$totalObjects}\n";
        $pdf .= "0000000000 65535 f \n";

        for ($i = 1; $i < $totalObjects; $i++) {
            $pdf .= sprintf("%010d 00000 n \n", $offsets[$i] ?? 0);
        }

        $pdf .= "trailer\n<< /Size {$totalObjects} /Root 1 0 R >>\n";
        $pdf .= "startxref\n{$xrefOffset}\n%%EOF";

        return $pdf;
    }

    private function text(float $x, float $y, string $text, float $size = 10, bool $bold = false): string
    {
        $font = $bold ? '/F2' : '/F1';
        $escaped = $this->escapePdfText($text);

        return sprintf("BT %s %.2F Tf %.2F %.2F Td (%s) Tj ET", $font, $size, $x, $y, $escaped);
    }

    private function line(float $x1, float $y1, float $x2, float $y2, float $width = 0.8): string
    {
        return sprintf("%.2F w %.2F %.2F m %.2F %.2F l S", $width, $x1, $y1, $x2, $y2);
    }

    private function escapePdfText(string $text): string
    {
        $ascii = iconv('UTF-8', 'ASCII//TRANSLIT//IGNORE', $text);
        $clean = $ascii !== false ? $ascii : $text;
        $clean = preg_replace('/[\r\n\t]+/', ' ', $clean) ?? $clean;

        return str_replace(['\\', '(', ')'], ['\\\\', '\\(', '\\)'], $clean);
    }

    /**
     * @return list<string>
     */
    private function wrapText(string $text, int $maxChars): array
    {
        $wrapped = wordwrap(trim($text), $maxChars, "\n", true);

        return $wrapped === '' ? [''] : explode("\n", $wrapped);
    }
}
