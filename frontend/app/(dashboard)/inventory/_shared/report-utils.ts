export interface LookupOption {
  code: string
  name: string
  name_en?: string
}

export interface BranchOption extends LookupOption {
  company_code: string
}

export function getCurrentMonthStartDmy(): string {
  const now = new Date()
  return `01/${String(now.getMonth() + 1).padStart(2, "0")}/${String(now.getFullYear()).slice(-2)}`
}

export function getTodayDmy(): string {
  const now = new Date()
  return `${String(now.getDate()).padStart(2, "0")}/${String(now.getMonth() + 1).padStart(2, "0")}/${String(now.getFullYear()).slice(-2)}`
}

export function getCurrentMmyy(): string {
  const now = new Date()
  return `${String(now.getMonth() + 1).padStart(2, "0")}/${String(now.getFullYear()).slice(-2)}`
}

export function pickLangText(lang: "1" | "2" | "3", th: string, en: string): string {
  if (lang === "2") return en || th
  if (lang === "3") return th && en && th !== en ? `${th} / ${en}` : th || en
  return th || en
}

export function printIsolatedIframe(elementId: string, title: string): void {
  const area = document.getElementById(elementId)
  if (!area) return
  const iframe = document.createElement("iframe")
  iframe.style.position = "fixed"
  iframe.style.left = "-9999px"
  iframe.style.top = "-9999px"
  iframe.style.width = "1123px"
  iframe.style.height = "794px"
  iframe.style.border = "0"
  document.body.appendChild(iframe)

  const doc = iframe.contentWindow?.document
  if (!doc) return

  doc.open()
  doc.write(`<!DOCTYPE html><html><head><title>${title}</title><style>
    @page { size: A4 landscape; margin: 8mm 10mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif; }
    body { margin: 0; padding: 0; background: #fff; color: #000; font-size: 9.5px; }
    table { width: 100%; border-collapse: collapse; }
    th, td { border: 1px solid #475569; padding: 3px 4px; }
    th { background: #f1f5f9 !important; font-weight: bold; }
    .text-center { text-align: center; }
    .text-right { text-align: right; }
    .text-left { text-align: left; }
    .font-mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    .font-bold { font-weight: bold; }
    .sub-row td { background: #f8fafc !important; font-weight: bold; }
    .tot-row td { background: #f1f5f9 !important; font-weight: bold; border-top: 2px solid #0f172a; }
    .var-row td { background: #fff1f2 !important; }
    .text-rose { color: #be123c !important; font-weight: bold; }
    .sig-box { margin-top: 18px; page-break-inside: avoid; }
  </style></head><body>${area.innerHTML}</body></html>`)
  doc.close()

  setTimeout(() => {
    iframe.contentWindow?.focus()
    iframe.contentWindow?.print()
    setTimeout(() => {
      if (document.body.contains(iframe)) document.body.removeChild(iframe)
    }, 1500)
  }, 350)
}
