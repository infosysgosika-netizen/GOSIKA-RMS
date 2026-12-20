import type { ReportPayload } from '@/modules/reports/api'

export interface ReportBusinessMeta {
  businessName: string
  legalName?: string | null
  address?: string | null
  city?: string | null
  phone?: string | null
  email?: string | null
  panNumber?: string | null
  vatNumber?: string | null
  branchLabel: string
  dateFrom: string
  dateTo: string
  currency: string
  generatedBy?: string | null
}

function escHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function escCsv(value: unknown): string {
  const s = String(value ?? '')
  if (s.includes('"') || s.includes(',') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`
  }
  return s
}

function formatCellValue(
  value: unknown,
  format: string | undefined,
  currency: string,
): string {
  if (value === null || value === undefined || value === '') return '—'
  if (format === 'currency') return `${currency} ${Number(value).toFixed(2)}`
  if (format === 'number') return Number(value).toLocaleString()
  if (format === 'percent') return `${Number(value).toFixed(1)}%`
  return String(value)
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

export function printBusinessReport(report: ReportPayload, meta: ReportBusinessMeta): void {
  const generatedAt = new Date().toLocaleString()
  const locationLine = [meta.address, meta.city].filter(Boolean).join(', ')
  const contactLine = [meta.phone ? `Tel: ${meta.phone}` : '', meta.email ?? ''].filter(Boolean).join(' · ')
  const taxLine = [
    meta.panNumber ? `PAN: ${meta.panNumber}` : '',
    meta.vatNumber ? `VAT: ${meta.vatNumber}` : '',
  ]
    .filter(Boolean)
    .join(' · ')

  const summaryHtml = report.summary
    .map(
      (s) => `
      <div class="kpi">
        <div class="kpi-label">${escHtml(s.label)}</div>
        <div class="kpi-value">${escHtml(formatCellValue(s.value, s.format, meta.currency))}</div>
      </div>`,
    )
    .join('')

  const theadHtml = report.columns
    .map((c) => {
      const align = c.format === 'currency' || c.format === 'number' ? 'right' : 'left'
      return `<th style="text-align:${align};">${escHtml(c.label)}</th>`
    })
    .join('')

  const tbodyHtml =
    report.rows.length === 0
      ? `<tr><td colspan="${Math.max(1, report.columns.length)}" class="empty">No records for this period.</td></tr>`
      : report.rows
          .map(
            (row) => `<tr>${report.columns
              .map((c) => {
                const align = c.format === 'currency' || c.format === 'number' ? 'right' : 'left'
                return `<td style="text-align:${align};">${escHtml(
                  formatCellValue(row[c.key], c.format, meta.currency),
                )}</td>`
              })
              .join('')}</tr>`,
          )
          .join('')

  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escHtml(report.title)} - ${escHtml(meta.businessName)}</title>
  <style>
    @page { size: A4 landscape; margin: 12mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: Arial, 'Helvetica Neue', Helvetica, sans-serif;
      color: #0F172A;
      font-size: 11px;
      line-height: 1.4;
      background: #fff;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 2px solid #0F172A;
      padding-bottom: 10px;
      margin-bottom: 12px;
    }
    .biz-name { font-size: 18px; font-weight: 700; margin: 0 0 2px; }
    .biz-meta { font-size: 10px; color: #475569; margin: 1px 0; }
    .report-title-box { text-align: right; }
    .report-title { font-size: 15px; font-weight: 700; margin: 0 0 2px; color: #1E3A8A; }
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 8px;
      margin-bottom: 14px;
    }
    .kpi {
      border: 1px solid #CBD5E1;
      border-radius: 6px;
      padding: 8px 10px;
      background: #F8FAFC;
    }
    .kpi-label { font-size: 9px; text-transform: uppercase; letter-spacing: 0.05em; color: #64748B; }
    .kpi-value { font-size: 14px; font-weight: 700; margin-top: 2px; }
    table { width: 100%; border-collapse: collapse; margin-top: 6px; }
    th {
      background: #0F172A;
      color: #fff;
      font-size: 10px;
      font-weight: 600;
      padding: 6px 8px;
      border: 1px solid #0F172A;
    }
    td {
      padding: 5px 8px;
      border: 1px solid #E2E8F0;
      font-size: 10px;
    }
    tbody tr:nth-child(even) td { background: #F8FAFC; }
    .empty { text-align: center; padding: 18px; color: #64748B; font-style: italic; }
    .footer {
      margin-top: 14px;
      padding-top: 8px;
      border-top: 1px solid #CBD5E1;
      display: flex;
      justify-content: space-between;
      font-size: 9px;
      color: #64748B;
    }
    .no-print {
      margin-bottom: 10px;
      padding: 7px 14px;
      background: #2563EB;
      color: #fff;
      border: 0;
      border-radius: 6px;
      font-weight: 600;
      cursor: pointer;
    }
    @media print { .no-print { display: none !important; } }
  </style>
</head>
<body>
  <button class="no-print" onclick="window.print()">Print / Save as PDF</button>
  <div class="header">
    <div>
      <p class="biz-name">${escHtml(meta.legalName || meta.businessName)}</p>
      ${locationLine ? `<p class="biz-meta">${escHtml(locationLine)}</p>` : ''}
      ${contactLine ? `<p class="biz-meta">${escHtml(contactLine)}</p>` : ''}
      ${taxLine ? `<p class="biz-meta"><strong>${escHtml(taxLine)}</strong></p>` : ''}
    </div>
    <div class="report-title-box">
      <p class="report-title">${escHtml(report.title)}</p>
      <p class="biz-meta">Branch: <strong>${escHtml(meta.branchLabel)}</strong></p>
      <p class="biz-meta">Period: <strong>${escHtml(meta.dateFrom)} to ${escHtml(meta.dateTo)}</strong></p>
      <p class="biz-meta">Generated: ${escHtml(generatedAt)}</p>
    </div>
  </div>

  <div class="kpi-grid">${summaryHtml}</div>

  <table>
    <thead><tr>${theadHtml}</tr></thead>
    <tbody>${tbodyHtml}</tbody>
  </table>

  <div class="footer">
    <span>${escHtml(meta.legalName || meta.businessName)} · Total rows: ${report.rows.length}</span>
    <span>Prepared by ${escHtml(meta.generatedBy || 'System')} · GOSIKA Business OS</span>
  </div>
  <script>
    window.onload = function () {
      setTimeout(function () { window.print(); }, 150);
    };
  </script>
</body>
</html>`

  const win = window.open('', '_blank', 'width=1024,height=720')
  if (!win) {
    window.print()
    return
  }
  win.document.open()
  win.document.write(html)
  win.document.close()
}

/**
 * Generates an Excel (.xls) SpreadsheetML file with auto-fitted column widths
 * calculated from actual header and row content lengths, plus customized business details.
 */
export function exportBusinessExcel(report: ReportPayload, meta: ReportBusinessMeta): void {
  const colWidths = report.columns.map((col) => {
    let maxLen = col.label.length
    for (const row of report.rows) {
      const text = formatCellValue(row[col.key], col.format, meta.currency)
      if (text.length > maxLen) maxLen = text.length
    }
    // Clamp between 90pt and 280pt, adding padding so Excel never shows ###
    return Math.min(280, Math.max(90, Math.round(maxLen * 6.8 + 18)))
  })

  const colDefs = colWidths
    .map((w) => `<Column ss:AutoFitWidth="1" ss:Width="${w}"/>`)
    .join('')

  const cellXml = (val: unknown, type: 'String' | 'Number' = 'String', style = 'sDefault') =>
    `<Cell ss:StyleID="${style}"><Data ss:Type="${type}">${escHtml(val)}</Data></Cell>`

  const metaLines: Array<[string, string]> = [
    ['Business Name', meta.legalName || meta.businessName],
    ['Address', [meta.address, meta.city].filter(Boolean).join(', ') || '—'],
    ['Contact', [meta.phone, meta.email].filter(Boolean).join(' · ') || '—'],
    ['PAN / VAT', [meta.panNumber ? `PAN: ${meta.panNumber}` : '', meta.vatNumber ? `VAT: ${meta.vatNumber}` : ''].filter(Boolean).join(' · ') || '—'],
    ['Report', report.title],
    ['Branch', meta.branchLabel],
    ['Period', `${meta.dateFrom} to ${meta.dateTo}`],
    ['Generated At', new Date().toLocaleString()],
  ]

  const metaRows = metaLines
    .map(([k, v]) => `<Row>${cellXml(k, 'String', 'sMetaKey')}${cellXml(v, 'String', 'sMetaVal')}</Row>`)
    .join('')

  const summaryRows = [
    `<Row></Row>`,
    `<Row>${cellXml('SUMMARY', 'String', 'sSection')}</Row>`,
    ...report.summary.map(
      (s) =>
        `<Row>${cellXml(s.label, 'String', 'sMetaKey')}${cellXml(
          formatCellValue(s.value, s.format, meta.currency),
          'String',
          'sMetaVal',
        )}</Row>`,
    ),
    `<Row></Row>`,
  ].join('')

  const headerRow = `<Row>${report.columns.map((c) => cellXml(c.label, 'String', 'sHeader')).join('')}</Row>`

  const dataRows = report.rows
    .map(
      (row) =>
        `<Row>${report.columns
          .map((c) => {
            const raw = row[c.key]
            if (raw === null || raw === undefined || raw === '') return cellXml('—')
            if (c.format === 'currency' || c.format === 'number') {
              const num = Number(raw)
              if (Number.isFinite(num)) {
                return cellXml(num, 'Number', c.format === 'currency' ? 'sCurrency' : 'sNumber')
              }
            }
            return cellXml(String(raw))
          })
          .join('')}</Row>`,
    )
    .join('')

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
  xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
  <Styles>
    <Style ss:ID="sDefault"><Font ss:FontName="Calibri" ss:Size="10"/></Style>
    <Style ss:ID="sMetaKey"><Font ss:FontName="Calibri" ss:Size="10" ss:Bold="1" ss:Color="#1E293B"/></Style>
    <Style ss:ID="sMetaVal"><Font ss:FontName="Calibri" ss:Size="10" ss:Color="#334155"/></Style>
    <Style ss:ID="sSection"><Font ss:FontName="Calibri" ss:Size="11" ss:Bold="1" ss:Color="#1E3A8A"/></Style>
    <Style ss:ID="sHeader">
      <Font ss:FontName="Calibri" ss:Size="10" ss:Bold="1" ss:Color="#FFFFFF"/>
      <Interior ss:Color="#0F172A" ss:Pattern="Solid"/>
      <Alignment ss:Vertical="Center"/>
    </Style>
    <Style ss:ID="sCurrency">
      <Font ss:FontName="Calibri" ss:Size="10"/>
      <NumberFormat ss:Format="#,##0.00"/>
      <Alignment ss:Horizontal="Right"/>
    </Style>
    <Style ss:ID="sNumber">
      <Font ss:FontName="Calibri" ss:Size="10"/>
      <NumberFormat ss:Format="#,##0.##"/>
      <Alignment ss:Horizontal="Right"/>
    </Style>
  </Styles>
  <Worksheet ss:Name="${escHtml(report.title.slice(0, 31))}">
    <Table>
      ${colDefs}
      ${metaRows}
      ${summaryRows}
      ${headerRow}
      ${dataRows}
    </Table>
  </Worksheet>
</Workbook>`

  const slug = `${meta.businessName}-${report.report}-${meta.dateFrom}-to-${meta.dateTo}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
  triggerDownload(
    new Blob([xml], { type: 'application/vnd.ms-excel;charset=utf-8;' }),
    `${slug}.xls`,
  )
}

export function exportBusinessCsv(report: ReportPayload, meta: ReportBusinessMeta): void {
  const lines: string[] = [
    [escCsv('Business Name'), escCsv(meta.legalName || meta.businessName)].join(','),
    [escCsv('Address'), escCsv([meta.address, meta.city].filter(Boolean).join(', '))].join(','),
    [escCsv('Contact'), escCsv([meta.phone, meta.email].filter(Boolean).join(' | '))].join(','),
    [escCsv('PAN / VAT'), escCsv([meta.panNumber ? `PAN: ${meta.panNumber}` : '', meta.vatNumber ? `VAT: ${meta.vatNumber}` : ''].filter(Boolean).join(' | '))].join(','),
    [escCsv('Report'), escCsv(report.title)].join(','),
    [escCsv('Branch'), escCsv(meta.branchLabel)].join(','),
    [escCsv('Period'), escCsv(`${meta.dateFrom} to ${meta.dateTo}`)].join(','),
    [escCsv('Generated At'), escCsv(new Date().toLocaleString())].join(','),
    '',
    escCsv('SUMMARY'),
    ...report.summary.map((s) =>
      [escCsv(s.label), escCsv(formatCellValue(s.value, s.format, meta.currency))].join(','),
    ),
    '',
    report.columns.map((c) => escCsv(c.label)).join(','),
    ...report.rows.map((row) =>
      report.columns
        .map((c) => escCsv(formatCellValue(row[c.key], c.format, meta.currency)))
        .join(','),
    ),
  ]

  const slug = `${meta.businessName}-${report.report}-${meta.dateFrom}-to-${meta.dateTo}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
  triggerDownload(
    new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' }),
    `${slug}.csv`,
  )
}
