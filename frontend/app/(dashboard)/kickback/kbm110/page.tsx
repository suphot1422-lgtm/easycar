"use client"

import { useState, useEffect, useCallback } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { AlertCircle, Edit3, Eye, Plus, Search } from "lucide-react"
import { kbFetch, fmtMoney, KbOptionsResponse } from "../_shared/kb-utils"
import { Kbm110Modal, Kbm110Row } from "./Kbm110Modal"

export default function Kbm110Page() {
  const router = useRouter()
  const [opts, setOpts] = useState<KbOptionsResponse | null>(null)
  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("")
  const [periodMm, setPeriodMm] = useState("")
  const [yearYy, setYearYy] = useState("")
  const [docCode, setDocCode] = useState("")
  const [appStatus, setAppStatus] = useState("")
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)
  const [rows, setRows] = useState<Kbm110Row[]>([])
  const [total, setTotal] = useState(0)
  const [totalAmount, setTotalAmount] = useState(0)
  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [editingRow, setEditingRow] = useState<Kbm110Row | null>(null)

  const loadList = useCallback(async () => {
    setLoading(true)
    setErrorMsg(null)
    try {
      const qs = new URLSearchParams({ company_code: companyCode, page: String(page), page_size: "10" })
      if (branchCode) qs.set("branch_code", branchCode)
      if (yearYy) qs.set("year", yearYy)
      if (periodMm) qs.set("period", periodMm)
      if (docCode) qs.set("doc_code", docCode)
      if (appStatus) qs.set("app_status", appStatus)
      if (search.trim()) qs.set("search", search.trim())
      const res = await kbFetch<{ items: Kbm110Row[]; total: number; total_amount: number }>(`/kbm110?${qs.toString()}`)
      setRows(res.items || [])
      setTotal(res.total || 0)
      setTotalAmount(res.total_amount || 0)
    } catch (e: any) {
      setErrorMsg(e.message || "ไม่สามารถโหลดรายการได้")
    } finally {
      setLoading(false)
    }
  }, [companyCode, branchCode, yearYy, periodMm, docCode, appStatus, search, page])

  useEffect(() => {
    kbFetch<KbOptionsResponse>("/options").then(setOpts).catch(() => null)
  }, [])

  useEffect(() => {
    loadList()
  }, [loadList])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (modalOpen) return
      if (e.key === "F1") {
        e.preventDefault()
        setEditingRow(null)
        setModalOpen(true)
      } else if (e.key === "F3") {
        e.preventDefault()
        router.push("/kickback")
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [modalOpen, router])

  const totalPages = Math.max(1, Math.ceil(total / 10))
  const branches = opts?.branches.filter((b) => b.code.startsWith(companyCode)) || []
  const kbChoices = opts?.kb_types.filter((t) => t.dcd_kb3) || []

  return (
    <div className="h-[calc(100vh-52px)] flex flex-col bg-slate-50">
      <div className="bg-white border-b px-4 py-2.5 shrink-0 space-y-2">
        <h1 className="text-sm font-bold text-slate-900">บันทึก/แก้ไข ข้อมูลการโอนระบบเงินจ่ายคืน</h1>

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
            <span className="font-semibold text-slate-600">งวด (ดด/ปป)</span>
            <Input value={periodMm} onChange={(e) => { setPeriodMm(e.target.value); setPage(1) }} placeholder="ดด" maxLength={2} className="h-7 w-11 text-xs text-center font-mono" />
            <span>/</span>
            <Input value={yearYy} onChange={(e) => { setYearYy(e.target.value); setPage(1) }} placeholder="ปป" maxLength={2} className="h-7 w-11 text-xs text-center font-mono" />
          </div>
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-600">ประเภท</span>
            <select value={docCode} onChange={(e) => { setDocCode(e.target.value); setPage(1) }} className="h-7 border rounded px-2 text-xs bg-white">
              <option value="">ทั้งหมด</option>
              {kbChoices.map((t) => (
                <option key={t.dcd_kb3} value={t.dcd_kb3}>{t.label}</option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-600">สถานะ</span>
            <select value={appStatus} onChange={(e) => { setAppStatus(e.target.value); setPage(1) }} className="h-7 border rounded px-2 text-xs bg-white">
              <option value="">ทั้งหมด</option>
              <option value="N">รอประมวลผล (แก้ไขได้)</option>
              <option value="Y">ประมวลผลแล้ว (ล็อก)</option>
            </select>
          </div>
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1.5 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1) }}
              placeholder="ค้นหาเลขที่เอกสาร / เลขตัวถัง / รุ่นรถ..."
              className="h-7 pl-8 text-xs"
            />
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
                <th className="text-center px-2 py-2">งวด</th>
                <th className="text-center px-2 py-2">สาขา</th>
                <th className="text-left px-2 py-2">ประเภท</th>
                <th className="text-left px-2 py-2">เลขที่เอกสาร</th>
                <th className="text-center px-2 py-2">วันที่</th>
                <th className="text-left px-2 py-2">เลขตัวถัง / รุ่นรถ</th>
                <th className="text-right px-2 py-2">เงินจ่ายคืน</th>
                <th className="text-center px-2 py-2 w-24">จัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {loading ? (
                <tr><td colSpan={10} className="text-center py-8 text-slate-400">กำลังโหลดข้อมูล...</td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={10} className="text-center py-8 text-slate-400">ไม่พบรายการข้อมูลการโอน</td></tr>
              ) : (
                rows.map((r, idx) => (
                  <tr
                    key={`${r.year_yy}-${r.period_mm}-${r.branch_code}-${r.doc_code}-${r.lc_no}-${r.seq_no}`}
                    onDoubleClick={() => { setEditingRow(r); setModalOpen(true) }}
                    className="hover:bg-slate-50 cursor-pointer"
                  >
                    <td className="px-2 py-1.5 text-center font-mono text-slate-500">{(page - 1) * 10 + idx + 1}</td>
                    <td className="px-2 py-1.5 text-center">
                      <Badge variant="outline" className={r.is_editable ? "bg-amber-50 text-amber-700 border-amber-200" : "bg-emerald-50 text-emerald-700 border-emerald-200"}>
                        {r.is_editable ? "รอประมวลผล" : "ประมวลผลแล้ว"}
                      </Badge>
                    </td>
                    <td className="px-2 py-1.5 text-center font-mono">{String(r.period_mm).padStart(2, "0")}/{String(r.year_yy).padStart(2, "0")}</td>
                    <td className="px-2 py-1.5 text-center font-mono">{r.branch_code}</td>
                    <td className="px-2 py-1.5">{r.doc_label}</td>
                    <td className="px-2 py-1.5 font-mono font-semibold">{r.lc_no} ({r.seq_no})</td>
                    <td className="px-2 py-1.5 text-center font-mono">{r.doc_date_dmy}</td>
                    <td className="px-2 py-1.5">
                      <div className="font-mono text-slate-900">{r.serial_no}</div>
                      <div className="text-[11px] text-slate-500">{r.model_code} {r.model_name}</div>
                    </td>
                    <td className="px-2 py-1.5 text-right font-mono font-semibold">{fmtMoney(r.amount)}</td>
                    <td className="px-2 py-1.5 text-center">
                      <Button variant="ghost" size="sm" onClick={() => { setEditingRow(r); setModalOpen(true) }} className="h-6 px-2 text-xs">
                        {r.is_editable ? <><Edit3 className="w-3 h-3 mr-1" />แก้ไข</> : <><Eye className="w-3 h-3 mr-1" />ดูข้อมูล</>}
                      </Button>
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
          <Button size="sm" onClick={() => { setEditingRow(null); setModalOpen(true) }} className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold">
            <Plus className="w-3.5 h-3.5 mr-1" /> เพิ่มข้อมูลการโอน (F1)
          </Button>
          <Button variant="outline" size="sm" onClick={() => router.push("/kickback")} className="h-7 text-xs font-semibold">
            ออก (F3)
          </Button>
        </div>
      </div>

      <Kbm110Modal open={modalOpen} initial={editingRow} opts={opts} onClose={() => setModalOpen(false)} onSaved={loadList} />
    </div>
  )
}
