/**
 * OpSoft ERP - Report Exporter Utility (Excel CSV + PDF A4 Landscape)
 * Standardized across all 18 systems per agents.md
 */

export const DEFAULT_REPORT_COMPANY_NAME = "บริษัท ระยองอีซูซุเซลส์ จำกัด"

export interface ReportExportColumn {
  header: string
  isInteger?: boolean
}

export interface ReportExportOptions {
  reportCode: string
  reportTitle: string
  companyName?: string
  params: Record<string, string>
  headers: (string | ReportExportColumn)[]
  rows: (string | number | null | undefined)[][]
  summary?: Record<string, string | number>
  columns?: { isInteger?: boolean }[]
}

function isIntegerLabel(label: string): boolean {
  const t = (label || "").trim()
  if (!t) return false
  if (/\((คัน|วัน|ป้าย|รายการ|ใบ|ชิ้น|หน่วย|ครั้ง|ฉบับ|แผ่น)\)/.test(t)) return true
  if (/(เงิน|บาท|มูลค่า|ราคา|ยอด|เดบิต|เครดิต|คงเหลือ|ภาษี|ส่วนต่าง|มัดจำ|ค่า|ต้นทุน|กำไร|อัตรา|baht|amount|price|debit|credit|vat|balance)/i.test(t)) {
    return false
  }
  if (/^(#|no\.?|seq\.?|ลำดับ|ลำดับที่|รายการ|รายการที่|งวด|ปี|ครั้งที่|ทั้งหมด|พร้อมใช้งาน|กำลังใช้งาน|คืนป้ายแล้ว|รอเบิกเงินทดรอง|รอเคลียร์เงินทดรอง)$/i.test(t)) {
    return true
  }
  return /(ลำดับ|จำนวนคัน|จำนวนวัน|จำนวนรายการ|จำนวนใบ|จำนวนเช็ค|จำนวนป้าย|จำนวนแผ่น|จำนวนครั้ง|จำนวนงวด|จำนวนหน่วย|จำนวนชิ้น|รายการ|คัน|วัน|ป้าย|หน่วย|ชิ้น|ฉบับ|แผ่น|units?|days?|qty|count)/i.test(t)
}

function resolveHeaderMeta(
  headers: (string | ReportExportColumn)[],
  columns?: { isInteger?: boolean }[]
): { label: string; isInteger: boolean }[] {
  return headers.map((h, idx) => {
    const label = typeof h === "string" ? h : h.header
    const explicit = typeof h === "string" ? columns?.[idx]?.isInteger : h.isInteger ?? columns?.[idx]?.isInteger
    return {
      label,
      isInteger: explicit !== undefined ? explicit : isIntegerLabel(label),
    }
  })
}

function fmt2Dec(val: any): string {
  if (val === null || val === undefined) return "-"
  const num = typeof val === "number" ? val : Number(val)
  return isNaN(num) ? String(val) : num.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function fmtInt(val: number): string {
  return Number.isInteger(val) ? String(val) : val.toFixed(2)
}

/**
 * Export data to Excel (.csv format with UTF-8 BOM for perfect Thai font compatibility)
 */
export function exportReportToExcel({
  reportCode,
  reportTitle,
  companyName,
  params,
  headers,
  rows,
  summary,
  columns,
}: ReportExportOptions): void {
  const lines: string[] = []
  const colMeta = resolveHeaderMeta(headers, columns)
  const resolvedCompany = (companyName || "").trim() || DEFAULT_REPORT_COMPANY_NAME

  // 1. Company and Report Header
  lines.push(`"${resolvedCompany.replace(/"/g, '""')}"`)
  lines.push(`"${reportCode} — ${reportTitle}"`)
  lines.push(`"วันที่พิมพ์: ${new Date().toLocaleDateString('th-TH')} ${new Date().toLocaleTimeString('th-TH')}"`)
  lines.push("")

  // 2. Report Parameters
  const paramEntries = Object.entries(params)
  if (paramEntries.length > 0) {
    lines.push(`"เงื่อนไขรายงาน:"`)
    for (const [key, val] of paramEntries) {
      lines.push(`"${key}","${val}"`)
    }
    lines.push("")
  }

  // 3. Column Headers
  lines.push(colMeta.map((c) => `"${c.label.replace(/"/g, '""')}"`).join(","))

  // 4. Data Rows
  for (const row of rows) {
    const formattedRow = row.map((cell, idx) => {
      if (cell === null || cell === undefined) return '""'
      if (typeof cell === "number") {
        return colMeta[idx]?.isInteger ? fmtInt(cell) : cell.toFixed(2)
      }
      return `"${String(cell).replace(/"/g, '""')}"`
    })
    lines.push(formattedRow.join(","))
  }

  // 5. Summary / Totals
  if (summary && Object.keys(summary).length > 0) {
    lines.push("")
    lines.push(`"สรุปยอดรวม:"`)
    for (const [k, v] of Object.entries(summary)) {
      const formattedVal = typeof v === "number" ? (isIntegerLabel(k) ? fmtInt(v) : v.toFixed(2)) : v
      lines.push(`"${k}","${formattedVal}"`)
    }
  }

  // Generate Blob with UTF-8 BOM (\uFEFF)
  const csvContent = "\uFEFF" + lines.join("\r\n")
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" })
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  const timestamp = new Date().toISOString().slice(0, 10).replace(/-/g, "")
  link.setAttribute("href", url)
  link.setAttribute("download", `${reportCode}_Report_${timestamp}.csv`)
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

/**
 * Open Print-Ready AS/400 PRTF Layout for Print / Save as PDF
 */
export function exportReportToPDF({
  reportCode,
  reportTitle,
  companyName,
  params,
  headers,
  rows,
  summary,
  columns,
}: ReportExportOptions): void {
  const printWindow = window.open("", "_blank")
  if (!printWindow) {
    console.warn("กรุณาอนุญาตให้เบราว์เซอร์เปิดหน้าต่างใหม่ (Pop-up) เพื่อพิมพ์รายงาน PDF")
    return
  }

  const colMeta = resolveHeaderMeta(headers, columns)
  const resolvedCompany = (companyName || "").trim() || DEFAULT_REPORT_COMPANY_NAME
  const todayStr = new Date().toLocaleDateString("th-TH")
  const timeStr = new Date().toLocaleTimeString("th-TH")

  const paramsHtml = Object.entries(params)
    .map(([k, v]) => `<span><strong>${k}:</strong> ${v}</span>`)
    .join("&nbsp;&nbsp;|&nbsp;&nbsp;")

  const tableHeaderHtml = colMeta
    .map((c, i) => {
      const isNum = i >= colMeta.length - 3
      return `<th style="border-bottom: 2px solid #333; padding: 6px 8px; text-align: ${isNum ? 'right' : 'left'}; font-size: 11px;">${c.label}</th>`
    })
    .join("")

  const tableRowsHtml = rows
    .map((row) => {
      const cells = row
        .map((c, i) => {
          const isNum = typeof c === "number" || (!isNaN(Number(c)) && typeof c === "string" && c.trim() !== "" && i >= colMeta.length - 3)
          const formatted =
            typeof c === "number"
              ? colMeta[i]?.isInteger && Number.isInteger(c)
                ? c.toLocaleString("th-TH")
                : fmt2Dec(c)
              : c
          return `<td style="padding: 4px 8px; border-bottom: 1px dashed #ccc; text-align: ${isNum ? 'right' : 'left'}; font-family: ${isNum ? 'monospace' : 'inherit'}; font-size: 10.5px;">${formatted ?? "-"}</td>`
        })
        .join("")
      return `<tr>${cells}</tr>`
    })
    .join("")

  const summaryHtml = summary
    ? `
      <div style="margin-top: 15px; padding: 8px 12px; background: #f8f9fa; border: 1px solid #ddd; border-radius: 4px; display: flex; justify-content: flex-end; gap: 24px; font-family: monospace; font-size: 13px;">
        ${Object.entries(summary)
          .map(([k, v]) => {
            const valStr =
              typeof v === "number"
                ? isIntegerLabel(k) && Number.isInteger(v)
                  ? v.toLocaleString("th-TH")
                  : fmt2Dec(v)
                : v
            return `<div><strong>${k}:</strong> <span style="font-weight: bold; color: #b91c1c;">${valStr}</span></div>`
          })
          .join("")}
      </div>
    `
    : ""

  const html = `
    <!DOCTYPE html>
    <html lang="th">
    <head>
      <meta charset="utf-8">
      <title>${reportCode} — ${reportTitle}</title>
      <style>
        @page { size: A4 landscape; margin: 12mm; }
        body {
          font-family: 'Sarabun', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
          font-size: 11px;
          color: #111;
          margin: 0;
          padding: 10px;
        }
        .header {
          border-bottom: 2px solid #000;
          padding-bottom: 8px;
          margin-bottom: 12px;
        }
        .header-top {
          display: flex;
          justify-content: space-between;
          align-items: center;
          font-size: 12px;
        }
        .company-name {
          font-size: 15px;
          font-weight: bold;
          color: #b91c1c;
        }
        .report-title {
          font-size: 14px;
          font-weight: bold;
          margin-top: 4px;
        }
        .params-bar {
          font-size: 11px;
          color: #4b5563;
          margin-top: 4px;
        }
        table {
          width: 100%;
          border-collapse: collapse;
          font-size: 11px;
        }
        .footer {
          margin-top: 20px;
          border-top: 1px solid #333;
          padding-top: 6px;
          font-size: 10px;
          display: flex;
          justify-content: space-between;
          color: #666;
        }
        @media print {
          body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          .no-print { display: none; }
        }
      </style>
    </head>
    <body>
      <div class="no-print" style="margin-bottom: 15px; padding: 10px; background: #e0f2fe; border: 1px solid #7dd3fc; border-radius: 6px; display: flex; align-items: center; justify-content: space-between;">
        <span style="font-size: 13px; color: #0369a1;">
          💡 <strong>หน้าต่างพิมพ์รายงาน (Print to PDF):</strong> รูปแบบ A4 แนวนอน พร้อมพิมพ์หรือบันทึก PDF ทันที
        </span>
        <button onclick="window.print()" style="padding: 6px 14px; background: #0284c7; color: #fff; border: none; border-radius: 4px; cursor: pointer; font-size: 12px; font-weight: bold;">
          🖨️ สั่งพิมพ์ / บันทึก PDF
        </button>
      </div>

      <div class="header">
        <div class="header-top">
          <span class="company-name">${resolvedCompany}</span>
          <span style="font-family: monospace; font-weight: bold;">${reportCode}</span>
        </div>
        <div class="report-title">${reportTitle}</div>
        <div class="params-bar">
          ${paramsHtml}&nbsp;&nbsp;|&nbsp;&nbsp;วันที่พิมพ์: ${todayStr} ${timeStr}
        </div>
      </div>

      <table>
        <thead>
          <tr>${tableHeaderHtml}</tr>
        </thead>
        <tbody>
          ${tableRowsHtml}
        </tbody>
      </table>

      ${summaryHtml}

      <div class="footer">
        <span>OpSoft ERP — IBM AS/400 Modernization (ISZLIB)</span>
        <span>หน้า 1 / 1</span>
        <span>Outq: QPRINT (PDF Spool)</span>
      </div>

      <script>
        window.onload = function() {
          setTimeout(function() {
            window.print();
          }, 400);
        };
      </script>
    </body>
    </html>
  `

  printWindow.document.open()
  printWindow.document.write(html)
  printWindow.document.close()
}

/**
 * Interface and exporter for SSR200P AR Voucher (Invoice / Spooled File)
 */
export interface SSR200VoucherData {
  companyName: string
  companyAddress: string
  companyTaxId: string
  fullDocNo: string
  dateStr: string
  dueDateStr: string
  custCode: string
  custName: string
  custAddr1: string
  custAddr2: string
  shipTo: string
  warehouse: string
  department?: string
  itemCode: string
  descNarration: string
  quantity: string
  unitPrice: number
  amount: number
  note: string
  beforeVat: number
  vatAmt: number
  totalAmt: number
  thaiText: string
  viewMode?: "official" | "spooled"
}

/**
 * Export SSR200 Voucher to Excel (.csv with UTF-8 BOM)
 */
export function exportSSR200VoucherExcel(v: SSR200VoucherData): void {
  const lines: string[] = []
  lines.push(`"${v.companyName}"`)
  lines.push(`"${v.companyAddress}"`)
  lines.push(`"เลขประจำตัวผู้เสียภาษี: ${v.companyTaxId}"`)
  lines.push(`"ใบแจ้งหนี้ / ใบสำคัญลูกหนี้ (SSR200 - SSR200P)"`)
  lines.push(`"วันที่พิมพ์: ${new Date().toLocaleDateString('th-TH')} ${new Date().toLocaleTimeString('th-TH')}"`)
  lines.push("")

  lines.push(`"ข้อมูลเอกสาร (Document Header)"`)
  lines.push(`"เลขที่เอกสาร (No.)","${v.fullDocNo}","วันที่เอกสาร (Date)","${v.dateStr}","วันครบกำหนด (Due Date)","${v.dueDateStr}"`)
  lines.push(`"รหัสลูกค้า (Cust. Code)","${v.custCode}","ชื่อลูกค้า","${v.custName}","คลังสินค้า (Warehouse)","${v.warehouse}"`)
  lines.push(`"ที่อยู่ลูกค้า","${v.custAddr1} ${v.custAddr2}","สถานที่ส่งสินค้า (Ship To)","${v.shipTo}","แผนก","${v.department || '01'}"`)
  lines.push("")

  lines.push(`"No.","Item Code","Description Narration","Quantity","Unit Price","Amount","Note"`)
  lines.push(`"1","${v.itemCode}","${v.descNarration}","${v.quantity}","${v.unitPrice.toFixed(2)}","${v.amount.toFixed(2)}","${v.note}"`)
  lines.push("")

  lines.push(`"","","","","Before V.A.T.","${v.beforeVat.toFixed(2)}"`)
  lines.push(`"","","","","V.A.T. 7%","${v.vatAmt.toFixed(2)}"`)
  lines.push(`"","","","","Total","${v.totalAmt.toFixed(2)}"`)
  lines.push(`"จำนวนเงินตัวอักษร:","( ${v.thaiText} )"`)
  lines.push("")

  lines.push(`"ผู้จัดทำ (Prepare By)","____________________"`)
  lines.push(`"ผู้อนุมัติ (Approve By)","____________________"`)
  lines.push(`"ผู้รับสินค้า/บริการ (Receive By)","____________________"`)

  const csvContent = "\uFEFF" + lines.join("\r\n")
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" })
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  const timestamp = new Date().toISOString().slice(0, 10).replace(/-/g, "")
  link.setAttribute("href", url)
  link.setAttribute("download", `SSR200P_${v.fullDocNo.replace(/[^a-zA-Z0-9_-]/g, "_")}_${timestamp}.csv`)
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

/**
 * Open Print-Ready SSR200P Invoice / Spooled File for Print or Save as PDF
 */
export function exportSSR200VoucherPDF(v: SSR200VoucherData): void {
  const printWindow = window.open("", "_blank")
  if (!printWindow) {
    console.warn("กรุณาอนุญาตให้เบราว์เซอร์เปิดหน้าต่างใหม่ (Pop-up) เพื่อพิมพ์เอกสาร / บันทึก PDF")
    return
  }

  const todayStr = new Date().toLocaleDateString("th-TH")
  const timeStr = new Date().toLocaleTimeString("th-TH")
  const isSpooled = v.viewMode === "spooled"

  const html = `
    <!DOCTYPE html>
    <html lang="th">
    <head>
      <meta charset="utf-8">
      <title>SSR200P_${v.fullDocNo}</title>
      <style>
        @page {
          size: ${isSpooled ? 'A4 landscape' : 'A4 portrait'};
          margin: 10mm;
        }
        body {
          font-family: ${isSpooled ? "'Courier New', Courier, monospace" : "'Sarabun', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"};
          font-size: ${isSpooled ? '11px' : '12px'};
          color: #111;
          margin: 0;
          padding: 10px;
          background: #fff;
        }
        .no-print {
          margin-bottom: 15px;
          padding: 12px 16px;
          background: #f0fdf4;
          border: 1px solid #86efac;
          border-radius: 8px;
          display: flex;
          align-items: center;
          justify-content: space-between;
        }
        .no-print-btn {
          padding: 8px 18px;
          background: #059669;
          color: #fff;
          border: none;
          border-radius: 6px;
          cursor: pointer;
          font-size: 13px;
          font-weight: bold;
        }
        .header-table {
          width: 100%;
          border-collapse: collapse;
          margin-bottom: 12px;
        }
        .company-name {
          font-size: 16px;
          font-weight: bold;
          color: #111;
        }
        .doc-title {
          font-size: 18px;
          font-weight: bold;
          text-align: center;
          letter-spacing: 1px;
          border-bottom: 2px solid #111;
          display: inline-block;
          padding-bottom: 2px;
        }
        .box-table {
          width: 100%;
          border-collapse: collapse;
          border: 1.5px solid #333;
          margin-bottom: 12px;
        }
        .box-table td {
          padding: 6px 10px;
          vertical-align: top;
          font-size: 11.5px;
        }
        .border-r { border-right: 1px solid #666; }
        .border-b { border-bottom: 1px solid #666; }
        .detail-table {
          width: 100%;
          border-collapse: collapse;
          border: 1.5px solid #333;
          margin-bottom: 15px;
        }
        .detail-table th {
          background: #f3f4f6;
          border: 1px solid #444;
          padding: 6px 8px;
          font-size: 11.5px;
          font-weight: bold;
        }
        .detail-table td {
          border-left: 1px solid #ccc;
          border-right: 1px solid #ccc;
          padding: 6px 8px;
          font-size: 11.5px;
        }
        .text-right { text-align: right; }
        .text-center { text-align: center; }
        .font-mono { font-family: monospace; }
        .signature-grid {
          display: grid;
          grid-template-columns: 1fr 1fr 1fr;
          gap: 24px;
          margin-top: 35px;
          text-align: center;
          font-size: 11.5px;
        }
        .sig-line {
          border-bottom: 1px dashed #666;
          padding-bottom: 45px;
          margin-bottom: 6px;
        }
        @media print {
          .no-print { display: none !important; }
          body { padding: 0 !important; }
        }
      </style>
    </head>
    <body>
      <div class="no-print">
        <span style="font-size: 13px; color: #166534;">
          💡 <strong>หน้าต่างพิมพ์เอกสาร (Print to PDF):</strong> ท่านสามารถกดสั่งพิมพ์ หรือเลือก <strong>Save as PDF</strong> ในหน้าต่างพิมพ์ได้ทันที
        </span>
        <button class="no-print-btn" onclick="window.print()">
          🖨️ สั่งพิมพ์ / บันทึก PDF
        </button>
      </div>

      ${isSpooled ? `
        <div style="background: #000; color: #4ade80; padding: 20px; font-family: monospace; font-size: 11px; white-space: pre; line-height: 1.4; border-radius: 4px;">
Display Spooled File
File . . . . . :   SSR200P                                   Page/Line   1/2
Control  . . . :                                             Columns     1 - 130
Find . . . . . :

*...+....1....+....2....+....3....+....4....+....5....+....6....+....7....+....8....+....9....+....0....+....1....+....2....+...3
${v.companyName.padEnd(50, ' ')} ใบแจ้งหนี้                                    ${todayStr}  ${timeStr}
${v.companyAddress.padEnd(45, ' ')} +--------------+------------------------------------+
เลขประจำตัวผู้เสียภาษี ${v.companyTaxId.padEnd(30, ' ')} | Due Date     | No.      ${v.fullDocNo.padEnd(26, ' ')}|
                                             |              | Date     ${v.dateStr.padEnd(26, ' ')}|
+--------------------------------------------+--------------+------------------------------------+-----------+
| ${v.custName.padEnd(42, ' ')} | Cust. Code   | Ship To                            | Warehouse |
| ${v.custAddr1.padEnd(42, ' ')} | ${v.custCode.padEnd(12, ' ')} | ${v.custName.slice(0, 34).padEnd(35, ' ')}| ${v.warehouse.padEnd(10, ' ')}|
| ${v.custAddr2.padEnd(42, ' ')} |              |                                    |           |
+---+---------------+------------------------+--------------+-------------+----------------------+-----------+
|No.| Item Code     | Description Narration  | Quantity     | Unit Price  | Amount               | Note      |
+---+---------------+------------------------+--------------+-------------+----------------------+-----------+
| 1 | ${v.itemCode.padEnd(14, ' ')}| ${v.descNarration.padEnd(23, ' ')}| ${v.quantity.padEnd(13, ' ')}|${v.unitPrice.toLocaleString('th-TH', {minimumFractionDigits: 2}).padStart(12, ' ')} |${v.amount.toLocaleString('th-TH', {minimumFractionDigits: 2}).padStart(21, ' ')} | ${v.note.padEnd(10, ' ')}|
+---+---------------+------------------------+--------------+-------------+----------------------+-----------+
|                   | Before V.A.T.          |              |             |${v.beforeVat.toLocaleString('th-TH', {minimumFractionDigits: 2}).padStart(21, ' ')} |           |
|                   | V.A.T. 7%              |              |             |${v.vatAmt.toLocaleString('th-TH', {minimumFractionDigits: 2}).padStart(21, ' ')} |           |
+---+---------------+------------------------+--------------+-------------+----------------------+-----------+
| ( ${v.thaiText.slice(0, 40).padEnd(41, ' ')} ) | Total        |             |${v.totalAmt.toLocaleString('th-TH', {minimumFractionDigits: 2}).padStart(21, ' ')} |           |
+--------------------------------------------+--------------+-------------+----------------------+-----------+

       ______________________________           ______________________________           ______________________________
                 Prepare By                                Approve By                               Receive By
        </div>
      ` : `
        <table class="header-table">
          <tr>
            <td style="width: 45%;">
              <div class="company-name">${v.companyName}</div>
              <div>${v.companyAddress}</div>
              <div>เลขประจำตัวผู้เสียภาษี: ${v.companyTaxId}</div>
            </td>
            <td style="width: 25%; text-align: center;">
              <div class="doc-title">ใบแจ้งหนี้</div>
              <div style="font-size: 10px; color: #666; margin-top: 2px;">INVOICE</div>
            </td>
            <td style="width: 30%; text-align: right;">
              <div style="font-size: 11px; color: #666; margin-bottom: 4px;">วันที่พิมพ์: ${todayStr} ${timeStr}</div>
              <table style="width: 100%; border-collapse: collapse; border: 1px solid #999; font-size: 11.5px; text-align: left;">
                <tr style="background: #f8fafc; border-bottom: 1px solid #ddd;">
                  <td style="padding: 2px 6px; color: #666;">No.</td>
                  <td style="padding: 2px 6px; font-weight: bold; font-family: monospace;">${v.fullDocNo}</td>
                </tr>
                <tr style="border-bottom: 1px solid #ddd;">
                  <td style="padding: 2px 6px; color: #666;">Date</td>
                  <td style="padding: 2px 6px; font-family: monospace;">${v.dateStr}</td>
                </tr>
                <tr>
                  <td style="padding: 2px 6px; color: #666;">Due Date</td>
                  <td style="padding: 2px 6px; font-weight: bold; color: #dc2626; font-family: monospace;">${v.dueDateStr}</td>
                </tr>
              </table>
            </td>
          </tr>
        </table>

        <table class="box-table">
          <tr>
            <td style="width: 45%;" class="border-r">
              <span style="font-size: 10px; color: #666; font-weight: bold; display: block;">ชื่อและที่อยู่ลูกค้า:</span>
              <div style="font-weight: bold; font-size: 12.5px;">${v.custName}</div>
              <div>${v.custAddr1}</div>
              <div>${v.custAddr2}</div>
            </td>
            <td style="width: 35%;" class="border-r">
              <div style="margin-bottom: 6px;">
                <span style="font-size: 10px; color: #666; font-weight: bold; display: block;">Cust. Code (รหัสลูกค้า):</span>
                <span style="font-weight: bold; font-family: monospace; color: #0d9488;">${v.custCode}</span>
              </div>
              <div>
                <span style="font-size: 10px; color: #666; font-weight: bold; display: block;">Ship To (สถานที่ส่งสินค้า):</span>
                <span>${v.shipTo}</span>
              </div>
            </td>
            <td style="width: 20%; background: #fafafa;">
              <span style="font-size: 10px; color: #666; font-weight: bold; display: block;">Warehouse (คลังสินค้า):</span>
              <span style="font-weight: bold; font-family: monospace;">${v.warehouse}</span>
              <div style="font-size: 10px; color: #666; margin-top: 4px;">แผนก: ${v.department || '01'}</div>
            </td>
          </tr>
        </table>

        <table class="detail-table">
          <thead>
            <tr>
              <th style="width: 6%;" class="text-center">No.</th>
              <th style="width: 16%;">Item Code</th>
              <th style="width: 32%;">Description Narration</th>
              <th style="width: 10%;" class="text-center">Quantity</th>
              <th style="width: 16%;" class="text-right">Unit Price</th>
              <th style="width: 16%;" class="text-right">Amount</th>
              <th style="width: 10%;" class="text-center">Note</th>
            </tr>
          </thead>
          <tbody>
            <tr style="border-bottom: 1px solid #ddd;">
              <td class="text-center font-mono">1</td>
              <td class="font-mono" style="font-weight: bold; color: #0f766e;">${v.itemCode}</td>
              <td style="font-weight: 500;">${v.descNarration}</td>
              <td class="text-center font-mono">${v.quantity}</td>
              <td class="text-right font-mono">${v.unitPrice.toLocaleString('th-TH', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</td>
              <td class="text-right font-mono" style="font-weight: bold;">${v.amount.toLocaleString('th-TH', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</td>
              <td class="text-center font-mono" style="color: #666;">${v.note}</td>
            </tr>
            <tr>
              <td colspan="7" style="height: 120px;"></td>
            </tr>
            <tr style="border-top: 1.5px solid #333; background: #fafafa;">
              <td colspan="4" style="border-right: 1px solid #ccc;"></td>
              <td class="text-right" style="font-weight: bold; border-right: 1px solid #ccc;">Before V.A.T.</td>
              <td class="text-right font-mono">${v.beforeVat.toLocaleString('th-TH', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</td>
              <td></td>
            </tr>
            <tr style="background: #fafafa;">
              <td colspan="4" style="border-right: 1px solid #ccc;"></td>
              <td class="text-right" style="font-weight: bold; border-right: 1px solid #ccc;">V.A.T. 7%</td>
              <td class="text-right font-mono">${v.vatAmt.toLocaleString('th-TH', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</td>
              <td></td>
            </tr>
            <tr style="border-top: 2px solid #333; background: #f1f5f9;">
              <td colspan="4" style="border-right: 1px solid #ccc; font-weight: bold; color: #115e59; padding-left: 14px;">
                ( ${v.thaiText} )
              </td>
              <td class="text-right" style="font-weight: bold; font-size: 13px; border-right: 1px solid #ccc;">Total</td>
              <td class="text-right font-mono" style="font-weight: bold; font-size: 13px;">${v.totalAmt.toLocaleString('th-TH', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</td>
              <td></td>
            </tr>
          </tbody>
        </table>

        <div class="signature-grid">
          <div>
            <div class="sig-line"></div>
            <div style="font-weight: bold;">Prepare By</div>
            <div style="font-size: 10px; color: #666;">(ผู้จัดทำ)</div>
          </div>
          <div>
            <div class="sig-line"></div>
            <div style="font-weight: bold;">Approve By</div>
            <div style="font-size: 10px; color: #666;">(ผู้อนุมัติ)</div>
          </div>
          <div>
            <div class="sig-line"></div>
            <div style="font-weight: bold;">Receive By</div>
            <div style="font-size: 10px; color: #666;">(ผู้รับสินค้า / ผู้รับบริการ)</div>
          </div>
        </div>
      `}

      <script>
        window.onload = function() {
          setTimeout(function() {
            window.print();
          }, 300);
        };
      </script>
    </body>
    </html>
  `

  printWindow.document.open()
  printWindow.document.write(html)
  printWindow.document.close()
}
