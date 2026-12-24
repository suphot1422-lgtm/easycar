/**
 * A4 Landscape hidden-iframe print helper for Red Plates reports.
 * Uses #printable-area and explicit per-branch page breaks (.print-page-break).
 * Never calls window.print() on the main document.
 */
export function printLandscapeArea(elementId: string, title: string): boolean {
  if (typeof window === "undefined") return false
  const element = document.getElementById(elementId)
  if (!element) return false

  const iframe = document.createElement("iframe")
  iframe.style.position = "fixed"
  iframe.style.left = "-9999px"
  iframe.style.top = "-9999px"
  iframe.style.width = "1123px"
  iframe.style.height = "794px"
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

  doc.open()
  doc.write(`
    <!DOCTYPE html>
    <html lang="th">
      <head>
        <meta charset="utf-8" />
        <title>${title}</title>
        ${styles}
        <style>
          @page { size: A4 landscape; margin: 7mm 8mm; }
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
