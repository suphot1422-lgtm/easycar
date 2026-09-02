/**
 * OpSoft ERP - Report Exporter Utility (Excel CSV + PDF A4 Landscape)
 * Standardized across all 18 systems per agents.md
 */

export interface ReportExportOptions {
  reportCode: string
  reportTitle: string
  params: Record<string, string>
  headers: string[]
  rows: (string | number | null | undefined)[][]
  summary?: Record<string, string | number>
}

function fmt2Dec(val: any): string {
  if (val === null || val === undefined) return "-"
  const num = typeof val === "number" ? val : Number(val)
  return isNaN(num) ? String(val) : num.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

/**
 * Export data to Excel (.csv format with UTF-8 BOM for perfect Thai font compatibility)
 */
export function exportReportToExcel({
  reportCode,
  reportTitle,
  params,
  headers,
  rows,
  summary,
}: ReportExportOptions): void {
  const lines: string[] = []

  // 1. Company and Report Header
  lines.push(`"บริษัท โตโยต้า บิ๊ก จำกัด / บริษัท อีซูซุอันดามันเซลส์ จำกัด"`)
  lines.push(`"${reportCode} — ${reportTitle}"`)
  lines.push(`"วันที่พิมพ์: ${new Date().toLocaleDateString('th-TH')} ${new Date().toLocaleTimeString('th-TH')}"`)
  lines.push("")

  // 2. Report Parameters
  const paramEntries = Object.entries(params)
  if (paramEntries.length > 0) {
    lines.push(`"เงื่อนไขรายงาน (Parameters):"`)
    for (const [key, val] of paramEntries) {
      lines.push(`"${key}","${val}"`)
    }
    lines.push("")
  }

  // 3. Column Headers
  lines.push(headers.map((h) => `"${h.replace(/"/g, '""')}"`).join(","))

  // 4. Data Rows
  for (const row of rows) {
    const formattedRow = row.map((cell) => {
      if (cell === null || cell === undefined) return '""'
      if (typeof cell === "number") {
        return cell.toFixed(2)
      }
      return `"${String(cell).replace(/"/g, '""')}"`
    })
    lines.push(formattedRow.join(","))
  }

  // 5. Summary / Totals
  if (summary && Object.keys(summary).length > 0) {
    lines.push("")
    lines.push(`"สรุปยอดรวม (Summary Totals):"`)
    for (const [k, v] of Object.entries(summary)) {
      lines.push(`"${k}","${typeof v === 'number' ? v.toFixed(2) : v}"`)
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
  params,
  headers,
  rows,
  summary,
}: ReportExportOptions): void {
  const printWindow = window.open("", "_blank")
  if (!printWindow) {
    alert("กรุณาอนุญาตให้เบราว์เซอร์เปิดหน้าต่างใหม่ (Pop-up) เพื่อพิมพ์รายงาน PDF")
    return
  }

  const todayStr = new Date().toLocaleDateString("th-TH")
  const timeStr = new Date().toLocaleTimeString("th-TH")

  const paramsHtml = Object.entries(params)
    .map(([k, v]) => `<span><strong>${k}:</strong> ${v}</span>`)
    .join("&nbsp;&nbsp;|&nbsp;&nbsp;")

  const tableHeaderHtml = headers
    .map((h, i) => {
      const isNum = i >= headers.length - 3
      return `<th style="border-bottom: 2px solid #333; padding: 6px 8px; text-align: ${isNum ? 'right' : 'left'}; font-size: 11px;">${h}</th>`
    })
    .join("")

  const tableRowsHtml = rows
    .map((row) => {
      const cells = row
        .map((c, i) => {
          const isNum = typeof c === "number" || (!isNaN(Number(c)) && typeof c === "string" && c.trim() !== "" && i >= headers.length - 3)
          const formatted = typeof c === "number" ? fmt2Dec(c) : c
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
          .map(([k, v]) => `<div><strong>${k}:</strong> <span style="font-weight: bold; color: #b91c1c;">${typeof v === 'number' ? fmt2Dec(v) : v}</span></div>`)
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
          <span class="company-name">บริษัท โตโยต้า บิ๊ก จำกัด / บริษัท อีซูซุอันดามันเซลส์ จำกัด</span>
          <span style="font-family: monospace; font-weight: bold;">PROGRAM: ${reportCode}P</span>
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
