"use client"

import React, { useCallback, useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { ArrowLeft, CheckCircle2, Link2, Loader2, RefreshCw, Search } from "lucide-react"
import { useNavigationGuard } from "@/lib/navigation-guard"
import { ServiceOptions, fmtMoney } from "../_shared/service-utils"
import { CreditNoteRow, InvoiceRow, Mrm250MatchModal } from "./Mrm250MatchModal"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || ""

export default function MRM250CreditNoteMatchPage() {
  const router = useRouter()
  const { clearGuard } = useNavigationGuard()

  const [options, setOptions] = useState<ServiceOptions>({ companies: [], branches: [], banks: [], departments: [] })
  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("00")
  const [customerCode, setCustomerCode] = useState("")
  const [customerName, setCustomerName] = useState("")

  const [creditNotes, setCreditNotes] = useState<CreditNoteRow[]>([])
  const [invoices, setInvoices] = useState<InvoiceRow[]>([])
  const [nextMatchNo, setNextMatchNo] = useState("")
  const [selectedCN, setSelectedCN] = useState<CreditNoteRow | null>(null)
  const [selectedInv, setSelectedInv] = useState<InvoiceRow | null>(null)
  const [loading, setLoading] = useState(true)
  const [matchOpen, setMatchOpen] = useState(false)
  const [toastMsg, setToastMsg] = useState<string | null>(null)

  const [custModalOpen, setCustModalOpen] = useState(false)
  const [custQuery, setCustQuery] = useState("")
  const [custResults, setCustResults] = useState<{ code: string; name: string }[]>([])

  useEffect(() => {
    fetch(`${API_BASE}/api/v1/service-center/options`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setOptions(d))
      .catch(() => {})
  }, [])

  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const qs = new URLSearchParams({ company_code: companyCode, branch_code: branchCode })
      if (customerCode.trim()) qs.set("customer_code", customerCode.trim())
      const res = await fetch(`${API_BASE}/api/v1/service-center/mrm250?${qs.toString()}`)
      const data = await res.json()
      setCreditNotes(Array.isArray(data.credit_notes) ? data.credit_notes : [])
      setInvoices(Array.isArray(data.invoices) ? data.invoices : [])
      setNextMatchNo(data.next_match_no || "")
      if (data.customer?.name) setCustomerName(data.customer.name)
      setSelectedCN(null)
      setSelectedInv(null)
    } catch {
      setCreditNotes([])
      setInvoices([])
    } finally {
      setLoading(false)
    }
  }, [companyCode, branchCode, customerCode])

  useEffect(() => {
    const t = setTimeout(fetchData, 150)
    return () => clearTimeout(t)
  }, [fetchData])

  useEffect(() => {
    if (!custModalOpen) return
    const t = setTimeout(() => {
      fetch(`${API_BASE}/api/v1/service-center/mrm110/obss-customers?search=${encodeURIComponent(custQuery)}`)
        .then((r) => (r.ok ? r.json() : { items: [] }))
        .then((d) => setCustResults(Array.isArray(d.items) ? d.items : []))
        .catch(() => setCustResults([]))
    }, 150)
    return () => clearTimeout(t)
  }, [custModalOpen, custQuery])

  const handleExit = useCallback(() => {
    clearGuard()
    router.push("/service-center")
  }, [clearGuard, router])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") { e.preventDefault(); handleExit() }
      else if (e.key === "F5") { e.preventDefault(); fetchData() }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [handleExit, fetchData])

  const canMatch = Boolean(selectedCN && selectedInv && selectedCN.customer_code === selectedInv.customer_code)

  return (
    <div className="h-[calc(100vh-3.5rem)] flex flex-col bg-slate-50 overflow-hidden">
      <div className="shrink-0 px-4 py-2 border-b border-slate-200 bg-slate-50/80 flex items-center justify-between">
        <h1 className="text-sm font-bold text-slate-900">รับเงินเครดิตโน้ตล่วงหน้า</h1>
        {nextMatchNo && <span className="text-[11px] font-mono text-slate-500">เลขที่อ้างอิงถัดไป: <strong>{nextMatchNo}</strong></span>}
      </div>

      <div className="shrink-0 px-4 py-2 bg-white border-b border-slate-200 flex flex-wrap items-center gap-2 text-xs">
        <select value={companyCode} onChange={(e) => setCompanyCode(e.target.value)} className="h-7 px-2 rounded border border-slate-300 bg-white text-xs">
          {options.companies.map((c) => <option key={c.code} value={c.code}>{c.code} — {c.name}</option>)}
        </select>
        <select value={branchCode} onChange={(e) => setBranchCode(e.target.value)} className="h-7 px-2 rounded border border-slate-300 bg-white text-xs">
          {options.branches.filter((b) => !b.company_code || b.company_code === companyCode).map((b) => (
            <option key={`${b.company_code}-${b.code}`} value={b.code}>{b.code} — {b.name}</option>
          ))}
        </select>
        <div className="flex items-center gap-1">
          <input type="text" value={customerCode} onChange={(e) => { setCustomerCode(e.target.value); setCustomerName("") }} placeholder="รหัสลูกค้า (เว้นว่าง=ทั้งหมด)" className="h-7 w-40 px-2 rounded border border-slate-300 font-mono text-xs" />
          <button type="button" onClick={() => { setCustQuery(""); setCustModalOpen(true) }} className="h-7 px-2 rounded border border-slate-300 bg-slate-50 hover:bg-slate-100 cursor-pointer">
            <Search className="w-3.5 h-3.5" />
          </button>
          {customerName && <span className="text-xs font-medium text-slate-700">{customerName}</span>}
        </div>
        <button type="button" onClick={fetchData} className="h-7 px-2.5 rounded border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-medium flex items-center gap-1 cursor-pointer">
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>ดึงข้อมูล (F5)</span>
        </button>
      </div>

      {toastMsg && (
        <div className="shrink-0 mx-4 mt-2 rounded border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs text-emerald-800 font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          <span>{toastMsg}</span>
        </div>
      )}

      <div className="flex-1 overflow-auto p-3 grid grid-cols-1 lg:grid-cols-2 gap-3">
        <div className="bg-white border border-slate-200 rounded-md flex flex-col overflow-hidden">
          <div className="px-3 py-2 bg-emerald-50/70 border-b border-slate-200 text-xs font-bold text-emerald-900">
            1. รายการเครดิตโน้ตคงเหลือ ({creditNotes.length})
          </div>
          <div className="flex-1 overflow-auto">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-slate-100 border-b">
                <tr><th className="py-1.5 px-2 text-left">เลขที่</th><th className="py-1.5 px-2 text-center">วันที่</th><th className="py-1.5 px-2 text-left">ลูกค้า</th><th className="py-1.5 px-2 text-right">คงเหลือ</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr><td colSpan={4} className="py-8 text-center text-slate-500"><Loader2 className="w-4 h-4 animate-spin inline mr-1" />กำลังโหลด...</td></tr>
                ) : creditNotes.length === 0 ? (
                  <tr><td colSpan={4} className="py-8 text-center text-slate-400">ไม่พบเครดิตโน้ตคงเหลือ</td></tr>
                ) : creditNotes.map((cn) => {
                  const active = selectedCN?.doc_no === cn.doc_no && selectedCN?.seq === cn.seq
                  return (
                    <tr key={`${cn.doc_no}-${cn.seq}`} onClick={() => setSelectedCN(cn)} className={`cursor-pointer ${active ? "bg-emerald-100/70 font-semibold" : "hover:bg-slate-50"}`}>
                      <td className="py-1.5 px-2 font-mono text-emerald-700">{cn.doc_no}</td>
                      <td className="py-1.5 px-2 text-center font-mono">{cn.doc_date}</td>
                      <td className="py-1.5 px-2">{cn.customer_code} {cn.customer_name}</td>
                      <td className="py-1.5 px-2 text-right font-mono">{fmtMoney(cn.balance)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-md flex flex-col overflow-hidden">
          <div className="px-3 py-2 bg-blue-50/70 border-b border-slate-200 text-xs font-bold text-blue-900">
            2. รายการใบแจ้งหนี้ค้างชำระ ({invoices.length})
          </div>
          <div className="flex-1 overflow-auto">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-slate-100 border-b">
                <tr><th className="py-1.5 px-2 text-left">เลขที่ใบแจ้งหนี้</th><th className="py-1.5 px-2 text-center">วันที่</th><th className="py-1.5 px-2 text-left">ลูกค้า</th><th className="py-1.5 px-2 text-right">ค้างชำระ</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr><td colSpan={4} className="py-8 text-center text-slate-500"><Loader2 className="w-4 h-4 animate-spin inline mr-1" />กำลังโหลด...</td></tr>
                ) : invoices.length === 0 ? (
                  <tr><td colSpan={4} className="py-8 text-center text-slate-400">ไม่พบใบแจ้งหนี้ค้างชำระ</td></tr>
                ) : invoices.map((inv) => {
                  const active = selectedInv?.doc_no === inv.doc_no
                  return (
                    <tr key={inv.doc_no} onClick={() => setSelectedInv(inv)} className={`cursor-pointer ${active ? "bg-blue-100/70 font-semibold" : "hover:bg-slate-50"}`}>
                      <td className="py-1.5 px-2 font-mono text-blue-700">{inv.doc_no}</td>
                      <td className="py-1.5 px-2 text-center font-mono">{inv.doc_date}</td>
                      <td className="py-1.5 px-2">{inv.customer_code} {inv.customer_name}</td>
                      <td className="py-1.5 px-2 text-right font-mono">{fmtMoney(inv.balance)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="shrink-0 px-4 py-2 bg-white border-t border-slate-200 flex items-center justify-between text-xs">
        <span className="text-[11px] text-slate-500">เลือกเครดิตโน้ตและใบแจ้งหนี้ของลูกค้ารายเดียวกัน เพื่อจับคู่ตัดยอด</span>
        <div className="flex items-center gap-2">
          <button type="button" disabled={!canMatch} onClick={() => setMatchOpen(true)} className="h-8 px-3.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-40">
            <Link2 className="w-3.5 h-3.5" />
            <span>จับคู่ตัดยอด</span>
          </button>
          <button type="button" onClick={handleExit} className="h-8 px-3.5 rounded border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>ออก (F3)</span>
          </button>
        </div>
      </div>

      <Mrm250MatchModal
        open={matchOpen}
        creditNote={selectedCN}
        invoice={selectedInv}
        onClose={() => setMatchOpen(false)}
        onMatched={() => {
          setMatchOpen(false)
          setToastMsg("จับคู่ตัดยอดเครดิตโน้ตกับใบแจ้งหนี้เรียบร้อยแล้ว")
          fetchData()
        }}
      />

      {custModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-3">
          <div className="bg-white border border-slate-200 rounded-lg shadow-2xl w-full max-w-xl overflow-hidden text-xs">
            <div className="px-4 py-2.5 bg-slate-50 border-b flex items-center justify-between">
              <h3 className="text-sm font-bold">เลือกลูกค้า</h3>
              <input type="text" autoFocus value={custQuery} onChange={(e) => setCustQuery(e.target.value)} placeholder="ค้นหารหัสหรือชื่อ..." className="h-7 w-60 px-2 rounded border border-slate-300 text-xs" />
            </div>
            <div className="max-h-72 overflow-auto divide-y divide-slate-100">
              {custResults.map((c) => (
                <div key={c.code} onClick={() => { setCustomerCode(c.code); setCustomerName(c.name); setCustModalOpen(false) }} className="px-4 py-2 hover:bg-blue-50/50 cursor-pointer flex gap-3">
                  <span className="font-mono font-bold text-red-700 w-24">{c.code}</span>
                  <span>{c.name}</span>
                </div>
              ))}
            </div>
            <div className="px-4 py-2 bg-slate-50 border-t flex justify-end">
              <button type="button" onClick={() => setCustModalOpen(false)} className="h-7 px-3 rounded border border-slate-300 bg-white text-xs font-semibold cursor-pointer">ปิด</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
