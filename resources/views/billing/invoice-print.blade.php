<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Invoice {{ $invoice['number'] }}</title>
    <style>
        @page {
            size: A4;
            margin: 14mm;
        }
        * {
            box-sizing: border-box;
        }
        body {
            margin: 0;
            padding: 24px;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
            color: #111827;
            background: #f3f4f6;
            font-size: 13px;
            line-height: 1.5;
        }
        .sheet {
            position: relative;
            max-width: 794px;
            margin: 0 auto;
            background: #ffffff;
            padding: 36px 40px;
            border: 1px solid #e5e7eb;
            box-shadow: 0 4px 16px rgba(17, 24, 39, 0.06);
        }
        .header {
            display: flex;
            justify-content: space-between;
            align-items: flex-start;
            gap: 24px;
            padding-bottom: 24px;
            border-bottom: 2px solid #111827;
        }
        .brand {
            display: flex;
            align-items: flex-start;
            gap: 14px;
        }
        .brand img {
            max-height: 48px;
            max-width: 140px;
            object-fit: contain;
        }
        .brand-name {
            font-size: 20px;
            font-weight: 700;
            color: #111827;
            letter-spacing: -0.02em;
        }
        .muted {
            color: #6b7280;
            font-size: 12px;
        }
        .doc-title {
            text-align: right;
        }
        .doc-title h1 {
            margin: 0;
            font-size: 26px;
            font-weight: 800;
            letter-spacing: 0.04em;
            color: #111827;
        }
        .doc-number {
            margin-top: 4px;
            font-size: 14px;
            font-weight: 600;
            color: #374151;
        }
        .status-badge {
            display: inline-block;
            margin-top: 8px;
            padding: 3px 10px;
            border-radius: 999px;
            font-size: 11px;
            font-weight: 700;
            text-transform: uppercase;
            letter-spacing: 0.05em;
            background: #f3f4f6;
            color: #374151;
            border: 1px solid #d1d5db;
        }
        .status-paid {
            background: #ecfdf5;
            color: #047857;
            border-color: #a7f3d0;
        }
        .status-unpaid, .status-open, .status-overdue {
            background: #fffbeb;
            color: #b45309;
            border-color: #fde68a;
        }
        .status-cancelled {
            background: #fef2f2;
            color: #b91c1c;
            border-color: #fecaca;
        }
        .paid-stamp {
            position: absolute;
            top: 130px;
            right: 48px;
            padding: 8px 22px;
            border: 4px solid rgba(5, 150, 105, 0.35);
            border-radius: 8px;
            color: rgba(5, 150, 105, 0.42);
            font-size: 28px;
            font-weight: 900;
            letter-spacing: 0.16em;
            transform: rotate(-12deg);
            pointer-events: none;
            user-select: none;
        }
        .meta-grid {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 24px;
            margin-top: 24px;
            margin-bottom: 24px;
        }
        .section-label {
            font-size: 11px;
            font-weight: 700;
            text-transform: uppercase;
            letter-spacing: 0.06em;
            color: #6b7280;
            margin-bottom: 6px;
        }
        .meta-table {
            width: 100%;
            border-collapse: collapse;
        }
        .meta-table td {
            padding: 3px 0;
            font-size: 12.5px;
        }
        .meta-table td:first-child {
            color: #6b7280;
            width: 45%;
        }
        .meta-table td:last-child {
            text-align: right;
            font-weight: 600;
            color: #111827;
        }
        table.items {
            width: 100%;
            border-collapse: collapse;
            margin-top: 8px;
        }
        table.items thead th {
            background: #f9fafb;
            border-top: 1px solid #e5e7eb;
            border-bottom: 1px solid #e5e7eb;
            padding: 10px 12px;
            font-size: 11px;
            font-weight: 700;
            text-transform: uppercase;
            letter-spacing: 0.05em;
            color: #4b5563;
            text-align: left;
        }
        table.items thead th.num,
        table.items tbody td.num {
            text-align: right;
        }
        table.items tbody td {
            padding: 11px 12px;
            border-bottom: 1px solid #f3f4f6;
            vertical-align: top;
        }
        .totals-wrap {
            display: flex;
            justify-content: flex-end;
            margin-top: 20px;
        }
        .totals {
            width: 300px;
            border-collapse: collapse;
        }
        .totals td {
            padding: 5px 0;
            font-size: 13px;
        }
        .totals td:last-child {
            text-align: right;
            font-weight: 600;
        }
        .totals tr.grand td {
            padding-top: 10px;
            padding-bottom: 10px;
            border-top: 2px solid #111827;
            border-bottom: 1px solid #e5e7eb;
            font-size: 15px;
            font-weight: 800;
        }
        .box {
            margin-top: 24px;
            padding: 14px 16px;
            background: #f9fafb;
            border: 1px solid #e5e7eb;
            border-radius: 6px;
        }
        .footer {
            margin-top: 32px;
            padding-top: 16px;
            border-top: 1px solid #e5e7eb;
            font-size: 11.5px;
            color: #6b7280;
            text-align: center;
        }
        .print-actions {
            max-width: 794px;
            margin: 0 auto 14px auto;
            display: flex;
            justify-content: flex-end;
            gap: 8px;
        }
        .btn-print {
            background: #111827;
            color: #ffffff;
            border: none;
            padding: 8px 16px;
            border-radius: 6px;
            font-size: 12.5px;
            font-weight: 600;
            cursor: pointer;
        }
        @media print {
            body {
                background: #ffffff;
                padding: 0;
            }
            .sheet {
                border: none;
                box-shadow: none;
                padding: 0;
                max-width: none;
            }
            .print-actions {
                display: none;
            }
        }
    </style>
