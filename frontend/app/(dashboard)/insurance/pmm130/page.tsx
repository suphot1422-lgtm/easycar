"use client"

import { useState, useEffect, useCallback } from "react"
import { useRouter } from "next/navigation"
import { useNavigationGuard } from "@/lib/navigation-guard"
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
  Search,
  AlertCircle,
  CheckCircle2,
  Save,
} from "lucide-react"

interface BranchHeader {
  status: string
  branch_code: string
  eng_name: string
  thai_name: string
  detail_count: number
  is_fin: boolean
}

interface DiscountDetail {
  status: string
  branch_code: string
  seq_code: string
  seq_no: number
  insurer_code: string
  insurer_name: string
  ins_discount_pct: number
  prb_discount_pct: number
  multiplier_pct: number
  opt_flag: string
}

interface LookupOption {
  branch_code?: string
  code?: string
  thai_name?: string
  eng_name?: string
  name_th?: string
}

export default function PMM130Page() {
  const router = useRouter()
  const { clearGuard } = useNavigationGuard()
  const [headers, setHeaders] = useState<BranchHeader[]>([])
  const [selectedBranch, setSelectedBranch] = useState<string>("")
  const [details, setDetails] = useState<DiscountDetail[]>([])
  const [loadingH, setLoadingH] = useState(true)
  const [loadingD, setLoadingD] = useState(false)
  const [searchDetail, setSearchDetail] = useState("")
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  const [branchOptions, setBranchOptions] = useState<LookupOption[]>([])
  const [insurerOptions, setInsurerOptions] = useState<LookupOption[]>([])

  // Add Branch Modal (F6)
  const [branchModalOpen, setBranchModalOpen] = useState(false)
  const [branchCodeInput, setBranchCodeInput] = useState("")
  const [saving, setSaving] = useState(false)

  // Add/Edit Detail Modal
  const [detailModalOpen, setDetailModalOpen] = useState(false)
  const [editingDetail, setEditingDetail] = useState<DiscountDetail | null>(null)
  const [seqCodeInput, setSeqCodeInput] = useState("")
  const [insurerCodeInput, setInsurerCodeInput] = useState("")
  const [insDiscountInput, setInsDiscountInput] = useState("0")
  const [prbDiscountInput, setPrbDiscountInput] = useState("0")
  const [optFlagInput, setOptFlagInput] = useState("")

  // Delete Confirm Modal
  const [deleteTarget, setDeleteTarget] = useState<{ type: "header" | "detail"; label: string; branch: string; seq?: string; seqNo?: number } | null>(null)

  const showSuccess = (msg: string) => {
    setSuccessMsg(msg)
    setTimeout(() => setSuccessMsg(null), 3500)
  }

  const fetchHeaders = useCallback(async () => {
    setLoadingH(true)
    try {
      const res = await fetch("/api/v1/insurance/pmm130/headers")
      if (res.ok) {
        const json = await res.json()
        const list: BranchHeader[] = json.items || []
        setHeaders(list)
        if (list.length > 0) {
          setSelectedBranch((prev) => (prev && list.some((h) => h.branch_code === prev) ? prev : list[0].branch_code))
        }
      }
    } finally {
      setLoadingH(false)
    }
  }, [])

  const fetchDetails = useCallback(async () => {
    if (!selectedBranch) {
      setDetails([])
      return
    }
    setLoadingD(true)
    try {
      const qs = searchDetail.trim() ? `?search=${encodeURIComponent(searchDetail.trim())}` : ""
      const res = await fetch(`/api/v1/insurance/pmm130/details/${encodeURIComponent(selectedBranch)}${qs}`)
      if (res.ok) {
        const json = await res.json()
        setDetails(json.items || [])
      }
    } finally {
      setLoadingD(false)
    }
  }, [selectedBranch, searchDetail])

  useEffect(() => {
    fetchHeaders()
    fetch("/api/v1/insurance/pmm130/lookups/branches")
      .then((r) => (r.ok ? r.json() : { items: [] }))
      .then((d) => setBranchOptions(d.items || []))
      .catch(() => {})
    fetch("/api/v1/insurance/pmm130/lookups/insurers")
      .then((r) => (r.ok ? r.json() : { items: [] }))
      .then((d) => setInsurerOptions(d.items || []))
      .catch(() => {})
  }, [fetchHeaders])

  useEffect(() => {
    fetchDetails()
  }, [fetchDetails])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (branchModalOpen || detailModalOpen || deleteTarget) return
      if (e.key === "F3") { e.preventDefault(); clearGuard(); router.push("/insurance") }
      else if (e.key === "F6") { e.preventDefault(); setBranchCodeInput(""); setBranchModalOpen(true) }
      else if (e.key === "F5") { e.preventDefault(); fetchHeaders(); fetchDetails() }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [branchModalOpen, detailModalOpen, deleteTarget, router, fetchHeaders, fetchDetails])

  const handleSaveBranch = async () => {
    setErrorMsg(null)
    if (!branchCodeInput.trim()) {
      setErrorMsg("กรุณาเลือกรหัสสาขา")
      return
    }
    setSaving(true)
    try {
      const res = await fetch("/api/v1/insurance/pmm130/headers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ branch_code: branchCodeInput.trim() }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) { setErrorMsg(json.detail || "ไม่สามารถบันทึกสาขาได้"); return }
      setBranchModalOpen(false)
      showSuccess(json.message || "บันทึกข้อมูลสาขาเรียบร้อยแล้ว")
      fetchHeaders()
    } finally {
      setSaving(false)
    }
  }

  const openAddDetail = () => {
    setEditingDetail(null)
    setSeqCodeInput(String(details.length + 1).padStart(3, "0"))
    setInsurerCodeInput("")
    setInsDiscountInput("0")
    setPrbDiscountInput("0")
    setOptFlagInput("")
    setErrorMsg(null)
    setDetailModalOpen(true)
  }

  const openEditDetail = (d: DiscountDetail) => {
    setEditingDetail(d)
    setSeqCodeInput(d.seq_code)
    setInsurerCodeInput(d.insurer_code)
    setInsDiscountInput(String(d.ins_discount_pct))
    setPrbDiscountInput(String(d.prb_discount_pct))
    setOptFlagInput(d.opt_flag || "")
    setErrorMsg(null)
    setDetailModalOpen(true)
  }

  const handleSaveDetail = async () => {
    setErrorMsg(null)
    if (!selectedBranch) return
    setSaving(true)
    try {
      const res = await fetch(`/api/v1/insurance/pmm130/details/${encodeURIComponent(selectedBranch)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          seq_code: seqCodeInput.trim(),
          seq_no: editingDetail?.seq_no || 0,
          insurer_code: insurerCodeInput.trim(),
          ins_discount_pct: Number(insDiscountInput) || 0,
          prb_discount_pct: Number(prbDiscountInput) || 0,
          opt_flag: optFlagInput.trim(),
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) { setErrorMsg(json.detail || "ไม่สามารถบันทึกรายการส่วนลดได้"); return }
      setDetailModalOpen(false)
      showSuccess(json.message || "บันทึกรายการส่วนลดเรียบร้อยแล้ว")
      fetchHeaders()
      fetchDetails()
    } finally {
      setSaving(false)
    }
  }

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    setSaving(true)
    setErrorMsg(null)
    try {
      const url =
        deleteTarget.type === "header"
          ? `/api/v1/insurance/pmm130/headers/${encodeURIComponent(deleteTarget.branch)}`
          : `/api/v1/insurance/pmm130/details/${encodeURIComponent(deleteTarget.branch)}/${encodeURIComponent(deleteTarget.seq || "")}?seq_no=${deleteTarget.seqNo || 0}`
      const res = await fetch(url, { method: "DELETE" })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) { setErrorMsg(json.detail || "ไม่สามารถลบข้อมูลได้"); setDeleteTarget(null); return }
      setDeleteTarget(null)
      showSuccess(json.message || "ลบข้อมูลเรียบร้อยแล้ว")
      fetchHeaders()
      fetchDetails()
    } finally {
      setSaving(false)
    }
  }

  const curHeader = headers.find((h) => h.branch_code === selectedBranch)

  return (
    <div className="flex flex-col h-[calc(100vh-4rem)] overflow-hidden bg-slate-50 dark:bg-slate-950">
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2.5 shrink-0 flex items-center justify-between">
        <div>
          <h1 className="text-sm font-bold text-slate-900 dark:text-slate-100">กำหนดส่วนลดบริษัทประกันให้กับบริษัท / ชื่อค่าบริการ</h1>
          <p className="text-[11px] text-slate-500">เลือกสาขาด้านซ้าย เพื่อกำหนดส่วนลดเบี้ยประกันภัย (%) และ พ.ร.บ. (%) ของแต่ละบริษัทประกันด้านขวา</p>
        </div>
        {successMsg && (
          <Badge className="bg-emerald-50 text-emerald-700 border border-emerald-300 text-xs">
            <CheckCircle2 className="w-3.5 h-3.5 mr-1" /> {successMsg}
          </Badge>
        )}
      </div>

      {errorMsg && (
        <div className="mx-3 mt-2 rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs text-rose-700 font-semibold flex items-center gap-2 shrink-0">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" /> <span>{errorMsg}</span>
        </div>
      )}

      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3 p-3 overflow-hidden">
        {/* Left: Branches */}
        <div className="lg:col-span-4 flex flex-col min-h-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden shadow-xs">
          <div className="px-3 py-1.5 bg-slate-50 dark:bg-slate-800/60 border-b flex items-center justify-between">
            <span className="text-xs font-bold text-slate-800">1. รหัสสาขา / กลุ่ม ({headers.length})</span>
            <Button type="button" size="sm" onClick={() => { setBranchCodeInput(""); setBranchModalOpen(true) }} className="h-6 px-2 text-[11px] bg-emerald-600 hover:bg-emerald-700 text-white">
              <Plus className="w-3 h-3 mr-0.5" /> เพิ่มสาขา (F6)
            </Button>
          </div>
          <div className="flex-1 min-h-0 overflow-auto">
            <Table className="w-full text-xs">
              <TableHeader className="bg-slate-100 sticky top-0 z-10">
                <TableRow className="h-8">
                  <TableHead className="w-16 text-center text-[11px] font-bold">รหัส</TableHead>
                  <TableHead className="text-[11px] font-bold">ชื่อสาขา</TableHead>
                  <TableHead className="w-16 text-center text-[11px] font-bold">รายการ</TableHead>
                  <TableHead className="w-10 text-center text-[11px] font-bold">ลบ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loadingH ? (
                  <TableRow><TableCell colSpan={4} className="h-24 text-center text-slate-400">กำลังโหลด...</TableCell></TableRow>
                ) : headers.length === 0 ? (
                  <TableRow><TableCell colSpan={4} className="h-24 text-center text-slate-400">ยังไม่มีข้อมูลสาขา</TableCell></TableRow>
                ) : (
                  headers.map((h) => (
                    <TableRow
                      key={h.branch_code}
                      onClick={() => setSelectedBranch(h.branch_code)}
                      className={`h-8 cursor-pointer border-b ${selectedBranch === h.branch_code ? "bg-blue-50 font-semibold shadow-[inset_3px_0_0_0_#2563eb]" : "hover:bg-slate-50"}`}
                    >
                      <TableCell className="text-center font-mono font-bold text-blue-700">{h.branch_code}</TableCell>
                      <TableCell>{h.thai_name || h.eng_name}</TableCell>
                      <TableCell className="text-center font-mono">{h.detail_count}</TableCell>
                      <TableCell className="text-center">
                        <Button type="button" size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); setDeleteTarget({ type: "header", label: `สาขา ${h.branch_code} (${h.thai_name})`, branch: h.branch_code }) }} className="h-6 w-6 p-0 text-rose-600">
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </div>

        {/* Right: Discount Details */}
        <div className="lg:col-span-8 flex flex-col min-h-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden shadow-xs">
          <div className="px-3 py-1.5 bg-slate-50 dark:bg-slate-800/60 border-b flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-800 truncate">
              2. ส่วนลดบริษัทประกัน — {curHeader ? `สาขา ${curHeader.branch_code}: ${curHeader.thai_name}` : "ยังไม่ได้เลือกสาขา"}
            </span>
            <div className="flex items-center gap-2">
              <div className="relative w-44">
                <Search className="w-3.5 h-3.5 absolute left-2 top-1.5 text-slate-400" />
                <Input value={searchDetail} onChange={(e) => setSearchDetail(e.target.value)} placeholder="ค้นหาบริษัทประกัน..." className="h-6 pl-7 text-[11px]" />
              </div>
              <Button type="button" size="sm" disabled={!selectedBranch} onClick={openAddDetail} className="h-6 px-2.5 text-[11px] bg-blue-600 hover:bg-blue-700 text-white">
                <Plus className="w-3 h-3 mr-0.5" /> เพิ่มส่วนลด
              </Button>
            </div>
          </div>
          <div className="flex-1 min-h-0 overflow-auto">
            <Table className="w-full text-xs">
              <TableHeader className="bg-slate-100 sticky top-0 z-10">
                <TableRow className="h-8">
                  <TableHead className="w-16 text-center text-[11px] font-bold">ลำดับ</TableHead>
                  <TableHead className="w-24 text-center text-[11px] font-bold">รหัสประกัน</TableHead>
                  <TableHead className="text-[11px] font-bold">ชื่อบริษัทประกันภัย</TableHead>
                  <TableHead className="w-28 text-right text-[11px] font-bold">% ส่วนลดประกัน</TableHead>
                  <TableHead className="w-28 text-right text-[11px] font-bold">% ส่วนลด พ.ร.บ.</TableHead>
                  <TableHead className="w-20 text-center text-[11px] font-bold">จัดการ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loadingD ? (
                  <TableRow><TableCell colSpan={6} className="h-24 text-center text-slate-400">กำลังโหลด...</TableCell></TableRow>
                ) : details.length === 0 ? (
                  <TableRow><TableCell colSpan={6} className="h-24 text-center text-slate-400">ยังไม่มีรายการส่วนลดบริษัทประกันในสาขานี้</TableCell></TableRow>
                ) : (
                  details.map((d) => (
                    <TableRow key={`${d.seq_code}-${d.seq_no}`} onDoubleClick={() => openEditDetail(d)} className="h-8 cursor-pointer hover:bg-slate-50 border-b">
                      <TableCell className="text-center font-mono">{d.seq_code}</TableCell>
                      <TableCell className="text-center font-mono font-bold text-blue-700">{d.insurer_code}</TableCell>
                      <TableCell>{d.insurer_name}</TableCell>
                      <TableCell className="text-right font-mono font-bold text-emerald-700">{d.ins_discount_pct.toFixed(2)}%</TableCell>
                      <TableCell className="text-right font-mono font-bold text-indigo-700">{d.prb_discount_pct.toFixed(2)}%</TableCell>
                      <TableCell className="text-center">
                        <div className="flex items-center justify-center gap-1">
                          <Button type="button" size="sm" variant="ghost" onClick={() => openEditDetail(d)} className="h-6 w-6 p-0 text-blue-600"><Edit2 className="w-3.5 h-3.5" /></Button>
                          <Button type="button" size="sm" variant="ghost" onClick={() => setDeleteTarget({ type: "detail", label: `${d.seq_code} (${d.insurer_name})`, branch: d.branch_code, seq: d.seq_code, seqNo: d.seq_no })} className="h-6 w-6 p-0 text-rose-600"><Trash2 className="w-3.5 h-3.5" /></Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 border-t px-3 py-1.5 flex items-center justify-between shrink-0">
        <Button type="button" size="sm" variant="outline" onClick={() => { fetchHeaders(); fetchDetails() }} className="h-7 px-2.5 text-xs">
          <RefreshCw className="w-3.5 h-3.5 mr-1" /> รีเฟรช (F5)
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={() => { clearGuard(); router.push("/insurance") }} className="h-7 px-3 text-xs font-semibold bg-rose-50 text-rose-700 border-rose-200">
          <LogOut className="w-3.5 h-3.5 mr-1" /> ออก (F3)
        </Button>
      </div>

      {/* Add Branch Modal */}
      <Dialog open={branchModalOpen} onOpenChange={(o) => !saving && setBranchModalOpen(o)}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle className="text-sm font-bold">เพิ่มรหัสสาขา</DialogTitle></DialogHeader>
          <div className="flex items-center gap-2 py-2">
            <label className="text-xs font-semibold w-24 shrink-0">รหัสสาขา</label>
            <select value={branchCodeInput} onChange={(e) => setBranchCodeInput(e.target.value)} className="h-7 flex-1 rounded border border-slate-300 px-2 text-xs bg-white">
              <option value="">-- เลือกสาขา --</option>
              {branchOptions.map((b) => <option key={b.branch_code} value={b.branch_code}>{b.branch_code} — {b.thai_name}</option>)}
            </select>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" size="sm" onClick={() => setBranchModalOpen(false)} className="h-7 text-xs">ยกเลิก</Button>
            <Button type="button" size="sm" disabled={saving} onClick={handleSaveBranch} className="h-7 text-xs bg-blue-600 text-white"><Save className="w-3.5 h-3.5 mr-1" /> บันทึก</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Add/Edit Detail Modal */}
      <Dialog open={detailModalOpen} onOpenChange={(o) => !saving && setDetailModalOpen(o)}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle className="text-sm font-bold">{editingDetail ? "แก้ไขส่วนลดบริษัทประกัน" : "เพิ่มส่วนลดบริษัทประกัน"}</DialogTitle></DialogHeader>
          <div className="space-y-2.5 py-2 text-xs">
            <div className="flex items-center gap-2">
              <label className="font-semibold w-32 shrink-0">รหัสลำดับ</label>
              <Input value={seqCodeInput} disabled={Boolean(editingDetail)} onChange={(e) => setSeqCodeInput(e.target.value)} maxLength={5} className="h-7 flex-1 font-mono text-xs" />
            </div>
            <div className="flex items-center gap-2">
              <label className="font-semibold w-32 shrink-0">บริษัทประกันภัย</label>
              <select value={insurerCodeInput} onChange={(e) => setInsurerCodeInput(e.target.value)} className="h-7 flex-1 rounded border border-slate-300 px-2 text-xs bg-white">
                <option value="">-- เลือกบริษัทประกัน --</option>
                {insurerOptions.map((i) => <option key={i.code} value={i.code}>{i.code} — {i.name_th}</option>)}
              </select>
            </div>
            <div className="flex items-center gap-2">
              <label className="font-semibold w-32 shrink-0">ส่วนลดเบี้ยประกัน (%)</label>
              <Input type="number" step="0.01" value={insDiscountInput} onChange={(e) => setInsDiscountInput(e.target.value)} className="h-7 flex-1 text-right font-mono text-xs" />
            </div>
            <div className="flex items-center gap-2">
              <label className="font-semibold w-32 shrink-0">ส่วนลด พ.ร.บ. (%)</label>
              <Input type="number" step="0.01" value={prbDiscountInput} onChange={(e) => setPrbDiscountInput(e.target.value)} className="h-7 flex-1 text-right font-mono text-xs" />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" size="sm" onClick={() => setDetailModalOpen(false)} className="h-7 text-xs">ยกเลิก</Button>
            <Button type="button" size="sm" disabled={saving} onClick={handleSaveDetail} className="h-7 text-xs bg-blue-600 text-white"><Save className="w-3.5 h-3.5 mr-1" /> บันทึก</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirm Modal */}
      <Dialog open={Boolean(deleteTarget)} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle className="text-sm font-bold text-rose-700">ยืนยันการลบข้อมูล</DialogTitle></DialogHeader>
          <p className="text-xs text-slate-600 py-2">ต้องการลบรายการ <strong>{deleteTarget?.label}</strong> ใช่หรือไม่?</p>
          <DialogFooter>
            <Button type="button" variant="outline" size="sm" onClick={() => setDeleteTarget(null)} className="h-7 text-xs">ยกเลิก</Button>
            <Button type="button" size="sm" disabled={saving} onClick={handleConfirmDelete} className="h-7 text-xs bg-rose-600 text-white">ยืนยันการลบ</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
