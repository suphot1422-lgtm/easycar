"use client"

import { useState, useEffect, useCallback } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { AlertCircle, Ban, Eye, Plus, Search } from "lucide-react"
import { kbFetch, fmtMoney, firstOfMonthDmy, todayDmy, KbOptionsResponse } from "../_shared/kb-utils"
import { Kbm220EntryView } from "./Kbm220EntryView"

interface Kbm220Row {
  year_yy: number
  company_code: string
  branch_code: string
  doc_no: number
  doc_date_dmy: string
  cheque_no: string
  cheque_date_dmy: string
  customer_code: string
  customer_name: string
  kb_type_label: string
  status: string
  total_amount: number
  is_cancellable: boolean
}

export default function Kbm220Page() {
  const router = useRouter()
  const [opts, setOpts] = useState<KbOptionsResponse | null>(null)
  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("")
  const [dateFrom, setDateFrom] = useState(firstOfMonthDmy())
  const [dateTo, setDateTo] = useState(todayDmy())
  const [kbType, setKbType] = useState("")
  const [statusFilter, setStatusFilter] = useState("")
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)
  const [rows, setRows] = useState<Kbm220Row[]>([])
  const [total, setTotal] = useState(0)
  const [totalAmount, setTotalAmount] = useState(0)
  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const [entryMode, setEntryMode] = useState(false)
  const [selectedDetail, setSelectedDetail] = useState<any | null>(null)
  const [cancelTarget, setCancelTarget] = useState<Kbm220Row | null>(null)

  const loadList = useCallback(async () => {
    setLoading(true)
    setErrorMsg(null)
    try {
      const qs = new URLSearchParams({ company_code: companyCode, page: String(page), page_size: "10" })
      if (branchCode) qs.set("branch_code", branchCode)
      if (dateFrom) qs.set("date_from", dateFrom)
      if (dateTo) qs.set("date_to", dateTo)
      if (kbType) qs.set("kb_type", kbType)
      if (statusFilter) qs.set("status", statusFilter)
      if (search.trim()) qs.set("search", search.trim())
      const res = await kbFetch<{ items: Kbm220Row[]; total: number; total_amount: number }>(`/kbm220?${qs.toString()}`)
      setRows(res.items || [])
      setTotal(res.total || 0)
      setTotalAmount(res.total_amount || 0)
    } catch (e: any) {
      setErrorMsg(e.message || "ไม่สามารถโหลดรายการรับเงินจริงได้")
    } finally {
      setLoading(false)
    }
  }, [companyCode, branchCode, dateFrom, dateTo, kbType, statusFilter, search, page])

  useEffect(() => {
    kbFetch<KbOptionsResponse>("/options").then(setOpts).catch(() => null)
  }, [])

  useEffect(() => {
    if (!entryMode) loadList()
  }, [entryMode, loadList])

  useEffect(() => {
    if (entryMode) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault()
        setSelectedDetail(null)
        setEntryMode(true)
      } else if (e.key === "F3") {
        e.preventDefault()
        router.push("/kickback")
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [entryMode, router])

  const openDetail = async (r: Kbm220Row) => {
    try {
      const d = await kbFetch<any>(`/kbm220/${r.year_yy}/${r.company_code}/${r.branch_code}/${r.doc_no}`)
      setSelectedDetail({ ...d, is_editable: false })
      setEntryMode(true)
    } catch (e: any) {
      setErrorMsg(e.message)
    }
  }

  const handleCancelConfirm = async () => {
    if (!cancelTarget) return
    try {
      await kbFetch(`/kbm220/${cancelTarget.year_yy}/${cancelTarget.company_code}/${cancelTarget.branch_code}/${cancelTarget.doc_no}/cancel`, { method: "POST" })
      setCancelTarget(null)
      loadList()
    } catch (e: any) {
      setErrorMsg(e.message || "ไม่สามารถยกเลิกเอกสารได้")
      setCancelTarget(null)
    }
  }

  if (entryMode) {
    return (
      <Kbm220EntryView
        opts={opts}
        initialDetail={selectedDetail}
        onCancelBack={() => setEntryMode(false)}
        onSaved={() => { setEntryMode(false); loadList() }}
      />
    )
  }

  const totalPages = Math.max(1, Math.ceil(total / 10))
  const branches = opts?.branches.filter((b) => b.code.startsWith(companyCode)) || []

  return (
    <div className="h-[calc(100vh-52px)] flex flex-col bg-slate-50">
      <div className="bg-white border-b px-4 py-2.5 shrink-0 space-y-2">
        <h1 className="text-sm font-bold text-slate-900">บันทึก/แก้ไข การรับเงินอ้างใบเสร็จรับเงิน</h1>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-600">บริษัท</span>
            <select value={companyCode} onChange={(e) => { setCompanyCode(e.target.value); setPage(1) }} className="h-7 border rounded px-2 text-xs bg-white">
              {(opts?.companies || [{ code: "99", name_th: "บ.ระยองอีซูซุเซลส์ จก." }]).map((c) => (
                <option key={c.code} value={c.code}>{c.code} — {c.name_th}</option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-600">สาขา</span>
            <select value={branchCode} onChange={(e) => { setBranchCode(e.target.value); setPage(1) }} className="h-7 border rounded px-2 text-xs bg-white">
              <option value="">ทั้งหมด</option>
              {branches.map((b) => (
                <option key={b.code} value={b.code.slice(-2)}>{b.code.slice(-2)} — {b.name_th}</option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-600">ช่วงวันที่</span>
            <Input value={dateFrom} onChange={(e) => { setDateFrom(e.target.value); setPage(1) }} className="h-7 w-22 text-xs text-center font-mono" />
            <span>ถึง</span>
            <Input value={dateTo} onChange={(e) => { setDateTo(e.target.value); setPage(1) }} className="h-7 w-22 text-xs text-center font-mono" />
          </div>
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-600">ประเภท</span>
            <select value={kbType} onChange={(e) => { setKbType(e.target.value); setPage(1) }} className="h-7 border rounded px-2 text-xs bg-white">
              <option value="">ทั้งหมด</option>
              {(opts?.kb_types || []).map((t) => (
                <option key={t.code} value={t.code}>{t.label}</option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-600">สถานะ</span>
            <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1) }} className="h-7 border rounded px-2 text-xs bg-white">
              <option value="">ทั้งหมด</option>
              <option value="A">ปกติ</option>
              <option value="I">ยกเลิก</option>
            </select>
          </div>
          <div className="relative flex-1 min-w-[180px]">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1.5 text-slate-400" />
            <Input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1) }} placeholder="เลขที่ใบสำคัญ / เช็ค / ลูกค้า..." className="h-7 pl-8 text-xs" />
          </div>
        </div>

        {errorMsg && (
          <div className="rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs text-rose-700 font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
      </div>

      <div className="flex-1 overflow-auto p-3">
        <div className="bg-white border rounded-md shadow-xs overflow-hidden">
          <table className="w-full text-xs">
            <thead className="bg-slate-100 sticky top-0 border-b text-slate-700 font-bold">
              <tr>
                <th className="text-center px-2 py-2 w-10">#</th>
                <th className="text-center px-2 py-2">สถานะ</th>
                <th className="text-left px-2 py-2">เลขที่ใบสำคัญ</th>
                <th className="text-center px-2 py-2">วันที่รับจริง</th>
                <th className="text-left px-2 py-2">ประเภท</th>
                <th className="text-left px-2 py-2">ลูกค้า</th>
                <th className="text-left px-2 py-2">เลขที่เช็ค / วันที่เช็ค</th>
                <th className="text-right px-2 py-2">จำนวนเงิน (บาท)</th>
                <th className="text-center px-2 py-2 w-28">การจัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {loading ? (
                <tr><td colSpan={9} className="text-center py-8 text-slate-400">กำลังโหลดข้อมูล...</td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={9} className="text-center py-8 text-slate-400">ไม่พบใบสำคัญรับเงินจริงในเงื่อนไขที่เลือก</td></tr>
              ) : (
                rows.map((r, idx) => (
                  <tr key={`${r.year_yy}-${r.branch_code}-${r.doc_no}`} onDoubleClick={() => openDetail(r)} className="hover:bg-slate-50 cursor-pointer">
                    <td className="px-2 py-1.5 text-center font-mono text-slate-500">{(page - 1) * 10 + idx + 1}</td>
                    <td className="px-2 py-1.5 text-center">
                      <Badge variant="outline" className={r.status === "A" ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-rose-50 text-rose-700 border-rose-200"}>
                        {r.status === "A" ? "ปกติ" : "ยกเลิก"}
                      </Badge>
                    </td>
                    <td className="px-2 py-1.5 font-mono font-semibold">{r.doc_no}</td>
                    <td className="px-2 py-1.5 text-center font-mono">{r.doc_date_dmy}</td>
                    <td className="px-2 py-1.5">{r.kb_type_label}</td>
                    <td className="px-2 py-1.5">{r.customer_code} {r.customer_name}</td>
                    <td className="px-2 py-1.5 font-mono">{r.cheque_no} ({r.cheque_date_dmy})</td>
                    <td className="px-2 py-1.5 text-right font-mono font-semibold">{fmtMoney(r.total_amount)}</td>
                    <td className="px-2 py-1.5 text-center">
                      <div className="flex items-center justify-center gap-1">
                        <Button variant="ghost" size="sm" onClick={() => openDetail(r)} className="h-6 px-1.5 text-xs"><Eye className="w-3.5 h-3.5 text-slate-600" /></Button>
                        {r.is_cancellable && (
                          <Button variant="ghost" size="sm" onClick={() => setCancelTarget(r)} className="h-6 px-1.5 text-xs" title="ยกเลิกและคืนสถานะ">
                            <Ban className="w-3.5 h-3.5 text-rose-600" />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="bg-white border-t px-4 py-2 shrink-0 space-y-1.5">
        <div className="flex items-center justify-between text-xs text-slate-700 font-semibold">
          <span>ทั้งหมด {total} รายการ (แสดงหน้าละ 10 แถว) · ยอดรวมสะสม {fmtMoney(totalAmount)} บาท</span>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="h-6 px-2 text-xs">ก่อนหน้า</Button>
            <span className="font-mono">หน้า {page} / {totalPages}</span>
            <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} className="h-6 px-2 text-xs">ถัดไป</Button>
          </div>
        </div>
        <div className="flex items-center justify-end gap-2">
          <Button size="sm" onClick={() => { setSelectedDetail(null); setEntryMode(true) }} className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold">
            <Plus className="w-3.5 h-3.5 mr-1" /> ยืนยันรับเงินจริง (F1)
          </Button>
          <Button variant="outline" size="sm" onClick={() => router.push("/kickback")} className="h-7 text-xs font-semibold">
            ออก (F3)
          </Button>
        </div>
      </div>

      <Dialog open={Boolean(cancelTarget)} onOpenChange={(o) => !o && setCancelTarget(null)}>
        <DialogContent className="max-w-md p-4 gap-3">
          <DialogHeader className="pb-2 border-b"><DialogTitle className="text-sm font-bold text-slate-900">ยืนยันการยกเลิกและคืนสถานะ</DialogTitle></DialogHeader>
          <p className="text-xs text-slate-700">ต้องการยกเลิกใบสำคัญรับเงินจริงเลขที่ <strong>{cancelTarget?.doc_no}</strong> และคืนสถานะใบเสร็จล่วงหน้า/ยอดลูกหนี้/บัญชีใช่หรือไม่</p>
          <div className="flex justify-end gap-2 pt-2 border-t">
            <Button variant="outline" size="sm" onClick={() => setCancelTarget(null)} className="h-7 text-xs">ไม่ยกเลิก</Button>
            <Button size="sm" onClick={handleCancelConfirm} className="h-7 text-xs bg-rose-600 hover:bg-rose-700 text-white">ยืนยันยกเลิก</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