</head>
<body>
    <div class="print-actions">
        <button type="button" class="btn-print" onclick="window.print()">Print / Save as PDF</button>
    </div>

    <div class="sheet">
        @if(($invoice['status'] ?? '') === 'paid')
            <div class="paid-stamp">PAID</div>
        @endif

        <div class="header">
            <div class="brand">
                @if(!empty($issuer['logo_url']))
                    <img src="{{ $issuer['logo_url'] }}" alt="{{ $issuer['name'] ?? 'GOSIKA' }}">
                @endif
                <div>
                    <div class="brand-name">{{ $issuer['name'] ?? 'GOSIKA INFOSYS PVT. LTD.' }}</div>
                    @if(!empty($issuer['legal_name']) && ($issuer['legal_name'] !== ($issuer['name'] ?? '')))
                        <div class="muted">{{ $issuer['legal_name'] }}</div>
                    @endif
                    <div class="muted">{{ $issuer['address'] ?? 'Kathmandu, Nepal' }}</div>
                    <div class="muted">{{ $issuer['email'] ?? 'support@gosika.com' }} @if(!empty($issuer['phone'])) · {{ $issuer['phone'] }} @endif</div>
                    @if(!empty($issuer['tax_number']))
                        <div class="muted">PAN / VAT: {{ $issuer['tax_number'] }}</div>
                    @endif
                </div>
            </div>

            <div class="doc-title">
                <h1>{{ ($invoice['status'] ?? '') === 'paid' ? 'TAX INVOICE / RECEIPT' : 'INVOICE' }}</h1>
                <div class="doc-number">{{ $invoice['number'] }}</div>
                <span class="status-badge status-{{ $invoice['status'] ?? 'unpaid' }}">
                    {{ strtoupper(str_replace('_', ' ', (string) ($invoice['status'] ?? 'unpaid'))) }}
                </span>
            </div>
        </div>

        <div class="meta-grid">
            <div>
                <div class="section-label">Bill To</div>
                <div style="font-weight: 700; font-size: 14px;">{{ $billTo['name'] ?? $billTo['tenant_name'] ?? 'Tenant' }}</div>
                @if(!empty($billTo['contact_name']))
                    <div class="muted">Attn: {{ $billTo['contact_name'] }}</div>
                @endif
                @if(!empty($billTo['address']))
                    <div class="muted">{{ $billTo['address'] }}</div>
                @endif
                @if(!empty($billTo['city']) || !empty($billTo['country']))
                    <div class="muted">{{ trim(($billTo['city'] ?? '') . ', ' . ($billTo['country'] ?? ''), ', ') }}</div>
                @endif
                @if(!empty($billTo['email']))
                    <div class="muted">{{ $billTo['email'] }}</div>
                @endif
                @if(!empty($billTo['phone']))
                    <div class="muted">{{ $billTo['phone'] }}</div>
                @endif
                @if(!empty($billTo['tax_number']))
                    <div class="muted">PAN / VAT: {{ $billTo['tax_number'] }}</div>
                @endif
            </div>

            <div>
                <div class="section-label">Invoice Details</div>
                <table class="meta-table">
                    <tr>
                        <td>Invoice Type</td>
                        <td>{{ ucfirst(str_replace('_', ' ', (string) ($invoice['type'] ?? 'subscription'))) }}</td>
                    </tr>
                    <tr>
                        <td>Issued Date</td>
                        <td>{{ !empty($invoice['issued_at']) ? \Carbon\Carbon::parse($invoice['issued_at'])->format('Y-m-d') : '—' }}</td>
                    </tr>
                    <tr>
                        <td>Due Date</td>
                        <td>{{ !empty($invoice['due_at']) ? \Carbon\Carbon::parse($invoice['due_at'])->format('Y-m-d') : '—' }}</td>
                    </tr>
                    @if(!empty($invoice['paid_at']))
                        <tr>
                            <td>Paid Date</td>
                            <td>{{ \Carbon\Carbon::parse($invoice['paid_at'])->format('Y-m-d H:i') }}</td>
                        </tr>
                    @endif
                    @if(!empty($invoice['billing_cycle']))
                        <tr>
                            <td>Billing Cycle</td>
                            <td>{{ ucfirst((string) $invoice['billing_cycle']) }}</td>
                        </tr>
                    @endif
                    @if(!empty($invoice['period_start']) && !empty($invoice['period_end']))
                        <tr>
                            <td>Service Period</td>
                            <td>{{ \Carbon\Carbon::parse($invoice['period_start'])->format('Y-m-d') }} to {{ \Carbon\Carbon::parse($invoice['period_end'])->format('Y-m-d') }}</td>
                        </tr>
                    @endif
                </table>
            </div>
        </div>

        <table class="items">
            <thead>
                <tr>
                    <th>Description</th>
                    <th class="num">Qty</th>
                    <th class="num">Unit Price</th>
                    <th class="num">Amount ({{ $invoice['currency'] ?? 'NPR' }})</th>
                </tr>
            </thead>
            <tbody>
                @foreach($items as $item)
                    <tr>
                        <td>{{ $item['description'] ?? 'Subscription item' }}</td>
                        <td class="num">{{ number_format((float) ($item['quantity'] ?? 1), 2) }}</td>
                        <td class="num">{{ number_format((float) ($item['unit_price'] ?? ($item['amount'] ?? 0)), 2) }}</td>
                        <td class="num">{{ number_format((float) ($item['amount'] ?? 0), 2) }}</td>
                    </tr>
                @endforeach
            </tbody>
        </table>

        <div class="totals-wrap">
            <table class="totals">
                @if((float) ($invoice['proration_credit'] ?? 0) > 0)
                    <tr>
                        <td>Proration Credit</td>
                        <td>-{{ $invoice['currency'] ?? 'NPR' }} {{ number_format((float) $invoice['proration_credit'], 2) }}</td>
                    </tr>
                @endif
                @if((float) ($invoice['discount_amount'] ?? 0) > 0)
                    <tr>
                        <td>Discount</td>
                        <td>-{{ $invoice['currency'] ?? 'NPR' }} {{ number_format((float) $invoice['discount_amount'], 2) }}</td>
                    </tr>
                @endif
                <tr>
                    <td>Subtotal</td>
                    <td>{{ $invoice['currency'] ?? 'NPR' }} {{ number_format((float) ($invoice['subtotal'] ?? $invoice['amount'] ?? 0), 2) }}</td>
                </tr>
                <tr>
                    <td>Tax / VAT</td>
                    <td>{{ $invoice['currency'] ?? 'NPR' }} {{ number_format((float) ($invoice['tax_amount'] ?? 0), 2) }}</td>
                </tr>
                <tr class="grand">
                    <td>Total</td>
                    <td>{{ $invoice['currency'] ?? 'NPR' }} {{ number_format((float) ($invoice['total'] ?? 0), 2) }}</td>
                </tr>
                <tr>
                    <td>Amount Paid</td>
                    <td>{{ $invoice['currency'] ?? 'NPR' }} {{ number_format((float) ($invoice['amount_paid'] ?? 0), 2) }}</td>
                </tr>
                <tr>
                    <td>Balance Due</td>
                    <td>{{ $invoice['currency'] ?? 'NPR' }} {{ number_format((float) ($invoice['balance_due'] ?? 0), 2) }}</td>
                </tr>
            </table>
        </div>

        @if(!empty($payments))
            <div class="box">
                <div class="section-label">Payment &amp; Receipt Details</div>
                @foreach($payments as $payment)
                    <div style="display: flex; justify-content: space-between; font-size: 12px; padding: 3px 0;">
                        <span>
                            <strong>{{ strtoupper((string) ($payment['gateway'] ?? $payment['method'] ?? 'payment')) }}</strong>
                            · Ref: {{ $payment['reference'] ?? '—' }}
                            @if(!empty($payment['gateway_reference']))
                                · Gateway Ref: {{ $payment['gateway_reference'] }}
                            @endif
                            @if(!empty($payment['transaction_uuid']))
                                · Txn: {{ $payment['transaction_uuid'] }}
                            @endif
                            ({{ strtoupper((string) ($payment['status'] ?? '')) }})
                        </span>
                        <span><strong>{{ $payment['currency'] ?? $invoice['currency'] ?? 'NPR' }} {{ number_format((float) ($payment['amount'] ?? 0), 2) }}</strong></span>
                    </div>
                @endforeach
            </div>
        @endif

        @if(!empty($creditNotes))
            <div class="box">
                <div class="section-label">Credit Notes Issued</div>
                @foreach($creditNotes as $cn)
                    <div style="display: flex; justify-content: space-between; font-size: 12px; padding: 3px 0;">
                        <span><strong>{{ $cn['number'] }}</strong> — {{ $cn['reason'] }}</span>
                        <span>-{{ $cn['currency'] ?? $invoice['currency'] ?? 'NPR' }} {{ number_format((float) ($cn['amount'] ?? 0), 2) }}</span>
                    </div>
                @endforeach
            </div>
        @endif

        @if(!empty($invoice['notes']) || !empty($invoice['terms']))
            <div class="box">
                @if(!empty($invoice['notes']))
                    <div style="margin-bottom: 6px;"><strong>Notes:</strong> {{ $invoice['notes'] }}</div>
                @endif
                @if(!empty($invoice['terms']))
                    <div><strong>Terms:</strong> {{ $invoice['terms'] }}</div>
                @endif
            </div>
        @endif

        <div class="footer">
            Generated by {{ $issuer['name'] ?? 'GOSIKA INFOSYS PVT. LTD.' }} · Thank you for your business.
        </div>
    </div>
</body>
</html>
