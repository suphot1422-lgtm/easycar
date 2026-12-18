"use client"

import { useState, useEffect, useCallback } from "react"
import { useRouter } from "next/navigation"
import { useNavigationGuard } from "@/lib/navigation-guard"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Copy,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  LogOut,
  Columns,
  Trash2,
} from "lucide-react"
import { FnConfirmModal } from "../components/FnConfirmModal"
import { LAYOUT_OPTIONS, ReportHeaderItem } from "../fnm110c/types"

export default function FNM140CPage() {
  const router = useRouter()
  const { clearGuard } = useNavigationGuard()
  const [headers, setHeaders] = useState<ReportHeaderItem[]>([])

  // Action 1: Copy report layout & formula
  const [fromReport, setFromReport] = useState("01")
  const [toReport, setToReport] = useState("")
  const [toLayout, setToLayout] = useState("01")

  // Action 2: Copy 5-col product description
  const [descFromReport, setDescFromReport] = useState("01")
  const [descToReport, setDescToReport] = useState("")

  // Action 3: Cancel report
  const [cancelCode, setCancelCode] = useState("")
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false)

  const [loadingAction, setLoadingAction] = useState<"COPY" | "DESC" | "CANCEL" | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  const loadHeaders = useCallback(async () => {
    try {
      const res = await fetch("/api/v1/finance/setup/report-headers")
      if (res.ok) {
        const json = await res.json()
        const list: ReportHeaderItem[] = json.items || []
        setHeaders(list)
        if (list.length > 0) {
          setFromReport((prev) => (list.some((h) => h.report_code === prev) ? prev : list[0].report_code))
          setDescFromReport((prev) => (list.some((h) => h.report_code === prev) ? prev : list[0].report_code))
        }
      }
    } catch {
      // handled on action
    }
  }, [])

  useEffect(() => {
    loadHeaders()
  }, [loadHeaders])

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (confirmCancelOpen) return
      if (e.key === "F3") {
        e.preventDefault()
        clearGuard()
        router.push("/finance")
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [router, confirmCancelOpen])

  const handleCopyReport = async (e: React.FormEvent) => {
    e.preventDefault()
    const dst = toReport.trim()
    if (!fromReport.trim() || !dst) {
      setErrorMsg("กรุณาระบุรหัสรูปแบบรายงานต้นทางและปลายทาง")
      return
    }
    if (fromReport.trim() === dst) {
      setErrorMsg("รูปแบบรายงานต้นทางและปลายทางต้องไม่เหมือนกัน")
      return
    }
    setLoadingAction("COPY")
    setErrorMsg(null)
    setSuccessMsg(null)
    try {
      const res = await fetch("/api/v1/finance/setup/copy-report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          from_report: fromReport.trim(),
          to_report: dst,
          to_layout: toLayout,
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json.detail || "ไม่สามารถคัดลอกรูปแบบรายงานได้")
      setSuccessMsg(json.message || "คัดลอกรูปแบบรายงานและสูตรคำนวณเรียบร้อยแล้ว")
      loadHeaders()
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการคัดลอกรูปแบบรายงาน")
    } finally {
      setLoadingAction(null)
    }
  }

  const handleCopyProductDesc = async (e: React.FormEvent) => {
    e.preventDefault()
    const dst = descToReport.trim()
    if (!descFromReport.trim() || !dst) {
      setErrorMsg("กรุณาระบุรหัสรายงานต้นทางและปลายทางสำหรับคัดลอกคำอธิบายกลุ่มสินค้า")
      return
    }
    if (descFromReport.trim() === dst) {
      setErrorMsg("รายงานต้นทางและปลายทางต้องไม่เหมือนกัน")
      return
    }
    setLoadingAction("DESC")
    setErrorMsg(null)
    setSuccessMsg(null)
    try {
      const res = await fetch("/api/v1/finance/setup/copy-product-desc", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          from_report: descFromReport.trim(),
          to_report: dst,
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json.detail || "ไม่สามารถคัดลอกคำอธิบายกลุ่มสินค้าได้")
      setSuccessMsg(json.message || "คัดลอกคำอธิบายกลุ่มสินค้าเรียบร้อยแล้ว")
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการคัดลอกคำอธิบายกลุ่มสินค้า")
    } finally {
      setLoadingAction(null)
    }
  }

  const handleOpenCancelConfirm = (e: React.FormEvent) => {
    e.preventDefault()
    if (!cancelCode.trim()) {
      setErrorMsg("กรุณาเลือกรูปแบบรายงานที่ต้องการยกเลิก")
      return
    }
    setErrorMsg(null)
    setConfirmCancelOpen(true)
  }

  const handleConfirmCancel = async () => {
    if (!cancelCode.trim()) return
    setLoadingAction("CANCEL")
    setErrorMsg(null)
    setSuccessMsg(null)
    try {
      const res = await fetch(`/api/v1/finance/setup/cancel-report/${encodeURIComponent(cancelCode.trim())}`, {
        method: "DELETE",
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json.detail || "ไม่สามารถยกเลิกรูปแบบรายงานได้")
      setSuccessMsg(json.message || `ยกเลิกรูปแบบรายงาน ${cancelCode.trim()} เรียบร้อยแล้ว`)
      setCancelCode("")
      setConfirmCancelOpen(false)
      loadHeaders()
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการยกเลิกรูปแบบรายงาน")
      setConfirmCancelOpen(false)
    } finally {
      setLoadingAction(null)
    }
  }

  return (
    <div className="flex flex-col h-[calc(100vh-4rem)] overflow-hidden bg-slate-50 dark:bg-slate-950">
      {/* Clean Thai Header */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2.5 shrink-0 shadow-sm">
        <h1 className="text-sm font-bold text-slate-900 dark:text-slate-100 leading-tight">
          คัดลอกและยกเลิกสูตรรูปแบบรายงาน
        </h1>
        <p className="text-[11px] text-slate-500 mt-0.5">
          คัดลอกโครงสร้างรูปแบบรายงาน คำอธิบายกลุ่มสินค้า 5 คอลัมน์ หรือยกเลิกรูปแบบรายงานที่ไม่ใช้งาน
        </p>
      </div>

      {/* Main Content */}
      <div className="flex-1 min-h-0 overflow-auto p-4">
        <div className="max-w-4xl mx-auto space-y-4">
          {errorMsg && (
            <div className="rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs text-rose-700 font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="rounded border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs text-emerald-800 font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Card 1: Copy Report + Layout */}
          <Card className="border-slate-200 shadow-sm bg-white dark:bg-slate-900">
            <CardHeader className="bg-slate-50/70 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 py-2.5 px-4">
              <CardTitle className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Copy className="h-4 w-4 text-blue-600" />
                <span>1. คัดลอกรูปแบบรายงานและเลย์เอาต์</span>
              </CardTitle>
              <CardDescription className="text-[11px] text-slate-500">
                คัดลอกหัวรายงาน บรรทัดข้อความ ช่วงรหัสบัญชี และสูตรคำนวณยอดรวมทั้งหมดไปยังรหัสรายงานปลายทาง
              </CardDescription>
            </CardHeader>
            <CardContent className="px-4 py-3">
              <form onSubmit={handleCopyReport} className="space-y-2.5">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
                  <div className="md:col-span-4 flex items-center gap-2 min-w-0">
                    <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">
                      รายงานต้นทาง
                    </label>
                    <select
                      value={fromReport}
                      onChange={(e) => setFromReport(e.target.value)}
                      className="h-7 flex-1 min-w-0 text-xs border border-slate-300 rounded px-2 bg-white"
                    >
                      {headers.map((h) => (
                        <option key={h.report_code} value={h.report_code}>
                          {h.report_code} — {h.thai_name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="md:col-span-3 flex items-center gap-2 min-w-0">
                    <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">
                      รายงานปลายทาง
                    </label>
                    <Input
                      value={toReport}
                      onChange={(e) => setToReport(e.target.value)}
                      maxLength={2}
                      placeholder="เช่น 05"
                      className="h-7 flex-1 min-w-0 text-xs font-mono font-bold"
                    />
                  </div>

                  <div className="md:col-span-5 flex items-center gap-2 min-w-0">
                    <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">
                      เลย์เอาต์ปลายทาง
                    </label>
                    <select
                      value={toLayout}
                      onChange={(e) => setToLayout(e.target.value)}
                      className="h-7 flex-1 min-w-0 text-xs border border-slate-300 rounded px-2 bg-white"
                    >
                      {LAYOUT_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex justify-end pt-1">
                  <Button
                    type="submit"
                    size="sm"
                    disabled={loadingAction !== null}
                    className="h-7 px-4 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white"
                  >
                    {loadingAction === "COPY" ? (
                      <RefreshCw className="h-3.5 w-3.5 mr-1 animate-spin" />
                    ) : (
                      <Copy className="h-3.5 w-3.5 mr-1" />
                    )}
                    คัดลอกรูปแบบและเลย์เอาต์
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          {/* Card 2: Copy 5-Col Product Desc */}
          <Card className="border-slate-200 shadow-sm bg-white dark:bg-slate-900">
            <CardHeader className="bg-slate-50/70 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 py-2.5 px-4">
              <CardTitle className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Columns className="h-4 w-4 text-emerald-600" />
                <span>2. คัดลอกคำอธิบายกลุ่มสินค้า 5 คอลัมน์</span>
              </CardTitle>
              <CardDescription className="text-[11px] text-slate-500">
                คัดลอกชื่อหัวคอลัมน์กลุ่มสินค้า 5 กลุ่มจากรูปแบบรายงานต้นทางไปยังปลายทาง
              </CardDescription>
            </CardHeader>
            <CardContent className="px-4 py-3">
              <form onSubmit={handleCopyProductDesc} className="space-y-2.5">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
                  <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                    <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap w-24">
                      รายงานต้นทาง
                    </label>
                    <select
                      value={descFromReport}
                      onChange={(e) => setDescFromReport(e.target.value)}
                      className="h-7 flex-1 min-w-0 text-xs border border-slate-300 rounded px-2 bg-white"
                    >
                      {headers.map((h) => (
                        <option key={h.report_code} value={h.report_code}>
                          {h.report_code} — {h.thai_name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="md:col-span-4 flex items-center gap-2 min-w-0">
                    <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">
                      รายงานปลายทาง
                    </label>
                    <Input
                      value={descToReport}
                      onChange={(e) => setDescToReport(e.target.value)}
                      maxLength={2}
                      placeholder="เช่น 06"
                      className="h-7 flex-1 min-w-0 text-xs font-mono font-bold"
                    />
                  </div>

                  <div className="md:col-span-2 flex justify-end">
                    <Button
                      type="submit"
                      size="sm"
                      disabled={loadingAction !== null}
                      className="h-7 px-3 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white w-full"
                    >
                      {loadingAction === "DESC" ? (
                        <RefreshCw className="h-3.5 w-3.5 mr-1 animate-spin" />
                      ) : (
                        <Columns className="h-3.5 w-3.5 mr-1" />
                      )}
                      คัดลอกคำอธิบาย
                    </Button>
                  </div>
                </div>
              </form>
            </CardContent>
          </Card>

          {/* Card 3: Cancel Report */}
          <Card className="border-rose-200 shadow-sm bg-white dark:bg-slate-900">
            <CardHeader className="bg-rose-50/70 dark:bg-rose-950/30 border-b border-rose-200 dark:border-rose-900 py-2.5 px-4">
              <CardTitle className="text-xs font-bold text-rose-800 dark:text-rose-300 flex items-center gap-2">
                <Trash2 className="h-4 w-4 text-rose-600" />
                <span>3. ยกเลิกรูปแบบรายงาน</span>
              </CardTitle>
              <CardDescription className="text-[11px] text-rose-700/80 dark:text-rose-400">
                ลบรูปแบบรายงานที่เลือกพร้อมบรรทัด สูตรบัญชี และคำอธิบายสินค้าที่เกี่ยวข้องทั้งหมด
              </CardDescription>
            </CardHeader>
            <CardContent className="px-4 py-3">
              <form onSubmit={handleOpenCancelConfirm}>
                <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
                  <div className="md:col-span-8 flex items-center gap-2 min-w-0">
                    <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap w-24">
                      เลือกรายงาน
                    </label>
                    <select
                      value={cancelCode}
                      onChange={(e) => setCancelCode(e.target.value)}
                      className="h-7 flex-1 min-w-0 text-xs border border-slate-300 rounded px-2 bg-white"
                    >
                      <option value="">-- เลือกรหัสรูปแบบรายงานที่ต้องการยกเลิก --</option>
                      {headers.map((h) => (
                        <option key={h.report_code} value={h.report_code}>
                          {h.report_code} — {h.thai_name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="md:col-span-4 flex justify-end">
                    <Button
                      type="submit"
                      size="sm"
                      disabled={loadingAction !== null || !cancelCode}
                      className="h-7 px-4 text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white w-full md:w-auto"
                    >
                      <Trash2 className="h-3.5 w-3.5 mr-1" />
                      ยกเลิกรูปแบบรายงาน
                    </Button>
                  </div>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Single-Row Sticky Footer */}
      <div className="bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 px-3 py-1.5 overflow-x-auto whitespace-nowrap shrink-0 shadow-md">
        <span className="text-[11px] text-slate-500">
          จัดการคัดลอกและยกเลิกสูตรรูปแบบรายงาน
        </span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => { clearGuard(); router.push("/finance") }}
          className="h-7 px-3 text-xs font-semibold bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100 shrink-0"
        >
          <LogOut className="h-3.5 w-3.5 mr-1" />
          ออก (F3)
        </Button>
      </div>

      <FnConfirmModal
        open={confirmCancelOpen}
        onOpenChange={setConfirmCancelOpen}
        title="ยืนยันการยกเลิกรูปแบบรายงาน"
        description={`ต้องการลบข้อมูลทั้งหมดของรูปแบบรายงาน ${cancelCode} (หัวรายงาน บรรทัดข้อความ ช่วงบัญชี สูตรคำนวณ และคำอธิบายสินค้า) ใช่หรือไม่? การดำเนินการนี้ไม่สามารถย้อนกลับได้`}
        confirmLabel="ยืนยันยกเลิกรายงาน"
        loading={loadingAction === "CANCEL"}
        onConfirm={handleConfirmCancel}
      />
    </div>
  )
}
