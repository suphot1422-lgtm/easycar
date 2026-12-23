"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Plus,
  Search,
  Tag,
  Trash2,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { AS400AmountInput } from "@/components/ui/as400-amount-input"
import {
  AS400LiveSearchInput,
  AS400LiveSearchOption,
} from "@/components/ui/as400-live-search-input"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { cn } from "@/lib/utils"
import { fmtThaiMoney, parseMoneyInput, RED_API_BASE } from "../_shared/redUtils"
import {
  AvailablePlateLookupItem,
  AvailablePlateLookupModal,
  ProvinceLookupItem,
  ProvinceLookupModal,
} from "../_shared/RedPlateLookupModals"
import {
  ERR_INPUT_CLS,
  HeaderDraftState,
  ReceiptGlLine,
  ReceiptPlateLine,
  Rpm210LookupOptions,
} from "./types"

type InvalidKey = "department" | "province" | "plate" | "amount" | "list" | null

interface Props {
  isEdit: boolean
  options: Rpm210LookupOptions
  header: HeaderDraftState
  originalPlates: ReceiptPlateLine[]
  plates: ReceiptPlateLine[]
  onChangePlates: (next: ReceiptPlateLine[]) => void
  onBack: () => void
  onProceedGl: (glLines: ReceiptGlLine[]) => void
}

