/**
 * printElement - Bulletproof Isolated Hidden Iframe Printing for AS/400 Reports & Vouchers
 * Strictly adheres to AGENTS.md Section 23
 *
 * Eliminates blank white pages caused by Radix UI Dialog / Next.js modal clipping.
 */
export function printElement(elementOrId: string | HTMLElement, title: string = "พิมพ์เอกสาร"): boolean {
  if (typeof window === "undefined") return false

  const element = typeof elementOrId === "string" 
    ? document.getElementById(elementOrId) 
    : elementOrId

  if (!element) {
    console.error(`[printElement] Element not found:`, elementOrId)
    return false
  }

  // Create isolated hidden iframe with explicit geometry (AGENTS.md Section 23)
  const iframe = document.createElement("iframe")
  iframe.style.position = "fixed"
  iframe.style.left = "-9999px"
  iframe.style.top = "-9999px"
  iframe.style.width = "794px"
  iframe.style.height = "1123px"
  iframe.style.border = "0"
  iframe.style.opacity = "0"
  iframe.style.pointerEvents = "none"

  document.body.appendChild(iframe)

  const doc = iframe.contentWindow?.document
  if (!doc) {
    console.warn("[printElement] Iframe document not accessible, fallback to window.print")
    window.print()
    return false
  }

  // Collect all stylesheets and active style tags from main document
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
          @page {
            size: A4 portrait;
            margin: 8mm 10mm;
          }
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
            max-width: 100% !important;
            padding: 0 !important;
            margin: 0 !important;
            border: none !important;
            box-shadow: none !important;
            background: transparent !important;
          }
          table {
            width: 100% !important;
            border-collapse: collapse !important;
          }
          th, td {
            page-break-inside: avoid !important;
          }
          .summary-container,
          .signature-container {
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
        </style>
      </head>
      <body>
        <div id="printable-area">
          ${element.innerHTML}
        </div>
      </body>
    </html>
  `)
  doc.close()

  setTimeout(() => {
    try {
      iframe.contentWindow?.focus()
      iframe.contentWindow?.print()
    } catch (err) {
      console.error("[printElement] Error during iframe print:", err)
    } finally {
      setTimeout(() => {
        if (document.body.contains(iframe)) {
          document.body.removeChild(iframe)
        }
      }, 1500)
    }
  }, 400)

  return true
}

export const printElementContent = printElement
