"use client"

import { useState, useEffect, useCallback } from "react"
import { useRouter } from "next/navigation"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  ArrowLeft,
  ArrowRightLeft,
  CheckCircle2,
  RefreshCw,
  Building2,
  Calendar,
} from "lucide-react"
import { formatCurrency, cn } from "@/lib/utils"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { AssetCardModal } from "../components/AssetCardModal"

const COMMON_REMARKS = [
  "โอนย้ายเพื่อใช้งานประจำสาขา",
  "ปรับโครงสร้างแผนกงานใหม่",
  "ยืมใช้งานชั่วคราวระหว่างสาขา",
  "ส่งมอบเครื่องมือทดแทน",
]

export default function GLM310CPage() {
  const router = useRouter()
  const [companyCode, setCompanyCode] = useState("99")
  const [docDate, setDocDate] = useState("26/09/26")
  const [fromBranch, setFromBranch] = useState("00")
  const [fromDept, setFromDept] = useState("03")
  const [toBranch, setToBranch] = useState("01")
  const [toDept, setToDept] = useState("01")
  const [remark, setRemark] = useState("")

  const [assetList, setAssetList] = useState<any[]>([])
  const [selectedAssetCode, setSelectedAssetCode] = useState("")
  const [loading, setLoading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [toastMsg, setToastMsg] = useState<string | null>(null)

  // Recent transfers history (live from BIKAS2)
  const [recentTransfers, setRecentTransfers] = useState<any[]>([])
  const [loadingTransfers, setLoadingTransfers] = useState(false)

  // Asset Card Preview Modal
  const [isPreviewOpen, setIsPreviewOpen] = useState(false)
  const [previewItem, setPreviewItem] = useState<any | null>(null)

  const loadAssets = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(`/api/v1/assets/items?company_code=${companyCode}&limit=1000`)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const json = await res.json()
      const items = json.items || []
      setAssetList(items)
      if (items.length > 0 && !selectedAssetCode) {
        setSelectedAssetCode(items[0].asset_code)
      }
    } catch (err) {
      console.error("Error loading assets:", err)
    } finally {
      setLoading(false)
    }
  }, [companyCode, selectedAssetCode])

  const loadRecentTransfers = useCallback(async () => {
    setLoadingTransfers(true)
    try {
      const res = await fetch(`/api/v1/assets/transactions?company_code=${companyCode}&rcd_type=605&limit=20`)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const json = await res.json()
      setRecentTransfers(json.items || [])
    } catch (err) {
      console.error("Error loading recent transfers:", err)
      setRecentTransfers([])
    } finally {
      setLoadingTransfers(false)
    }
  }, [companyCode])

  useEffect(() => {
    loadAssets()
    loadRecentTransfers()
  }, [loadAssets, loadRecentTransfers])

  // Keyboard shortcut listener for F3
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        router.push("/assets")
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [router])

  const selectedAsset = assetList.find((a) => a.asset_code === selectedAssetCode)

  const handleSubmit = async () => {
    if (!selectedAsset) return
    setSubmitting(true)
    try {
      const payload = {
        company_code: companyCode,
        asset_code: selectedAsset.asset_code,
        from_branch: fromBranch,
        to_branch: toBranch,
        from_dept: fromDept,
        to_dept: toDept,
        transfer_date: docDate,
        remark: remark,
      }

      const res = await fetch("/api/v1/assets/transfer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const json = await res.json()

      setToastMsg(json.message || "บันทึกการโอนย้ายทรัพย์สินเรียบร้อยแล้ว")
      setRemark("")
      loadRecentTransfers()
      loadAssets()
      setTimeout(() => setToastMsg(null), 4000)
    } catch (err) {
      console.error("Transfer error:", err)
      alert("เกิดข้อผิดพลาดในการบันทึกการโอนย้าย")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex flex-col min-h-[calc(100vh-3.5rem)] bg-slate-50 dark:bg-slate-950 font-sans">
      {/* ── Screen Header ── */}
      <header className="bg-slate-900 text-white px-4 py-2 flex items-center justify-between border-b border-slate-800 shrink-0">
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.push("/assets")}
            className="h-7 px-2 text-slate-300 hover:text-white hover:bg-slate-800 text-xs"
          >
            <ArrowLeft className="h-3.5 w-3.5 mr-1" />
            กลับ
          </Button>
          <div className="h-4 w-px bg-slate-700" />
          <div className="flex items-center gap-2">
            <span className="font-mono font-bold text-rose-400 bg-rose-950/60 border border-rose-800/80 px-2 py-0.5 rounded text-xs">
              GLM310C
            </span>
            <h1 className="text-sm font-semibold tracking-wide text-slate-100">
              บันทึก/แก้ไข การโอน ทรัพย์สินระหว่างสาขา (Fixed Asset Transfer Between Branches)
            </h1>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <Badge
            variant="outline"
            className="border-slate-700 text-slate-300 font-mono text-[11px] bg-slate-800/50"
          >
            ISZLIB/GLSRC (GLM310)
          </Badge>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.push("/assets")}
            className="h-7 px-2 text-rose-400 hover:text-rose-300 hover:bg-rose-950/30 text-xs font-mono"
          >
            ออก (F3)
          </Button>
        </div>
      </header>

      {/* ── Success Toast ── */}
      {toastMsg && (
        <div className="bg-emerald-600 text-white px-4 py-1.5 text-xs flex items-center justify-between transition-all shrink-0">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4" />
            <span>{toastMsg}</span>
          </div>
          <button onClick={() => setToastMsg(null)} className="text-white hover:underline text-xs">
            ปิด
          </button>
        </div>
      )}

      {/* ── Main Content Grid ── */}
      <div className="flex-1 overflow-auto p-4 max-w-6xl mx-auto w-full space-y-4">
        {/* Form Card */}
        <Card className="border-slate-200 dark:border-slate-800 shadow-xs">
          <CardHeader className="bg-slate-100/60 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 py-2.5 px-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ArrowRightLeft className="h-4 w-4 text-rose-500" />
                <CardTitle className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  แบบฟอร์มบันทึกการโอนย้ายทรัพย์สิน (SCRN01 / SCRN02)
                </CardTitle>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-500">บริษัท:</span>
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  99 — บ.ระยองอีซูซุเซลส์ จก.
                </span>
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-4 space-y-4">
            {/* Header Level Parameters */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  วันที่โอนย้าย (Transfer Date)
                </label>
                <AS400DatePicker value={docDate} onChange={setDocDate} />
              </div>

              <div>
                <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  สาขาต้นทาง (From Branch)
                </label>
                <select
                  value={fromBranch}
                  onChange={(e) => setFromBranch(e.target.value)}
                  className="w-full h-8 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 font-mono font-medium"
                >
                  <option value="00">00 — สำนักงานใหญ่</option>
                  <option value="01">01 — สาขาปลวกแดง</option>
                  <option value="02">02 — ศูนย์บริการซ่อมสี</option>
                </select>
              </div>

              <div>
                <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  สาขาปลายทาง (To Branch)
                </label>
                <select
                  value={toBranch}
                  onChange={(e) => setToBranch(e.target.value)}
                  className="w-full h-8 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 font-mono font-medium text-rose-600 dark:text-rose-400"
                >
                  <option value="01">01 — สาขาปลวกแดง</option>
                  <option value="02">02 — ศูนย์บริการซ่อมสี</option>
                  <option value="00">00 — สำนักงานใหญ่</option>
                </select>
              </div>
            </div>

            {/* Asset Driver Key Auto-lookup */}
            <div className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-3">
              <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block">
                เลือกรหัสทรัพย์สินที่ต้องการโอน (Driver Key Asset Lookup)
              </label>
              <select
                value={selectedAssetCode}
                onChange={(e) => {
                  setSelectedAssetCode(e.target.value)
                  const item = assetList.find((a) => a.asset_code === e.target.value)
                  if (item) {
                    setFromBranch(item.branch_code || "00")
                    setFromDept(item.dept_code || "00")
                  }
                }}
                className="w-full h-8 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 font-mono"
              >
                {assetList.map((a) => (
                  <option key={a.asset_code} value={a.asset_code}>
                    {a.asset_code} — {a.asset_name} (สาขา {a.branch_code} / แผนก {a.dept_code})
                  </option>
                ))}
              </select>

              {/* Locked Asset Attributes (Red Read-only) */}
              {selectedAsset && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 bg-slate-50 dark:bg-slate-800/60 p-3 rounded border border-slate-200 dark:border-slate-700 text-xs">
                  <div>
                    <span className="text-[10px] text-slate-500 block">รหัสทรัพย์สิน:</span>
                    <span className="font-mono font-bold text-red-700 dark:text-red-400">
                      {selectedAsset.asset_code}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 block">ชื่อทรัพย์สิน:</span>
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      {selectedAsset.asset_name}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 block">ราคาทุนตามบัญชี:</span>
                    <span className="font-mono font-bold text-red-700 dark:text-red-400">
                      ฿{formatCurrency(selectedAsset.cost)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 block">มูลค่าสุทธิ (NBV):</span>
                    <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                      ฿{formatCurrency(selectedAsset.net_book_value)}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Department Mapping */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 border-t border-slate-200 dark:border-slate-800 pt-3">
              <div>
                <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  แผนกต้นทาง (From Dept)
                </label>
                <Input
                  value={fromDept}
                  disabled
                  className="h-8 text-xs font-mono font-bold text-red-700 dark:text-red-400 bg-slate-50 border-slate-200 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                />
              </div>

              <div>
                <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  แผนกปลายทาง (To Dept)
                </label>
                <select
                  value={toDept}
                  onChange={(e) => setToDept(e.target.value)}
                  className="w-full h-8 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 font-mono font-medium"
                >
                  <option value="01">01 — แผนกรถยนต์</option>
                  <option value="02">02 — แผนกอะไหล่</option>
                  <option value="03">03 — บริการรถเล็ก</option>
                  <option value="05">05 — บริการรถใหญ่</option>
                  <option value="11">11 — ฝ่ายขาย</option>
                  <option value="00">00 — ส่วนกลาง</option>
                </select>
              </div>
            </div>

            {/* Remark with Quick Chips */}
            <div className="space-y-1.5 border-t border-slate-200 dark:border-slate-800 pt-3">
              <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block">
                หมายเหตุการโอนย้าย (Remark)
              </label>
              <Input
                value={remark}
                onChange={(e) => setRemark(e.target.value)}
                className="h-8 text-xs"
              />
              <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                <span className="text-[10px] text-slate-400">ข้อความด่วน:</span>
                {COMMON_REMARKS.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => setRemark(chip)}
                    className="text-[10px] bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 px-2 py-0.5 rounded transition-colors"
                  >
                    + {chip}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <Button
                onClick={handleSubmit}
                disabled={submitting || !selectedAsset}
                className="h-8 text-xs bg-rose-600 hover:bg-rose-700 text-white font-medium"
              >
                {submitting ? "กำลังบันทึก..." : "ยืนยันการโอนย้ายทรัพย์สิน (Enter)"}
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Recent Transfers Live Table */}
        <Card className="border-slate-200 dark:border-slate-800 shadow-xs">
          <CardHeader className="bg-slate-100/60 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 py-2.5 px-4 flex flex-row items-center justify-between">
            <CardTitle className="text-xs font-bold text-slate-800 dark:text-slate-200">
              ประวัติการโอนย้ายทรัพย์สินล่าสุด (Live BIKAS2 Movement)
            </CardTitle>
            <span className="text-[11px] text-slate-400">
              * ดับเบิลคลิกเพื่อดูตัวอย่างใบโอนทรัพย์สิน
            </span>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader className="bg-slate-50 dark:bg-slate-800/80">
                <TableRow className="h-7 text-[11px]">
                  <TableHead className="w-10 text-center">#</TableHead>
                  <TableHead className="w-28">เลขที่เอกสาร</TableHead>
                  <TableHead className="w-20 text-center">วันที่</TableHead>
                  <TableHead className="w-28">รหัสทรัพย์สิน</TableHead>
                  <TableHead>ชื่อทรัพย์สิน</TableHead>
                  <TableHead className="w-24 text-center">ต้นทาง</TableHead>
                  <TableHead className="w-32">ปลายทาง/หมายเหตุ</TableHead>
                  <TableHead className="w-24 text-right">ราคาทุน</TableHead>
                  <TableHead className="w-16 text-center">สถานะ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loadingTransfers ? (
                  <TableRow>
                    <TableCell colSpan={9} className="h-20 text-center text-xs text-slate-500">
                      กำลังโหลดประวัติ...
                    </TableCell>
                  </TableRow>
                ) : recentTransfers.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={9} className="h-20 text-center text-xs text-slate-400">
                      ยังไม่มีรายการโอนย้ายในระบบสำหรับบริษัท 99
                    </TableCell>
                  </TableRow>
                ) : (
                  recentTransfers.map((r, idx) => (
                    <TableRow
                      key={r.doc_no || idx}
                      onDoubleClick={() => {
                        setPreviewItem({
                          asset_code: r.asset_code,
                          asset_name: r.asset_name,
                          cost: r.cost,
                          accumulated_depreciation: r.acc_dep,
                          net_book_value: r.book_value,
                          branch_code: r.from_branch,
                          status: r.status,
                          start_date: r.date,
                        })
                        setIsPreviewOpen(true)
                      }}
                      title="ดับเบิลคลิกเพื่อดูตัวอย่างใบโอนทรัพย์สิน"
                      className="h-8 text-xs cursor-pointer hover:bg-rose-50/40 dark:hover:bg-rose-950/20"
                    >
                      <TableCell className="text-center font-mono text-[10px] text-slate-400">
                        {idx + 1}
                      </TableCell>
                      <TableCell className="font-mono font-bold text-slate-800 dark:text-slate-200">
                        {r.doc_no}
                      </TableCell>
                      <TableCell className="text-center font-mono">{r.date}</TableCell>
                      <TableCell className="font-mono font-bold text-red-700 dark:text-red-400">
                        {r.asset_code}
                      </TableCell>
                      <TableCell className="font-medium">{r.asset_name}</TableCell>
                      <TableCell className="text-center font-mono">{r.from_branch}</TableCell>
                      <TableCell className="text-slate-600 dark:text-slate-400 truncate max-w-[150px]">
                        {r.remark || "-"}
                      </TableCell>
                      <TableCell className="text-right font-mono font-bold">
                        {formatCurrency(r.cost)}
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge variant="outline" className="text-[10px] px-1.5 py-0 bg-emerald-50 text-emerald-700 border-emerald-300">
                          {r.status || "โอนแล้ว"}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      {/* ── Single-line Sticky Footer ── */}
      <footer className="sticky bottom-0 z-20 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 px-4 py-2 flex items-center justify-between text-xs shrink-0 shadow-lg">
        <div className="flex items-center gap-3 text-slate-600 dark:text-slate-400">
          <span>บริษัท: <strong className="text-slate-900 dark:text-white">99 — บ.ระยองอีซูซุเซลส์ จก.</strong></span>
          <span>รายการทรัพย์สินทั้งหมด: <strong className="font-mono text-slate-900 dark:text-white">{assetList.length}</strong> รายการ</span>
        </div>
        <Button
          variant="default"
          size="sm"
          onClick={() => router.push("/assets")}
          className="h-7 px-3 bg-slate-900 hover:bg-slate-800 text-white dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white text-xs font-mono font-medium"
        >
          ออก (F3)
        </Button>
      </footer>

      {/* ── Asset Card Modal ── */}
      <AssetCardModal
        open={isPreviewOpen}
        onOpenChange={setIsPreviewOpen}
        asset={previewItem}
      />
    </div>
  )
}
