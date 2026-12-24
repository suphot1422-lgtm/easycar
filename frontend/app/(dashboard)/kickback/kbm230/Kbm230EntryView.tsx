"use client"

import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { AS400AmountInput } from "@/components/ui/as400-amount-input"
import { AlertCircle, Save, Search } from "lucide-react"
import { kbFetch, fmtMoney, KbOptionsResponse, todayDmy } from "../_shared/kb-utils"
import { KbLookupModal, LookupKind } from "../_shared/KbLookupModal"
import { Kbm230DetailData } from "./Kbm230PrintModal"

interface Kbm230EntryViewProps {
  opts: KbOptionsResponse | null
  initialDetail: Kbm230DetailData | null
  onCancelBack: () => void
  onSaved: () => void
}

export function Kbm230EntryView({ opts, initialDetail, onCancelBack, onSaved }: Kbm230EntryViewProps) {
  const isEdit = Boolean(initialDetail)
  const readOnly = Boolean(initialDetail && !initialDetail.is_editable)

  const [companyCode, setCompanyCode] = useState(initialDetail?.company_code || "99")
  const [branchCode, setBranchCode] = useState(initialDetail?.branch_code || "00")
  const [deptCode, setDeptCode] = useState(initialDetail?.dept_code || "01")
  const [docCode, setDocCode] = useState(initialDetail?.doc_code || "112")
  const [docNo, setDocNo] = useState<number>(initialDetail?.doc_no || 0)
  const [docDate, setDocDate] = useState(initialDetail?.doc_date_dmy || todayDmy())
  const [shipDate, setShipDate] = useState(initialDetail?.ship_date_dmy || todayDmy())
  const [customerCode, setCustomerCode] = useState(initialDetail?.customer_code || "")
  const [customerName, setCustomerName] = useState(initialDetail?.customer.name || "")
  const [paymentType, setPaymentType] = useState(initialDetail?.payment_type || "S")
  const [creditDays, setCreditDays] = useState(String(initialDetail?.credit_days || 30))
  const [salesmanCode, setSalesmanCode] = useState(initialDetail?.salesman_code || "")
  const [serialNo, setSerialNo] = useState(initialDetail?.serial_no || "")
  const [warehouseCode, setWarehouseCode] = useState(initialDetail?.warehouse_code || "W00")
  const [vatFlag, setVatFlag] = useState(initialDetail?.vat_flag || "Y")
  const [vatType, setVatType] = useState(initialDetail?.vat_type || "2")
  const [remark1, setRemark1] = useState(initialDetail?.remark1 || "")
  const [remark2, setRemark2] = useState(initialDetail?.remark2 || "")
  const [remark3, setRemark3] = useState(initialDetail?.remark3 || "")

  const firstItem = initialDetail?.items?.[0]
  const [productCode, setProductCode] = useState(firstItem?.product_code || "")
  const [productName, setProductName] = useState(firstItem?.product_name || "")
  const [colorCode, setColorCode] = useState(firstItem?.color_code || "")
  const [qty1, setQty1] = useState(String(firstItem?.qty1 ?? 1))
  const [unitPrice1, setUnitPrice1] = useState(String(firstItem?.unit_price1 ?? 0))
  const [discPct, setDiscPct] = useState(String(firstItem?.disc_pct ?? 0))
  const [vatAmount, setVatAmount] = useState(String(initialDetail?.vat_amount ?? 0))
  const [vatTouched, setVatTouched] = useState(Boolean(initialDetail))

  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [lookupKind, setLookupKind] = useState<LookupKind | null>(null)

  useEffect(() => {
    if (isEdit) return
    kbFetch<{ next_doc_no: number }>(
      `/kbm230/next-no?company_code=${companyCode}&branch_code=${branchCode}&doc_code=${docCode}&doc_date=${encodeURIComponent(docDate)}`
    )
      .then((r) => setDocNo(r.next_doc_no))
      .catch(() => null)
  }, [isEdit, companyCode, branchCode, docCode, docDate])

  const netAmount = Number(
    ((Number(qty1) || 0) * (Number(unitPrice1) || 0) * (1 - (Number(discPct) || 0) / 100)).toFixed(2)
  )

  useEffect(() => {
    if (vatTouched) return
    if (vatFlag === "Y") {
      setVatAmount((netAmount * 0.07).toFixed(2))
    } else {
      setVatAmount("0.00")
    }
  }, [netAmount, vatFlag, vatTouched])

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

  const handleSave = async () => {
    setSaving(true)
    setErr(null)
    try {
      await kbFetch("/kbm230", {
        method: "POST",
        body: JSON.stringify({
          is_edit: isEdit,
          doc_no: docNo,
          company_code: companyCode,
          branch_code: branchCode,
          dept_code: deptCode,
          doc_code: docCode,
          doc_date: docDate,
          ship_date: shipDate,
          customer_code: customerCode.trim(),
          payment_type: paymentType,
          credit_days: Number(creditDays) || 30,
          salesman_code: salesmanCode,
          serial_no: serialNo.trim(),
          warehouse_code: warehouseCode,
          vat_flag: vatFlag,
          vat_type: vatType,
          vat_amount: vatFlag === "Y" ? Number(vatAmount) || 0 : 0,
          remark1,
          remark2,
          remark3,
          items: [
            {
              product_code: productCode.trim(),
              color_code: colorCode.trim(),
              qty1: Number(qty1) || 0,
              unit_price1: Number(unitPrice1) || 0,
              disc_pct: Number(discPct) || 0,
            },
          ],
        }),
      })
      onSaved()
    } catch (e: any) {
      setErr(e.message || "ไม่สามารถบันทึกใบแจ้งหนี้ได้")
    } finally {
      setSaving(false)
    }
  }

  const branches = opts?.branches.filter((b) => b.code.startsWith(companyCode)) || []
  const grandTotal = netAmount + (vatFlag === "Y" ? Number(vatAmount) || 0 : 0)

  return (
    <div className="h-[calc(100vh-52px)] flex flex-col bg-slate-50">
      <div className="flex-1 overflow-auto p-3 space-y-3">
        <div className="bg-white border rounded-md px-3.5 py-2.5 space-y-2">
          <div className="flex items-center justify-between border-b pb-1.5">
            <h2 className="text-xs font-bold text-slate-900">
              1. ข้อมูลหัวเอกสารใบแจ้งหนี้ / ใบส่งสินค้า {isEdit ? `(เลขที่ ${docNo})` : `(เลขที่ถัดไป: ${docNo})`}
            </h2>
            {readOnly && <span className="text-[11px] font-bold text-rose-600">เอกสารนี้ถูกรับชำระแล้ว (อ่านอย่างเดียว)</span>}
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
              <span className="w-24 shrink-0 font-semibold text-slate-600">แผนก</span>
              <select value={deptCode} onChange={(e) => setDeptCode(e.target.value)} disabled={readOnly} className="h-7 flex-1 border rounded px-2 text-xs bg-white disabled:bg-slate-100">
                {(opts?.departments || []).map((d) => (
                  <option key={d.code} value={d.code}>{d.code} — {d.name_th}</option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              <span className="w-24 shrink-0 font-semibold text-slate-600">ประเภทเอกสาร</span>
              <select value={docCode} onChange={(e) => setDocCode(e.target.value)} disabled={isEdit} className="h-7 flex-1 border rounded px-2 text-xs bg-white disabled:bg-slate-100">
                <option value="112">112 — ใบส่งสินค้า/แจ้งหนี้ (เงินเชื่อ)</option>
                <option value="111">111 — ใบส่งสินค้า/แจ้งหนี้ (เงินสด)</option>
              </select>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-24 shrink-0 font-semibold text-slate-600">วันที่เอกสาร</span>
              <Input value={docDate} onChange={(e) => setDocDate(e.target.value)} disabled={isEdit} className="h-7 flex-1 font-mono" />
            </div>
            <div className="flex items-center gap-2">
              <span className="w-24 shrink-0 font-semibold text-slate-600">วันที่ส่งสินค้า</span>
              <Input value={shipDate} onChange={(e) => setShipDate(e.target.value)} disabled={readOnly} className="h-7 flex-1 font-mono" />
            </div>

            <div className="md:col-span-2 flex items-center gap-2">
              <span className="w-24 shrink-0 font-semibold text-slate-600">ลูกค้า *</span>
              <Input
                value={customerName ? `${customerCode} — ${customerName}` : customerCode}
                onChange={(e) => { setCustomerCode(e.target.value); setCustomerName("") }}
                disabled={readOnly}
                placeholder="รหัสลูกค้า..."
                className="h-7 flex-1"
              />
              {!readOnly && (
                <Button type="button" size="sm" onClick={() => setLookupKind("customer")} className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white">
                  <Search className="w-3.5 h-3.5 mr-1" /> ค้นหา
                </Button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <span className="w-24 shrink-0 font-semibold text-slate-600">ชำระ / เครดิต</span>
              <select value={paymentType} onChange={(e) => setPaymentType(e.target.value)} disabled={readOnly} className="h-7 w-24 border rounded px-2 text-xs bg-white">
                <option value="S">เงินสด</option>
                <option value="C">เงินเชื่อ</option>
              </select>
              <Input type="number" value={creditDays} onChange={(e) => setCreditDays(e.target.value)} disabled={readOnly} className="h-7 w-16 text-center font-mono" />
              <span className="text-slate-500">วัน</span>
            </div>

            <div className="flex items-center gap-2">
              <span className="w-24 shrink-0 font-semibold text-slate-600">คลังสินค้า</span>
              <select value={warehouseCode} onChange={(e) => setWarehouseCode(e.target.value)} disabled={readOnly} className="h-7 flex-1 border rounded px-2 text-xs bg-white">
                {(opts?.warehouses || [{ code: "W00", name_th: "คลังใหญ่" }]).map((w) => (
                  <option key={w.code} value={w.code}>{w.code} — {w.name_th}</option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-24 shrink-0 font-semibold text-slate-600">คิดภาษี VAT</span>
              <select value={vatFlag} onChange={(e) => { setVatFlag(e.target.value); setVatTouched(false) }} disabled={readOnly} className="h-7 w-24 border rounded px-2 text-xs bg-white">
                <option value="Y">มีภาษี 7%</option>
                <option value="N">ไม่มีภาษี</option>
              </select>
              {vatFlag === "Y" && (
                <select value={vatType} onChange={(e) => setVatType(e.target.value)} disabled={readOnly} className="h-7 flex-1 border rounded px-2 text-xs bg-white">
                  <option value="2">ใบส่งสินค้า (ภาษีพัก)</option>
                  <option value="1">ใบกำกับภาษีทันที</option>
                </select>
              )}
            </div>
            <div className="flex items-center gap-2">
              <span className="w-24 shrink-0 font-semibold text-slate-600">พนักงานขาย</span>
              <select value={salesmanCode} onChange={(e) => setSalesmanCode(e.target.value)} disabled={readOnly} className="h-7 flex-1 border rounded px-2 text-xs bg-white">
                <option value="">ไม่ระบุ</option>
                {(opts?.salesmen || []).map((s) => (
                  <option key={s.code} value={s.code}>{s.code} — {s.name_th}</option>
                ))}
              </select>
            </div>
          </div>
          {err && (
            <div className="mt-1.5 rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs text-rose-700 font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{err}</span>
            </div>
          )}
        </div>

        <div className="bg-white border rounded-md overflow-hidden">
          <div className="bg-slate-100 px-3.5 py-1.5 border-b text-xs font-bold text-slate-800 flex items-center justify-between">
            <span>2. รายการสินค้า / บริการ (กำหนด 1 รายการต่อใบแจ้งหนี้)</span>
          </div>
          <table className="w-full text-xs">
            <thead className="bg-slate-50 border-b text-slate-600 font-semibold">
              <tr>
                <th className="text-left px-3 py-1.5 w-64">รหัส / ชื่อสินค้า *</th>
                <th className="text-left px-2 py-1.5 w-24">สี</th>
                <th className="text-right px-2 py-1.5 w-24">จำนวน</th>
                <th className="text-right px-2 py-1.5 w-32">ราคาต่อหน่วย</th>
                <th className="text-right px-2 py-1.5 w-20">ส่วนลด %</th>
                <th className="text-right px-3 py-1.5 w-32">รวมเงิน</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="px-3 py-2">
                  <div className="flex items-center gap-1.5">
                    <Input
                      value={productName ? `${productCode} — ${productName}` : productCode}
                      onChange={(e) => { setProductCode(e.target.value); setProductName("") }}
                      disabled={readOnly}
                      placeholder="รหัสสินค้า..."
                      className="h-7 flex-1 text-xs"
                    />
                    {!readOnly && (
                      <Button type="button" size="sm" onClick={() => setLookupKind("product")} className="h-7 px-2 text-xs bg-emerald-600 hover:bg-emerald-700 text-white">
                        <Search className="w-3.5 h-3.5" />
                      </Button>
                    )}
                  </div>
                </td>
                <td className="px-2 py-2">
                  <Input value={colorCode} onChange={(e) => setColorCode(e.target.value)} disabled={readOnly} className="h-7 text-xs font-mono" />
                </td>
                <td className="px-2 py-2">
                  <Input type="number" value={qty1} onChange={(e) => setQty1(e.target.value)} disabled={readOnly} className="h-7 text-xs text-right font-mono" />
                </td>
                <td className="px-2 py-2">
                  <AS400AmountInput value={parseFloat(unitPrice1) || 0} onChange={(val) => setUnitPrice1(String(val))} disabled={readOnly} className="h-7 text-xs text-right font-mono" />
                </td>
                <td className="px-2 py-2">
                  <AS400AmountInput value={parseFloat(discPct) || 0} onChange={(val) => setDiscPct(String(val))} disabled={readOnly} className="h-7 text-xs text-right font-mono" />
                </td>
                <td className="px-3 py-2 text-right font-mono font-bold text-slate-900">
                  {fmtMoney(netAmount)}
                </td>
              </tr>
            </tbody>
          </table>

          <div className="p-3 border-t grid grid-cols-1 md:grid-cols-2 gap-4 text-xs bg-slate-50/50">
            <div className="space-y-1.5">
              <p className="font-semibold text-slate-600">หมายเหตุประกอบรายการ (3 บรรทัด)</p>
              <Input value={remark1} onChange={(e) => setRemark1(e.target.value)} disabled={readOnly} placeholder="หมายเหตุบรรทัดที่ 1" className="h-7 text-xs" />
              <Input value={remark2} onChange={(e) => setRemark2(e.target.value)} disabled={readOnly} placeholder="หมายเหตุบรรทัดที่ 2" className="h-7 text-xs" />
              <Input value={remark3} onChange={(e) => setRemark3(e.target.value)} disabled={readOnly} placeholder="หมายเหตุบรรทัดที่ 3" className="h-7 text-xs" />
            </div>
            <div className="space-y-1.5 flex flex-col justify-end items-end">
              <div className="flex items-center justify-between w-64">
                <span className="text-slate-600">ยอดเงินก่อนภาษี:</span>
                <span className="font-mono font-semibold">{fmtMoney(netAmount)}</span>
              </div>
              {vatFlag === "Y" && (
                <div className="flex items-center justify-between w-64">
                  <span className="text-slate-600">ภาษีมูลค่าเพิ่ม 7%:</span>
                  <AS400AmountInput
                    value={parseFloat(vatAmount) || 0}
                    onChange={(val) => { setVatAmount(String(val)); setVatTouched(true) }}
                    disabled={readOnly}
                    className="h-7 w-28 text-right font-mono"
                  />
                </div>
              )}
              <div className="flex items-center justify-between w-64 border-t pt-1.5 text-sm font-bold text-slate-900">
                <span>ยอดรวมสุทธิ:</span>
                <span className="font-mono text-emerald-700">{fmtMoney(grandTotal)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="bg-white border-t px-4 py-2 shrink-0 flex items-center justify-end gap-2">
        {!readOnly && (
          <Button size="sm" onClick={handleSave} disabled={saving} className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold">
            <Save className="w-3.5 h-3.5 mr-1" />
            {saving ? "กำลังบันทึก..." : "บันทึกใบแจ้งหนี้"}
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
          } else if (lookupKind === "product") {
            setProductCode(item.code)
            setProductName(item.name_th)
            if (Number(unitPrice1) === 0 && item.unit_price > 0) setUnitPrice1(String(item.unit_price))
          }
        }}
      />
    </div>
  )
}
