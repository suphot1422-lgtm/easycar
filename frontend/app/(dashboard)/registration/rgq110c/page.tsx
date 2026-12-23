"use client"

import React, { useCallback, useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { AlertCircle, LogOut, RefreshCw, Search } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { fmtMoney, Rgq110Item, Rgq110Summary } from "./types"

export default function RGQ110CPage() {
  const router = useRouter()
  const [branches, setBranches] = useState<{ code: string; name: string }[]>([])
  const [branchCode, setBranchCode] = useState("ALL")
  const [payerType, setPayerType] = useState("ALL")
  const [chassisSuffix, setChassisSuffix] = useState("")
  const [searchText, setSearchText] = useState("")

  const [items, setItems] = useState<Rgq110Item[]>([])
  const [totalCount, setTotalCount] = useState(0)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [summary, setSummary] = useState<Rgq110Summary>({
    total_customer_paid: 0,
    total_company_paid: 0,
    cleared_count: 0,
    pending_count: 0,
    total_receipt_amt: 0,
    total_actual_amt: 0,
  })
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    fetch("/api/v1/registration/rgq110c/options")
      .then((r) => r.json())
      .then((d) => setBranches(d.branches || []))
      .catch(() => {})
  }, [])

  const handleSearch = useCallback(async () => {
    setLoading(true)
    setErrorMsg(null)
    try {
      const sp = new URLSearchParams({
        branch_code: branchCode,
        payer_type: payerType,
        limit: "200",
      })
      if (chassisSuffix.trim()) sp.set("chassis_suffix", chassisSuffix.trim())
      if (searchText.trim()) sp.set("search", searchText.trim())
      const res = await fetch(`/api/v1/registration/rgq110c/search?${sp.toString()}`)
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setItems([])
        setTotalCount(0)
        setErrorMsg(data.detail || "ไม่สามารถดึงข้อมูลสถานะการจดทะเบียนได้")
        return
      }
      const list: Rgq110Item[] = data.items || []
      setItems(list)
      setTotalCount(typeof data.total === "number" ? data.total : list.length)
      if (data.summary) setSummary(data.summary)
    } catch {
      setItems([])
      setTotalCount(0)
      setErrorMsg("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์")
    } finally {
      setLoading(false)
    }
  }, [branchCode, payerType, chassisSuffix, searchText])

  const handleReset = useCallback(() => {
    setChassisSuffix("")
    setSearchText("")
    setBranchCode("ALL")
    setPayerType("ALL")
  }, [])

  useEffect(() => {
    handleSearch()
  }, [handleSearch])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        router.push("/registration")
      } else if (e.key === "F5") {
        e.preventDefault()
        handleSearch()
      } else if (e.key === "F12") {
        e.preventDefault()
        handleReset()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [router, handleSearch, handleReset])

  return (
    <div className="h-[calc(100vh-3.5rem)] flex flex-col overflow-hidden">
      <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3">
        <div className="border-b border-slate-200 pb-2.5">
          <h1 className="text-lg font-bold text-slate-900">สอบถามข้อมูล สถานะข้อมูลการจดทะเบียน</h1>
          <p className="text-xs text-slate-500">ตรวจสอบสถานะจากเลขที่คัสซี 6 หลักท้าย ใบเสร็จรับเงิน/ใบสั่งซื้อ ใบเคลียร์ ทะเบียนรถ ใบเสร็จขนส่ง และป้ายแดง</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-sm text-xs space-y-2">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
            <div className="md:col-span-4 flex items-center gap-2 min-w-0">
              <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">เลขคัสซี (6 หลักท้าย)</label>
              <Input
                value={chassisSuffix}
                maxLength={17}
                onChange={(e) => setChassisSuffix(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleSearch()}
                placeholder="เช่น 002527"
                className="h-7 flex-1 min-w-0 font-mono font-bold text-emerald-700 text-xs"
              />
            </div>

            <div className="md:col-span-2 flex items-center gap-2 min-w-0">
              <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">สาขา</label>
              <select value={branchCode} onChange={(e) => setBranchCode(e.target.value)} className="h-7 flex-1 min-w-0 border border-slate-300 rounded px-2 bg-white text-xs">
                <option value="ALL">ทุกสาขา</option>
                {branches.map((b) => <option key={b.code} value={b.code}>{b.code} — {b.name}</option>)}
              </select>
            </div>

            <div className="md:col-span-2 flex items-center gap-2 min-w-0">
              <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">ผู้จ่าย</label>
              <select value={payerType} onChange={(e) => setPayerType(e.target.value)} className="h-7 flex-1 min-w-0 border border-slate-300 rounded px-2 bg-white text-xs">
                <option value="ALL">ทั้งหมด</option>
                <option value="171">ลูกค้าจ่าย</option>
                <option value="502">บริษัทจ่าย</option>
              </select>
            </div>

            <div className="md:col-span-4 flex items-center gap-2 min-w-0">
              <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">ค้นหา</label>
              <Input
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleSearch()}
                placeholder="ชื่อลูกค้า ทะเบียน เลขใบเสร็จ..."
                className="h-7 flex-1 min-w-0 text-xs"
              />
              <Button size="sm" className="h-7 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white shrink-0" onClick={handleSearch}>
                <Search className="w-3.5 h-3.5 mr-1" /> ค้นหา
              </Button>
              <Button size="sm" variant="outline" className="h-7 px-2 shrink-0" onClick={handleReset}>
                <RefreshCw className="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>

          {errorMsg && (
            <div className="rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs text-rose-700 font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-xs">
          <div className="bg-white border border-slate-200 rounded-lg p-2.5"><span className="text-slate-500">พบทั้งหมด</span><div className="text-base font-bold text-slate-900">{totalCount} คัน{totalCount > items.length ? ` (แสดง ${items.length})` : ""}</div></div>
          <div className="bg-white border border-slate-200 rounded-lg p-2.5"><span className="text-slate-500">ลูกค้าจ่าย</span><div className="text-base font-bold text-blue-700">{summary.total_customer_paid} คัน</div></div>
          <div className="bg-white border border-slate-200 rounded-lg p-2.5"><span className="text-slate-500">บริษัทจ่าย</span><div className="text-base font-bold text-indigo-700">{summary.total_company_paid} คัน</div></div>
          <div className="bg-white border border-slate-200 rounded-lg p-2.5"><span className="text-slate-500">เคลียร์/จดทะเบียนแล้ว</span><div className="text-base font-bold text-emerald-700">{summary.cleared_count} คัน</div></div>
          <div className="bg-white border border-slate-200 rounded-lg p-2.5"><span className="text-slate-500">รอเคลียร์/ดำเนินการ</span><div className="text-base font-bold text-amber-700">{summary.pending_count} คัน</div></div>
        </div>

        <div className="space-y-2.5">
          {loading ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-xs text-slate-400">กำลังค้นหาสถานะการจดทะเบียน...</div>
          ) : items.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-xs text-slate-400">ไม่พบข้อมูลการจดทะเบียนตามเงื่อนไขที่ระบุ</div>
          ) : items.map((it, idx) => (
            <div key={`${it.doc_code}-${it.branch_code}-${it.doc_no}-${idx}`} className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden text-xs">
              <div className="bg-sky-50/70 border-b border-sky-100 px-4 py-2 grid grid-cols-2 md:grid-cols-6 gap-2 items-center">
                <div><span className="text-slate-500 block">สาขา / ใบเสร็จ-ใบสั่งซื้อ</span><strong className="font-mono text-slate-900">{it.branch_code} · {it.doc_no_fmt}</strong> <span className="text-slate-500">({it.doc_date})</span></div>
                <div><span className="text-slate-500 block">ใบกำกับภาษี</span><strong className="font-mono text-slate-900">{it.tax_inv_no || "-"}</strong> <span className="text-slate-500">{it.tax_inv_date ? `(${it.tax_inv_date})` : ""}</span></div>
                <div className="md:col-span-2"><span className="text-slate-500 block">ลูกค้า / เบอร์ติดต่อ</span><strong className="text-slate-900">{it.customer_code} {it.customer_name}</strong> {it.customer_phone && <span className="text-slate-600 ml-1">โทร. {it.customer_phone}</span>}</div>
                <div><span className="text-slate-500 block">เลขตัวถัง / เลขเครื่อง</span><strong className="font-mono text-slate-900">{it.chassis_no || "-"}</strong> <span className="font-mono text-slate-500 block">{it.engine_no || "-"}</span></div>
                <div className="text-right">
                  <Badge variant="outline" className={it.doc_code === "171" ? "border-blue-300 bg-blue-50 text-blue-700 mb-1" : "border-rose-300 bg-rose-50 text-rose-700 mb-1"}>
                    {it.payer_label}
                  </Badge>
                  <div className="font-bold text-slate-900">{fmtMoney(it.amount)} บาท</div>
                </div>
              </div>

              <div className="px-4 py-2 bg-white grid grid-cols-2 md:grid-cols-6 gap-2 items-center">
                <div><span className="text-slate-500 block">ใบเคลียร์ / ใบรับของ</span><strong className="font-mono text-emerald-700">{it.clear_doc_no || "รอเคลียร์"}</strong> <span className="text-slate-500">{it.clear_date ? `(${it.clear_date})` : ""}</span></div>
                <div><span className="text-slate-500 block">เลขทะเบียนรถ</span><strong className="text-slate-900">{it.license_plate || "-"}</strong></div>
                <div><span className="text-slate-500 block">จังหวัด</span><strong className="text-slate-900">{it.province_name || "-"}</strong></div>
                <div><span className="text-slate-500 block">ใบเสร็จขนส่ง / วันที่</span><strong className="font-mono text-slate-900">{it.dlt_receipt_no || "-"}</strong> <span className="text-slate-500">{it.dlt_receipt_date ? `(${it.dlt_receipt_date})` : ""}</span></div>
                <div><span className="text-slate-500 block">ป้ายแดง</span><strong className="text-rose-700 font-mono">{it.red_plate || "-"}</strong></div>
                <div className="text-right"><span className="text-slate-500 block">ยอดจดทะเบียนจริง</span><strong className="text-emerald-700 font-bold">{fmtMoney(it.actual_amount)} บาท</strong></div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="shrink-0 bg-white border-t border-slate-200 px-4 py-2 flex items-center justify-between gap-2">
        <span className="text-[11px] text-slate-500">ทั้งหมด {totalCount} รายการ · กด F5 เพื่อค้นหาใหม่ / F12 ล้างเงื่อนไข</span>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" className="h-7 text-xs" onClick={handleReset}>ล้างเงื่อนไข (F12)</Button>
          <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => router.push("/registration")}>
            <LogOut className="w-3.5 h-3.5 mr-1" /> ออก (F3)
          </Button>
        </div>
      </div>
    </div>
  )
}
