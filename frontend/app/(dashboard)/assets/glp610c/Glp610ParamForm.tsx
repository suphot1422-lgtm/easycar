"use client"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { AlertCircle, Calculator, CheckCircle2, FileText, Play } from "lucide-react"
import { Glp610Status } from "./types"

interface Glp610ParamFormProps {
  companyCode: string
  onCompanyChange: (c: string) => void
  companies: { code: string; name: string }[]
  period: string
  onPeriodChange: (p: string) => void
  monthNum: number
  onMonthSelect: (m: number) => void
  processType: "1" | "2"
  onProcessTypeChange: (v: "1" | "2") => void
  reportLang: "1" | "2" | "3"
  onReportLangChange: (v: "1" | "2" | "3") => void
  reUpdate: "N" | "Y"
  onReUpdateChange: (v: "N" | "Y") => void
  statusInfo: Glp610Status | null
  processing: boolean
  formError: string | null
  onSubmit: () => void
}

export function Glp610ParamForm({
  companyCode,
  onCompanyChange,
  companies,
  period,
  onPeriodChange,
  monthNum,
  onMonthSelect,
  processType,
  onProcessTypeChange,
  reportLang,
  onReportLangChange,
  reUpdate,
  onReUpdateChange,
  statusInfo,
  processing,
  formError,
  onSubmit,
}: Glp610ParamFormProps) {
  return (
    <Card className="shrink-0 border-slate-200 dark:border-slate-800 shadow-xs">
      <CardHeader className="bg-slate-100/70 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 pb-3">
        <div className="flex items-center gap-2">
          <Calculator className="h-4 w-4 text-rose-600" />
          <CardTitle className="text-sm font-bold text-slate-800 dark:text-slate-100">
            กำหนดเงื่อนไขประมวลผลค่าเสื่อมราคาสิ้นเดือนเข้าบัญชีแยกประเภท
          </CardTitle>
        </div>
        <CardDescription className="text-xs text-slate-500">
          คำนวณค่าเสื่อมราคาทรัพย์สินประจำงวดแยกตามหมวด สาขา และแผนก เพื่อพิมพ์รายงานตรวจสอบหรือผ่านรายการเข้าบัญชีแยกประเภท
        </CardDescription>
      </CardHeader>

      <CardContent className="p-4 space-y-3 text-xs">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2.5 items-center">
          <div className="md:col-span-6 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">บริษัท *</label>
            <select
              value={companyCode}
              onChange={(e) => onCompanyChange(e.target.value)}
              className="flex-1 min-w-0 h-7 px-2 text-xs rounded border border-input bg-background font-semibold"
            >
              {(companies.length > 0 ? companies : [{ code: "99", name: "บริษัท ระยองอีซูซุเซลส์ จำกัด" }]).map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} — {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-6 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">ประจำงวด / เดือน (ดด/ปป) *</label>
            <div className="flex flex-1 min-w-0 gap-1.5">
              <Input
                value={period}
                onChange={(e) => onPeriodChange(e.target.value)}
                maxLength={5}
                className="h-7 w-24 text-xs font-mono font-bold shrink-0"
              />
              <select
                value={monthNum}
                onChange={(e) => onMonthSelect(Number(e.target.value))}
                className="flex-1 min-w-0 h-7 px-2 text-xs rounded border border-input bg-background font-medium"
              >
                {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => {
                  const yy = (period.split("/")[1] || "26").slice(0, 2)
                  return (
                    <option key={m} value={m}>
                      งวดที่ {String(m).padStart(2, "0")} ({String(m).padStart(2, "0")}/{yy})
                    </option>
                  )
                })}
              </select>
            </div>
          </div>

          <div className="md:col-span-6 flex items-center gap-3 min-w-0 flex-wrap">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">ประเภทการประมวลผล</label>
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input type="radio" name="proc" checked={processType === "1"} onChange={() => onProcessTypeChange("1")} className="accent-rose-600" />
                <span>1. พิมพ์รายงานตรวจสอบก่อนผ่านรายการ</span>
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input type="radio" name="proc" checked={processType === "2"} onChange={() => onProcessTypeChange("2")} className="accent-rose-600" />
                <span>2. ประมวลผลผ่านรายการเข้าบัญชีแยกประเภท</span>
              </label>
            </div>
          </div>

          {processType === "1" ? (
            <div className="md:col-span-6 flex items-center gap-3 min-w-0 flex-wrap">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">ภาษาของชื่อบัญชีในรายงาน</label>
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input type="radio" name="lang" checked={reportLang === "1"} onChange={() => onReportLangChange("1")} className="accent-rose-600" />
                  <span>1. ภาษาไทย</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input type="radio" name="lang" checked={reportLang === "2"} onChange={() => onReportLangChange("2")} className="accent-rose-600" />
                  <span>2. ภาษาอังกฤษ</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input type="radio" name="lang" checked={reportLang === "3"} onChange={() => onReportLangChange("3")} className="accent-rose-600" />
                  <span>3. ทั้งสองภาษา</span>
                </label>
              </div>
            </div>
          ) : (
            <div className="md:col-span-6 flex items-center gap-3 min-w-0 flex-wrap">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">การจัดการหากมีรายการเดิมในงวดนี้</label>
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input type="radio" name="reup" checked={reUpdate === "N"} onChange={() => onReUpdateChange("N")} className="accent-rose-600" />
                  <span>N. อัปเดตทับตามเลขเอกสารเดิม</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input type="radio" name="reup" checked={reUpdate === "Y"} onChange={() => onReUpdateChange("Y")} className="accent-rose-600" />
                  <span className="text-rose-700 font-semibold">Y. ลบรายการเดิมทั้งงวดแล้วผ่านรายการใหม่</span>
                </label>
              </div>
            </div>
          )}
        </div>

        {statusInfo && (
          <div
            className={
              statusInfo.already_posted
                ? "rounded border border-amber-300 bg-amber-50 dark:bg-amber-950/30 px-3 py-2 text-xs text-amber-800 dark:text-amber-300 flex items-center gap-2"
                : "rounded border border-slate-200 bg-slate-50 dark:bg-slate-800/40 px-3 py-2 text-xs text-slate-600 flex items-center gap-2"
            }
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>
              {statusInfo.already_posted
                ? `งวด ${statusInfo.period} บริษัท ${statusInfo.company_code} เคยผ่านรายการเข้าบัญชีแยกประเภทแล้ว (${statusInfo.posted_doc_count} ใบสำคัญ / ${statusInfo.posted_line_count} บรรทัด)`
                : `งวด ${statusInfo.period} บริษัท ${statusInfo.company_code} ยังไม่มีการผ่านรายการค่าเสื่อมราคาเข้าบัญชีแยกประเภท`}
            </span>
          </div>
        )}

        {formError && (
          <div className="rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        <div className="flex justify-end pt-1">
          <Button type="button" onClick={onSubmit} disabled={processing} className="h-9 px-5 text-xs bg-rose-700 hover:bg-rose-800 text-white font-semibold">
            {processType === "1" ? <FileText className="h-3.5 w-3.5 mr-1.5" /> : <Play className="h-3.5 w-3.5 mr-1.5" />}
            {processing
              ? "กำลังประมวลผล..."
              : processType === "1"
              ? "แสดงรายงานตรวจสอบก่อนผ่านรายการ"
              : "ตรวจสอบและผ่านรายการเข้าบัญชีแยกประเภท"}
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
