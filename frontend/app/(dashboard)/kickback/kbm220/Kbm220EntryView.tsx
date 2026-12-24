"use client"

import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { AS400AmountInput } from "@/components/ui/as400-amount-input"
import { Badge } from "@/components/ui/badge"
import { AlertCircle, Plus, Save, Search, Trash2 } from "lucide-react"
import { kbFetch, fmtMoney, KbOptionsResponse, todayDmy } from "../_shared/kb-utils"
import { KbLookupModal, LookupKind } from "../_shared/KbLookupModal"

interface PendingRv {
  adv_year_yy: number
  adv_rv_no: number
  adv_date_dmy: string
  dept_code: string
  bank_code: string
  payin_type: string
  line_count: number
  total_amount: number
  ref_docs: string
}

interface GlLine {
  seq_no: number
  prefix: string
  account_code: string
  account_name: string
  dcr: "D" | "C"
  amount: string
  narration: string
  link?: string
}

export function Kbm220EntryView({
  opts,
  initialDetail,
  onCancelBack,
  onSaved,
}: {
  opts: KbOptionsResponse | null
  initialDetail: any | null
  onCancelBack: () => void
  onSaved: () => void
}) {
  const isEdit = Boolean(initialDetail)
  const readOnly = Boolean(initialDetail && !initialDetail.is_editable)

  const [companyCode, setCompanyCode] = useState(initialDetail?.company_code || "99")
  const [branchCode, setBranchCode] = useState(initialDetail?.branch_code || "00")
  const [docNo, setDocNo] = useState<number>(initialDetail?.doc_no || 0)
  const [docDate, setDocDate] = useState(initialDetail?.doc_date_dmy || todayDmy())
  const [customerCode, setCustomerCode] = useState(initialDetail?.customer_code || "2300010")
  const [customerName, setCustomerName] = useState(initialDetail?.customer_name || "")
  const [kbType, setKbType] = useState(initialDetail?.kb_type || "1")
  const [chequeNo, setChequeNo] = useState(initialDetail?.cheque_no || "")
  const [chequeDate, setChequeDate] = useState(initialDetail?.cheque_date_dmy || todayDmy())
  const [narration, setNarration] = useState("")

  const [pendingList, setPendingList] = useState<PendingRv[]>([])
  const [selectedRv, setSelectedRv] = useState<PendingRv | null>(null)
  const [glLines, setGlLines] = useState<GlLine[]>(
    (initialDetail?.gl_lines || []).map((g: any) => ({ ...g, amount: String(g.amount) }))
  )
  const [hasWht, setHasWht] = useState(false)
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [lookupKind, setLookupKind] = useState<LookupKind | null>(null)
  const [glTargetIdx, setGlTargetIdx] = useState<number | null>(null)

  useEffect(() => {
    if (isEdit) return
    kbFetch<{ next_doc_no: number }>(
      `/kbm220/next-no?company_code=${companyCode}&branch_code=${branchCode}&doc_date=${encodeURIComponent(docDate)}`
    )
      .then((r) => setDocNo(r.next_doc_no))
      .catch(() => null)
  }, [isEdit, companyCode, branchCode, docDate])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F12") {
        e.preventDefault()
        if (lookupKind) setLookupKind(null)
        else onCancelBack()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [lookupKind, onCancelBack])

  useEffect(() => {
    if (isEdit || !customerCode.trim()) return
    kbFetch<{ items: PendingRv[] }>(
      `/kbm220/pending-rv?company_code=${companyCode}&branch_code=${branchCode}&customer_code=${encodeURIComponent(customerCode.trim())}&kb_type=${kbType}`
    )
      .then((res) => {
        setPendingList(res.items || [])
        setSelectedRv(null)
        setGlLines([])
      })
      .catch(() => setPendingList([]))
  }, [isEdit, companyCode, branchCode, customerCode, kbType])

  const handleSelectRv = async (rv: PendingRv) => {
    setSelectedRv(rv)
    setErr(null)
    try {
      const res = await kbFetch<{ lines: any[]; has_wht: boolean }>(
        `/kbm220/preview-gl?adv_year=${rv.adv_year_yy}&company_code=${companyCode}&branch_code=${branchCode}&adv_rv_no=${rv.adv_rv_no}&bank_code=${encodeURIComponent(rv.bank_code || "")}`
      )
      setGlLines((res.lines || []).map((g) => ({ ...g, amount: String(g.amount) })))
      setHasWht(Boolean(res.has_wht))
    } catch (e: any) {
      setErr(e.message)
    }
  }

  const totalDr = glLines.filter((l) => l.dcr === "D").reduce((s, l) => s + Number(l.amount || 0), 0)
  const totalCr = glLines.filter((l) => l.dcr === "C").reduce((s, l) => s + Number(l.amount || 0), 0)

  const handleSave = async () => {
    if (!selectedRv && !isEdit) {
      setErr("กรุณาเลือกใบเสร็จรับเงินล่วงหน้าที่ต้องการยืนยันรับเงินจริง")
      return
    }
    setSaving(true)
    setErr(null)
    try {
      await kbFetch("/kbm220", {
        method: "POST",
        body: JSON.stringify({
          is_edit: isEdit,
          doc_no: docNo,
          company_code: companyCode,
          branch_code: branchCode,
          customer_code: customerCode.trim(),
          adv_year_yy: selectedRv?.adv_year_yy || initialDetail?.year_yy,
          adv_rv_no: selectedRv?.adv_rv_no || 0,
          cheque_no: chequeNo.trim(),
          cheque_date: chequeDate,
          doc_date: docDate,
          narration: narration.trim(),
          gl_lines: glLines.map((l) => ({ ...l, amount: Number(l.amount) || 0 })),
        }),
      })
      onSaved()
    } catch (e: any) {
      setErr(e.message || "ไม่สามารถบันทึกการรับเงินจริงได้")
    } finally {
      setSaving(false)
    }
  }

  const branches = opts?.branches.filter((b) => b.code.startsWith(companyCode)) || []


  return (
    <div className="h-[calc(100vh-52px)] flex flex-col bg-slate-50">
      <div className="flex-1 overflow-auto p-3 space-y-3">
        <div className="bg-white border rounded-md px-3.5 py-2.5 space-y-2">
          <div className="flex items-center justify-between border-b pb-1.5">
            <h2 className="text-xs font-bold text-slate-900">
              1. ข้อมูลใบสำคัญรับเงินจริง {isEdit ? `(เลขที่ ${docNo})` : `(เลขที่ถัดไป: ${docNo})`}
            </h2>
            {hasWht && (
              <Badge variant="outline" className="bg-amber-50 text-amber-800 border-amber-200 text-[11px]">
                มีรายการภาษีหัก ณ ที่จ่าย (สร้างข้อมูลภาษีหัก ณ ที่จ่ายอัตโนมัติ)
              </Badge>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-x-4 gap-y-2 text-xs">
            <div className="flex items-center gap-2">
              <span className="w-24 shrink-0 font-semibold text-slate-600">บริษัท</span>
              <select value={companyCode} onChange={(e) => setCompanyCode(e.target.value)} disabled={isEdit} className="h-7 flex-1 border rounded px-2 text-xs bg-white disabled:bg-slate-100">
                {(opts?.companies || [{ code: "99", name_th: "บ.ระยองอีซูซุเซลส์ จก." }]).map((c) => (
                  <option key={c.code} value={c.code}>{c.code} — {c.name_th}</option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-24 shrink-0 font-semibold text-slate-600">สาขา</span>
              <select value={branchCode} onChange={(e) => setBranchCode(e.target.value)} disabled={isEdit} className="h-7 flex-1 border rounded px-2 text-xs bg-white disabled:bg-slate-100">
                {branches.map((b) => (
                  <option key={b.code} value={b.code.slice(-2)}>{b.code.slice(-2)} — {b.name_th}</option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-24 shrink-0 font-semibold text-slate-600">วันที่รับเงินจริง</span>
              <Input value={docDate} onChange={(e) => setDocDate(e.target.value)} disabled={isEdit} className="h-7 flex-1 font-mono" />
            </div>

            <div className="md:col-span-2 flex items-center gap-2">
              <span className="w-24 shrink-0 font-semibold text-slate-600">ลูกค้า *</span>
              <Input
                value={customerName ? `${customerCode} — ${customerName}` : customerCode}
                onChange={(e) => { setCustomerCode(e.target.value); setCustomerName("") }}
                disabled={isEdit}
                className="h-7 flex-1"
              />
              {!isEdit && (
                <Button type="button" size="sm" onClick={() => setLookupKind("customer")} className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white">
                  <Search className="w-3.5 h-3.5 mr-1" /> ค้นหา
                </Button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <span className="w-24 shrink-0 font-semibold text-slate-600">ประเภทเงินจ่ายคืน</span>
              <select value={kbType} onChange={(e) => setKbType(e.target.value)} disabled={isEdit} className="h-7 flex-1 border rounded px-2 text-xs bg-white disabled:bg-slate-100">
                {(opts?.kb_types || []).map((t) => (
                  <option key={t.code} value={t.code}>{t.label}</option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              <span className="w-24 shrink-0 font-semibold text-slate-600">เลขที่เช็ค / อ้างอิง *</span>
              <Input value={chequeNo} onChange={(e) => setChequeNo(e.target.value)} disabled={readOnly} className="h-7 flex-1 font-mono" />
            </div>
            <div className="flex items-center gap-2">
              <span className="w-24 shrink-0 font-semibold text-slate-600">วันที่เช็ค *</span>
              <Input value={chequeDate} onChange={(e) => setChequeDate(e.target.value)} disabled={readOnly} placeholder="วว/ดด/ปป" className="h-7 flex-1 font-mono" />
            </div>
            <div className="flex items-center gap-2">
              <span className="w-24 shrink-0 font-semibold text-slate-600">คำอธิบายบัญชี</span>
              <Input value={narration} onChange={(e) => setNarration(e.target.value)} disabled={readOnly} className="h-7 flex-1" />
            </div>
          </div>

          {err && (
            <div className="mt-1.5 rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs text-rose-700 font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{err}</span>
            </div>
          )}
        </div>

        {/* 2. Pending Advance R.V. List */}
        {!isEdit && (
          <div className="bg-white border rounded-md overflow-hidden">
            <div className="bg-slate-100 px-3.5 py-1.5 border-b text-xs font-bold text-slate-800">
              2. เลือกใบเสร็จรับเงินล่วงหน้าที่รอยืนยันรับเงินจริง ({pendingList.length} ฉบับ)
            </div>
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b text-slate-600 font-semibold">
                <tr>
                  <th className="w-12 text-center px-2 py-1.5">เลือก</th>
                  <th className="text-center px-2 py-1.5">ปี</th>
                  <th className="text-left px-2 py-1.5">เลขที่ใบเสร็จ</th>
                  <th className="text-center px-2 py-1.5">วันที่</th>
                  <th className="text-left px-2 py-1.5">อ้างอิงใบแจ้งหนี้/งวด</th>
                  <th className="text-right px-3 py-1.5">ยอดเงิน (บาท)</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {pendingList.length === 0 ? (
                  <tr><td colSpan={6} className="text-center py-5 text-slate-400">ไม่พบใบเสร็จรับเงินที่รอยืนยัน</td></tr>
                ) : (
                  pendingList.map((rv) => {
                    const active = selectedRv?.adv_rv_no === rv.adv_rv_no && selectedRv?.adv_year_yy === rv.adv_year_yy
                    return (
                      <tr key={`${rv.adv_year_yy}-${rv.adv_rv_no}`} onClick={() => handleSelectRv(rv)} className={`cursor-pointer ${active ? "bg-amber-50 font-semibold" : "hover:bg-slate-50"}`}>
                        <td className="text-center px-2 py-1.5"><input type="radio" checked={active} onChange={() => handleSelectRv(rv)} /></td>
                        <td className="px-2 py-1.5 text-center font-mono">{rv.adv_year_yy}</td>
                        <td className="px-2 py-1.5 font-mono">{rv.adv_rv_no}</td>
                        <td className="px-2 py-1.5 text-center font-mono">{rv.adv_date_dmy}</td>
                        <td className="px-2 py-1.5 font-mono text-slate-600">{rv.ref_docs}</td>
                        <td className="px-3 py-1.5 text-right font-mono">{fmtMoney(rv.total_amount)}</td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* 3. GL Entries */}
        <div className="bg-white border rounded-md overflow-hidden">
          <div className="bg-slate-100 px-3.5 py-1.5 border-b text-xs font-bold text-slate-800 flex items-center justify-between">
            <span>3. รายการลงสมุดบัญชีรับเงินจริง (เดบิต {fmtMoney(totalDr)} / เครดิต {fmtMoney(totalCr)})</span>
            {!readOnly && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => setGlLines((p) => [...p, { seq_no: p.length + 1, prefix: `${branchCode}01`, account_code: "", account_name: "", dcr: "D", amount: "0", narration: "" }])}
                className="h-6 text-xs"
              >
                <Plus className="w-3 h-3 mr-1" /> เพิ่มบรรทัด
              </Button>
            )}
          </div>
          <table className="w-full text-xs">
            <thead className="bg-slate-50 border-b text-slate-600 font-semibold">
              <tr>
                <th className="px-2 py-1.5 w-24">สาขา-แผนก</th>
                <th className="px-2 py-1.5 w-44">รหัสบัญชี</th>
                <th className="px-2 py-1.5 w-20">ฝั่ง</th>
                <th className="px-2 py-1.5 w-32 text-right">จำนวนเงิน</th>
                <th className="px-2 py-1.5">คำอธิบายรายการ</th>
                {!readOnly && <th className="w-10"></th>}
              </tr>
            </thead>
            <tbody className="divide-y">
              {glLines.length === 0 ? (
                <tr><td colSpan={6} className="text-center py-4 text-slate-400">เลือกใบเสร็จด้านบนเพื่อดึงคู่บัญชีอัตโนมัติ</td></tr>
              ) : (
                glLines.map((ln, idx) => (
                  <tr key={idx}>
                    <td className="px-2 py-1"><Input value={ln.prefix} onChange={(e) => setGlLines((p) => p.map((x, i) => (i === idx ? { ...x, prefix: e.target.value } : x)))} disabled={readOnly} className="h-7 text-xs font-mono" /></td>
                    <td className="px-2 py-1">
                      <div className="flex items-center gap-1">
                        <Input value={ln.account_code} onChange={(e) => setGlLines((p) => p.map((x, i) => (i === idx ? { ...x, account_code: e.target.value } : x)))} disabled={readOnly} className="h-7 text-xs font-mono" />
                        {!readOnly && (
                          <Button type="button" size="sm" variant="outline" onClick={() => { setGlTargetIdx(idx); setLookupKind("gl-account") }} className="h-7 px-1.5"><Search className="w-3 h-3" /></Button>
                        )}
                      </div>
                    </td>
                    <td className="px-2 py-1">
                      <select value={ln.dcr} onChange={(e) => setGlLines((p) => p.map((x, i) => (i === idx ? { ...x, dcr: e.target.value as "D" | "C" } : x)))} disabled={readOnly} className="h-7 w-full border rounded px-1 text-xs bg-white">
                        <option value="D">เดบิต</option>
                        <option value="C">เครดิต</option>
                      </select>
                    </td>
                    <td className="px-2 py-1"><AS400AmountInput value={parseFloat(ln.amount) || 0} onChange={(val) => setGlLines((p) => p.map((x, i) => (i === idx ? { ...x, amount: String(val) } : x)))} disabled={readOnly} className="h-7 text-xs text-right font-mono" /></td>
                    <td className="px-2 py-1"><Input value={ln.narration} onChange={(e) => setGlLines((p) => p.map((x, i) => (i === idx ? { ...x, narration: e.target.value } : x)))} disabled={readOnly} className="h-7 text-xs" /></td>
                    {!readOnly && (
                      <td className="px-1 text-center"><Button variant="ghost" size="sm" onClick={() => setGlLines((p) => p.filter((_, i) => i !== idx))} className="h-6 px-1 text-rose-600"><Trash2 className="w-3.5 h-3.5" /></Button></td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="bg-white border-t px-4 py-2 shrink-0 flex items-center justify-end gap-2">
        {!readOnly && (
          <Button size="sm" onClick={handleSave} disabled={saving} className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold">
            <Save className="w-3.5 h-3.5 mr-1" />
            {saving ? "กำลังบันทึก..." : "ยืนยันบันทึกการรับเงินจริง"}
          </Button>
        )}
        <Button variant="outline" size="sm" onClick={onCancelBack} className="h-7 text-xs font-semibold">
          กลับหน้ารายการ (F12)
        </Button>
      </div>

      <KbLookupModal
        open={lookupKind !== null}
        kind={lookupKind || "customer"}
        companyCode={companyCode}
        onClose={() => setLookupKind(null)}
        onSelect={(item) => {
          if (lookupKind === "customer") {
            setCustomerCode(item.code)
            setCustomerName(item.name_th)
          } else if (lookupKind === "gl-account" && glTargetIdx !== null) {
            setGlLines((p) => p.map((x, i) => (i === glTargetIdx ? { ...x, account_code: item.code, account_name: item.name_th } : x)))
          }
        }}
      />
    </div>
  )
}
