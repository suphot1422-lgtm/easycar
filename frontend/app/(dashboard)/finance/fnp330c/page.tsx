"use client"

import { useState, useEffect, useCallback } from "react"
import { useRouter } from "next/navigation"
import { useNavigationGuard } from "@/lib/navigation-guard"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  DatabaseBackup,
  Download,
  CheckCircle2,
  RefreshCw,
  LogOut,
  AlertCircle,
} from "lucide-react"
import { cn } from "@/lib/utils"

interface BackupSummaryItem {
  key: string
  label: string
  row_count: number
}

const CLEAN_TABLE_LABELS: Record<string, string> = {
  R11: "ข้อมูลหัวข้อและรูปแบบรายงานทางการเงิน",
  R12: "รายการบรรทัดข้อความและโครงสร้างงบการเงิน",
  RM2: "สูตรจับคู่รหัสบัญชีในบรรทัดรายงาน",
  RM3: "สูตรคำนวณยอดรวมระหว่างบรรทัดรายงาน",
  RM4: "คำอธิบายหัวคอลัมน์รายงานเปรียบเทียบ",
  RB1: "ทะเบียนรายงานที่กำหนดให้คำนวณประจำงวด",
  DTB: "ตารางปันส่วนสัดส่วนร้อยละตามหน่วยงาน",
}

function getCleanLabel(key: string, rawLabel?: string): string {
  const upperKey = String(key || "").trim().toUpperCase()
  const suffix = upperKey.length >= 3 ? upperKey.slice(-3) : upperKey
  if (CLEAN_TABLE_LABELS[suffix]) return CLEAN_TABLE_LABELS[suffix]
  return String(rawLabel || "ชุดข้อมูลโครงสร้างระบบการเงิน")
    .replace(/\s*\([A-Za-z0-9_]+\)/g, "")
    .trim()
}

