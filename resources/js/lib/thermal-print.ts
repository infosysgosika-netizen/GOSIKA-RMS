import QRCode from 'qrcode'

export interface ThermalReceiptData {
  businessName: string
  address?: string | null
  phone?: string | null
  panNumber?: string | null
  documentNo: string
  dateText: string
  cashierName?: string | null
  paymentStatus: string
  taxMode?: string
  showTax?: boolean
  paperSize?: string
  footer?: string | null
  lines: Array<{
    name: string
    quantity: number
    unitPrice?: number
    lineTotal: number
  }>
  subtotal?: number
  discountAmount?: number
  taxableAmount: number
  taxAmount: number
  taxRate?: number
  totalAmount: number
  paidAmount: number
  dueAmount: number
  changeDue?: number
  payments?: Array<{ label: string; amount: number }>
}

function esc(value: string | number | null | undefined): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/**
 * Opens a standard thermal printer formatted Sales Invoice (80mm or 58mm)
 * with Item/Price/Qty/Total table, totals block, italic footer, and QR code.
 */
export async function printThermalReceipt(receipt: ThermalReceiptData): Promise<void> {
  const is58 = receipt.paperSize === '58mm'
  const pageWidth = is58 ? '58mm' : '80mm'
  const bodyWidth = is58 ? '48mm' : '72mm'
  const fontSize = is58 ? '10px' : '11.5px'

  const qrPayload = JSON.stringify({
    inv: receipt.documentNo,
    biz: receipt.businessName,
    total: Number(receipt.totalAmount).toFixed(2),
    status: receipt.paymentStatus,
  })

  let qrSvg = ''
  try {
    qrSvg = await QRCode.toString(qrPayload, {
      type: 'svg',
      width: is58 ? 110 : 140,
      margin: 0,
      color: { dark: '#000000', light: '#ffffff' },
    })
  } catch {
    qrSvg = ''
  }

  const rowsHtml = receipt.lines
    .map((line) => {
      const unitPrice =
        line.unitPrice !== undefined
          ? Number(line.unitPrice)
          : line.quantity > 0
            ? Number(line.lineTotal) / Number(line.quantity)
            : Number(line.lineTotal)
      return `
      <tr>
        <td class="item">${esc(line.name)}</td>
        <td class="right">${unitPrice.toFixed(2)}</td>
        <td class="qty">${esc(line.quantity)}</td>
        <td class="right">${Number(line.lineTotal).toFixed(2)}</td>
      </tr>`
    })
    .join('')

  const subtotalVal =
    receipt.subtotal !== undefined ? Number(receipt.subtotal) : Number(receipt.taxableAmount)
  const discountVal = Number(receipt.discountAmount ?? 0)
  const changeVal =
    receipt.changeDue !== undefined
      ? Number(receipt.changeDue)
      : Number(receipt.paidAmount) - Number(receipt.totalAmount)

  const paymentSummary =
    receipt.payments && receipt.payments.length > 0
      ? `<div class="meta center" style="margin-top:6px;">Payment: ${receipt.payments
          .map((p) => `${esc(p.label)} (${Number(p.amount).toFixed(2)})`)
          .join(', ')}</div>`
      : ''

  const taxLabel = (() => {
    const rate = receipt.taxRate !== undefined && receipt.taxRate > 0 ? `${receipt.taxRate}% ` : ''
    if (receipt.taxMode === 'inclusive') return `VAT (${rate}incl.)`
    return rate ? `VAT (${rate.trim()})` : 'Tax / VAT'
  })()

  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${esc(receipt.documentNo)}</title>
  <style>
    @page {
      size: ${pageWidth} auto;
      margin: 0;
    }
    * { box-sizing: border-box; }
    body {
      width: ${bodyWidth};
      margin: 0 auto;
      padding: 4mm 0 6mm;
      background: #fff;
      color: #000;
      font-family: Arial, 'Helvetica Neue', Helvetica, sans-serif;
      font-size: ${fontSize};
      line-height: 1.38;
    }
    @media print {
      .no-print { display: none !important; }
      body {
        width: ${bodyWidth};
        margin: 0 auto;
        padding: 2mm 0 4mm;
      }
    }
    .center { text-align: center; }
    .right { text-align: right; white-space: nowrap; }
    .bold { font-weight: 700; }
    .store-name { font-size: ${is58 ? '14px' : '16px'}; font-weight: 700; margin-bottom: 2px; }
    .meta { font-size: ${is58 ? '9px' : '10.5px'}; color: #111; }
    .meta-row {
      display: flex;
      justify-content: space-between;
      gap: 6px;
      margin: 10px 0 6px;
      font-size: ${is58 ? '9px' : '10.5px'};
    }
    .invoice-title {
      text-align: center;
      font-size: ${is58 ? '11px' : '12.5px'};
      font-weight: 500;
      margin: 6px 0 8px;
    }
    table { width: 100%; border-collapse: collapse; }
    th {
      font-size: ${is58 ? '9px' : '10px'};
      font-weight: 500;
      text-align: left;
      padding: 3px 0 4px;
      border-bottom: 1px dashed #000;
    }
    th.right { text-align: right; }
    th.qty, td.qty { text-align: center; width: ${is58 ? '24px' : '32px'}; }
    td { padding: 3px 0; vertical-align: top; font-size: ${is58 ? '9px' : '10.5px'}; }
    td.item { padding-right: 4px; word-break: break-word; }
    .solid-line { border-top: 1px solid #000; margin: 4px 0 6px; }
    .dashed-line { border-top: 1px dashed #000; margin: 6px 0; }
    .totals {
      width: ${is58 ? '100%' : '76%'};
      margin-left: auto;
      font-size: ${is58 ? '9.5px' : '11px'};
    }
    .totals .row {
      display: flex;
      justify-content: space-between;
      gap: 8px;
      margin: 2px 0;
    }
    .totals .row.grand {
      font-weight: 700;
      font-size: ${is58 ? '10.5px' : '12px'};
      margin-top: 3px;
    }
    .footer {
      margin-top: 14px;
      text-align: center;
      font-style: italic;
      font-size: ${is58 ? '10px' : '11px'};
    }
    .qr {
      margin: 12px auto 0;
      text-align: center;
    }
    .qr svg {
      display: inline-block;
      width: ${is58 ? '110px' : '136px'};
      height: ${is58 ? '110px' : '136px'};
    }
    .no-print {
      display: block;
      width: 100%;
      margin-top: 14px;
      padding: 8px 12px;
      background: #2563EB;
      color: #fff;
      border: 0;
      border-radius: 6px;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }
  </style>
</head>
<body>
  <div class="center store-name">${esc(receipt.businessName)}</div>
  ${
    receipt.address || receipt.phone || receipt.panNumber
      ? `<div class="center meta">${[
          receipt.address ? esc(receipt.address) : '',
          receipt.phone ? `Tel: ${esc(receipt.phone)}` : '',
          receipt.panNumber ? `PAN: ${esc(receipt.panNumber)}` : '',
        ]
          .filter(Boolean)
          .join('<br/>')}</div>`
      : ''
  }

  <div class="meta-row">
    <span>Date ${esc(receipt.dateText)}</span>
    <span>Sales : ${esc(receipt.cashierName || 'Cashier')}</span>
  </div>

  <div class="invoice-title">Sales Invoice</div>
  <div class="center meta" style="margin-bottom:6px;">Bill #: <span class="bold">${esc(receipt.documentNo)}</span></div>

  <table>
    <thead>
      <tr>
        <th>Item</th>
        <th class="right">Price</th>
        <th class="qty">Qty</th>
        <th class="right">Total</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>

  <div class="solid-line"></div>

  <div class="totals">
    <div class="row"><span>Sub-Total</span><span class="right">${subtotalVal.toFixed(2)}</span></div>
    ${discountVal > 0 ? `<div class="row"><span>Discount</span><span class="right">${discountVal.toFixed(2)}</span></div>` : ''}
    ${receipt.showTax !== false && receipt.taxMode === 'inclusive' && Number(receipt.taxAmount) > 0 ? `<div class="row"><span>${esc(taxLabel)}</span><span>${Number(receipt.taxAmount).toFixed(2)}</span></div>` : ''}
    <div class="row grand"><span>Grand Total</span><span class="right">${Number(receipt.totalAmount).toFixed(2)}</span></div>
    <div class="row"><span>Paid Amount</span><span class="right">${Number(receipt.paidAmount).toFixed(2)}</span></div>
    <div class="row"><span>${changeVal < 0 ? 'Balance Due' : 'Change'}</span><span class="right">${changeVal.toFixed(2)}</span></div>
  </div>

  ${paymentSummary}

  <div class="footer">${esc(receipt.footer || 'Thank you for your business.')}</div>

  ${qrSvg ? `<div class="qr">${qrSvg}</div>` : ''}

  <button class="no-print" onclick="window.print()">Print Receipt</button>

  <script>
    window.onload = function () {
      setTimeout(function () {
        window.print();
      }, 150);
    };
  </script>
</body>
</html>`

  const win = window.open('', '_blank', 'width=380,height=720')
  if (!win) {
    window.print()
    return
  }
  win.document.open()
  win.document.write(html)
  win.document.close()
}