export function Rpm210PlateStep({
  isEdit,
  options,
  header,
  originalPlates,
  plates,
  onChangePlates,
  onBack,
  onProceedGl,
}: Props) {
  const targetAmount = parseMoneyInput(header.amount_str)
  const allocatedSum = useMemo(
    () => Math.round(plates.reduce((acc, p) => acc + Number(p.amount || 0), 0) * 100) / 100,
    [plates]
  )
  const remainingBefore = Math.max(0, Math.round((targetAmount - allocatedSum) * 100) / 100)

  const [availList, setAvailList] = useState<AvailablePlateLookupItem[]>([])
  const [availSearch, setAvailSearch] = useState("")
  const [loadingAvail, setLoadingAvail] = useState(false)

  const [department, setDepartment] = useState("01")
  const [provinceCode, setProvinceCode] = useState("01")
  const [platePrefix, setPlatePrefix] = useState("")
  const [plateNo, setPlateNo] = useState("")
  const [allocVal, setAllocVal] = useState(() => (remainingBefore > 0 ? remainingBefore : 0))

  const [formError, setFormError] = useState<string | null>(null)
  const [invalidField, setInvalidField] = useState<InvalidKey>(null)
  const [submittingGl, setSubmittingGl] = useState(false)
  const [openProvModal, setOpenProvModal] = useState(false)
  const [openPlateModal, setOpenPlateModal] = useState(false)

  const clearErr = useCallback(() => {
    setFormError(null)
    setInvalidField(null)
  }, [])

  const fetchProvinceOptions = useCallback(
    async (q: string): Promise<AS400LiveSearchOption<ProvinceLookupItem>[]> => {
      const qs = new URLSearchParams()
      if (q) qs.set("search", q)
      const res = await fetch(`${RED_API_BASE}/lookup/provinces?${qs.toString()}`)
      const data = res.ok ? await res.json() : { items: [] }
      return ((data.items || []) as ProvinceLookupItem[]).map((p) => ({
        key: p.code,
        code: p.code,
        label: p.name || p.eng_name || "",
        raw: p,
      }))
    },
    []
  )

  useEffect(() => {
    setAllocVal(remainingBefore > 0 ? remainingBefore : 0)
  }, [remainingBefore])

  const loadAvailablePlates = useCallback(async () => {
    setLoadingAvail(true)
    try {
      const qs = new URLSearchParams({
        company_code: header.company_code,
        branch_code: header.branch_code,
        limit: "200",
      })
      if (availSearch.trim()) qs.set("search", availSearch.trim())
      const res = await fetch(`${RED_API_BASE}/lookup/available-plates?${qs.toString()}`)
      const data = res.ok ? await res.json() : { items: [] }
      const fetched: AvailablePlateLookupItem[] = data.items || []
      const seen = new Set(
        fetched.map((x) => `${x.province_code}-${x.prefix}-${String(x.plate_no)}`)
      )
      const extras: AvailablePlateLookupItem[] = isEdit
        ? originalPlates
            .filter(
              (op) => !seen.has(`${op.province_code}-${op.plate_prefix}-${String(op.plate_no)}`)
            )
            .map((op) => ({
              company_code: header.company_code,
              branch_code: header.branch_code,
              prefix: op.plate_prefix,
              plate_no: String(op.plate_no),
              full_plate: op.full_plate || `${op.plate_prefix}-${op.plate_no}`,
              province_code: op.province_code,
              province_name: op.province_name || "",
              deposit_amount: op.amount,
              book_no: "-",
            }))
        : []
      setAvailList([...extras, ...fetched])
    } catch {
      setAvailList([])
    } finally {
      setLoadingAvail(false)
    }
  }, [header.company_code, header.branch_code, availSearch, isEdit, originalPlates])

  useEffect(() => {
    const t = setTimeout(loadAvailablePlates, 150)
    return () => clearTimeout(t)
  }, [loadAvailablePlates])

  const provinceName = useMemo(() => {
    return options.provinces.find((p) => p.code === provinceCode.trim())?.name || ""
  }, [options.provinces, provinceCode])

  const remainingAfter = Math.round((remainingBefore - allocVal) * 100) / 100

  const pickPlateFromStock = (p: AvailablePlateLookupItem) => {
    clearErr()
    setProvinceCode(p.province_code)
    setPlatePrefix(p.prefix)
    setPlateNo(String(p.plate_no))
    const suggested =
      remainingBefore > 0
        ? p.deposit_amount > 0
          ? Math.min(remainingBefore, p.deposit_amount)
          : remainingBefore
        : 0
    setAllocVal(Math.round(suggested * 100) / 100)
  }

  const handleAddPlate = () => {
    clearErr()
    const dep = department.trim() || "01"
    const prv = provinceCode.trim()
    const pfx = platePrefix.trim().toUpperCase()
    const num = parseInt(plateNo.trim(), 10)
    if (options.departments.length > 0 && !options.departments.some((d) => d.code === dep)) {
      setInvalidField("department")
      return setFormError("ไม่พบรหัสแผนกในระบบ")
    }
    if (!prv || (options.provinces.length > 0 && !options.provinces.some((p) => p.code === prv))) {
      setInvalidField("province")
      return setFormError("ไม่พบรหัสจังหวัด กรุณากดค้นหาจังหวัด (F2)")
    }
    if (!pfx || !num || num <= 0) {
      setInvalidField("plate")
      return setFormError("กรุณาระบุหมวดอักษรและเลขทะเบียนป้ายแดงให้ครบถ้วน")
    }
    const isDuplicate = plates.some(
      (x) =>
        x.province_code === prv &&
        x.plate_prefix.toUpperCase() === pfx &&
        Number(x.plate_no) === num
    )
    if (isDuplicate) {
      setInvalidField("plate")
      return setFormError(`ป้ายแดง ${pfx}-${num} ถูกเพิ่มในรายการแล้ว`)
    }
    const inStock = availList.some(
      (x) =>
        x.province_code === prv &&
        x.prefix.toUpperCase() === pfx &&
        Number(x.plate_no) === num
    )
    if (!inStock) {
      setInvalidField("plate")
      return setFormError(`ไม่พบป้ายแดง ${pfx}-${num} ที่สถานะว่างในสาขาที่เลือก`)
    }
    if (allocVal <= 0) {
      setInvalidField("amount")
      return setFormError("จำนวนเงินที่จัดสรรต้องมากกว่า 0.00 บาท")
    }
    if (Math.round((allocatedSum + allocVal) * 100) > Math.round(targetAmount * 100)) {
      setInvalidField("amount")
      return setFormError("ยอดจัดสรรรวมเกินจำนวนเงินรับมัดจำทั้งหมด")
    }
    const depName = options.departments.find((d) => d.code === dep)?.name || ""
    onChangePlates([
      ...plates,
      {
        seq: plates.length + 1,
        department: dep,
        department_name: depName,
        province_code: prv,
        province_name: provinceName,
        plate_prefix: pfx,
        plate_no: num,
        full_plate: `${pfx}-${num}`,
        amount: Math.round(allocVal * 100) / 100,
      },
    ])
    setPlatePrefix("")
    setPlateNo("")
  }

  const handleProceedToGl = async () => {
    clearErr()
    if (plates.length === 0) {
      setInvalidField("list")
      return setFormError("กรุณาจัดสรรทะเบียนป้ายแดงอย่างน้อย 1 ป้าย")
    }
    if (Math.abs(allocatedSum - targetAmount) > 0.005) {
      setInvalidField("amount")
      return setFormError(
        `ยอดจัดสรรป้ายแดงรวม (${fmtThaiMoney(allocatedSum)}) ต้องเท่ากับจำนวนเงินรับ (${fmtThaiMoney(targetAmount)})`
      )
    }
    setSubmittingGl(true)
    try {
      const res = await fetch(`${RED_API_BASE}/rpm210c/gl-preview`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company_code: header.company_code,
          branch_code: header.branch_code,
          customer_code: header.customer_code,
          customer_short_name: header.customer_short_name || header.customer_name,
          payment_method: header.payment_method,
          bank_code: header.bank_code,
          cheque_no: header.cheque_no,
          amount: targetAmount,
          plates: plates.map((p) => ({
            department: p.department,
            province_code: p.province_code,
            plate_prefix: p.plate_prefix,
            plate_no: Number(p.plate_no),
            amount: Number(p.amount),
          })),
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setFormError(data.detail || "ไม่สามารถสร้างรายการบัญชีอัตโนมัติได้")
        return
      }
      onProceedGl(data.lines || [])
    } catch {
      setFormError("เกิดข้อผิดพลาดในการเชื่อมต่อเพื่อตรวจสอบการลงบัญชี")
    } finally {
      setSubmittingGl(false)
    }
  }

  useEffect(() => {
    if (openProvModal || openPlateModal) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F2") {
        e.preventDefault()
        setOpenPlateModal(true)
      } else if (e.key === "F12" || e.key === "Escape") {
        e.preventDefault()
        if (plates.length === 0) onBack()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [openProvModal, openPlateModal, plates.length, onBack])

  const isBalanced = plates.length > 0 && Math.abs(allocatedSum - targetAmount) <= 0.005

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <div className="flex-1 min-h-0 flex flex-col bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="shrink-0 px-4 py-2 bg-white border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Tag className="w-4 h-4 text-rose-600" />
            <h2 className="text-xs font-bold text-slate-900">ขั้นตอนที่ 2: จัดสรรทะเบียนป้ายแดงและยอดเงินมัดจำ</h2>
          </div>
          <span className="text-xs text-slate-600 font-mono">
            เลขที่ใบรับเงิน: <strong className="text-rose-700">{header.doc_no_fmt}</strong> · วันที่ {header.receipt_date}
          </span>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-3 text-xs">
          <div className="grid grid-cols-2 md:grid-cols-6 gap-2.5 bg-slate-50 border border-slate-200 rounded-lg p-3">
            <div>
              <span className="text-[11px] text-slate-500 block">ใบคำขอ / วันที่</span>
              <span className="font-mono font-semibold text-slate-800">
                {header.order_year}/{header.order_no}
              </span>
            </div>
            <div className="col-span-2">
              <span className="text-[11px] text-slate-500 block">ลูกค้า</span>
              <span className="font-semibold text-slate-900">
                {header.customer_code} — {header.customer_name}
              </span>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 block">เลขเครื่อง / ตัวถัง</span>
              <span className="font-mono text-slate-700">{header.engine_no || header.chassis_no || "-"}</span>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 block">ธนาคาร / เช็ค</span>
              <span className="font-mono text-slate-700">
                {header.bank_code} {header.cheque_no ? `/ ${header.cheque_no}` : ""}
              </span>
            </div>
            <div className="text-right">
              <span className="text-[11px] text-slate-500 block">จำนวนเงินรับรวม</span>
              <span className="font-mono font-bold text-sm text-rose-700">
                {fmtThaiMoney(targetAmount)} บาท
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-6 border border-slate-200 rounded-lg overflow-hidden flex flex-col">
              <div className="px-3 py-2 bg-slate-100 border-b border-slate-200 flex items-center justify-between gap-2">
                <span className="font-bold text-slate-800">ป้ายแดงที่ว่างพร้อมใช้งาน (คลิกเพื่อเลือก)</span>
                <div className="flex items-center gap-1.5">
                  <Input
                    value={availSearch}
                    onChange={(e) => setAvailSearch(e.target.value)}
                    placeholder="กรองเลขป้าย..."
                    className="h-7 w-32 text-xs bg-white border-slate-300"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 px-2 text-xs border-slate-300"
                    onClick={() => setOpenPlateModal(true)}
                  >
                    <Search className="w-3 h-3 mr-1" />
                    ค้นหา (F2)
                  </Button>
                </div>
              </div>
              <div className="max-h-[260px] overflow-y-auto">
                <Table>
                  <TableHeader className="bg-slate-50 sticky top-0 z-10">
                    <TableRow className="h-7">
                      <TableHead className="w-12 text-center text-[11px]">ลำดับ</TableHead>
                      <TableHead className="text-[11px]">จังหวัด</TableHead>
                      <TableHead className="w-28 text-center text-[11px]">เลขป้ายแดง</TableHead>
                      <TableHead className="w-24 text-right text-[11px]">ค่ามัดจำ</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {loadingAvail ? (
                      <TableRow>
                        <TableCell colSpan={4} className="text-center py-6 text-slate-400">
                          กำลังโหลดป้ายแดงที่ว่าง...
                        </TableCell>
                      </TableRow>
                    ) : availList.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={4} className="text-center py-6 text-slate-400">
                          ไม่พบป้ายแดงว่างในสาขานี้
                        </TableCell>
                      </TableRow>
                    ) : (
                      availList.map((p, idx) => {
                        const alreadyPicked = plates.some(
                          (x) =>
                            x.province_code === p.province_code &&
                            x.plate_prefix.toUpperCase() === p.prefix.toUpperCase() &&
                            Number(x.plate_no) === Number(p.plate_no)
                        )
                        return (
                          <TableRow
                            key={`${p.province_code}-${p.prefix}-${p.plate_no}-${idx}`}
                            onClick={() => !alreadyPicked && pickPlateFromStock(p)}
                            className={cn(
                              "text-xs border-b border-slate-100",
                              alreadyPicked
                                ? "bg-slate-100 text-slate-400 cursor-not-allowed"
                                : "cursor-pointer hover:bg-rose-50/70"
                            )}
                          >
                            <TableCell className="py-1.5 text-center font-mono">{idx + 1}</TableCell>
                            <TableCell className="py-1.5">
                              {p.province_code} — {p.province_name || "-"}
                            </TableCell>
                            <TableCell className="py-1.5 text-center font-mono font-bold text-rose-700">
                              {p.full_plate}
                            </TableCell>
                            <TableCell className="py-1.5 text-right font-mono">
                              {fmtThaiMoney(p.deposit_amount)}
                            </TableCell>
                          </TableRow>
                        )
                      })
                    )}
                  </TableBody>
                </Table>
              </div>
            </div>

            <div className="lg:col-span-6 space-y-2.5">
              <div className="border border-slate-200 rounded-lg p-3 bg-slate-50/70 space-y-2.5">
                <div className="font-bold text-slate-800">ระบุข้อมูลป้ายแดงที่ต้องการจัดสรร</div>
                <div className="grid grid-cols-1 md:grid-cols-12 gap-x-3 gap-y-2 items-center">
                  <div className="md:col-span-5 flex items-center gap-1.5 min-w-0">
                    <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">แผนก *</label>
                    <select
                      value={department}
                      onChange={(e) => {
                        setDepartment(e.target.value)
                        clearErr()
                      }}
                      className={cn(
                        "h-7 flex-1 min-w-0 px-2 rounded border bg-white text-xs text-slate-900",
                        invalidField === "department" ? ERR_INPUT_CLS : "border-slate-300"
                      )}
                    >
                      {options.departments.map((d) => (
                        <option key={d.code} value={d.code}>
                          {d.code} — {d.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="md:col-span-7 flex items-center gap-1.5 min-w-0">
                    <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">จังหวัด *</label>
                    <AS400LiveSearchInput<ProvinceLookupItem>
                      value={provinceCode}
                      onChange={(val) => {
                        setProvinceCode(val)
                        clearErr()
                      }}
                      onSelect={(opt) => {
                        setProvinceCode(opt.code)
                        clearErr()
                      }}
                      fetchOptions={fetchProvinceOptions}
                      onOpenLookup={() => setOpenProvModal(true)}
                      maxLength={2}
                      placeholder="01"
                      buttonStyle="inline-icon"
                      buttonTitle="ค้นหาจังหวัด (F4)"
                      wrapperClassName="w-16 shrink-0"
                      inputClassName={cn(
                        "h-7 text-xs text-center font-mono",
                        invalidField === "province" ? ERR_INPUT_CLS : "border-slate-300"
                      )}
                    />
                    <Input
                      readOnly
                      value={provinceName || (provinceCode ? "ไม่พบจังหวัด" : "")}
                      className="h-7 flex-1 min-w-0 text-xs bg-slate-100 border-slate-200 text-slate-700"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-x-3 gap-y-2 items-center">
                  <div className="md:col-span-3 flex items-center gap-1.5 min-w-0">
                    <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">หมวด *</label>
                    <Input
                      maxLength={2}
                      value={platePrefix}
                      onChange={(e) => {
                        setPlatePrefix(e.target.value.toUpperCase())
                        clearErr()
                      }}
                      placeholder="ก"
                      className={cn(
                        "h-7 flex-1 min-w-0 text-xs text-center font-mono font-bold",
                        invalidField === "plate" ? ERR_INPUT_CLS : "border-slate-300"
                      )}
                    />
                  </div>
                  <div className="md:col-span-4 flex items-center gap-1.5 min-w-0">
                    <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">เลขป้าย *</label>
                    <Input
                      maxLength={4}
                      value={plateNo}
                      onChange={(e) => {
                        setPlateNo(e.target.value.replace(/\D/g, ""))
                        clearErr()
                      }}
                      placeholder="0001"
                      className={cn(
                        "h-7 flex-1 min-w-0 text-xs text-center font-mono font-bold",
                        invalidField === "plate" ? ERR_INPUT_CLS : "border-slate-300"
                      )}
                    />
                  </div>
                  <div className="md:col-span-5 flex items-center gap-1.5 min-w-0">
                    <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">ยอดจัดสรร *</label>
                    <AS400AmountInput
                      value={allocVal}
                      onChange={(val) => {
                        setAllocVal(val)
                        clearErr()
                      }}
                      className={cn(
                        "h-7 flex-1 min-w-0 text-xs font-bold",
                        invalidField === "amount" ? ERR_INPUT_CLS : "border-slate-300"
                      )}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 rounded-md border border-slate-200 bg-white p-2 text-center">
                  <div>
                    <span className="text-[11px] text-slate-500 block">ยอดคงเหลือก่อนปรับปรุง</span>
                    <span className="font-mono font-bold text-slate-800">{fmtThaiMoney(remainingBefore)}</span>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-500 block">จัดสรรครั้งนี้</span>
                    <span className="font-mono font-bold text-rose-700">{fmtThaiMoney(allocVal)}</span>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-500 block">ยอดคงเหลือหลังปรับปรุง</span>
                    <span
                      className={cn(
                        "font-mono font-bold",
                        remainingAfter === 0
                          ? "text-emerald-700"
                          : remainingAfter < 0
                          ? "text-rose-700"
                          : "text-amber-700"
                      )}
                    >
                      {fmtThaiMoney(remainingAfter)}
                    </span>
                  </div>
                </div>

                <Button
                  type="button"
                  size="sm"
                  disabled={remainingBefore <= 0}
                  onClick={handleAddPlate}
                  className="w-full h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                >
                  <Plus className="w-3.5 h-3.5 mr-1.5" />
                  เพิ่มป้ายแดงเข้าใบรับเงิน
                </Button>
              </div>
            </div>
          </div>

          <div className="border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-3.5 py-2 bg-slate-100 border-b border-slate-200 flex items-center justify-between">
              <span className="font-bold text-slate-800">
                รายการป้ายแดงที่จัดสรรแล้ว ({plates.length} ป้าย)
              </span>
              <div className="flex items-center gap-4 font-mono">
                <span>
                  ยอดจัดสรรรวม: <strong className="text-slate-900">{fmtThaiMoney(allocatedSum)}</strong>
                </span>
                <span>
                  ยอดรับเงิน:{" "}
                  <strong className="text-slate-900">{fmtThaiMoney(targetAmount)}</strong>
                </span>
                {isBalanced ? (
                  <span className="inline-flex items-center gap-1 text-emerald-700 font-bold">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    ยอดจัดสรรครบถ้วน
                  </span>
                ) : (
                  <span className="text-amber-700 font-bold">
                    คงเหลือต้องจัดสรร: {fmtThaiMoney(remainingBefore)}
                  </span>
                )}
              </div>
            </div>
            <Table>
              <TableHeader className="bg-slate-50">
                <TableRow className="h-8">
                  <TableHead className="w-14 text-center text-xs">ลำดับ</TableHead>
                  <TableHead className="w-40 text-xs">แผนก</TableHead>
                  <TableHead className="text-xs">จังหวัด</TableHead>
                  <TableHead className="w-36 text-center text-xs">ทะเบียนป้ายแดง</TableHead>
                  <TableHead className="w-36 text-right text-xs">จำนวนเงิน (บาท)</TableHead>
                  <TableHead className="w-20 text-center text-xs">จัดการ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {plates.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-6 text-slate-400">
                      ยังไม่มีป้ายแดงที่จัดสรร กรุณาคลิกเลือกจากตารางด้านซ้ายหรือกรอกข้อมูลด้านขวา
                    </TableCell>
                  </TableRow>
                ) : (
                  plates.map((p, idx) => (
                    <TableRow key={`${p.province_code}-${p.plate_prefix}-${p.plate_no}-${idx}`} className="text-xs">
                      <TableCell className="py-1.5 text-center font-mono">{idx + 1}</TableCell>
                      <TableCell className="py-1.5">
                        {p.department} {p.department_name ? `— ${p.department_name}` : ""}
                      </TableCell>
                      <TableCell className="py-1.5">
                        {p.province_code} {p.province_name ? `— ${p.province_name}` : ""}
                      </TableCell>
                      <TableCell className="py-1.5 text-center font-mono font-bold text-rose-700">
                        {p.full_plate}
                      </TableCell>
                      <TableCell className="py-1.5 text-right font-mono font-semibold">
                        {fmtThaiMoney(p.amount)}
                      </TableCell>
                      <TableCell className="py-1.5 text-center">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-6 px-2 text-xs text-rose-700 border-rose-200 hover:bg-rose-50"
                          onClick={() => {
                            clearErr()
                            onChangePlates(plates.filter((_, i) => i !== idx))
                          }}
                        >
                          <Trash2 className="w-3 h-3" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          {formError && (
            <div className="rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-2 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{formError}</span>
            </div>
          )}
        </div>

        <div className="shrink-0 px-4 py-2 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={plates.length > 0 && !isEdit}
            title={plates.length > 0 && !isEdit ? "กรุณาลบรายการป้ายแดงที่จัดสรรก่อนย้อนกลับ" : undefined}
            onClick={onBack}
            className="h-7 text-xs"
          >
            <ArrowLeft className="w-3.5 h-3.5 mr-1.5" />
            ย้อนกลับขั้นตอนที่ 1
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={submittingGl || !isBalanced}
            onClick={handleProceedToGl}
            className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
          >
            {submittingGl ? "กำลังสร้างรายการบัญชี..." : "ถัดไป: ตรวจสอบการลงบัญชี"}
            <ArrowRight className="w-3.5 h-3.5 ml-1.5" />
          </Button>
        </div>
      </div>

      <ProvinceLookupModal
        open={openProvModal}
        onOpenChange={setOpenProvModal}
        onSelect={(item) => {
          setProvinceCode(item.code)
          clearErr()
        }}
      />

      <AvailablePlateLookupModal
        open={openPlateModal}
        onOpenChange={setOpenPlateModal}
        companyCode={header.company_code}
        branchCode={header.branch_code}
        onSelect={pickPlateFromStock}
      />
    </div>
  )
}
