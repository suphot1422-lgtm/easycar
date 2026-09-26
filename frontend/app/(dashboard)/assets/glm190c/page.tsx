"use client"

import { useState, useEffect, useMemo, useCallback } from "react"
import { useRouter } from "next/navigation"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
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
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import {
  Search,
  RefreshCw,
  ArrowLeft,
  Edit,
  Save,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Database,
  Calculator,
} from "lucide-react"
import { formatCurrency, cn, as400SortCompare } from "@/lib/utils"

const PAGE_SIZE = 15

export default function GLM190CPage() {
  const router = useRouter()
  const [data, setData] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [companyCode, setCompanyCode] = useState("77")
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)
  const [selectedRow, setSelectedRow] = useState<number | null>(null)

  // Edit Modal State
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<any | null>(null)
  const [accDepInput, setAccDepInput] = useState<string>("")
  const [memoInput, setMemoInput] = useState<string>("")
  const [statusInput, setStatusInput] = useState<string>("A")
  const [saving, setSaving] = useState(false)
  const [toastMsg, setToastMsg] = useState<string | null>(null)

  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(`/api/v1/assets/items?company_code=${companyCode}&limit=500`)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const json = await res.json()
      setData(json.items || [])
      if (json.items?.length > 0 && selectedRow === null) {
        setSelectedRow(0)
      }
    } catch (err) {
      console.error("Error fetching GLM190 assets:", err)
      setData([])
    } finally {
      setLoading(false)
    }
  }, [companyCode, selectedRow])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  const filteredData = useMemo(() => {
    let result = [...data]
    if (search.trim()) {
      const q = search.trim().toLowerCase()
      result = result.filter((row) =>
        Object.values(row).some((val) =>
          String(val || "").toLowerCase().includes(q)
        )
      )
    }
    result.sort((a, b) => as400SortCompare(a.asset_code, b.asset_code))
    return result
  }, [data, search])

  const totalPages = Math.max(1, Math.ceil(filteredData.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const pagedData = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE
    return filteredData.slice(start, start + PAGE_SIZE)
  }, [filteredData, currentPage])

  const handleOpenEdit = (item: any) => {
    setEditingItem(item)
    setAccDepInput(item.accumulated_depreciation.toString())
    setMemoInput("")
    setStatusInput(item.status || "A")
    setIsModalOpen(true)
  }

  const handleSave = async () => {
    if (!editingItem) return
    setSaving(true)
    try {
      const payload = {
        company_code: editingItem.company_code,
        branch_code: editingItem.branch_code,
        dept_code: editingItem.dept_code,
        group_code: editingItem.group_code,
        type_code: editingItem.type_code,
        serial_no: editingItem.serial_no,
        accumulated_depreciation: parseFloat(accDepInput) || 0,
        memo: memoInput,
      }

      const res = await fetch("/api/v1/assets/depreciation-entry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const resJson = await res.json()

      // Update local state without losing position
      setData((prev) =>
        prev.map((it) =>
          it.asset_code === editingItem.asset_code
            ? {
                ...it,
                accumulated_depreciation: parseFloat(accDepInput) || 0,
                net_book_value: it.cost - (parseFloat(accDepInput) || 0),
                status: statusInput,
              }
            : it
        )
      )

      setIsModalOpen(false)
      setToastMsg(resJson.message || "บันทึกยอดค่าเสื่อมสะสมเรียบร้อยแล้ว")
      setTimeout(() => setToastMsg(null), 4000)
    } catch (err) {
      console.error("Save error:", err)
      alert("เกิดข้อผิดพลาดในการบันทึกข้อมูล")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex flex-col h-[calc(100vh-3.5rem)] bg-slate-50 dark:bg-slate-950 font-sans">
      {/* ── Header Bar ── */}
      <header className="bg-slate-900 text-white px-4 py-2 flex items-center justify-between border-b border-slate-800 shrink-0">
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.push("/assets")}
            className="h-7 px-2 text-slate-300 hover:text-white hover:bg-slate-800 text-xs"
          >
            <ArrowLeft className="h-3.5 w-3.5 mr-1" />
            กลับไปหน้าหลัก
          </Button>
          <div className="h-4 w-px bg-slate-700" />
          <div className="flex items-center gap-2">
            <span className="font-mono font-bold text-rose-400 bg-rose-950/60 border border-rose-800/80 px-2 py-0.5 rounded text-xs">
              GLM190C
            </span>
            <h1 className="text-sm font-semibold tracking-wide text-slate-100">
              บันทึก ยอดค่าเสื่อมสะสมคงค้างของระบบทรัพย์สิน (Maintain Balance Forward in Fixed-Asset Master)
            </h1>
          </div>
        </div>
        <Badge
          variant="outline"
          className="border-slate-700 text-slate-300 font-mono text-[11px] bg-slate-800/50"
        >
          ISZLIB/GLSRC (GLM190)
        </Badge>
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

      {/* ── Action Toolbar ── */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2 shrink-0 flex flex-wrap items-center justify-between gap-2 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400">
            <span className="font-medium">บริษัท:</span>
            <select
              value={companyCode}
              onChange={(e) => {
                setCompanyCode(e.target.value)
                setPage(1)
              }}
              className="h-7 px-2 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-medium text-slate-800 dark:text-slate-200"
            >
              <option value="77">77 - บริษัท สยามนิสสันเซลส์ จำกัด</option>
              <option value="99">99 - บจก. พรีเมียร์มอเตอร์ส</option>
            </select>
          </div>

          <div className="relative w-72">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
              placeholder="ค้นหารหัสทรัพย์สิน, ชื่อทรัพย์สิน, บาร์โค้ด..."
              className="h-7 pl-8 pr-3 text-xs bg-slate-50 dark:bg-slate-800 border-slate-300 dark:border-slate-700 focus-visible:ring-rose-500"
            />
          </div>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={fetchData}
          disabled={loading}
          className="h-7 px-2.5 text-xs border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <RefreshCw className={cn("h-3.5 w-3.5 mr-1 text-slate-600", loading && "animate-spin")} />
          รีเฟรช
        </Button>
      </div>

      {/* ── Table List ── */}
      <div className="flex-1 overflow-auto bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
        <Table>
          <TableHeader className="bg-slate-100/90 dark:bg-slate-800/90 sticky top-0 z-10 shadow-xs backdrop-blur-xs">
            <TableRow className="border-b border-slate-200 dark:border-slate-700 h-8">
              <TableHead className="w-10 text-center text-[11px] font-bold text-slate-700 dark:text-slate-300 py-1 px-2">
                #
              </TableHead>
              <TableHead className="w-32 text-[11px] font-bold text-slate-700 dark:text-slate-300 py-1 px-2.5">
                รหัสทรัพย์สิน
              </TableHead>
              <TableHead className="text-[11px] font-bold text-slate-700 dark:text-slate-300 py-1 px-2.5">
                ชื่อทรัพย์สิน / รายการ
              </TableHead>
              <TableHead className="w-36 text-[11px] font-bold text-slate-700 dark:text-slate-300 py-1 px-2.5">
                หมวดทรัพย์สิน
              </TableHead>
              <TableHead className="w-16 text-center text-[11px] font-bold text-slate-700 dark:text-slate-300 py-1 px-2">
                สาขา
              </TableHead>
              <TableHead className="w-16 text-center text-[11px] font-bold text-slate-700 dark:text-slate-300 py-1 px-2">
                แผนก
              </TableHead>
              <TableHead className="w-28 text-right text-[11px] font-bold text-slate-700 dark:text-slate-300 py-1 px-2.5">
                ราคาทุน (Baht)
              </TableHead>
              <TableHead className="w-28 text-right text-[11px] font-bold text-slate-700 dark:text-slate-300 py-1 px-2.5">
                ค่าเสื่อมสะสม
              </TableHead>
              <TableHead className="w-28 text-right text-[11px] font-bold text-slate-700 dark:text-slate-300 py-1 px-2.5">
                มูลค่าคงเหลือ (NBV)
              </TableHead>
              <TableHead className="w-20 text-center text-[11px] font-bold text-slate-700 dark:text-slate-300 py-1 px-2">
                สถานะ
              </TableHead>
              <TableHead className="w-20 text-center text-[11px] font-bold text-slate-700 dark:text-slate-300 py-1 px-2">
                จัดการ
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={11} className="h-48 text-center text-xs text-slate-500">
                  <div className="flex flex-col items-center justify-center gap-2">
                    <RefreshCw className="h-5 w-5 animate-spin text-rose-500" />
                    <span>กำลังโหลดรายการทรัพย์สินจาก BIKAS1...</span>
                  </div>
                </TableCell>
              </TableRow>
            ) : pagedData.length === 0 ? (
              <TableRow>
                <TableCell colSpan={11} className="h-48 text-center text-xs text-slate-500">
                  ไม่พบรายการทรัพย์สิน
                </TableCell>
              </TableRow>
            ) : (
              pagedData.map((row, idx) => {
                const rowIndex = (currentPage - 1) * PAGE_SIZE + idx
                const isSelected = selectedRow === rowIndex
                return (
                  <TableRow
                    key={row.asset_code}
                    onClick={() => setSelectedRow(rowIndex)}
                    className={cn(
                      "h-8 border-b border-slate-100 dark:border-slate-800/80 cursor-pointer transition-colors text-xs hover:bg-rose-50/40 dark:hover:bg-rose-950/20",
                      isSelected && "bg-rose-50/80 dark:bg-rose-950/40 font-medium"
                    )}
                  >
                    <TableCell className="text-center font-mono text-[10px] text-slate-400 py-1 px-2">
                      {rowIndex + 1}
                    </TableCell>
                    <TableCell className="py-1 px-2.5 font-mono font-bold text-red-700 dark:text-red-400">
                      {row.asset_code}
                    </TableCell>
                    <TableCell className="py-1 px-2.5 truncate max-w-[200px]">
                      {row.asset_name}
                    </TableCell>
                    <TableCell className="py-1 px-2.5 text-slate-600 dark:text-slate-400">
                      {row.group_name}
                    </TableCell>
                    <TableCell className="py-1 px-2 text-center font-mono">
                      {row.branch_code}
                    </TableCell>
                    <TableCell className="py-1 px-2 text-center font-mono">
                      {row.dept_code}
                    </TableCell>
                    <TableCell className="py-1 px-2.5 text-right font-mono">
                      {formatCurrency(row.cost)}
                    </TableCell>
                    <TableCell className="py-1 px-2.5 text-right font-mono font-semibold text-rose-700 dark:text-rose-400">
                      {formatCurrency(row.accumulated_depreciation)}
                    </TableCell>
                    <TableCell className="py-1 px-2.5 text-right font-mono font-bold text-slate-900 dark:text-white">
                      {formatCurrency(row.net_book_value)}
                    </TableCell>
                    <TableCell className="py-1 px-2 text-center">
                      <Badge
                        variant="outline"
                        className={cn(
                          "text-[10px] px-1.5 py-0 font-mono",
                          row.status === "A" && "bg-emerald-50 text-emerald-700 border-emerald-300",
                          row.status !== "A" && "bg-slate-100 text-slate-600 border-slate-300"
                        )}
                      >
                        {row.status === "A" ? "ใช้งานปกติ" : row.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="py-1 px-2 text-center">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation()
                          handleOpenEdit(row)
                        }}
                        className="h-6 w-6 p-0 hover:bg-rose-100 hover:text-rose-700 dark:hover:bg-rose-950"
                      >
                        <Edit className="h-3.5 w-3.5 text-slate-500" />
                      </Button>
                    </TableCell>
                  </TableRow>
                )
              })
            )}
          </TableBody>
        </Table>
      </div>

      {/* ── Footer ── */}
      <footer className="bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 px-4 py-2 shrink-0 flex items-center justify-between text-xs">
        <span className="text-slate-600 dark:text-slate-400">
          แสดง {filteredData.length > 0 ? (currentPage - 1) * PAGE_SIZE + 1 : 0} -{" "}
          {Math.min(currentPage * PAGE_SIZE, filteredData.length)} จากทั้งหมด{" "}
          <span className="font-semibold text-rose-600 dark:text-rose-400 font-mono">
            {filteredData.length.toLocaleString()}
          </span>{" "}
          รายการ
        </span>

        <div className="flex items-center gap-1.5">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={currentPage <= 1 || loading}
            className="h-7 w-7 p-0"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="px-2 text-xs font-mono font-medium">
            หน้า {currentPage} / {totalPages}
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={currentPage >= totalPages || loading}
            className="h-7 w-7 p-0"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </footer>

      {/* ── Edit Modal ── */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="max-w-md bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-800">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Calculator className="h-4 w-4 text-rose-500" />
              บันทึก/ปรับปรุงยอดค่าเสื่อมสะสมคงค้าง (GLM190)
            </DialogTitle>
          </DialogHeader>

          {editingItem && (
            <div className="space-y-3.5 text-xs">
              <div className="bg-slate-50 dark:bg-slate-800/60 p-3 rounded border border-slate-200 dark:border-slate-700 space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-500">รหัสทรัพย์สิน:</span>
                  <span className="font-mono font-bold text-red-700 dark:text-red-400">
                    {editingItem.asset_code}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">ชื่อทรัพย์สิน:</span>
                  <span className="font-medium text-slate-800 dark:text-slate-200">
                    {editingItem.asset_name}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">ราคาทุน (Cost):</span>
                  <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                    ฿{formatCurrency(editingItem.cost)}
                  </span>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  ยอดค่าเสื่อมสะสมคงค้าง (Acc. Depreciation)
                </label>
                <Input
                  type="number"
                  step="0.01"
                  value={accDepInput}
                  onChange={(e) => setAccDepInput(e.target.value)}
                  onFocus={(e) => e.target.select()}
                  className="h-8 text-xs font-mono font-bold text-slate-900 dark:text-white"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  สถานะบันทึก (Record Active: A/I)
                </label>
                <div className="flex items-center gap-4">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="status"
                      value="A"
                      checked={statusInput === "A"}
                      onChange={() => setStatusInput("A")}
                      className="text-rose-600 focus:ring-rose-500"
                    />
                    <span>A - ใช้งานปกติ (Active)</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="status"
                      value="I"
                      checked={statusInput === "I"}
                      onChange={() => setStatusInput("I")}
                      className="text-rose-600 focus:ring-rose-500"
                    />
                    <span>I - ยกเลิก/ไม่ใช้งาน (Inactive)</span>
                  </label>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  หมายเหตุ / เหตุผลการปรับปรุง
                </label>
                <Input
                  value={memoInput}
                  onChange={(e) => setMemoInput(e.target.value)}
                  placeholder="บันทึกหมายเหตุ..."
                  className="h-8 text-xs"
                />
              </div>
            </div>
          )}

          <DialogFooter className="pt-2 border-t border-slate-100 dark:border-slate-800">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsModalOpen(false)}
              className="h-8 text-xs"
            >
              ยกเลิก
            </Button>
            <Button
              size="sm"
              onClick={handleSave}
              disabled={saving}
              className="h-8 text-xs bg-rose-600 hover:bg-rose-700 text-white"
            >
              <Save className="h-3.5 w-3.5 mr-1" />
              {saving ? "กำลังบันทึก..." : "บันทึก (Enter)"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
