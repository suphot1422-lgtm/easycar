"use client"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Search,
  Calculator,
  FileText,
  Calendar,
  ArrowRight,
  Building2,
  User,
  ArrowLeft,
  AlertCircle,
} from "lucide-react"
import { formatCurrency, cn } from "@/lib/utils"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { DepTypeItem, Glm190FormData } from "./types"

interface Glm190EntryStepProps {
  companyCode: string
  companyName: string
  formData: Glm190FormData
  setFormData: React.Dispatch<React.SetStateAction<Glm190FormData>>
  depTypes: DepTypeItem[]
  assetGroups: { code: string; name: string }[]
  submittingPreview: boolean
  formError: string | null
  errorField: string | null
  onClearError: (field?: string) => void
  onOpenBranchModal: () => void
  onOpenDeptModal: () => void
  onOpenAccModal: () => void
  onOpenTypeModal: () => void
  onOpenVendorModal: () => void
  onGroupChange: (newGroup: string) => void
  onStartDateOrYearsChange: (newStart: string, newYears: number) => void
  onBack: () => void
  onSubmit: (e: React.FormEvent) => void
}

const ERR_CLS =
  "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"

export function Glm190EntryStep({
  companyCode,
  companyName,
  formData,
  setFormData,
  depTypes,
  assetGroups,
  submittingPreview,
  formError,
  errorField,
  onClearError,
  onOpenBranchModal,
  onOpenDeptModal,
  onOpenAccModal,
  onOpenTypeModal,
  onOpenVendorModal,
  onGroupChange,
  onStartDateOrYearsChange,
  onBack,
  onSubmit,
}: Glm190EntryStepProps) {
  const isNoDep = formData.dep_type === "100"
  const netBookValue = Math.max(0, formData.cost - formData.acc_dep)
  const fullAssetCode = `${formData.group_code}-${formData.type_code}-${String(formData.serial_no).padStart(4, "0")}`

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="bg-slate-900 text-white p-3.5 rounded-lg flex flex-wrap items-center justify-between gap-2 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded bg-rose-700 text-white font-mono font-bold flex items-center justify-center text-sm">
            {formData.is_edit ? "แก้ไข" : "ใหม่"}
          </div>
          <div>
            <h2 className="text-sm font-bold tracking-wide">ป้อนรายละเอียดทะเบียนทรัพย์สินถาวร</h2>
            <p className="text-[11px] text-slate-400">
              เลขที่เอกสาร:{" "}
              <span className="text-rose-400 font-mono font-bold">{formData.doc_no}</span> | วันที่บันทึก:{" "}
              <span className="font-mono">{formData.doc_date}</span> | รหัสทรัพย์สิน:{" "}
              <span className="text-emerald-400 font-mono font-bold">{fullAssetCode}</span>
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-3 shadow-xs">
          <div className="border-b border-slate-100 dark:border-slate-800 pb-2">
            <span className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <Building2 className="h-3.5 w-3.5 text-rose-500" />
              1. ข้อมูลหัวเอกสารและหน่วยงาน
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">บริษัท</label>
              <Input
                value={`${companyCode} — ${companyName}`}
                disabled
                className="h-8 text-xs font-bold text-red-700 dark:text-red-400 bg-slate-50 dark:bg-slate-800 [&:disabled]:[-webkit-text-fill-color:currentColor]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                สาขาจัดเก็บ *
              </label>
              <div className="flex gap-1.5">
                <Input
                  value={`${formData.branch} — ${formData.branch_name}`}
                  readOnly
                  className={cn("h-8 text-xs bg-slate-50 dark:bg-slate-800 font-medium", errorField === "branch" && ERR_CLS)}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={onOpenBranchModal}
                  className="h-8 px-2 text-xs border-slate-300 dark:border-slate-700"
                  title="กด F4 หรือคลิกเพื่อค้นหาสาขา"
                >
                  <Search className="h-3.5 w-3.5 text-slate-500" />
                  F4
                </Button>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                เลขที่เอกสาร
              </label>
              <Input
                value={formData.doc_no}
                readOnly
                className="h-8 text-xs font-mono font-bold text-red-700 dark:text-red-400 bg-slate-50 dark:bg-slate-800"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                วันที่บันทึกเอกสาร
              </label>
              <Input
                value={formData.doc_date}
                readOnly
                className="h-8 text-xs font-mono bg-slate-50 dark:bg-slate-800"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                สถานะระเบียน
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setFormData({ ...formData, status: "A" })}
                  className={cn(
                    "h-8 px-3 rounded text-xs font-semibold border transition-colors",
                    formData.status === "A"
                      ? "bg-emerald-600 text-white border-emerald-600"
                      : "bg-slate-100 text-slate-600 border-slate-300"
                  )}
                >
                  ใช้งานปกติ
                </button>
                <button
                  type="button"
                  onClick={() => setFormData({ ...formData, status: "I" })}
                  className={cn(
                    "h-8 px-3 rounded text-xs font-semibold border transition-colors",
                    formData.status === "I"
                      ? "bg-rose-600 text-white border-rose-600"
                      : "bg-slate-100 text-slate-600 border-slate-300"
                  )}
                >
                  ยกเลิก
                </button>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                แผนกรับผิดชอบ *
              </label>
              <div className="flex gap-1.5">
                <Input
                  value={`${formData.dept_code} — ${formData.dept_name}`}
                  readOnly
                  className={cn("h-8 text-xs bg-slate-50 dark:bg-slate-800 font-medium", errorField === "dept_code" && ERR_CLS)}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={onOpenDeptModal}
                  className="h-8 px-2 text-xs border-slate-300 dark:border-slate-700"
                  title="กด F4 หรือคลิกเพื่อค้นหาแผนก"
                >
                  <Search className="h-3.5 w-3.5 text-slate-500" />
                  F4
                </Button>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-3 shadow-xs">
          <div className="border-b border-slate-100 dark:border-slate-800 pb-2">
            <span className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <Calculator className="h-3.5 w-3.5 text-rose-500" />
              2. ผูกผังบัญชีและรหัสทรัพย์สิน
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="col-span-2">
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                ผังบัญชีแยกประเภททรัพย์สิน *
              </label>
              <div className="flex gap-1.5">
                <Input
                  value={`${formData.account_code} — ${formData.account_name}`}
                  readOnly
                  className={cn("h-8 text-xs bg-slate-50 dark:bg-slate-800 font-medium", errorField === "account_code" && ERR_CLS)}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={onOpenAccModal}
                  className="h-8 px-2 text-xs border-slate-300 dark:border-slate-700"
                  title="กด F4 หรือคลิกเพื่อค้นหาผังบัญชี"
                >
                  <Search className="h-3.5 w-3.5 text-slate-500" />
                  F4
                </Button>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                หมวดทรัพย์สิน
              </label>
              <select
                value={formData.group_code}
                onChange={(e) => onGroupChange(e.target.value)}
                className="h-8 w-full px-2.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold"
              >
                {assetGroups.map((g) => (
                  <option key={g.code} value={g.code}>
                    {g.code} — {g.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                รหัสประเภทย่อย *
              </label>
              <div className="flex gap-1.5">
                <Input
                  value={`${formData.type_code} — ${formData.type_name}`}
                  readOnly
                  className={cn("h-8 text-xs bg-slate-50 dark:bg-slate-800 font-medium", errorField === "type_code" && ERR_CLS)}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={onOpenTypeModal}
                  className="h-8 px-2 text-xs border-slate-300 dark:border-slate-700"
                  title="กด F4 หรือคลิกเพื่อค้นหารหัสประเภทย่อย"
                >
                  <Search className="h-3.5 w-3.5 text-slate-500" />
                  F4
                </Button>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                ลำดับทรัพย์สิน (ระบบกำหนดอัตโนมัติ)
              </label>
              <Input
                value={String(formData.serial_no).padStart(4, "0")}
                disabled
                className="h-8 text-xs font-mono font-bold text-red-700 dark:text-red-400 bg-slate-50 dark:bg-slate-800 [&:disabled]:[-webkit-text-fill-color:currentColor]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                ประเภทการคิดค่าเสื่อมราคา *
              </label>
              <select
                value={formData.dep_type}
                onChange={(e) => {
                  const dt = e.target.value
                  const dtObj = depTypes.find((x) => x.code === dt)
                  setFormData((prev) => ({
                    ...prev,
                    dep_type: dt,
                    dep_type_name: dtObj?.name || prev.dep_type_name,
                    years: dt === "100" ? 0 : prev.years || 5,
                    acc_dep: dt === "100" ? 0 : prev.acc_dep,
                    salvage_value: dt === "100" ? prev.cost : prev.salvage_value || 1,
                  }))
                  onClearError("dep_type")
                }}
                className={cn(
                  "h-8 w-full px-2 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold",
                  errorField === "dep_type" && ERR_CLS
                )}
              >
                {(depTypes.length > 0
                  ? depTypes
                  : [
                      { code: "100", name: "ไม่คิดค่าเสื่อม" },
                      { code: "101", name: "คิดค่าเสื่อมแบบเส้นตรง" },
                    ]
                ).map((d) => (
                  <option key={d.code} value={d.code}>
                    {d.code} — {d.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-3 shadow-xs">
          <div className="border-b border-slate-100 dark:border-slate-800 pb-2">
            <span className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <User className="h-3.5 w-3.5 text-rose-500" />
              3. ข้อมูลผู้ขายและจัดซื้อ
            </span>
          </div>

          <div className="text-xs">
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
              รหัสผู้ขาย / เจ้าหนี้
            </label>
            <div className="flex gap-1.5">
              <Input
                value={formData.vendor_no ? `${formData.vendor_no} — ${formData.vendor_name}` : ""}
                readOnly
                className={cn("h-8 text-xs bg-slate-50 dark:bg-slate-800 font-medium", errorField === "vendor_no" && ERR_CLS)}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onOpenVendorModal}
                className="h-8 px-2 text-xs border-slate-300 dark:border-slate-700"
                title="กด F4 หรือคลิกเพื่อค้นหาผู้ขาย"
              >
                <Search className="h-3.5 w-3.5 text-slate-500" />
                F4
              </Button>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-3 shadow-xs">
          <div className="border-b border-slate-100 dark:border-slate-800 pb-2">
            <span className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 text-rose-500" />
              4. ตารางและมูลค่าค่าเสื่อมราคา
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                วันที่รับทรัพย์สิน *
              </label>
              <AS400DatePicker
                value={formData.start_date}
                onChange={(d) => {
                  onStartDateOrYearsChange(d, formData.years)
                  onClearError("start_date")
                }}
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  จำนวนปี *
                </label>
                <Input
                  type="number"
                  value={isNoDep ? 0 : formData.years}
                  disabled={isNoDep}
                  onChange={(e) => {
                    const yr = Math.max(0, parseInt(e.target.value) || 0)
                    onStartDateOrYearsChange(formData.start_date, yr)
                    onClearError("years")
                  }}
                  onFocus={(e) => e.target.select()}
                  className={cn("h-8 text-xs font-mono font-bold", errorField === "years" && ERR_CLS)}
                  min={0}
                  max={50}
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  วันสิ้นสุด
                </label>
                <Input
                  value={formData.end_date}
                  disabled
                  className="h-8 text-xs font-mono text-red-700 dark:text-red-400 bg-slate-50 dark:bg-slate-800 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                วันที่คำนวณค่าเสื่อมสะสมยกมา
              </label>
              <AS400DatePicker
                value={formData.acc_dep_date}
                onChange={(d) => {
                  setFormData({ ...formData, acc_dep_date: d })
                  onClearError("acc_dep_date")
                }}
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                ราคาทุนทรัพย์สิน (บาท) *
              </label>
              <Input
                type="number"
                step="0.01"
                value={formData.cost}
                onChange={(e) => {
                  const val = parseFloat(e.target.value) || 0
                  setFormData((prev) => ({
                    ...prev,
                    cost: val,
                    salvage_value: prev.dep_type === "100" ? val : prev.salvage_value,
                  }))
                  onClearError("cost")
                }}
                onFocus={(e) => e.target.select()}
                className={cn("h-8 text-xs font-mono font-bold text-right", errorField === "cost" && ERR_CLS)}
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                ราคาซาก (บาท)
              </label>
              <Input
                type="number"
                step="0.01"
                value={isNoDep ? formData.cost : formData.salvage_value}
                disabled={isNoDep}
                onChange={(e) => setFormData({ ...formData, salvage_value: parseFloat(e.target.value) || 0 })}
                onFocus={(e) => e.target.select()}
                className="h-8 text-xs font-mono text-right"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                ค่าเสื่อมสะสมคงค้างยกมา
              </label>
              <Input
                type="number"
                step="0.01"
                value={isNoDep ? 0 : formData.acc_dep}
                disabled={isNoDep}
                onChange={(e) => {
                  setFormData({ ...formData, acc_dep: parseFloat(e.target.value) || 0 })
                  onClearError("acc_dep")
                }}
                onFocus={(e) => e.target.select()}
                className={cn(
                  "h-8 text-xs font-mono font-bold text-right text-rose-600 dark:text-rose-400",
                  errorField === "acc_dep" && ERR_CLS
                )}
              />
            </div>

            <div className="col-span-2">
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                มูลค่าสุทธิตามบัญชียกมา
              </label>
              <Input
                value={`฿${formatCurrency(netBookValue)}`}
                disabled
                className="h-8 text-xs font-mono font-bold text-right text-emerald-700 dark:text-emerald-400 bg-slate-50 dark:bg-slate-800 [&:disabled]:[-webkit-text-fill-color:currentColor]"
              />
            </div>
          </div>
        </div>

        <div className="col-span-1 md:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-3 shadow-xs">
          <div className="border-b border-slate-100 dark:border-slate-800 pb-2 flex items-center justify-between">
            <span className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <FileText className="h-3.5 w-3.5 text-rose-500" />
              5. รายละเอียดและคำบรรยายทรัพย์สิน
            </span>
            <span className="text-[10px] font-mono text-slate-500">
              รหัสบาร์โค้ด: <span className="text-red-700 dark:text-red-400 font-bold">{formData.barcode}</span>
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                ชื่อ/รายละเอียดทรัพย์สิน บรรทัดที่ 1 *
              </label>
              <Input
                value={formData.desc1}
                onChange={(e) => {
                  setFormData({ ...formData, desc1: e.target.value })
                  onClearError("desc1")
                }}
                maxLength={50}
                className={cn("h-8 text-xs font-medium", errorField === "desc1" && ERR_CLS)}
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                รายละเอียดเพิ่มเติม บรรทัดที่ 2
              </label>
              <Input
                value={formData.desc2}
                onChange={(e) => setFormData({ ...formData, desc2: e.target.value })}
                maxLength={50}
                className="h-8 text-xs"
              />
            </div>
          </div>

          {formError && (
            <div className="mt-1.5 rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{formError}</span>
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center justify-between border-t border-slate-200 dark:border-slate-800 pt-3">
        <Button type="button" variant="outline" size="sm" onClick={onBack} className="h-8 px-4 text-xs">
          <ArrowLeft className="h-3.5 w-3.5 mr-1" />
          กลับ (F12)
        </Button>

        <Button
          type="submit"
          size="sm"
          disabled={submittingPreview}
          className="h-8 px-4 text-xs bg-rose-700 hover:bg-rose-800 text-white font-semibold"
        >
          {submittingPreview ? "กำลังคำนวณตารางค่าเสื่อม..." : "ตรวจสอบและคำนวณตารางค่าเสื่อม (Enter)"}
          <ArrowRight className="h-3.5 w-3.5 ml-1" />
        </Button>
      </div>
    </form>
  )
}