export default function FNP330CPage() {
  const router = useRouter()
  const { clearGuard } = useNavigationGuard()
  const [summary, setSummary] = useState<BackupSummaryItem[]>([])
  const [totalRows, setTotalRows] = useState<number>(0)
  const [generatedAt, setGeneratedAt] = useState<string>("")
  const [backupNote, setBackupNote] = useState<string>("")
  const [backupSnapshot, setBackupSnapshot] = useState<any>(null)

  const [loading, setLoading] = useState<boolean>(true)
  const [submitting, setSubmitting] = useState<boolean>(false)
  const [confirmOpen, setConfirmOpen] = useState<boolean>(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  const fetchPreview = useCallback(async () => {
    setLoading(true)
    setErrorMsg(null)
    try {
      const res = await fetch("/api/v1/finance/backup-gsk?include_data=false")
      const json = await res.json().catch(() => null)
      if (!res.ok) {
        throw new Error(json?.detail || json?.message || "ไม่สามารถโหลดข้อมูลสรุปโครงสร้างระบบการเงินได้")
      }
      setSummary(Array.isArray(json?.summary) ? json.summary : [])
      setTotalRows(Number(json?.total_rows || 0))
      setGeneratedAt(String(json?.generated_at || ""))
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการโหลดข้อมูล")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchPreview()
  }, [fetchPreview])

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        clearGuard()
        router.push("/finance")
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [router])

  const triggerDownloadJson = (payload: any) => {
    const exportObj = backupNote.trim() ? { note: backupNote.trim(), ...payload } : payload
    const blob = new Blob([JSON.stringify(exportObj, null, 2)], {
      type: "application/json;charset=utf-8",
    })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, "")
    link.href = url
    link.download = `finance_structure_backup_${stamp}.json`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  const handleConfirmBackup = async () => {
    setConfirmOpen(false)
    setSubmitting(true)
    setErrorMsg(null)
    setSuccessMsg(null)
    try {
      const res = await fetch("/api/v1/finance/backup-gsk", { method: "POST" })
      const json = await res.json().catch(() => null)
      if (!res.ok) {
        throw new Error(json?.detail || json?.message || "ไม่สามารถสำรองข้อมูลโครงสร้างและสูตรระบบการเงินได้")
      }
      setSummary(Array.isArray(json?.summary) ? json.summary : [])
      setTotalRows(Number(json?.total_rows || 0))
      setGeneratedAt(String(json?.generated_at || ""))
      setBackupSnapshot(json)
      setSuccessMsg(
        json?.message ||
          `สำรองข้อมูลโครงสร้างและสูตรระบบการเงินเรียบร้อยแล้ว (รวม ${Number(json?.total_rows || 0).toLocaleString()} รายการ)`
      )
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการสำรองข้อมูล")
    } finally {
      setSubmitting(false)
    }
  }

  const handleDownloadJson = async () => {
    if (backupSnapshot) {
      triggerDownloadJson(backupSnapshot)
      return
    }
    setSubmitting(true)
    setErrorMsg(null)
    try {
      const res = await fetch("/api/v1/finance/backup-gsk?include_data=true")
      const json = await res.json().catch(() => null)
      if (!res.ok) {
        throw new Error(json?.detail || json?.message || "ไม่สามารถดึงไฟล์สำรองข้อมูลได้")
      }
      setBackupSnapshot(json)
      triggerDownloadJson(json)
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการดาวน์โหลดไฟล์สำรอง")
    } finally {
      setSubmitting(false)
    }
  }
  return (
    <div className="flex flex-col h-full overflow-hidden bg-slate-50/50 dark:bg-slate-950 rounded-md border border-slate-200 dark:border-slate-800">
      {/* Zero-Action Top Header */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2 flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-md bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 flex items-center justify-center shrink-0">
            <DatabaseBackup className="w-4 h-4 text-rose-600 dark:text-rose-400" />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm font-bold text-slate-900 dark:text-slate-100 leading-tight truncate">
              สำรองข้อมูลโครงสร้างและสูตรระบบการเงิน
            </h1>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              สำรองรูปแบบรายงาน บรรทัดข้อความ สูตรบัญชี สูตรยอดรวม และตารางปันส่วนทั้งหมด
              {generatedAt
                ? ` • อัปเดตล่าสุด: ${new Date(generatedAt).toLocaleString("th-TH", { dateStyle: "medium", timeStyle: "medium" })}`
                : ""}
            </p>
          </div>
        </div>
      </div>

      {/* Inline Horizontal h-7 Action Bar */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2.5 space-y-2 shrink-0">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
          <div className="md:col-span-6 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
              หมายเหตุชุดสำรอง
            </label>
            <Input
              value={backupNote}
              onChange={(e) => setBackupNote(e.target.value)}
              placeholder="ระบุหมายเหตุประกอบการสำรองข้อมูล (ถ้ามี)"
              className="h-7 flex-1 min-w-0 text-xs px-2"
            />
          </div>

          <div className="md:col-span-3 flex items-center">
            <Button
              type="button"
              size="sm"
              onClick={() => setConfirmOpen(true)}
              disabled={submitting || loading}
              className="h-7 w-full px-3 text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white"
            >
              {submitting ? (
                <RefreshCw className="w-3.5 h-3.5 mr-1 animate-spin" />
              ) : (
                <DatabaseBackup className="w-3.5 h-3.5 mr-1" />
              )}
              สำรองข้อมูลทั้งหมด
            </Button>
          </div>

          <div className="md:col-span-3 flex items-center">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleDownloadJson}
              disabled={submitting || loading}
              className="h-7 w-full px-3 text-xs font-semibold text-emerald-700 border-emerald-300 hover:bg-emerald-50"
            >
              <Download className="w-3.5 h-3.5 mr-1 text-emerald-600" />
              ดาวน์โหลดไฟล์สำรอง (JSON)
            </Button>
          </div>
        </div>

        {errorMsg && (
          <div className="rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="rounded border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 px-3 py-1.5 text-xs text-emerald-800 dark:text-emerald-300 font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}
      </div>

      {/* Summary Table Area */}
      <div className="flex-1 min-h-0 overflow-auto bg-white dark:bg-slate-900 p-2">
        <div className="rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <Table className="w-full text-xs border-collapse">
            <TableHeader className="bg-slate-100 dark:bg-slate-800 sticky top-0 z-10">
              <TableRow className="h-8 border-b border-slate-200 dark:border-slate-700">
                <TableHead className="w-14 text-center text-[11px] font-bold py-1 px-2">ลำดับ</TableHead>
                <TableHead className="text-[11px] font-bold py-1 px-2 border-l border-slate-200/80">หมวดหมู่โครงสร้างข้อมูลระบบการเงิน</TableHead>
                <TableHead className="w-40 text-right text-[11px] font-bold py-1 px-2 border-l border-slate-200/80">จำนวนรายการ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={3} className="h-36 text-center text-xs text-slate-400">
                    <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-rose-500" />
                    กำลังตรวจสอบจำนวนข้อมูลโครงสร้างและสูตร...
                  </TableCell>
                </TableRow>
              ) : summary.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={3} className="h-36 text-center text-xs text-slate-400">
                    ไม่พบข้อมูลโครงสร้างในระบบ
                  </TableCell>
                </TableRow>
              ) : (
                summary.map((item, idx) => (
                  <TableRow
                    key={item.key || idx}
                    className="h-7 border-b border-slate-100 dark:border-slate-800 text-xs divide-x divide-slate-100 hover:bg-slate-50/70"
                  >
                    <TableCell className="text-center font-mono text-slate-500 py-1 px-2">{idx + 1}</TableCell>
                    <TableCell className="py-1 px-2.5 font-medium text-slate-800 dark:text-slate-200">
                      {getCleanLabel(item.key, item.label)}
                    </TableCell>
                    <TableCell className="text-right font-mono font-semibold text-slate-900 dark:text-slate-100 py-1 px-2.5">
                      {Number(item.row_count || 0).toLocaleString()} รายการ
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* Single-Row Sticky Footer */}
      <div className="bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 px-3 py-1.5 flex items-center justify-between gap-2 overflow-x-auto whitespace-nowrap shrink-0 text-xs">
        <div className="flex items-center gap-1.5 shrink-0">
          <Button type="button" variant="outline" size="sm" onClick={fetchPreview} disabled={loading} className="h-7 px-2.5 text-xs">
            <RefreshCw className={cn("h-3.5 w-3.5 mr-1", loading && "animate-spin")} />
            รีเฟรชข้อมูล
          </Button>
          <span className="text-slate-600 dark:text-slate-400 px-2 font-medium">
            รวมทั้งหมด <span className="font-mono font-bold text-slate-900 dark:text-slate-100">{totalRows.toLocaleString()}</span> รายการ
          </span>
        </div>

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

      {/* In-Page Confirm Modal */}
      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent showClose={false} className="max-w-md p-0 overflow-hidden gap-0">
          <DialogHeader className="px-4 py-3 border-b bg-slate-50 shrink-0">
            <DialogTitle className="text-sm font-bold text-slate-900">
              ยืนยันการสำรองข้อมูลโครงสร้างและสูตรระบบการเงิน
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-600">
              ระบบจะรวบรวมข้อมูลโครงสร้างรายงาน บรรทัดข้อความ สูตรคำนวณ และตารางปันส่วนทั้งหมด ({totalRows.toLocaleString()} รายการ) เพื่อจัดเก็บเป็นชุดข้อมูลสำรอง
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="px-4 py-2.5 border-t bg-slate-50 flex justify-end gap-2 shrink-0">
            <Button type="button" variant="outline" size="sm" onClick={() => setConfirmOpen(false)} className="h-7 px-3 text-xs">
              ยกเลิก
            </Button>
            <Button type="button" size="sm" onClick={handleConfirmBackup} className="h-7 px-3 text-xs bg-rose-600 hover:bg-rose-700 text-white">
              ยืนยันสำรองข้อมูล
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
