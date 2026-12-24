/**
 * Isolated hidden-iframe print helper for System 10 Registration reports.
 * Supports A4 Portrait (RGR110/RGR311) and A4 Landscape (RGR310/RGR320/RGR330/RGR340/341/342),
 * repeating table headers (thead) and per-branch page breaks (.print-page-break).
 * Strictly adheres to AGENTS.md Section 23 (never calls window.print() on main window).
 */
export function printRegReport(
  elementId: string,
  title: string,
  orientation: "portrait" | "landscape" = "landscape"
): boolean {
  if (typeof window === "undefined") return false
  const element = document.getElementById(elementId)
  if (!element) return false

  const isLandscape = orientation === "landscape"
  const iframe = document.createElement("iframe")
  iframe.style.position = "fixed"
  iframe.style.left = "-9999px"
  iframe.style.top = "-9999px"
  iframe.style.width = isLandscape ? "1123px" : "794px"
  iframe.style.height = isLandscape ? "794px" : "1123px"
  iframe.style.border = "0"
  iframe.style.opacity = "0"
  iframe.style.pointerEvents = "none"
  document.body.appendChild(iframe)

  const doc = iframe.contentWindow?.document
  if (!doc) {
    if (document.body.contains(iframe)) document.body.removeChild(iframe)
    return false
  }

  const styles = Array.from(document.querySelectorAll("link[rel='stylesheet'], style"))
    .map((el) => el.outerHTML)
    .join("\n")

  const pageSize = isLandscape ? "A4 landscape" : "A4 portrait"
  const pageMargin = isLandscape ? "7mm 8mm" : "8mm 10mm"

  doc.open()
  doc.write(`
    <!DOCTYPE html>
    <html lang="th">
      <head>
        <meta charset="utf-8" />
        <title>${title}</title>
        ${styles}
        <style>
          @page { size: ${pageSize}; margin: ${pageMargin}; }
          * {
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
            box-sizing: border-box;
          }
          html, body {
            background: #ffffff !important;
            color: #000000 !important;
            padding: 0 !important;
            margin: 0 !important;
            font-family: 'Sarabun', 'Inter', -apple-system, sans-serif !important;
          }
          #printable-area {
            display: block !important;
            width: 100% !important;
            padding: 0 !important;
            margin: 0 !important;
            border: none !important;
            box-shadow: none !important;
          }
          .print-page-break {
            page-break-before: always !important;
            break-before: page !important;
          }
          table { width: 100% !important; border-collapse: collapse !important; }
          thead { display: table-header-group; }
          tr, th, td { page-break-inside: avoid !important; break-inside: avoid !important; }
          .summary-container, .signature-container {
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
        </style>
      </head>
      <body>
        <div id="printable-area">${element.innerHTML}</div>
      </body>
    </html>
  `)
  doc.close()

  setTimeout(() => {
    try {
      iframe.contentWindow?.focus()
      iframe.contentWindow?.print()
    } finally {
      setTimeout(() => {
        if (document.body.contains(iframe)) document.body.removeChild(iframe)
      }, 1500)
    }
  }, 400)

  return true
}
