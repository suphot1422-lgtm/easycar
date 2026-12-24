"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import { ArrowLeft, ChevronLeft, ChevronRight, Link2, Loader2, RefreshCw } from "lucide-react"
import { AS400LiveSearchInput, AS400LiveSearchOption } from "@/components/ui/as400-live-search-input"
import { ServiceOptions, fmtMoney } from "../_shared/service-utils"
import { CreditNoteRow, InvoiceRow, Mrm250MatchModal } from "./Mrm250MatchModal"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || ""
const PAGE_SIZE = 10

interface CustOpt {
  code: string
  name: string
  en_name?: string
  addr1?: string
  addr2?: string
  customer_type?: string
}

interface Props {
  options: ServiceOptions
  initialCompany?: string
  initialBranch?: string
  onBack: () => void
  onMatched: (matchDocNo: string) => void
}

function fmtCustCode(c: string): string {
  const s = (c || "").trim()
  if (s.length === 7 && (s.startsWith("1") || s.startsWith("2"))) return `${s[0]}-${s.slice(1)}`
  return s
}

export function Mrm250EntryView({ options, initialCompany = "99", initialBranch = "00", onBack, onMatched }: Props) {
  const [companyCode, setCompanyCode] = useState(initialCompany || "99")
  const [branchCode, setBranchCode] = useState(initialBranch || "00")
  const [customerCode, setCustomerCode] = useState("")
  const [customerInfo, setCustomerInfo] = useState<CustOpt | null>(null)

  const [creditNotes, setCreditNotes] = useState<CreditNoteRow[]>([])
  const [invoices, setInvoices] = useState<InvoiceRow[]>([])
  const [nextMatchNo, setNextMatchNo] = useState("")
  const [selectedCN, setSelectedCN] = useState<CreditNoteRow | null>(null)
  const [selectedInv, setSelectedInv] = useState<InvoiceRow | null>(null)
  const [cnPage, setCnPage] = useState(1)
  const [invPage, setInvPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [matchOpen, setMatchOpen] = useState(false)

  const [custModalOpen, setCustModalOpen] = useState(false)
  const [custQuery, setCustQuery] = useState("")
  const [custTypeFilter, setCustTypeFilter] = useState<"ALL" | "1" | "2">("ALL")
  const [custResults, setCustResults] = useState<CustOpt[]>([])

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
      if (data.customer) setCustomerInfo(data.customer)
      else if (!customerCode.trim()) setCustomerInfo(null)
      setCnPage(1)
      setInvPage(1)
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
    const onKey = (e: KeyboardEvent) => {
      if (matchOpen) return
      if (e.key === "Escape" || e.key === "F12") {
        e.preventDefault()
        e.stopPropagation()
        if (custModalOpen) setCustModalOpen(false)
        else onBack()
      } else if (e.key === "F4" && !custModalOpen) {
        e.preventDefault()
        setCustQuery("")
        setCustTypeFilter("ALL")
        setCustModalOpen(true)
      } else if (e.key === "F5") {
        e.preventDefault()
        fetchData()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [matchOpen, custModalOpen, onBack, fetchData])

  useEffect(() => {
    if (!custModalOpen) return
    const t = setTimeout(() => {
      const qs = new URLSearchParams()
      if (custQuery.trim()) qs.set("search", custQuery.trim())
      if (custTypeFilter !== "ALL") qs.set("customer_type", custTypeFilter)
      fetch(`${API_BASE}/api/v1/service-center/mrm110/obss-customers?${qs.toString()}`)
        .then((r) => (r.ok ? r.json() : { items: [] }))
        .then((d) => setCustResults(Array.isArray(d.items) ? d.items : []))
        .catch(() => setCustResults([]))
    }, 150)
    return () => clearTimeout(t)
  }, [custModalOpen, custQuery, custTypeFilter])

  const fetchCustLive = useCallback(async (q: string): Promise<AS400LiveSearchOption<CustOpt>[]> => {
    const res = await fetch(`${API_BASE}/api/v1/service-center/mrm110/obss-customers?search=${encodeURIComponent(q)}`)
    if (!res.ok) return []
    const d = await res.json()
    const arr: CustOpt[] = Array.isArray(d.items) ? d.items : []
    return arr.map((c) => ({ key: c.code, code: fmtCustCode(c.code), label: c.name, sublabel: c.en_name || "", raw: c }))
  }, [])

  const cnTotalPages = Math.max(1, Math.ceil(creditNotes.length / PAGE_SIZE))
  const invTotalPages = Math.max(1, Math.ceil(invoices.length / PAGE_SIZE))
  const pagedCN = useMemo(() => creditNotes.slice((cnPage - 1) * PAGE_SIZE, cnPage * PAGE_SIZE), [creditNotes, cnPage])
  const pagedInv = useMemo(() => invoices.slice((invPage - 1) * PAGE_SIZE, invPage * PAGE_SIZE), [invoices, invPage])

  const canMatch = Boolean(selectedCN && selectedInv && selectedCN.customer_code === selectedInv.customer_code)
  const LBL = "text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap"
  const SEL = "h-7 flex-1 min-w-0 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"

  return (
    <div className="flex flex-col h-full overflow-hidden bg-slate-50 dark:bg-slate-950 text-xs">
      <div className="shrink-0 px-4 py-2 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-2">
        <h1 className="text-sm font-bold text-slate-900 dark:text-slate-100">จับคู่ตัดยอดเครดิตโน้ตล่วงหน้า</h1>
        {nextMatchNo && (
          <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
            เลขที่ตัดยอดถัดไป: <strong className="text-red-700 dark:text-red-400">{nextMatchNo}</strong>
          </span>
        )}
      </div>

      <div className="shrink-0 px-4 py-2 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <label className={LBL}>บริษัท</label>
            <select value={companyCode} onChange={(e) => { setCompanyCode(e.target.value); setBranchCode("00") }} className={SEL}>
              {options.companies.map((c) => <option key={c.code} value={c.code}>{c.code} — {c.name}</option>)}
            </select>
          </div>
          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <label className={LBL}>สาขา</label>
            <select value={branchCode} onChange={(e) => setBranchCode(e.target.value)} className={SEL}>
              {options.branches.filter((b) => !b.company_code || b.company_code === companyCode).map((b) => (
                <option key={`${b.company_code}-${b.code}`} value={b.code}>{b.code} — {b.name}</option>
              ))}
            </select>
          </div>
          <div className="md:col-span-4 flex items-center gap-2 min-w-0">
            <label className={LBL}>รหัสลูกค้า</label>
            <AS400LiveSearchInput<CustOpt>
              value={customerCode}
              onChange={(v) => { setCustomerCode(v); if (!v.trim()) setCustomerInfo(null) }}
              onSelect={(opt) => { setCustomerCode(opt.raw.code); setCustomerInfo(opt.raw) }}
              fetchOptions={fetchCustLive}
              onOpenLookup={() => { setCustQuery(""); setCustTypeFilter("ALL"); setCustModalOpen(true) }}
              maxLength={7}
              wrapperClassName="w-32 shrink-0"
              inputClassName="h-7 font-mono"
            />
            <span className="flex-1 min-w-0 truncate text-slate-700 dark:text-slate-200 font-medium">
              {customerInfo?.name || "ทั้งหมด"}
            </span>
          </div>
          <div className="md:col-span-2 flex items-center justify-end">
            <button type="button" onClick={fetchData} className="h-7 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 text-xs font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1 cursor-pointer">
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              <span>ดึงข้อมูล (F5)</span>
            </button>
          </div>
        </div>
      </div>

      {customerInfo && (
        <div className="shrink-0 mx-3 mt-2 px-3 py-2 rounded border border-blue-200 dark:border-blue-800 bg-blue-50/50 dark:bg-blue-950/30 grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-1 text-[11px] text-slate-700 dark:text-slate-200">
          <div className="md:col-span-6"><span className="text-slate-500 dark:text-slate-400">ลูกค้า:</span> <strong className="font-mono text-red-700 dark:text-red-400">{fmtCustCode(customerInfo.code)}</strong> <strong>{customerInfo.name}</strong></div>
          <div className="md:col-span-6"><span className="text-slate-500 dark:text-slate-400">ชื่ออังกฤษ:</span> <strong>{customerInfo.en_name || "-"}</strong></div>
          <div className="md:col-span-12"><span className="text-slate-500 dark:text-slate-400">ที่อยู่:</span> {[customerInfo.addr1, customerInfo.addr2].filter(Boolean).join(" ") || "-"}</div>
        </div>
      )}

      <div className="flex-1 overflow-auto p-3 space-y-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden">
          <div className="px-3 py-1.5 bg-emerald-50/70 dark:bg-emerald-950/40 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between text-xs font-bold text-emerald-900 dark:text-emerald-200">
            <span>1. รายการเครดิตโน้ตคงเหลือ ({creditNotes.length})</span>
            <div className="flex items-center gap-1.5 font-normal text-[11px]">
              <span>หน้า {cnPage}/{cnTotalPages}</span>
              <button type="button" disabled={cnPage <= 1} onClick={() => setCnPage((p) => Math.max(1, p - 1))} className="h-6 px-1.5 rounded border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-900 disabled:opacity-40 cursor-pointer"><ChevronLeft className="w-3 h-3" /></button>
              <button type="button" disabled={cnPage >= cnTotalPages} onClick={() => setCnPage((p) => Math.min(cnTotalPages, p + 1))} className="h-6 px-1.5 rounded border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-900 disabled:opacity-40 cursor-pointer"><ChevronRight className="w-3 h-3" /></button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-b border-slate-200 dark:border-slate-700">
                <tr>
                  <th className="py-1.5 px-2 text-left">เลขที่เครดิตโน้ต</th>
                  <th className="py-1.5 px-2 text-center">วันที่</th>
                  <th className="py-1.5 px-2 text-left">แผนก</th>
                  <th className="py-1.5 px-2 text-left">ลูกค้า</th>
                  <th className="py-1.5 px-2 text-right">ก่อน VAT</th>
                  <th className="py-1.5 px-2 text-right">VAT</th>
                  <th className="py-1.5 px-2 text-right">ยอดรวม</th>
                  <th className="py-1.5 px-2 text-right">คงเหลือ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {loading ? (
                  <tr><td colSpan={8} className="py-6 text-center text-slate-500"><Loader2 className="w-4 h-4 animate-spin inline mr-1" />กำลังโหลด...</td></tr>
                ) : pagedCN.length === 0 ? (
                  <tr><td colSpan={8} className="py-6 text-center text-slate-400">ไม่พบเครดิตโน้ตคงเหลือ</td></tr>
                ) : pagedCN.map((cn) => {
                  const active = selectedCN?.doc_no === cn.doc_no && selectedCN?.seq === cn.seq
                  return (
                    <tr key={`${cn.doc_no}-${cn.seq}`} onClick={() => setSelectedCN(cn)} className={`cursor-pointer ${active ? "bg-emerald-100/80 dark:bg-emerald-950/60 font-semibold" : "hover:bg-slate-50 dark:hover:bg-slate-800/60"}`}>
                      <td className="py-1.5 px-2 font-mono text-emerald-700 dark:text-emerald-400">{cn.doc_no}</td>
                      <td className="py-1.5 px-2 text-center font-mono">{cn.doc_date}</td>
                      <td className="py-1.5 px-2">{cn.department_code} {cn.department_name !== cn.department_code ? cn.department_name : ""}</td>
                      <td className="py-1.5 px-2">{cn.customer_code} {cn.customer_name}</td>
                      <td className="py-1.5 px-2 text-right font-mono">{fmtMoney(cn.before_vat || 0)}</td>
                      <td className="py-1.5 px-2 text-right font-mono">{fmtMoney(cn.vat_amt || 0)}</td>
                      <td className="py-1.5 px-2 text-right font-mono">{fmtMoney(cn.amount)}</td>
                      <td className="py-1.5 px-2 text-right font-mono font-bold text-emerald-700 dark:text-emerald-400">{fmtMoney(cn.balance)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden">
          <div className="px-3 py-1.5 bg-blue-50/70 dark:bg-blue-950/40 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between text-xs font-bold text-blue-900 dark:text-blue-200">
            <span>2. รายการใบแจ้งหนี้ค้างชำระ ({invoices.length})</span>
            <div className="flex items-center gap-1.5 font-normal text-[11px]">
              <span>หน้า {invPage}/{invTotalPages}</span>
              <button type="button" disabled={invPage <= 1} onClick={() => setInvPage((p) => Math.max(1, p - 1))} className="h-6 px-1.5 rounded border border-blue-300 dark:border-blue-700 bg-white dark:bg-slate-900 disabled:opacity-40 cursor-pointer"><ChevronLeft className="w-3 h-3" /></button>
              <button type="button" disabled={invPage >= invTotalPages} onClick={() => setInvPage((p) => Math.min(invTotalPages, p + 1))} className="h-6 px-1.5 rounded border border-blue-300 dark:border-blue-700 bg-white dark:bg-slate-900 disabled:opacity-40 cursor-pointer"><ChevronRight className="w-3 h-3" /></button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-b border-slate-200 dark:border-slate-700">
                <tr>
                  <th className="py-1.5 px-2 text-left">เลขที่ใบแจ้งหนี้</th>
                  <th className="py-1.5 px-2 text-center">วันที่</th>
                  <th className="py-1.5 px-2 text-left">แผนก</th>
                  <th className="py-1.5 px-2 text-left">ลูกค้า</th>
                  <th className="py-1.5 px-2 text-center">สกุลเงิน</th>
                  <th className="py-1.5 px-2 text-right">อัตรา</th>
                  <th className="py-1.5 px-2 text-right">ยอดใบแจ้งหนี้</th>
                  <th className="py-1.5 px-2 text-right">ค้างชำระ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {loading ? (
                  <tr><td colSpan={8} className="py-6 text-center text-slate-500"><Loader2 className="w-4 h-4 animate-spin inline mr-1" />กำลังโหลด...</td></tr>
                ) : pagedInv.length === 0 ? (
                  <tr><td colSpan={8} className="py-6 text-center text-slate-400">ไม่พบใบแจ้งหนี้ค้างชำระ</td></tr>
                ) : pagedInv.map((inv) => {
                  const active = selectedInv?.doc_no === inv.doc_no
                  return (
                    <tr key={inv.doc_no} onClick={() => setSelectedInv(inv)} className={`cursor-pointer ${active ? "bg-blue-100/80 dark:bg-blue-950/60 font-semibold" : "hover:bg-slate-50 dark:hover:bg-slate-800/60"}`}>
                      <td className="py-1.5 px-2 font-mono text-blue-700 dark:text-blue-400">{inv.doc_no}</td>
                      <td className="py-1.5 px-2 text-center font-mono">{inv.doc_date}</td>
                      <td className="py-1.5 px-2">{inv.department_code} {inv.department_name !== inv.department_code ? inv.department_name : ""}</td>
                      <td className="py-1.5 px-2">{inv.customer_code} {inv.customer_name}</td>
                      <td className="py-1.5 px-2 text-center font-mono">{inv.currency || "BHT"}</td>
                      <td className="py-1.5 px-2 text-right font-mono">{(inv.rate || 1).toFixed(4)}</td>
                      <td className="py-1.5 px-2 text-right font-mono">{fmtMoney(inv.amount)}</td>
                      <td className="py-1.5 px-2 text-right font-mono font-bold text-blue-700 dark:text-blue-400">{fmtMoney(inv.balance)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="shrink-0 px-4 py-2 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="h-7 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>กลับหน้าประวัติ (F12)</span>
        </button>
        <button
          type="button"
          disabled={!canMatch}
          onClick={() => setMatchOpen(true)}
          className="h-7 px-3.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
        >
          <Link2 className="w-3.5 h-3.5" />
          <span>ยืนยันจับคู่ตัดยอด</span>
        </button>
      </div>

      <Mrm250MatchModal
        open={matchOpen}
        creditNote={selectedCN}
        invoice={selectedInv}
        onClose={() => setMatchOpen(false)}
        onMatched={(matchDocNo) => {
          setMatchOpen(false)
          onMatched(matchDocNo)
        }}
      />

      {custModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-3">
          <div role="dialog" aria-modal="true" className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-2xl w-full max-w-2xl overflow-hidden text-xs">
            <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">เลือกลูกค้า</h3>
                <input
                  type="text"
                  autoFocus
                  value={custQuery}
                  onChange={(e) => setCustQuery(e.target.value)}
                  className="h-7 w-60 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">ประเภทลูกค้า:</span>
                {([
                  ["ALL", "ทั้งหมด"],
                  ["1", "1 — บุคคลธรรมดา"],
                  ["2", "2 — บริษัท / นิติบุคคล"],
                ] as const).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setCustTypeFilter(val)}
                    className={`h-6 px-2.5 rounded-full text-[11px] font-semibold border cursor-pointer ${
                      custTypeFilter === val
                        ? "bg-blue-600 text-white border-blue-600"
                        : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div className="max-h-72 overflow-auto divide-y divide-slate-100 dark:divide-slate-800">
              {custResults.map((c) => (
                <div
                  key={c.code}
                  onClick={() => { setCustomerCode(c.code); setCustomerInfo(c); setCustModalOpen(false) }}
                  className="px-4 py-2 hover:bg-blue-50/50 dark:hover:bg-slate-800 cursor-pointer flex gap-3"
                >
                  <span className="font-mono font-bold text-red-700 dark:text-red-400 w-24 shrink-0">{fmtCustCode(c.code)}</span>
                  <span className="text-slate-900 dark:text-slate-100">{c.name}</span>
                </div>
              ))}
              {custResults.length === 0 && (
                <div className="py-6 text-center text-slate-400">ไม่พบข้อมูลลูกค้า</div>
              )}
            </div>
            <div className="px-4 py-2 bg-slate-50 dark:bg-slate-800 border-t border-slate-200 dark:border-slate-700 flex justify-end">
              <button type="button" onClick={() => setCustModalOpen(false)} className="h-7 px-3 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs font-semibold cursor-pointer">
                ปิด (Esc)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
