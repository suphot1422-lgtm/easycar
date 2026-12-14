"use client"

import React, { useCallback, useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { LogOut, RefreshCw, Search } from "lucide-react"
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
    try {
      const sp = new URLSearchParams({
        branch_code: branchCode,
        payer_type: payerType,
        limit: "200",
      })
      if (chassisSuffix.trim()) sp.set("chassis_suffix", chassisSuffix.trim())
      if (searchText.trim()) sp.set("search", searchText.trim())
      const res = await fetch(`/api/v1/registration/rgq110c/search?${sp.toString()}`)
      const data = await res.json()
      setItems(data.items || [])
      if (data.summary) setSummary(data.summary)
    } catch {
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [branchCode, payerType, chassisSuffix, searchText])

  useEffect(() => {
    handleSearch()
  }, [handleSearch])

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-5">
      <div className="border-b border-slate-200 pb-4">
        <h1 className="text-xl font-bold text-slate-900">สอบถามข้อมูล สถานะข้อมูลการจดทะเบียน</h1>
        <p className="text-xs text-slate-500 mt-0.5">ตรวจสอบสถานะจากเลขที่คัสซี 6 หลักท้าย ใบเสร็จรับเงิน/ใบสั่งซื้อ ใบเคลียร์ ทะเบียนรถ ใบเสร็จขนส่ง และป้ายแดง</p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3 text-xs">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-4">
            <label className="block font-semibold text-slate-700 mb-1">เลขที่คัสซี (6 หลักท้าย)</label>
            <div className="flex items-center border border-slate-300 rounded-md px-2.5 h-9 bg-slate-50">
              <span className="font-mono text-slate-400 tracking-widest mr-1.5 select-none">XXXXXXXXXXX</span>
              <input
                value={chassisSuffix}
                maxLength={17}
                onChange={(e) => setChassisSuffix(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleSearch()}
                placeholder="เช่น 002527"
                className="bg-white border border-slate-300 rounded px-2 py-0.5 w-36 font-mono font-bold text-emerald-700 text-xs focus:outline-none focus:ring-1 focus:ring-emerald-500"
              />
            </div>
          </div>

          <div className="md:col-span-2">
            <label className="block font-semibold text-slate-700 mb-1">สาขา</label>
            <select value={branchCode} onChange={(e) => setBranchCode(e.target.value)} className="w-full h-9 border border-slate-300 rounded-md px-2 bg-white">
              <option value="ALL">ทุกสาขา</option>
              {branches.map((b) => <option key={b.code} value={b.code}>{b.code} — {b.name}</option>)}
            </select>
          </div>

          <div className="md:col-span-2">
            <label className="block font-semibold text-slate-700 mb-1">ผู้รับผิดชอบค่าใช้จ่าย</label>
            <select value={payerType} onChange={(e) => setPayerType(e.target.value)} className="w-full h-9 border border-slate-300 rounded-md px-2 bg-white">
              <option value="ALL">ทั้งหมด</option>
              <option value="171">ลูกค้าจ่าย</option>
              <option value="502">บริษัทจ่าย</option>
            </select>
          </div>

          <div className="md:col-span-4 flex items-center gap-2">
            <Input
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSearch()}
              placeholder="ค้นหาชื่อลูกค้า ทะเบียน เลขใบเสร็จ..."
              className="h-9 text-xs"
            />
            <Button size="sm" className="h-9 bg-emerald-600 hover:bg-emerald-700 text-white shrink-0" onClick={handleSearch}>
              <Search className="w-3.5 h-3.5 mr-1" /> ค้นหา
            </Button>
            <Button size="sm" variant="outline" className="h-9 shrink-0" onClick={() => { setChassisSuffix(""); setSearchText(""); setBranchCode("ALL"); setPayerType("ALL") }}>
              <RefreshCw className="w-3.5 h-3.5" />
            </Button>
            <Button size="sm" variant="outline" className="h-9 shrink-0" onClick={() => router.push("/registration")}>
              <LogOut className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-xs">
        <div className="bg-white border border-slate-200 rounded-lg p-3"><span className="text-slate-500">พบทั้งหมด</span><div className="text-lg font-bold text-slate-900">{items.length} คัน</div></div>
        <div className="bg-white border border-slate-200 rounded-lg p-3"><span className="text-slate-500">ลูกค้าจ่าย</span><div className="text-lg font-bold text-blue-700">{summary.total_customer_paid} คัน</div></div>
        <div className="bg-white border border-slate-200 rounded-lg p-3"><span className="text-slate-500">บริษัทจ่าย</span><div className="text-lg font-bold text-indigo-700">{summary.total_company_paid} คัน</div></div>
        <div className="bg-white border border-slate-200 rounded-lg p-3"><span className="text-slate-500">เคลียร์/จดทะเบียนแล้ว</span><div className="text-lg font-bold text-emerald-700">{summary.cleared_count} คัน</div></div>
        <div className="bg-white border border-slate-200 rounded-lg p-3"><span className="text-slate-500">รอเคลียร์/ดำเนินการ</span><div className="text-lg font-bold text-amber-700">{summary.pending_count} คัน</div></div>
      </div>

      <div className="space-y-3">
        {loading ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-xs text-slate-400">กำลังค้นหาสถานะการจดทะเบียน...</div>
        ) : items.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-xs text-slate-400">ไม่พบข้อมูลการจดทะเบียนตามเงื่อนไขที่ระบุ</div>
        ) : items.map((it, idx) => (
          <div key={`${it.doc_code}-${it.branch_code}-${it.doc_no}-${idx}`} className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden text-xs">
            <div className="bg-sky-50/70 border-b border-sky-100 px-4 py-2.5 grid grid-cols-2 md:grid-cols-6 gap-2 items-center">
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

            <div className="px-4 py-2.5 bg-white grid grid-cols-2 md:grid-cols-6 gap-2 items-center">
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
  )
}
