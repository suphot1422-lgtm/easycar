"use client"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Search,
  Calculator,
  Calendar,
  ArrowRight,
  Building2,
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
    <form onSubmit={onSubmit} className="space-y-2.5">
      {/* 1. ข้อมูลหัวเอกสาร หน่วยงาน และผู้ขาย */}
      <div className="bg-card border border-border rounded-lg px-3.5 py-2.5 shadow-xs space-y-2">
        <div className="border-b border-border pb-1.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Building2 className="h-3.5 w-3.5 text-rose-600 shrink-0" />
            <span className="text-xs font-bold text-foreground">
              1. ข้อมูลหัวเอกสาร หน่วยงาน และผู้ขาย
            </span>
            <span
              className={cn(
                "px-2 py-0.5 rounded text-[10px] font-bold border",
                formData.is_edit
                  ? "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800"
                  : "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800"
              )}
            >
              {formData.is_edit ? "แก้ไข" : "ใหม่"}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px] bg-muted/50 border border-border px-2.5 py-0.5 rounded-md">
            <span className="text-muted-foreground">
              เลขที่เอกสาร: <span className="font-mono font-bold text-rose-700 dark:text-rose-400">{formData.doc_no}</span>
            </span>
            <span className="text-border">|</span>
            <span className="text-muted-foreground">
              วันที่บันทึก: <span className="font-mono font-semibold text-foreground">{formData.doc_date}</span>
            </span>
            <span className="text-border">|</span>
            <span className="text-muted-foreground">
              รหัสทรัพย์สิน: <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">{fullAssetCode}</span>
            </span>
          </div>
        </div>

        <div className="grid grid-cols-12 gap-x-3 gap-y-2 text-xs">
          <div className="col-span-12 md:col-span-4">
            <label className="block text-[11px] font-semibold text-muted-foreground mb-1">บริษัท</label>
            <Input
              value={`${companyCode} — ${companyName}`}
              disabled
              className="h-7 text-xs font-bold text-red-700 dark:text-red-400 bg-muted/50 [&:disabled]:[-webkit-text-fill-color:currentColor]"
            />
          </div>

          <div className="col-span-12 md:col-span-4">
            <label className="block text-[11px] font-semibold text-muted-foreground mb-1">สาขาจัดเก็บ *</label>
            <div className="flex gap-1">
              <Input
                value={`${formData.branch} — ${formData.branch_name}`}
                readOnly
                className={cn("h-7 text-xs bg-muted/50 font-medium", errorField === "branch" && ERR_CLS)}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onOpenBranchModal}
                className="h-7 px-2 text-xs shrink-0"
                title="กด F4 หรือคลิกเพื่อค้นหาสาขา"
              >
                <Search className="h-3 w-3 mr-1 text-muted-foreground" />
                F4
              </Button>
            </div>
          </div>

          <div className="col-span-12 md:col-span-4">
            <label className="block text-[11px] font-semibold text-muted-foreground mb-1">แผนกรับผิดชอบ *</label>
            <div className="flex gap-1">
              <Input
                value={`${formData.dept_code} — ${formData.dept_name}`}
                readOnly
                className={cn("h-7 text-xs bg-muted/50 font-medium", errorField === "dept_code" && ERR_CLS)}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onOpenDeptModal}
                className="h-7 px-2 text-xs shrink-0"
                title="กด F4 หรือคลิกเพื่อค้นหาแผนก"
              >
                <Search className="h-3 w-3 mr-1 text-muted-foreground" />
                F4
              </Button>
            </div>
          </div>

          <div className="col-span-6 md:col-span-2">
            <label className="block text-[11px] font-semibold text-muted-foreground mb-1">เลขที่เอกสาร</label>
            <Input
              value={formData.doc_no}
              readOnly
              className="h-7 text-xs font-mono font-bold text-red-700 dark:text-red-400 bg-muted/50"
            />
          </div>

          <div className="col-span-6 md:col-span-2">
            <label className="block text-[11px] font-semibold text-muted-foreground mb-1">วันที่บันทึกเอกสาร</label>
            <Input
              value={formData.doc_date}
              readOnly
              className="h-7 text-xs font-mono bg-muted/50"
            />
          </div>

          <div className="col-span-12 md:col-span-3">
            <label className="block text-[11px] font-semibold text-muted-foreground mb-1">สถานะระเบียน</label>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setFormData({ ...formData, status: "A" })}
                className={cn(
                  "h-7 flex-1 px-2.5 rounded text-xs font-semibold border transition-colors",
                  formData.status === "A"
                    ? "bg-emerald-600 text-white border-emerald-600"
                    : "bg-muted/40 text-muted-foreground border-border hover:bg-muted"
                )}
              >
                ใช้งานปกติ
              </button>
              <button
                type="button"
                onClick={() => setFormData({ ...formData, status: "I" })}
                className={cn(
                  "h-7 flex-1 px-2.5 rounded text-xs font-semibold border transition-colors",
                  formData.status === "I"
                    ? "bg-rose-600 text-white border-rose-600"
                    : "bg-muted/40 text-muted-foreground border-border hover:bg-muted"
                )}
              >
                ยกเลิก
              </button>
            </div>
          </div>

          <div className="col-span-12 md:col-span-5">
            <label className="block text-[11px] font-semibold text-muted-foreground mb-1">รหัสผู้ขาย / เจ้าหนี้</label>
            <div className="flex gap-1">
              <Input
                value={formData.vendor_no ? `${formData.vendor_no} — ${formData.vendor_name}` : ""}
                readOnly
                className={cn("h-7 text-xs bg-muted/50 font-medium", errorField === "vendor_no" && ERR_CLS)}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onOpenVendorModal}
                className="h-7 px-2 text-xs shrink-0"
                title="กด F4 หรือคลิกเพื่อค้นหาผู้ขาย"
              >
                <Search className="h-3 w-3 mr-1 text-muted-foreground" />
                F4
              </Button>
            </div>
          </div>
        </div>
      </div>
      {/* 2. ผูกผังบัญชี รหัสทรัพย์สิน และรายละเอียด */}
      <div className="bg-card border border-border rounded-lg px-3.5 py-2.5 shadow-xs space-y-2">
        <div className="border-b border-border pb-1.5 flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
            <Calculator className="h-3.5 w-3.5 text-rose-600 shrink-0" />
            2. ผูกผังบัญชี รหัสทรัพย์สิน และรายละเอียด
          </span>
          <span className="text-[11px] font-mono text-muted-foreground">
            รหัสบาร์โค้ด:{" "}
            <span className="text-red-700 dark:text-red-400 font-bold">{formData.barcode}</span>
          </span>
        </div>

        <div className="grid grid-cols-12 gap-x-3 gap-y-2 text-xs">
          <div className="col-span-12 md:col-span-5">
            <label className="block text-[11px] font-semibold text-muted-foreground mb-1">
              ผังบัญชีแยกประเภททรัพย์สิน *
            </label>
            <div className="flex gap-1">
              <Input
                value={`${formData.account_code} — ${formData.account_name}`}
                readOnly
                className={cn("h-7 text-xs bg-muted/50 font-medium", errorField === "account_code" && ERR_CLS)}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onOpenAccModal}
                className="h-7 px-2 text-xs shrink-0"
                title="กด F4 หรือคลิกเพื่อค้นหาผังบัญชี"
              >
                <Search className="h-3 w-3 mr-1 text-muted-foreground" />
                F4
              </Button>
            </div>
          </div>

          <div className="col-span-12 md:col-span-3">
            <label className="block text-[11px] font-semibold text-muted-foreground mb-1">หมวดทรัพย์สิน</label>
            <select
              value={formData.group_code}
              onChange={(e) => onGroupChange(e.target.value)}
              className="h-7 w-full px-2 text-xs rounded border border-input bg-background font-semibold"
            >
              {assetGroups.map((g) => (
                <option key={g.code} value={g.code}>
                  {g.code} — {g.name}
                </option>
              ))}
            </select>
          </div>

          <div className="col-span-12 md:col-span-4">
            <label className="block text-[11px] font-semibold text-muted-foreground mb-1">รหัสประเภทย่อย *</label>
            <div className="flex gap-1">
              <Input
                value={`${formData.type_code} — ${formData.type_name}`}
                readOnly
                className={cn("h-7 text-xs bg-muted/50 font-medium", errorField === "type_code" && ERR_CLS)}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onOpenTypeModal}
                className="h-7 px-2 text-xs shrink-0"
                title="กด F4 หรือคลิกเพื่อค้นหารหัสประเภทย่อย"
              >
                <Search className="h-3 w-3 mr-1 text-muted-foreground" />
                F4
              </Button>
            </div>
          </div>

          <div className="col-span-6 md:col-span-2">
            <label className="block text-[11px] font-semibold text-muted-foreground mb-1">
              ลำดับทรัพย์สิน (อัตโนมัติ)
            </label>
            <Input
              value={String(formData.serial_no).padStart(4, "0")}
              disabled
              className="h-7 text-xs font-mono font-bold text-red-700 dark:text-red-400 bg-muted/50 [&:disabled]:[-webkit-text-fill-color:currentColor]"
            />
          </div>

          <div className="col-span-6 md:col-span-3">
            <label className="block text-[11px] font-semibold text-muted-foreground mb-1">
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
                "h-7 w-full px-2 text-xs rounded border border-input bg-background font-semibold",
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

          <div className="col-span-12 md:col-span-4">
            <label className="block text-[11px] font-semibold text-muted-foreground mb-1">
              ชื่อ/รายละเอียดทรัพย์สิน บรรทัดที่ 1 *
            </label>
            <Input
              value={formData.desc1}
              onChange={(e) => {
                setFormData({ ...formData, desc1: e.target.value })
                onClearError("desc1")
              }}
              maxLength={50}
              className={cn("h-7 text-xs font-medium", errorField === "desc1" && ERR_CLS)}
            />
          </div>

          <div className="col-span-12 md:col-span-3">
            <label className="block text-[11px] font-semibold text-muted-foreground mb-1">
              รายละเอียดเพิ่มเติม บรรทัดที่ 2
            </label>
            <Input
              value={formData.desc2}
              onChange={(e) => setFormData({ ...formData, desc2: e.target.value })}
              maxLength={50}
              className="h-7 text-xs"
            />
          </div>
        </div>
      </div>
      {/* 3. ตารางและมูลค่าค่าเสื่อมราคา */}
      <div className="bg-card border border-border rounded-lg px-3.5 py-2.5 shadow-xs space-y-2">
        <div className="border-b border-border pb-1.5 flex items-center gap-1.5">
          <Calendar className="h-3.5 w-3.5 text-rose-600 shrink-0" />
          <span className="text-xs font-bold text-foreground">3. ตารางและมูลค่าค่าเสื่อมราคา</span>
        </div>

        <div className="grid grid-cols-12 gap-x-3 gap-y-2 text-xs">
          <div className="col-span-6 md:col-span-4">
            <label className="block text-[11px] font-semibold text-muted-foreground mb-1">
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

          <div className="col-span-3 md:col-span-2">
            <label className="block text-[11px] font-semibold text-muted-foreground mb-1">จำนวนปี *</label>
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
              className={cn("h-7 text-xs font-mono font-bold", errorField === "years" && ERR_CLS)}
              min={0}
              max={50}
            />
          </div>

          <div className="col-span-3 md:col-span-2">
            <label className="block text-[11px] font-semibold text-muted-foreground mb-1">วันสิ้นสุด</label>
            <Input
              value={formData.end_date}
              disabled
              className="h-7 text-xs font-mono text-red-700 dark:text-red-400 bg-muted/50 [&:disabled]:[-webkit-text-fill-color:currentColor]"
            />
          </div>

          <div className="col-span-12 md:col-span-4">
            <label className="block text-[11px] font-semibold text-muted-foreground mb-1">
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

          <div className="col-span-6 md:col-span-3">
            <label className="block text-[11px] font-semibold text-muted-foreground mb-1">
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
              className={cn("h-7 text-xs font-mono font-bold text-right", errorField === "cost" && ERR_CLS)}
            />
          </div>

          <div className="col-span-6 md:col-span-3">
            <label className="block text-[11px] font-semibold text-muted-foreground mb-1">
              ราคาซาก (บาท)
            </label>
            <Input
              type="number"
              step="0.01"
              value={isNoDep ? formData.cost : formData.salvage_value}
              disabled={isNoDep}
              onChange={(e) => setFormData({ ...formData, salvage_value: parseFloat(e.target.value) || 0 })}
              onFocus={(e) => e.target.select()}
              className="h-7 text-xs font-mono text-right"
            />
          </div>

          <div className="col-span-6 md:col-span-3">
            <label className="block text-[11px] font-semibold text-muted-foreground mb-1">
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
                "h-7 text-xs font-mono font-bold text-right text-rose-600 dark:text-rose-400",
                errorField === "acc_dep" && ERR_CLS
              )}
            />
          </div>

          <div className="col-span-6 md:col-span-3">
            <label className="block text-[11px] font-semibold text-muted-foreground mb-1">
              มูลค่าสุทธิตามบัญชียกมา
            </label>
            <Input
              value={`฿${formatCurrency(netBookValue)}`}
              disabled
              className="h-7 text-xs font-mono font-bold text-right text-emerald-700 dark:text-emerald-400 bg-muted/50 [&:disabled]:[-webkit-text-fill-color:currentColor]"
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

      <div className="flex items-center justify-between pt-1">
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
