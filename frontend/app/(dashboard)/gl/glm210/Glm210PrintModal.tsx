"use client"

import React, { useCallback, useEffect, useState } from "react"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { AlertCircle, Printer, RefreshCw } from "lucide-react"
import { formatDocNo } from "@/lib/utils"
import { printElement } from "@/lib/print-utils"
import { extractApiError, GL_API_BASE } from "../_shared/glUtils"
import { Apr410VoucherTemplate } from "../apr410c/Apr410VoucherTemplate"
import { Apr410Voucher, getTemplateThaiTitle } from "../apr410c/types"

interface Glm210PrintModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  year: number
  companyCode: string
  branchCode: string
  docCode: string
  docNo: number
}

export function Glm210PrintModal({
  open,
  onOpenChange,
  year,
  companyCode,
  branchCode,
  docCode,
  docNo,
}: Glm210PrintModalProps) {
  const [vouchers, setVouchers] = useState<Apr410Voucher[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const loadPrintData = useCallback(async () => {
    if (!open || !docCode || docNo <= 0) return
    setLoading(true)
    setError(null)
    try {
      const qs = new URLSearchParams({
        year: String(year).padStart(2, "0"),
        company_code: companyCode,
        branch_code: branchCode,
        from_doc_code: docCode,
        to_doc_code: docCode,
        from_doc_no: String(docNo),
        to_doc_no: String(docNo),
      })
      const res = await fetch(`${GL_API_BASE}/apr410/vouchers?${qs.toString()}`)
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(
          extractApiError(json, "ไม่สามารถโหลดแบบฟอร์มใบสำคัญสำหรับพิมพ์ได้")
        )
      }
      const list: Apr410Voucher[] = Array.isArray(json?.vouchers)
        ? json.vouchers
        : []
      if (list.length === 0) {
        setError("ไม่พบข้อมูลใบสำคัญสำหรับพิมพ์")
      }
      setVouchers(list)
    } catch (err) {
      setError(
        extractApiError(err, "ไม่สามารถโหลดแบบฟอร์มใบสำคัญสำหรับพิมพ์ได้")
      )
      setVouchers([])
    } finally {
      setLoading(false)
    }
  }, [open, year, companyCode, branchCode, docCode, docNo])

  useEffect(() => {
    loadPrintData()
  }, [loadPrintData])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F8" && vouchers.length > 0) {
        e.preventDefault()
        printElement("glm210-voucher-print-area", "พิมพ์ใบสำคัญ")
      } else if (e.key === "F12" || e.key === "Escape") {
        e.preventDefault()
        onOpenChange(false)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open, vouchers.length, onOpenChange])

  const first = vouchers[0]
  const titleSuffix = first
    ? `${getTemplateThaiTitle(first.template_type)} ${first.voucher_prefix || ""}${first.doc_code}-${first.doc_no_formatted || formatDocNo(first.doc_no)}`
    : `${docCode}-${formatDocNo(docNo)}`

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showClose={false}
        className="max-w-5xl w-[95vw] max-h-[90vh] flex flex-col overflow-hidden p-0 gap-0"
      >
        <DialogHeader className="shrink-0 px-4 py-2.5 border-b bg-slate-50 dark:bg-slate-900">
          <DialogTitle className="text-sm font-bold text-slate-900 dark:text-slate-100">
            พิมพ์ใบสำคัญ — {titleSuffix}
          </DialogTitle>
        </DialogHeader>

        <div className="flex-1 min-h-0 overflow-auto p-4 bg-slate-100 dark:bg-slate-950">
          {loading ? (
            <div className="h-64 flex items-center justify-center text-xs text-slate-500">
              <RefreshCw className="w-4 h-4 animate-spin mr-2 text-emerald-600" />
              กำลังจัดเตรียมแบบฟอร์มใบสำคัญ...
            </div>
          ) : error ? (
            <div className="rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-2 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{error}</span>
            </div>
          ) : (
            <Apr410VoucherTemplate
              vouchers={vouchers}
              containerId="glm210-voucher-print-area"
            />
          )}
        </div>

        <DialogFooter className="shrink-0 px-4 py-2.5 border-t bg-slate-50 dark:bg-slate-900 flex flex-row items-center justify-end gap-2">
          <Button
            type="button"
            size="sm"
            disabled={loading || vouchers.length === 0}
            onClick={() =>
              printElement("glm210-voucher-print-area", `พิมพ์ใบสำคัญ ${titleSuffix}`)
            }
            className="h-7 px-3 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold gap-1.5"
          >
            <Printer className="w-3.5 h-3.5" />
            พิมพ์ใบสำคัญ (F8)
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => onOpenChange(false)}
            className="h-7 px-3 text-xs"
          >
            ปิด (F12)
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
