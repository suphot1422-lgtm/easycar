"use client"

import { Button } from "@/components/ui/button"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { ArrowLeft, Save, AlertCircle } from "lucide-react"
import { formatCurrency } from "@/lib/utils"
import { Glm190FormData, ScheduleYearRow } from "./types"

interface Glm190ConfirmStepProps {
  companyCode: string
  companyName: string
  formData: Glm190FormData
  scheduleRows: ScheduleYearRow[]
  dailyRate: number
  wdays: number
  totalScheduledDep: number
  saving: boolean
  formError: string | null
  onBack: () => void
  onSave: () => void
}

const MONTH_HEADERS = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."]

export function Glm190ConfirmStep({
  companyCode,
  companyName,
  formData,
  scheduleRows,
  dailyRate,
  wdays,
  totalScheduledDep,
  saving,
  formError,
  onBack,
  onSave,
}: Glm190ConfirmStepProps) {
  const fullAssetCode = `${formData.group_code}-${formData.type_code}-${String(formData.serial_no).padStart(4, "0")}`
  const netBookValue = Math.max(0, formData.cost - formData.acc_dep)

  return (
    <div className="space-y-4">
      <div className="bg-card border border-border px-4 py-2.5 rounded-lg flex flex-wrap items-center justify-between gap-2 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-7 h-7 rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-mono font-bold flex items-center justify-center text-xs border border-emerald-200 dark:border-emerald-800">
            03
          </div>
          <div>
            <h2 className="text-sm font-bold text-foreground tracking-wide">ตรวจสอบและยืนยันการบันทึกข้อมูล</h2>
            <p className="text-[11px] text-muted-foreground">
              กรุณาตรวจสอบความถูกต้องของข้อมูลและตารางค่าเสื่อมราคาก่อนยืนยันบันทึกลงในระบบทะเบียนทรัพย์สิน
            </p>
          </div>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6 space-y-5 shadow-sm">
        <div className="border-b border-slate-200 dark:border-slate-800 pb-4 flex flex-wrap justify-between items-start gap-4">
          <div>
            <span className="text-[11px] text-slate-500 tracking-wider font-semibold">
              ใบสำคัญทะเบียนทรัพย์สินถาวร
            </span>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              {companyCode} — {companyName} (สาขา {formData.branch} — {formData.branch_name})
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              แผนก: <span className="font-semibold text-slate-800 dark:text-slate-200">{formData.dept_code} — {formData.dept_name}</span> | วันที่ได้มา:{" "}
              <span className="font-mono font-semibold">{formData.start_date}</span> | สิ้นสุด:{" "}
              <span className="font-mono font-semibold">{formData.end_date}</span>
            </p>
          </div>

          <div className="text-right">
            <span className="text-[11px] text-slate-500 block">เลขที่เอกสาร / รหัสทรัพย์สิน</span>
            <span className="text-base font-mono font-bold text-red-700 dark:text-red-400">
              {formData.doc_no}
            </span>
            <div className="font-mono text-xs font-bold text-slate-800 dark:text-slate-200">{fullAssetCode}</div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-slate-50 dark:bg-slate-800/60 p-4 rounded-lg text-xs">
          <div>
            <span className="text-slate-500 block text-[11px]">ชื่อทรัพย์สิน / รายการ</span>
            <span className="text-sm font-bold text-slate-900 dark:text-white block mt-0.5">{formData.desc1}</span>
            {formData.desc2 && <span className="text-[11px] text-slate-500 block mt-0.5">{formData.desc2}</span>}
          </div>
          <div>
            <span className="text-slate-500 block text-[11px]">ผังบัญชีแยกประเภท</span>
            <span className="font-semibold text-slate-900 dark:text-white block mt-0.5">
              {formData.account_code} — {formData.account_name}
            </span>
            <span className="text-[11px] text-slate-500 block mt-0.5">
              ผู้ขาย: {formData.vendor_no || "-"} {formData.vendor_name ? `— ${formData.vendor_name}` : ""}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 border border-slate-200 dark:border-slate-800 rounded-lg p-4 bg-slate-50/40 dark:bg-slate-900/40">
          <div>
            <span className="text-[11px] text-slate-500 font-medium">ราคาทุนทรัพย์สิน</span>
            <div className="text-base font-mono font-bold text-slate-900 dark:text-white mt-1">
              ฿{formatCurrency(formData.cost)}
            </div>
          </div>
          <div>
            <span className="text-[11px] text-slate-500 font-medium">ค่าเสื่อมสะสมยกมา</span>
            <div className="text-base font-mono font-bold text-rose-600 dark:text-rose-400 mt-1">
              ฿{formatCurrency(formData.acc_dep)}
            </div>
          </div>
          <div>
            <span className="text-[11px] text-slate-500 font-medium">มูลค่าสุทธิตามบัญชียกมา</span>
            <div className="text-base font-mono font-bold text-emerald-700 dark:text-emerald-400 mt-1">
              ฿{formatCurrency(netBookValue)}
            </div>
          </div>
          <div>
            <span className="text-[11px] text-slate-500 font-medium">ค่าเสื่อมสะสมล่วงหน้าทั้งหมด</span>
            <div className="text-base font-mono font-bold text-slate-800 dark:text-slate-200 mt-1">
              ฿{formatCurrency(totalScheduledDep)}
            </div>
            <div className="text-[10px] text-slate-500 font-mono">
              {wdays} วัน ({dailyRate.toFixed(3)} บ./วัน)
            </div>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-slate-800 dark:text-slate-200">
            <span>ตารางคำนวณค่าเสื่อมราคารายปี 12 งวด ({scheduleRows.length} งวดปี)</span>
            <span className="text-[11px] font-normal text-slate-500">
              ราคาซาก: ฿{formatCurrency(formData.salvage_value)}
            </span>
          </div>
          <div className="border border-slate-200 dark:border-slate-800 rounded overflow-x-auto">
            <Table>
              <TableHeader className="bg-slate-100 dark:bg-slate-800/80">
                <TableRow className="h-7 text-[10px]">
                  <TableHead className="w-10 text-center">ปี</TableHead>
                  <TableHead className="w-20 text-center">เริ่ม</TableHead>
                  <TableHead className="w-20 text-center">สิ้นสุด</TableHead>
                  {MONTH_HEADERS.map((mh) => (
                    <TableHead key={mh} className="text-right min-w-[68px]">
                      {mh}
                    </TableHead>
                  ))}
                  <TableHead className="text-right min-w-[85px] font-bold">รวมต่อปี</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {scheduleRows.map((row) => (
                  <TableRow
                    key={row.ypsas1}
                    className={row.is_calsal ? "h-7 text-[11px] bg-slate-50 dark:bg-slate-800/40 text-slate-500" : "h-7 text-[11px]"}
                  >
                    <TableCell className="text-center font-mono font-bold">{row.ypsas1}</TableCell>
                    <TableCell className="text-center font-mono">{row.start_date_fmt}</TableCell>
                    <TableCell className="text-center font-mono">{row.end_date_fmt}</TableCell>
                    {row.months.map((amt, i) => (
                      <TableCell key={i} className="text-right font-mono">
                        {amt > 0 ? formatCurrency(amt) : "-"}
                      </TableCell>
                    ))}
                    <TableCell className="text-right font-mono font-bold text-rose-700 dark:text-rose-400">
                      {formatCurrency(row.tatas1)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      </div>

      {formError && (
        <div className="mt-1.5 rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{formError}</span>
        </div>
      )}

      <div className="flex items-center justify-between border-t border-slate-200 dark:border-slate-800 pt-3">
        <Button type="button" variant="outline" size="sm" onClick={onBack} disabled={saving} className="h-8 px-4 text-xs">
          <ArrowLeft className="h-3.5 w-3.5 mr-1" />
          กลับไปแก้ไขข้อมูล (F12)
        </Button>

        <Button
          type="button"
          size="sm"
          onClick={onSave}
          disabled={saving}
          className="h-8 px-5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-bold shadow-xs"
        >
          <Save className="h-3.5 w-3.5 mr-1.5" />
          {saving ? "กำลังบันทึก..." : "ยืนยันบันทึกข้อมูลเข้าแฟ้มหลัก (Enter)"}
        </Button>
      </div>
    </div>
  )
}
