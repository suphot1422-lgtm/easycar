"use client"

import { useState, useEffect, useCallback, useMemo } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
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
  Plus,
  Edit2,
  Trash2,
  RefreshCw,
  LogOut,
  ChevronLeft,
  ChevronRight,
  Search,
  CheckCircle2,
  ExternalLink,
} from "lucide-react"
import { AccountLookupModal, AccountLookupItem } from "../components/AccountLookupModal"

interface AccountMappingItem {
  line_no: number
  start_acc: string
  end_acc: string
  desc: string
}

const PAGE_SIZE = 10

export default function FNM120CPage() {
  const router = useRouter()
  const [companyCode, setCompanyCode] = useState("99")
  const [reportCode, setReportCode] = useState("01")
  const [items, setItems] = useState<AccountMappingItem[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null)

  // Dialog State
  const [dialogOpen, setDialogOpen] = useState(false)
  const [dialogMode, setDialogMode] = useState<"ADD" | "EDIT">("ADD")
  const [lineNo, setLineNo] = useState<number>(20)
  const [startAcc, setStartAcc] = useState("")
  const [endAcc, setEndAcc] = useState("")
  const [desc, setDesc] = useState("")
  const [saving, setSaving] = useState(false)
  const [actionMsg, setActionMsg] = useState<string | null>(null)

  // Lookup Modal State
  const [lookupOpen, setLookupOpen] = useState(false)
  const [lookupTarget, setLookupTarget] = useState<"START" | "END">("START")

  const fetchMappings = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(`/api/v1/finance/setup/accounts?report_code=${reportCode}`)
      if (res.ok) {
        const json = await res.json()
        setItems(json.items || [])
      } else {
        setItems([])
      }
    } catch {
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [reportCode])

  useEffect(() => {
    fetchMappings()
  }, [fetchMappings])

  // Global F1, F3, F5 Keydown Handler per AGENTS.md Rule 10
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        router.push("/finance")
      } else if (e.key === "F5") {
        e.preventDefault()
        fetchMappings()
      } else if (e.key === "F1") {
        e.preventDefault()
        handleOpenAdd()
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [router, fetchMappings, items])

  const filteredItems = useMemo(() => {
    let result = [...items]
    if (search.trim()) {
      const q = search.toLowerCase().trim()
      result = result.filter(
        (it) =>
          String(it.line_no).includes(q) ||
          it.start_acc.toLowerCase().includes(q) ||
          it.end_acc.toLowerCase().includes(q) ||
          it.desc.toLowerCase().includes(q)
      )
    }
    result.sort((a, b) => a.line_no - b.line_no)
    return result
  }, [items, search])

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / PAGE_SIZE))
  const paginatedItems = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredItems.slice(start, start + PAGE_SIZE)
  }, [filteredItems, page])

  const handleOpenAdd = () => {
    const maxLine = items.length > 0 ? Math.max(...items.map((it) => it.line_no)) : 10
    setLineNo(maxLine + 10)
    setStartAcc("")
    setEndAcc("")
    setDesc("")
    setDialogMode("ADD")
    setDialogOpen(true)
  }

  const handleOpenEdit = (item: AccountMappingItem) => {
    setLineNo(item.line_no)
    setStartAcc(item.start_acc)
    setEndAcc(item.end_acc)
    setDesc(item.desc)
    setDialogMode("EDIT")
    setDialogOpen(true)
  }

  const handleOpenLookup = (target: "START" | "END") => {
    setLookupTarget(target)
    setLookupOpen(true)
  }

  const handleSelectAccount = (acc: AccountLookupItem) => {
    if (lookupTarget === "START") {
      setStartAcc(acc.account_code)
      if (!desc.trim()) setDesc(acc.account_name)
    } else {
      setEndAcc(acc.account_code)
    }
  }

  const handleSave = async () => {
    if (!startAcc.trim() || !endAcc.trim()) {
      alert("กรุณาระบุรหัสบัญชีเริ่มต้นและสิ้นสุด")
      return
    }
    setSaving(true)
    try {
      const payload = {
        line_no: lineNo,
        start_acc: startAcc.trim(),
        end_acc: endAcc.trim(),
        desc: desc.trim(),
        report_code: reportCode,
      }
      const res = await fetch("/api/v1/finance/setup/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      if (res.ok) {
        setActionMsg(dialogMode === "ADD" ? `บันทึกการผูกบัญชีบรรทัด ${lineNo} เรียบร้อยแล้ว` : `แก้ไขการผูกบัญชีบรรทัด ${lineNo} เรียบร้อยแล้ว`)
        setDialogOpen(false)
        fetchMappings()
        setTimeout(() => setActionMsg(null), 3000)
      } else {
        alert("เกิดข้อผิดพลาดในการบันทึกข้อมูล")
      }
    } catch {
      alert("เกิดข้อผิดพลาดในการบันทึกข้อมูล")
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (targetLineNo: number) => {
    if (!confirm(`คุณต้องการลบการผูกรหัสบัญชีบรรทัดที่ ${targetLineNo} หรือไม่?`)) return
    try {
      const res = await fetch(`/api/v1/finance/setup/accounts/${targetLineNo}?report_code=${reportCode}`, {
        method: "DELETE",
      })
      if (res.ok) {
        setActionMsg(`ลบการผูกรหัสบัญชีบรรทัดที่ ${targetLineNo} เรียบร้อยแล้ว`)
        fetchMappings()
        setTimeout(() => setActionMsg(null), 3000)
      } else {
        alert("เกิดข้อผิดพลาดในการลบรายการ")
      }
    } catch {
      alert("เกิดข้อผิดพลาดในการลบรายการ")
    }
  }

  return (
    <div className="flex flex-col h-[calc(100vh-4rem)] bg-slate-50/50">
      {/* Top Header Bar per AGENTS.md Rule 10 */}
      <div className="bg-white border-b border-slate-200 px-4 py-2.5 flex items-center justify-between shrink-0 shadow-sm">
        <div className="flex items-center gap-2.5">
          <span className="font-mono text-xs font-bold px-2.5 py-1 rounded bg-slate-900 text-rose-400 shadow-sm">
            FNM120C
          </span>
          <h1 className="text-sm font-bold text-slate-900 leading-none">
            บันทึกรหัสบัญชีภายใต้บรรทัดรูปแบบรายงาน (Maintain Account Ranges Under Report Lines)
          </h1>
          <Badge variant="outline" className="text-[10px] font-mono text-slate-500 border-slate-300 hidden sm:inline-flex bg-slate-50">
            ISZLIB/GLSRC (FNM120 / GSKRM2)
          </Badge>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-slate-500 font-medium">บริษัท:</span>
            <select
              value={companyCode}
              onChange={(e) => setCompanyCode(e.target.value)}
              className="h-8 text-xs border border-slate-300 rounded px-2 bg-white font-medium shadow-sm"
            >
              <option value="99">99 — บ.ระยองอีซูซุเซลส์ จก. (00 — สำนักงานใหญ่)</option>
              <option value="77">77 — บ.ระยองอีซูซุ บอดี้แอนด์เพ้นท์ จก.</option>
              <option value="88">88 — บัญชีผู้บริหาร</option>
              <option value="11">11 — บริษัท เอ.ที.พร็อพเพอตี้ แลนด์ จำกัด</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-xs text-slate-500 font-medium">รูปแบบงบ:</span>
            <select
              value={reportCode}
              onChange={(e) => setReportCode(e.target.value)}
              className="h-8 text-xs border border-slate-300 rounded px-2.5 bg-white font-medium shadow-sm"
            >
              <option value="01">01 — งบแสดงฐานะการเงิน (Balance Sheet)</option>
              <option value="02">02 — งบกำไรขาดทุน (Income Statement)</option>
              <option value="03">03 — งบต้นทุนการผลิตและขาย (COGS)</option>
              <option value="04">04 — งบกระแสเงินสด (Cash Flow)</option>
            </select>
          </div>

          <Button
            variant="default"
            size="sm"
            onClick={handleOpenAdd}
            className="h-8 px-3 text-xs bg-slate-900 hover:bg-slate-800 text-white shadow-sm font-semibold"
          >
            <Plus className="h-3.5 w-3.5 mr-1" />
            ผูกบัญชีใหม่ (F1)
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={fetchMappings}
            disabled={loading}
            className="h-8 px-2.5 text-xs text-slate-700 border-slate-300 shadow-sm"
          >
            <RefreshCw className={`h-3.5 w-3.5 mr-1 text-slate-600 ${loading ? "animate-spin" : ""}`} />
            รีเฟรช (F5)
          </Button>
        </div>
      </div>

      {/* Sub Header & Search */}
      <div className="bg-white border-b border-slate-200 px-4 py-2 flex items-center justify-between gap-2 shrink-0">
        <div className="text-xs text-slate-600 font-medium flex items-center gap-2">
          <span>กำหนดช่วงรหัสบัญชี (From - To) ภายใต้บรรทัดงบ {reportCode}</span>
          {actionMsg && (
            <Badge className="bg-emerald-50 text-emerald-700 border border-emerald-300 text-xs font-normal animate-in fade-in">
              <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
              {actionMsg}
            </Badge>
          )}
        </div>

        <div className="relative w-64 shrink-0">
          <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(1)
            }}
            placeholder="ค้นหาลำดับบรรทัด รหัสบัญชี หรือคำอธิบาย..."
            className="h-8 pl-8 pr-3 text-xs bg-slate-50/50 border-slate-300 focus:bg-white"
          />
        </div>
      </div>

      {/* Main Table */}
      <div className="flex-1 overflow-auto bg-white p-3">
        <div className="rounded border border-slate-200 overflow-hidden shadow-sm bg-white">
          <Table>
            <TableHeader className="bg-slate-100 sticky top-0 z-10 border-b border-slate-200">
              <TableRow className="h-8 border-b border-slate-200">
                <TableHead className="w-12 text-center text-[11px] font-bold text-slate-700 py-1 px-2">#</TableHead>
                <TableHead className="w-24 text-center text-[11px] font-bold text-slate-700 py-1 px-2">ลำดับบรรทัด</TableHead>
                <TableHead className="w-48 text-[11px] font-bold text-slate-700 py-1 px-2.5">รหัสบัญชีเริ่มต้น (From)</TableHead>
                <TableHead className="w-48 text-[11px] font-bold text-slate-700 py-1 px-2.5">รหัสบัญชีสิ้นสุด (To)</TableHead>
                <TableHead className="text-[11px] font-bold text-slate-700 py-1 px-2.5">คำอธิบายกลุ่มบัญชี</TableHead>
                <TableHead className="w-24 text-center text-[11px] font-bold text-slate-700 py-1 px-2">จัดการ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={6} className="h-44 text-center text-xs text-slate-400">
                    <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-rose-500" />
                    กำลังโหลดข้อมูลการผูกรหัสบัญชี...
                  </TableCell>
                </TableRow>
              ) : paginatedItems.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="h-32 text-center text-xs text-slate-400">
                    ไม่พบรายการผูกรหัสบัญชี
                  </TableCell>
                </TableRow>
              ) : (
                paginatedItems.map((item, idx) => {
                  const isSelected = selectedIdx === idx
                  return (
                    <TableRow
                      key={item.line_no}
                      onClick={() => setSelectedIdx(idx)}
                      onDoubleClick={() => handleOpenEdit(item)}
                      className={`h-8 cursor-pointer text-xs border-b border-slate-100 transition-colors ${
                        isSelected ? "bg-rose-50/70" : "hover:bg-slate-50/80"
                      }`}
                    >
                      <TableCell className="text-center font-mono text-[11px] text-slate-400">
                        {(page - 1) * PAGE_SIZE + idx + 1}
                      </TableCell>
                      <TableCell className="text-center font-mono font-bold text-red-700">
                        {item.line_no}
                      </TableCell>
                      <TableCell className="font-mono font-semibold text-slate-900">
                        {item.start_acc}
                      </TableCell>
                      <TableCell className="font-mono font-semibold text-slate-900">
                        {item.end_acc}
                      </TableCell>
                      <TableCell className="text-slate-800">
                        {item.desc}
                      </TableCell>
                      <TableCell className="text-center">
                        <div className="flex items-center justify-center gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={(e) => {
                              e.stopPropagation()
                              handleOpenEdit(item)
                            }}
                            className="h-6 w-6 p-0 text-slate-600 hover:text-slate-900"
                            title="แก้ไข (F5)"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={(e) => {
                              e.stopPropagation()
                              handleDelete(item.line_no)
                            }}
                            className="h-6 w-6 p-0 text-rose-600 hover:text-rose-700 hover:bg-rose-50"
                            title="ลบ"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* Sticky Bottom Single-Line Footer per Rule 10 */}
      <div className="bg-white border-t border-slate-200 px-4 py-2 flex flex-col sm:flex-row items-center justify-between gap-2 shrink-0 text-xs shadow-md">
        <div className="flex items-center gap-4 text-slate-600">
          <Button
            variant="outline"
            size="sm"
            onClick={() => router.push("/finance")}
            className="h-8 px-3 text-xs font-semibold bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100 shadow-sm"
          >
            <LogOut className="h-3.5 w-3.5 mr-1" />
            ออก (F3)
          </Button>

          <div>
            รวมทั้งสิ้น:{" "}
            <span className="font-mono font-bold text-slate-900">{filteredItems.length}</span>{" "}
            รายการผูกบัญชี
          </div>
        </div>

        {/* Pagination Controls */}
        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-500 font-medium">
            หน้า {page} จาก {totalPages} (แถวละ {PAGE_SIZE} รายการ)
          </span>
          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="h-7 w-7 p-0"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="h-7 w-7 p-0"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>

      {/* Modal Dialog Add/Edit Account Mapping */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg bg-white p-5">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-slate-900 text-rose-400">
                {dialogMode === "ADD" ? "F1" : "F5"}
              </span>
              {dialogMode === "ADD" ? "ผูกรหัสบัญชีภายใต้บรรทัดรายงานใหม่" : `แก้ไขการผูกบัญชีบรรทัดที่ ${lineNo}`}
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">ลำดับบรรทัดรายงาน (Line No.):</label>
              <Input
                type="number"
                value={lineNo}
                onChange={(e) => setLineNo(Number(e.target.value))}
                disabled={dialogMode === "EDIT"}
                className={`h-8 text-xs font-mono font-bold ${
                  dialogMode === "EDIT"
                    ? "text-red-700 bg-slate-100 border-slate-300 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    : "bg-white border-slate-300"
                }`}
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-700">รหัสบัญชีเริ่มต้น (Start Account):</label>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => handleOpenLookup("START")}
                  className="h-6 px-1.5 text-xs text-rose-600 hover:text-rose-700 font-semibold"
                >
                  <ExternalLink className="h-3 w-3 mr-1" />
                  F4 ค้นหาผังบัญชี
                </Button>
              </div>
              <Input
                value={startAcc}
                onChange={(e) => setStartAcc(e.target.value)}
                maxLength={20}
                className="h-8 text-xs font-mono bg-white border-slate-300"
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-700">รหัสบัญชีสิ้นสุด (End Account):</label>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => handleOpenLookup("END")}
                  className="h-6 px-1.5 text-xs text-rose-600 hover:text-rose-700 font-semibold"
                >
                  <ExternalLink className="h-3 w-3 mr-1" />
                  F4 ค้นหาผังบัญชี
                </Button>
              </div>
              <Input
                value={endAcc}
                onChange={(e) => setEndAcc(e.target.value)}
                maxLength={20}
                className="h-8 text-xs font-mono bg-white border-slate-300"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">คำอธิบายกลุ่มบัญชี:</label>
              <Input
                value={desc}
                onChange={(e) => setDesc(e.target.value)}
                maxLength={50}
                className="h-8 text-xs bg-white border-slate-300"
              />
            </div>
          </div>

          <DialogFooter className="border-t border-slate-100 pt-3">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setDialogOpen(false)}
              className="h-8 px-3 text-xs"
            >
              ยกเลิก
            </Button>
            <Button
              variant="default"
              size="sm"
              onClick={handleSave}
              disabled={saving}
              className="h-8 px-3 text-xs bg-slate-900 hover:bg-slate-800 text-white font-semibold"
            >
              {saving ? <RefreshCw className="h-3.5 w-3.5 animate-spin mr-1" /> : null}
              บันทึกข้อมูล
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* F4 Chart of Accounts Lookup Modal */}
      <AccountLookupModal
        open={lookupOpen}
        onOpenChange={setLookupOpen}
        onSelect={handleSelectAccount}
        companyCode={companyCode}
        title={lookupTarget === "START" ? "เลือกผังบัญชีเริ่มต้น (Start Account - F4)" : "เลือกผังบัญชีสิ้นสุด (End Account - F4)"}
      />
    </div>
  )
}
