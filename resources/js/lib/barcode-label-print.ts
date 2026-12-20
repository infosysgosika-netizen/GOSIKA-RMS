import JsBarcode from 'jsbarcode'
import QRCode from 'qrcode'

export interface PrintableLabelItem {
  businessName: string
  productName: string
  sku?: string | null
  barcode: string
  price: number
  currency?: string
  variantLabel?: string | null
  format?: 'CODE128' | 'EAN13' | 'EAN8' | 'UPC'
  mode?: 'barcode' | 'qr'
  copies?: number
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export function generateBarcodeSvgData(
  value: string,
  format: 'CODE128' | 'EAN13' | 'EAN8' | 'UPC' = 'CODE128',
): string {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  JsBarcode(svg, value, {
    format,
    displayValue: true,
    fontSize: 11,
    height: 36,
    margin: 2,
    width: 1.4,
    lineColor: '#000000',
  })
  return svg.outerHTML
}

export async function generateProductQrSvg(value: string): Promise<string> {
  return QRCode.toString(value, {
    type: 'svg',
    margin: 0,
    width: 72,
    errorCorrectionLevel: 'M',
  })
}

export async function printBarcodeLabels(items: PrintableLabelItem[], labelWidthMm = 50, labelHeightMm = 30): Promise<void> {
  const blocks: string[] = []
  for (const item of items) {
    const copies = Math.max(1, Math.min(200, Math.floor(item.copies ?? 1)))
    const graphic =
      item.mode === 'qr'
        ? await generateProductQrSvg(item.barcode)
        : generateBarcodeSvgData(item.barcode, item.format ?? 'CODE128')

    const currency = item.currency ?? 'NPR'
    const single = `
      <div class="label">
        <div class="biz">${escapeHtml(item.businessName)}</div>
        <div class="name">${escapeHtml(item.productName)}</div>
        ${item.variantLabel ? `<div class="variant">${escapeHtml(item.variantLabel)}</div>` : ''}
        <div class="graphic">${graphic}</div>
        <div class="meta">
          <span>${escapeHtml(item.sku || '')}</span>
          <strong>${escapeHtml(currency)} ${item.price.toFixed(2)}</strong>
        </div>
      </div>
    `
    for (let i = 0; i < copies; i += 1) {
      blocks.push(single)
    }
  }

  const win = window.open('', '_blank', 'width=820,height=640')
  if (!win) {
    throw new Error('Popup blocked. Please allow popups to print barcode labels.')
  }

  win.document.write(`<!DOCTYPE html>
<html>
<head>
  <title>Barcode Labels</title>
  <style>
    @page { margin: 4mm; }
    body { font-family: Arial, sans-serif; margin: 0; color: #000; }
    .sheet { display: flex; flex-wrap: wrap; gap: 3mm; }
    .label {
      width: ${labelWidthMm}mm;
      height: ${labelHeightMm}mm;
      border: 1px dashed #cbd5e1;
      padding: 1.8mm;
      box-sizing: border-box;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      text-align: center;
      page-break-inside: avoid;
    }
    .biz { font-size: 7px; text-transform: uppercase; letter-spacing: 0.04em; color: #475569; }
    .name { font-size: 9px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .variant { font-size: 7.5px; color: #334155; }
    .graphic { display: flex; justify-content: center; align-items: center; overflow: hidden; }
    .graphic svg { max-width: 100%; max-height: 14mm; }
    .meta { display: flex; justify-content: space-between; align-items: center; font-size: 8px; }
    @media print { .label { border: none; } .no-print { display: none; } }
    .no-print { margin: 12px 0; text-align: center; }
  </style>
</head>
<body>
  <div class="no-print"><button onclick="window.print()">Print Labels</button></div>
  <div class="sheet">${blocks.join('')}</div>
</body>
</html>`)
  win.document.close()
}
