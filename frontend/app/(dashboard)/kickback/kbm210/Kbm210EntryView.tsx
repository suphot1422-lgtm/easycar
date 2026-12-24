"use client"

import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { AS400AmountInput } from "@/components/ui/as400-amount-input"
import { AlertCircle, CheckSquare, Plus, Save, Search, Trash2 } from "lucide-react"
import { kbFetch, fmtMoney, KbOptionsResponse, todayDmy } from "../_shared/kb-utils"
import { KbLookupModal, LookupKind } from "../_shared/KbLookupModal"

interface OpenArRow {
  year_yy: number
  company_code: string
  branch_code: string
  dept_code: string
  doc_code: string
  doc_no: string
  doc_date_dmy: string
  orig_amount: number
  balance_amount: number
  selected?: boolean
  receive_amount?: string
}

interface GlLine {
  seq_no: number
  prefix: string
  account_code: string
  account_name: string
  dcr: "D" | "C"
  amount: string
  narration: string
  link: string
}

interface Kbm210EntryProps {
  opts: KbOptionsResponse | null
  initialDetail: any | null
  onCancelBack: () => void
  onSaved: () => void
}

export function Kbm210EntryView({ opts, initialDetail, onCancelBack, onSaved }: Kbm210EntryProps) {
  const isEdit = Boolean(initialDetail)
  const readOnly = Boolean(initialDetail && !initialDetail.is_editable)

  const [companyCode, setCompanyCode] = useState(initialDetail?.company_code || "99")
  const [branchCode, setBranchCode] = useState(initialDetail?.branch_code || "00")
  const [docNo, setDocNo] = useState<number>(initialDetail?.doc_no || 0)
  const [docDate, setDocDate] = useState(initialDetail?.doc_date_dmy || todayDmy())
  const [dueDate, setDueDate] = useState(initialDetail?.due_date_dmy || "")
  const [customerCode, setCustomerCode] = useState(initialDetail?.customer_code || "2300010")
  const [customerName, setCustomerName] = useState(initialDetail?.customer_name || "")
  const [kbType, setKbType] = useState(initialDetail?.kb_type || "1")
  const [bankCode, setBankCode] = useState(initialDetail?.bank_code || "002")
  const [payinType, setPayinType] = useState(initialDetail?.payin_type || "L")
  const [whtFlag, setWhtFlag] = useState("Y")
  const [whtPct, setWhtPct] = useState(String(opts?.wht_pct || 3))

  const [openAr, setOpenAr] = useState<OpenArRow[]>([])
  const [glLines, setGlLines] = useState<GlLine[]>(
    (initialDetail?.gl_lines || []).map((g: any) => ({ ...g, amount: String(g.amount) }))
  )
  const [loadingAr, setLoadingAr] = useState(false)
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [lookupKind, setLookupKind] = useState<LookupKind | null>(null)
  const [glTargetIdx, setGlTargetIdx] = useState<number | null>(null)

  useEffect(() => {
    if (isEdit) return
    kbFetch<{ next_doc_no: number }>(
      `/kbm210/next-no?company_code=${companyCode}&branch_code=${branchCode}&doc_date=${encodeURIComponent(docDate)}`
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

  const loadOpenAr = async () => {
    if (!customerCode.trim()) return
    setLoadingAr(true)
    setErr(null)
    try {
      const res = await kbFetch<{ items: OpenArRow[] }>(
        `/kbm210/open-ar?company_code=${companyCode}&branch_code=${branchCode}&customer_code=${encodeURIComponent(customerCode.trim())}&kb_type=${kbType}`
      )
      setOpenAr(
        (res.items || []).map((it) => ({ ...it, selected: false, receive_amount: String(it.balance_amount) }))
      )
    } catch (e: any) {
      setErr(e.message || "ไม่สามารถดึงรายการตั้งลูกหนี้ค้างรับได้")
    } finally {
      setLoadingAr(false)
    }
  }

  useEffect(() => {
    if (!isEdit) loadOpenAr()
  }, [isEdit, companyCode, branchCode, customerCode, kbType])

  const selectedAllocs = isEdit
    ? (initialDetail?.allocations || []).map((a: any) => ({
        year_yy: a.year_yy,
        ar_branch_code: branchCode,
        dept_code: a.dept_code,
        doc_no: a.doc_no,
        ref_date: a.ref_date_dmy,
        receive_amount: Number(a.receive_amount || 0),
      }))
    : openAr
        .filter((r) => r.selected && Number(r.receive_amount || 0) !== 0)
        .map((r) => ({
          year_yy: r.year_yy,
          ar_branch_code: r.branch_code,
          dept_code: r.dept_code,
          doc_no: r.doc_no,
          ref_date: r.doc_date_dmy,
          receive_amount: Number(r.receive_amount || 0),
        }))

  const handleGenerateGl = async (customAllocs?: any[]) => {
    const allocs = customAllocs || selectedAllocs
    if (!allocs.length) {
      setErr("กรุณาเลือกรายการตั้งลูกหนี้อย่างน้อย 1 รายการก่อนคำนวณบัญชี")
      return
    }
    setErr(null)
    try {
      const res = await kbFetch<{ lines: any[] }>("/kbm210/preview-gl", {
        method: "POST",
        body: JSON.stringify({
          company_code: companyCode,
          branch_code: branchCode,
          customer_code: customerCode.trim(),
          kb_type: kbType,
          bank_code: bankCode,
          wht_flag: whtFlag,
          wht_pct: Number(whtPct) || 0,
          allocations: allocs,
        }),
      })
      setGlLines((res.lines || []).map((g) => ({ ...g, amount: String(g.amount) })))
    } catch (e: any) {
      setErr(e.message)
    }
  }

  const handleSelectAllF24 = () => {
    const next = openAr.map((r) => ({ ...r, selected: true, receive_amount: String(r.balance_amount) }))
    setOpenAr(next)
    const allocs = next.map((r) => ({
      year_yy: r.year_yy,
      ar_branch_code: r.branch_code,
      dept_code: r.dept_code,
      doc_no: r.doc_no,
      ref_date: r.doc_date_dmy,
      receive_amount: Number(r.balance_amount || 0),
    }))
    handleGenerateGl(allocs)
  }

  const totalRec = selectedAllocs.reduce((s: number, a: any) => s + Number(a.receive_amount || 0), 0)
  const totalDr = glLines.filter((l) => l.dcr === "D").reduce((s, l) => s + Number(l.amount || 0), 0)
  const totalCr = glLines.filter((l) => l.dcr === "C").reduce((s, l) => s + Number(l.amount || 0), 0)

  const handleSave = async () => {
    if (!selectedAllocs.length) {
      setErr("กรุณาเลือกรายการตั้งลูกหนี้อย่างน้อย 1 รายการ")
      return
    }
    setSaving(true)
    setErr(null)
    try {
      await kbFetch("/kbm210", {
        method: "POST",
        body: JSON.stringify({
          is_edit: isEdit,
          doc_no: docNo,
          company_code: companyCode,
          branch_code: branchCode,
          customer_code: customerCode.trim(),
          kb_type: kbType,
          bank_code: bankCode,
          payin_type: payinType,
          wht_flag: whtFlag,
          wht_pct: Number(whtPct) || 0,
          doc_date: docDate,
          due_date: dueDate,
          receive_all: true,
          allocations: selectedAllocs,
          gl_lines: glLines.length
            ? glLines.map((l) => ({ ...l, amount: Number(l.amount) || 0 }))
            : undefined,
        }),
      })
      onSaved()
    } catch (e: any) {
      setErr(e.message || "ไม่สามารถบันทึกใบเสร็จรับเงินได้")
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
              1. ข้อมูลหัวใบเสร็จรับเงิน {isEdit ? `(เลขที่ ${docNo})` : `(เลขที่ถัดไป: ${docNo})`}
            </h2>
            {readOnly && <span className="text-[11px] font-bold text-rose-600">ยืนยันรับเงินแล้ว (อ่านอย่างเดียว)</span>}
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
              <span className="w-24 shrink-0 font-semibold text-slate-600">วันที่ใบเสร็จ</span>
              <Input value={docDate} onChange={(e) => setDocDate(e.target.value)} disabled={isEdit} className="h-7 flex-1 font-mono" />
            </div>

            <div className="md:col-span-2 flex items-center gap-2">
              <span className="w-24 shrink-0 font-semibold text-slate-600">รับเงินจาก *</span>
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
              <span className="w-24 shrink-0 font-semibold text-slate-600">ธนาคาร / สมุด</span>
              <select value={bankCode} onChange={(e) => setBankCode(e.target.value)} disabled={readOnly} className="h-7 flex-1 border rounded px-2 text-xs bg-white">
                {(opts?.banks || [{ code: "002", name_th: "เช็คในมือ" }]).map((b) => (
                  <option key={b.code} value={b.code}>{b.code} — {b.name_th}</option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-24 shrink-0 font-semibold text-slate-600">พื้นที่ / ครบกำหนด</span>
              <select value={payinType} onChange={(e) => setPayinType(e.target.value)} disabled={readOnly} className="h-7 w-24 border rounded px-2 text-xs bg-white">
                <option value="L">ในเขต</option>
                <option value="U">ต่างจังหวัด</option>
              </select>
              <Input value={dueDate} onChange={(e) => setDueDate(e.target.value)} disabled={readOnly} placeholder="วว/ดด/ปป" className="h-7 flex-1 font-mono" />
            </div>
            <div className="flex items-center gap-2">
              <span className="w-24 shrink-0 font-semibold text-slate-600">หัก ณ ที่จ่าย</span>
              <select value={whtFlag} onChange={(e) => setWhtFlag(e.target.value)} disabled={readOnly} className="h-7 w-20 border rounded px-2 text-xs bg-white">
                <option value="Y">หัก</option>
                <option value="N">ไม่หัก</option>
              </select>
              <AS400AmountInput value={parseFloat(whtPct) || 0} onChange={(val) => setWhtPct(String(val))} disabled={readOnly || whtFlag === "N"} className="h-7 w-16 text-right font-mono" />
              <span>%</span>
            </div>
          </div>

          {err && (
            <div className="mt-1.5 rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs text-rose-700 font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{err}</span>
            </div>
          )}
        </div>

        {/* 2. Open AR Invoices */}
        <div className="bg-white border rounded-md overflow-hidden">
          <div className="bg-slate-100 px-3.5 py-1.5 border-b text-xs font-bold text-slate-800 flex items-center justify-between">
            <span>2. รายการตั้งลูกหนี้ค้างรับ ({isEdit ? selectedAllocs.length : openAr.length} รายการ)</span>
            {!isEdit && (
              <div className="flex items-center gap-2">
                <Button size="sm" variant="outline" onClick={handleSelectAllF24} disabled={!openAr.length} className="h-6 text-xs">
                  <CheckSquare className="w-3 h-3 mr-1" /> รับทั้งหมด (F24)
                </Button>
                <Button size="sm" onClick={() => handleGenerateGl()} className="h-6 text-xs bg-slate-900 text-white">
                  คำนวณคู่บัญชีอัตโนมัติ
                </Button>
              </div>
            )}
          </div>
          <table className="w-full text-xs">
            <thead className="bg-slate-50 border-b text-slate-600 font-semibold">
              <tr>
                {!isEdit && <th className="w-10 text-center px-2 py-1.5">เลือก</th>}
                <th className="text-center px-2 py-1.5">ปี/สาขา</th>
                <th className="text-left px-2 py-1.5">เลขที่เอกสารตั้งหนี้</th>
                <th className="text-center px-2 py-1.5">วันที่เอกสาร</th>
                <th className="text-right px-2 py-1.5">ยอดคงค้าง</th>
                <th className="text-right px-3 py-1.5 w-36">ยอดรับชำระ</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {isEdit ? (
                selectedAllocs.map((a: any, i: number) => (
                  <tr key={i}>
                    <td className="px-2 py-1.5 text-center font-mono">{a.year_yy}/{branchCode}</td>
                    <td className="px-2 py-1.5 font-mono font-semibold">{a.doc_no}</td>
                    <td className="px-2 py-1.5 text-center font-mono">{a.ref_date}</td>
                    <td className="px-2 py-1.5 text-right font-mono">{fmtMoney(a.receive_amount)}</td>
                    <td className="px-3 py-1.5 text-right font-mono font-bold">{fmtMoney(a.receive_amount)}</td>
                  </tr>
                ))
              ) : loadingAr ? (
                <tr><td colSpan={6} className="text-center py-5 text-slate-400">กำลังโหลดรายการตั้งลูกหนี้...</td></tr>
              ) : openAr.length === 0 ? (
                <tr><td colSpan={6} className="text-center py-5 text-slate-400">ไม่พบรายการตั้งลูกหนี้ค้างรับสำหรับลูกค้ารายนี้</td></tr>
              ) : (
                openAr.map((r, idx) => (
                  <tr key={`${r.year_yy}-${r.branch_code}-${r.doc_no}`} className="hover:bg-slate-50">
                    <td className="text-center px-2 py-1.5">
                      <input
                        type="checkbox"
                        checked={Boolean(r.selected)}
                        onChange={(e) => setOpenAr((prev) => prev.map((it, i) => (i === idx ? { ...it, selected: e.target.checked } : it)))}
                      />
                    </td>
                    <td className="px-2 py-1.5 text-center font-mono">{r.year_yy}/{r.branch_code}</td>
                    <td className="px-2 py-1.5 font-mono font-semibold">{r.doc_no}</td>
                    <td className="px-2 py-1.5 text-center font-mono">{r.doc_date_dmy}</td>
                    <td className="px-2 py-1.5 text-right font-mono">{fmtMoney(r.balance_amount)}</td>
                    <td className="px-3 py-1.5">
                      <AS400AmountInput
                        value={parseFloat(r.receive_amount || "0") || 0}
                        onChange={(val) => setOpenAr((prev) => prev.map((it, i) => (i === idx ? { ...it, selected: true, receive_amount: String(val) } : it)))}
                        className="h-7 text-xs text-right font-mono"
                      />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* 3. Editable GL Entries */}
        <div className="bg-white border rounded-md overflow-hidden">
          <div className="bg-slate-100 px-3.5 py-1.5 border-b text-xs font-bold text-slate-800 flex items-center justify-between">
            <span>3. รายการลงสมุดบัญชีแยกประเภท (ยอดเดบิต {fmtMoney(totalDr)} / เครดิต {fmtMoney(totalCr)})</span>
            {!readOnly && (
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  setGlLines((prev) => [
                    ...prev,
                    { seq_no: prev.length + 1, prefix: `${branchCode}01`, account_code: "", account_name: "", dcr: "D", amount: "0", narration: "", link: "N" },
                  ])
                }
                className="h-6 text-xs"
              >
                <Plus className="w-3 h-3 mr-1" /> เพิ่มบรรทัดบัญชี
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
                <tr><td colSpan={6} className="text-center py-4 text-slate-400">กดคำนวณคู่บัญชีอัตโนมัติหรือบันทึกเพื่อสร้างรายการบัญชี</td></tr>
              ) : (
                glLines.map((ln, idx) => (
                  <tr key={idx}>
                    <td className="px-2 py-1"><Input value={ln.prefix} onChange={(e) => setGlLines((p) => p.map((x, i) => (i === idx ? { ...x, prefix: e.target.value } : x)))} disabled={readOnly} className="h-7 text-xs font-mono" /></td>
                    <td className="px-2 py-1">
                      <div className="flex items-center gap-1">
                        <Input value={ln.account_code} onChange={(e) => setGlLines((p) => p.map((x, i) => (i === idx ? { ...x, account_code: e.target.value } : x)))} disabled={readOnly} className="h-7 text-xs font-mono" />
                        {!readOnly && (
                          <Button type="button" size="sm" variant="outline" onClick={() => { setGlTargetIdx(idx); setLookupKind("gl-account") }} className="h-7 px-1.5">
                            <Search className="w-3 h-3" />
                          </Button>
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
                      <td className="px-1 text-center">
                        <Button variant="ghost" size="sm" onClick={() => setGlLines((p) => p.filter((_, i) => i !== idx))} className="h-6 px-1 text-rose-600"><Trash2 className="w-3.5 h-3.5" /></Button>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="bg-white border-t px-4 py-2 shrink-0 flex items-center justify-between">
        <span className="text-xs font-semibold text-slate-700">
          ยอดรับตามใบเสร็จรวม: <strong className="font-mono text-emerald-700">{fmtMoney(totalRec)}</strong> บาท
        </span>
        <div className="flex items-center gap-2">
          {!readOnly && (
            <Button size="sm" onClick={handleSave} disabled={saving} className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold">
              <Save className="w-3.5 h-3.5 mr-1" />
              {saving ? "กำลังบันทึก..." : "บันทึกใบเสร็จรับเงิน"}
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={onCancelBack} className="h-7 text-xs font-semibold">
            กลับหน้ารายการ (F12)
          </Button>
        </div>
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
