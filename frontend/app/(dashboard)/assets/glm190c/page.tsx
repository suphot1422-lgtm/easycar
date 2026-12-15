"use client"

import { useState, useEffect, useCallback } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { CheckCircle2, ArrowLeft, ArrowRight, LogOut } from "lucide-react"
import { cn } from "@/lib/utils"
import {
  LookupItem,
  AssetTypeItem,
  DepTypeItem,
  ScheduleYearRow,
  Glm190FormData,
  Glm190Record,
  getDefaultTodayAS400,
} from "./types"
import { Glm190LookupModals } from "./Glm190LookupModals"
import { Glm190ListStep } from "./Glm190ListStep"
import { Glm190EntryStep } from "./Glm190EntryStep"
import { Glm190ConfirmStep } from "./Glm190ConfirmStep"

const PAGE_SIZE = 10

function buildBarcodePreview(grp: string, typ: string, dept: string, ser: number, startStr: string): string {
  const btyp = ((grp || "").slice(0, 2) + (typ || "").slice(0, 2)).padEnd(4, " ").slice(0, 4)
  const bdep = (dept || "00").padStart(2, "0").slice(0, 2)
  const bmat = typ && typ.length >= 4 ? typ.slice(2, 4) : ""
  const bser = String(ser || 1).padStart(4, "0")
  const parts = (startStr || "").split("/")
  const mm = parts.length === 3 ? parts[1].padStart(2, "0") : "01"
  const yy = parts.length === 3 ? parts[2].slice(-2).padStart(2, "0") : "26"
  return `${btyp}${bdep}${bmat}-${bser}-${mm}${yy}`
}

function calcPrevDayPreview(dateStr: string): string {
  const parts = (dateStr || "").split("/")
  if (parts.length !== 3) return dateStr
  const dd = parseInt(parts[0], 10)
  const mm = parseInt(parts[1], 10)
  const yyRaw = parseInt(parts[2], 10)
  if (isNaN(dd) || isNaN(mm) || isNaN(yyRaw)) return dateStr
  const fullYear = yyRaw < 100 ? (yyRaw >= 50 ? 1900 + yyRaw : 2000 + yyRaw) : yyRaw
  const prevDt = new Date(fullYear, mm - 1, dd - 1)
  return `${String(prevDt.getDate()).padStart(2, "0")}/${String(prevDt.getMonth() + 1).padStart(2, "0")}/${String(prevDt.getFullYear()).slice(-2)}`
}

function calcEndDatePreview(startStr: string, years: number): string {
  if (years <= 0) return startStr
  const parts = (startStr || "").split("/")
  if (parts.length !== 3) return startStr
  const dd = parseInt(parts[0]) || 1
  const mm = parseInt(parts[1]) || 1
  const yy = parseInt(parts[2]) || 26
  const endDt = new Date(2000 + yy + years, mm - 1, dd - 1)
  return `${String(endDt.getDate()).padStart(2, "0")}/${String(endDt.getMonth() + 1).padStart(2, "0")}/${String(endDt.getFullYear()).slice(-2)}`
}

export default function GLM190CPage() {
  const router = useRouter()
  const [step, setStep] = useState<1 | 2 | 3>(1)
  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("00")

  const [records, setRecords] = useState<Glm190Record[]>([])
  const [totalRecords, setTotalRecords] = useState(0)
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [selectedGroup, setSelectedGroup] = useState<string>("ALL")
  const [page, setPage] = useState(1)
  const [selectedRow, setSelectedRow] = useState<number | null>(null)

  const [companies, setCompanies] = useState<LookupItem[]>([])
  const [branches, setBranches] = useState<LookupItem[]>([])
  const [assetGroups, setAssetGroups] = useState<LookupItem[]>([])
  const [departments, setDepartments] = useState<LookupItem[]>([])
  const [accounts, setAccounts] = useState<LookupItem[]>([])
  const [vendors, setVendors] = useState<LookupItem[]>([])
  const [depTypes, setDepTypes] = useState<DepTypeItem[]>([])
  const [assetTypes, setAssetTypes] = useState<AssetTypeItem[]>([])
  const [expectedPrefix, setExpectedPrefix] = useState<string | null>("RY")
  const [nextDocNo, setNextDocNo] = useState("000001")

  const [isBranchOpen, setIsBranchOpen] = useState(false)
  const [branchSearch, setBranchSearch] = useState("")
  const [isDeptOpen, setIsDeptOpen] = useState(false)
  const [deptSearch, setDeptSearch] = useState("")
  const [isAccOpen, setIsAccOpen] = useState(false)
  const [accSearch, setAccSearch] = useState("")
  const [isTypeOpen, setIsTypeOpen] = useState(false)
  const [typeSearch, setTypeSearch] = useState("")
  const [isVendorOpen, setIsVendorOpen] = useState(false)
  const [vendorSearch, setVendorSearch] = useState("")

  const today = getDefaultTodayAS400()
  const [formData, setFormData] = useState<Glm190FormData>({
    doc_no: "000001",
    doc_date: today,
    status: "A",
    branch: "00",
    branch_name: "สำนักงานใหญ่",
    dept_code: "00",
    dept_name: "ส่วนกลาง",
    account_code: "2500000",
    account_name: "",
    group_code: "25",
    type_code: "RYAD",
    type_name: "",
    serial_no: 1,
    dep_type: "101",
    dep_type_name: "คิดค่าเสื่อมแบบเส้นตรง",
    vendor_no: "",
    vendor_name: "",
    start_date: today,
    years: 5,
    end_date: calcEndDatePreview(today, 5),
    cost: 0,
    salvage_value: 1.0,
    acc_dep: 0,
    acc_dep_date: calcPrevDayPreview(today),
    desc1: "",
    desc2: "",
    barcode: "",
    is_edit: false,
  })

  const [scheduleRows, setScheduleRows] = useState<ScheduleYearRow[]>([])
  const [dailyRate, setDailyRate] = useState(0)
  const [wdays, setWdays] = useState(0)
  const [totalScheduledDep, setTotalScheduledDep] = useState(0)
  const [submittingPreview, setSubmittingPreview] = useState(false)
  const [saving, setSaving] = useState(false)
  const [toastMsg, setToastMsg] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [errorField, setErrorField] = useState<string | null>(null)

  const companyName =
    companies.find((c) => c.code === companyCode)?.name || "บริษัท ระยองอีซูซุเซลส์ จำกัด"

  const fetchLookups = useCallback(async (cmp = companyCode, brn = branchCode) => {
    try {
      const res = await fetch(`/api/v1/assets/lookups?company_code=${cmp}&branch_code=${brn}`)
      if (!res.ok) return
      const json = await res.json()
      setCompanies(json.companies || [])
      setBranches(json.branches || [])
      setAssetGroups(json.asset_groups || [])
      setDepartments(json.departments || [])
      setAccounts(json.accounts || [])
      setVendors(json.vendors || [])
      setDepTypes(json.dep_types || [])
      setAssetTypes(json.asset_types || [])
      setExpectedPrefix(json.expected_prefix || null)
      setNextDocNo(json.next_doc_no || "000001")
    } catch (err) {
      console.error("Error fetching lookups:", err)
    }
  }, [companyCode, branchCode])

  const fetchRecords = useCallback(async () => {
    setLoading(true)
    try {
      const grpParam = selectedGroup !== "ALL" ? `&group_code=${selectedGroup}` : ""
      const searchParam = search.trim() ? `&search=${encodeURIComponent(search.trim())}` : ""
      const url = `/api/v1/assets/glm190/records?company_code=${companyCode}&branch_code=${branchCode}&page=${page}&limit=${PAGE_SIZE}${grpParam}${searchParam}`
      const res = await fetch(url)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const json = await res.json()
      setRecords(json.items || [])
      setTotalRecords(json.total || 0)
    } catch (err) {
      console.error("Error fetching records:", err)
      setRecords([])
    } finally {
      setLoading(false)
    }
  }, [companyCode, branchCode, selectedGroup, search, page])

  useEffect(() => {
    fetchLookups(companyCode, branchCode)
  }, [companyCode, branchCode, fetchLookups])

  useEffect(() => {
    fetchRecords()
  }, [fetchRecords])

  const handleNewEntry = useCallback(() => {
    setFormError(null)
    setErrorField(null)
    const brnObj = branches.find((b) => b.code === branchCode) || { code: branchCode, name: "สำนักงานใหญ่" }
    const defDept = departments[0] || { code: "00", name: "ส่วนกลาง" }
    const defAcc = accounts[0] || { code: "2500000", name: "" }
    const grp = defAcc.code.slice(0, 2) || "25"
    const defType =
      assetTypes.find((t) => t.group_code === grp && (!expectedPrefix || t.type_code.startsWith(expectedPrefix))) ||
      assetTypes.find((t) => t.group_code === grp) || { group_code: grp, type_code: "RYAD", name: "", next_serial: 0 }
    const ser = Number(defType.next_serial || 0) + 1
    const dToday = getDefaultTodayAS400()
    setFormData({
      doc_no: nextDocNo,
      doc_date: dToday,
      status: "A",
      branch: brnObj.code,
      branch_name: brnObj.name,
      dept_code: defDept.code,
      dept_name: defDept.name,
      account_code: defAcc.code,
      account_name: defAcc.name,
      group_code: grp,
      type_code: defType.type_code,
      type_name: defType.name,
      serial_no: ser,
      dep_type: "101",
      dep_type_name: depTypes.find((d) => d.code === "101")?.name || "คิดค่าเสื่อมแบบเส้นตรง",
      vendor_no: "",
      vendor_name: "",
      start_date: dToday,
      years: 5,
      end_date: calcEndDatePreview(dToday, 5),
      cost: 0,
      salvage_value: 1.0,
      acc_dep: 0,
      acc_dep_date: calcPrevDayPreview(dToday),
      desc1: "",
      desc2: "",
      barcode: buildBarcodePreview(grp, defType.type_code, defDept.code, ser, dToday),
      is_edit: false,
    })
    setScheduleRows([])
    setStep(2)
  }, [branches, branchCode, departments, accounts, assetTypes, expectedPrefix, nextDocNo, depTypes])

  const handleOpenRecord = async (item: Glm190Record) => {
    setFormError(null)
    setErrorField(null)
    const brnObj = branches.find((b) => b.code === item.branch_code)
    const grp = item.group_code || "25"
    const typ = item.type_code || "RYAD"
    const matchAcc = accounts.find((a) => a.code.startsWith(grp)) || accounts[0]
    const matchType = assetTypes.find((t) => t.group_code === grp && t.type_code === typ)

    let hdr: any = null
    try {
      const q = new URLSearchParams({
        company_code: companyCode,
        branch_code: item.branch_code || branchCode,
        group_code: grp,
        type_code: typ,
        serial_no: String(item.serial_no),
        doc_no: item.doc_no || "",
      })
      const res = await fetch(`/api/v1/assets/glm190/detail?${q.toString()}`)
      if (res.ok) {
        const json = await res.json()
        hdr = json.header
        setScheduleRows(json.schedule || [])
      }
    } catch (err) {
      console.error("Error loading detail:", err)
    }

    const startStr = hdr?.start_date || item.start_date || today
    const yr = hdr?.years ?? item.years ?? 5
    const accCode = hdr?.account_code || matchAcc?.code || `${grp}00000`
    const accName = hdr?.account_name || matchAcc?.name || ""
    setFormData({
      doc_no: hdr?.doc_no || item.doc_no || nextDocNo,
      doc_date: hdr?.doc_date || item.doc_date || today,
      status: hdr?.status || item.status || "A",
      branch: hdr?.branch || item.branch_code || branchCode,
      branch_name: brnObj?.name || "สำนักงานใหญ่",
      dept_code: hdr?.dept_code || item.dept_code || "00",
      dept_name: item.dept_name || "",
      account_code: accCode,
      account_name: accName,
      group_code: grp,
      type_code: typ,
      type_name: matchType?.name || "",
      serial_no: item.serial_no || 1,
      dep_type: hdr?.dep_type || item.dep_type || "101",
      dep_type_name: depTypes.find((d) => d.code === (hdr?.dep_type || item.dep_type))?.name || "",
      vendor_no: hdr?.vendor_no || item.vendor_no || "",
      vendor_name: hdr?.vendor_name || item.vendor_name || "",
      start_date: startStr,
      years: yr,
      end_date: hdr?.end_date || item.end_date || calcEndDatePreview(startStr, yr),
      cost: hdr?.cost ?? item.cost ?? 0,
      salvage_value: hdr?.salvage_value ?? item.salvage_value ?? 1.0,
      acc_dep: hdr?.acc_dep ?? item.prior_dep ?? 0,
      acc_dep_date: hdr?.acc_dep_date || item.acc_dep_date || startStr,
      desc1: hdr?.desc1 || item.desc1 || item.asset_name || "",
      desc2: hdr?.desc2 || item.desc2 || "",
      barcode: hdr?.barcode || item.barcode || buildBarcodePreview(grp, typ, item.dept_code || "00", item.serial_no, startStr),
      is_edit: true,
    })
    setStep(2)
  }

  const handleProceedToReview = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError(null)
    setErrorField(null)
    setSubmittingPreview(true)
    try {
      const res = await fetch("/api/v1/assets/glm190/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company_code: companyCode,
          branch_code: formData.branch,
          ...formData,
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        const det = json.detail
        setFormError(typeof det === "object" ? det.message : det || "ข้อมูลไม่ถูกต้อง")
        setErrorField(typeof det === "object" ? det.field || null : null)
        return
      }
      const norm = json.normalized
      setFormData((prev) => ({
        ...prev,
        years: norm.years,
        end_date: norm.end_date,
        acc_dep: norm.acc_dep,
        acc_dep_date: norm.acc_dep_date,
        salvage_value: norm.salvage_value,
        barcode: norm.barcode,
      }))
      setScheduleRows(json.schedule.rows || [])
      setDailyRate(json.schedule.daily_rate || 0)
      setWdays(json.schedule.wdays || 0)
      setTotalScheduledDep(json.schedule.total_scheduled_dep || 0)
      setStep(3)
    } catch (err: any) {
      setFormError(`เกิดข้อผิดพลาดในการตรวจสอบข้อมูล: ${err.message}`)
    } finally {
      setSubmittingPreview(false)
    }
  }

  const handleSave = async () => {
    setFormError(null)
    setSaving(true)
    try {
      const res = await fetch("/api/v1/assets/glm190/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company_code: companyCode,
          branch_code: formData.branch,
          ...formData,
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        const det = json.detail
        setFormError(typeof det === "object" ? det.message : det || `HTTP ${res.status}`)
        return
      }
      setToastMsg(json.message || `บันทึกเรียบร้อย: ${json.asset_code}`)
      setTimeout(() => setToastMsg(null), 4000)
      setStep(1)
      fetchRecords()
      fetchLookups(companyCode, branchCode)
    } catch (err: any) {
      setFormError(`เกิดข้อผิดพลาดในการบันทึก: ${err.message}`)
    } finally {
      setSaving(false)
    }
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        if (step > 1) setStep(1)
        else router.push("/assets")
      } else if (e.key === "F6" && step === 1) {
        e.preventDefault()
        handleNewEntry()
      } else if (e.key === "F12") {
        e.preventDefault()
        if (isBranchOpen) setIsBranchOpen(false)
        else if (isDeptOpen) setIsDeptOpen(false)
        else if (isAccOpen) setIsAccOpen(false)
        else if (isTypeOpen) setIsTypeOpen(false)
        else if (isVendorOpen) setIsVendorOpen(false)
        else if (step === 3) setStep(2)
        else if (step === 2) setStep(1)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [step, router, handleNewEntry, isBranchOpen, isDeptOpen, isAccOpen, isTypeOpen, isVendorOpen])

  const totalPages = Math.max(1, Math.ceil(totalRecords / PAGE_SIZE))

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden text-xs rounded-lg border border-border shadow-xs">
      <div className="shrink-0 bg-card border-b border-border px-4 py-2">
        <h1 className="text-sm font-bold text-foreground">
          บันทึก ยอดค่าเสื่อมสะสมคงค้างของระบบทรัพย์สิน
        </h1>
      </div>

      <div className={cn("flex-1 min-h-0 p-3", step === 1 ? "flex flex-col overflow-hidden gap-2.5" : "overflow-y-auto space-y-2.5")}>

      {toastMsg && (
        <div className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 p-2.5 rounded-lg flex items-center gap-2 text-xs text-emerald-800 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          <span className="font-semibold">{toastMsg}</span>
        </div>
      )}

      {step === 1 && (
        <Glm190ListStep
          companyCode={companyCode}
          onCompanyChange={(c) => {
            setCompanyCode(c)
            setPage(1)
          }}
          companies={companies}
          branchCode={branchCode}
          onBranchChange={(b) => {
            setBranchCode(b)
            setPage(1)
          }}
          branches={branches}
          assetGroups={assetGroups}
          selectedGroup={selectedGroup}
          onGroupChange={(g) => {
            setSelectedGroup(g)
            setPage(1)
          }}
          search={search}
          onSearchChange={(s) => {
            setSearch(s)
            setPage(1)
          }}
          records={records}
          totalRecords={totalRecords}
          loading={loading}
          page={page}
          totalPages={totalPages}
          pageSize={PAGE_SIZE}
          selectedRow={selectedRow}
          onSelectRow={setSelectedRow}
          onNewEntry={handleNewEntry}
          onRefresh={fetchRecords}
          onOpenRecord={handleOpenRecord}
          onPageChange={setPage}
        />
      )}

      {step === 2 && (
        <Glm190EntryStep
          companyCode={companyCode}
          companyName={companyName}
          formData={formData}
          setFormData={setFormData}
          depTypes={depTypes}
          assetGroups={assetGroups}
          submittingPreview={submittingPreview}
          formError={formError}
          errorField={errorField}
          onClearError={(f) => {
            if (!f || errorField === f) {
              setErrorField(null)
              setFormError(null)
            }
          }}
          onOpenBranchModal={() => setIsBranchOpen(true)}
          onOpenDeptModal={() => setIsDeptOpen(true)}
          onOpenAccModal={() => setIsAccOpen(true)}
          onOpenTypeModal={() => setIsTypeOpen(true)}
          onOpenVendorModal={() => setIsVendorOpen(true)}
          onGroupChange={(newGrp) => {
            const first =
              assetTypes.find((t) => t.group_code === newGrp && (!expectedPrefix || t.type_code.startsWith(expectedPrefix))) ||
              assetTypes.find((t) => t.group_code === newGrp) || { type_code: "", name: "", next_serial: 0 }
            const ser = Number(first.next_serial || 0) + 1
            const matchedAcc =
              accounts.find((a) => a.code === `${newGrp}0000`) ||
              accounts.find((a) => a.code.startsWith(newGrp) && a.code.endsWith("00")) ||
              accounts.find((a) => a.code.startsWith(newGrp))
            setFormData((prev) => ({
              ...prev,
              group_code: newGrp,
              account_code: matchedAcc ? matchedAcc.code : "",
              account_name: matchedAcc ? matchedAcc.name : "",
              type_code: first.type_code,
              type_name: first.name,
              serial_no: ser,
              barcode: buildBarcodePreview(newGrp, first.type_code, prev.dept_code, ser, prev.start_date),
            }))
            if (errorField === "account_code") {
              setErrorField(null)
              setFormError(null)
            }
          }}
          onStartDateOrYearsChange={(newStart, newYears) => {
            setFormData((prev) => ({
              ...prev,
              start_date: newStart,
              years: newYears,
              end_date: calcEndDatePreview(newStart, newYears),
              acc_dep_date: newStart !== prev.start_date ? calcPrevDayPreview(newStart) : prev.acc_dep_date,
              barcode: buildBarcodePreview(prev.group_code, prev.type_code, prev.dept_code, prev.serial_no, newStart),
            }))
          }}
          onBack={() => setStep(1)}
          onSubmit={handleProceedToReview}
        />
      )}

      {step === 3 && (
        <Glm190ConfirmStep
          companyCode={companyCode}
          companyName={companyName}
          formData={formData}
          scheduleRows={scheduleRows}
          dailyRate={dailyRate}
          wdays={wdays}
          totalScheduledDep={totalScheduledDep}
          saving={saving}
          formError={formError}
          onBack={() => setStep(2)}
          onSave={handleSave}
        />
      )}
      </div>

      <Glm190LookupModals
        branches={branches}
        departments={departments}
        accounts={accounts}
        assetTypes={assetTypes}
        vendors={vendors}
        groupCode={formData.group_code}
        expectedPrefix={expectedPrefix}
        isBranchOpen={isBranchOpen}
        setIsBranchOpen={setIsBranchOpen}
        branchSearch={branchSearch}
        setBranchSearch={setBranchSearch}
        onSelectBranch={(b) => {
          setBranchCode(b.code)
          setFormData((prev) => ({ ...prev, branch: b.code, branch_name: b.name }))
          setErrorField(null)
          setFormError(null)
          fetchLookups(companyCode, b.code)
        }}
        isDeptOpen={isDeptOpen}
        setIsDeptOpen={setIsDeptOpen}
        deptSearch={deptSearch}
        setDeptSearch={setDeptSearch}
        onSelectDept={(d) => {
          setFormData((prev) => ({
            ...prev,
            dept_code: d.code,
            dept_name: d.name,
            barcode: buildBarcodePreview(prev.group_code, prev.type_code, d.code, prev.serial_no, prev.start_date),
          }))
          setErrorField(null)
          setFormError(null)
        }}
        isAccOpen={isAccOpen}
        setIsAccOpen={setIsAccOpen}
        accSearch={accSearch}
        setAccSearch={setAccSearch}
        onSelectAcc={(a) => {
          const newGrp = a.code.slice(0, 2)
          setFormData((prev) => {
            if (newGrp !== prev.group_code) {
              const first =
                assetTypes.find((t) => t.group_code === newGrp && (!expectedPrefix || t.type_code.startsWith(expectedPrefix))) ||
                assetTypes.find((t) => t.group_code === newGrp) || { type_code: "", name: "", next_serial: 0 }
              const ser = Number(first.next_serial || 0) + 1
              return {
                ...prev,
                account_code: a.code,
                account_name: a.name,
                group_code: newGrp,
                type_code: first.type_code,
                type_name: first.name,
                serial_no: ser,
                barcode: buildBarcodePreview(newGrp, first.type_code, prev.dept_code, ser, prev.start_date),
              }
            }
            return { ...prev, account_code: a.code, account_name: a.name, group_code: newGrp }
          })
          setErrorField(null)
          setFormError(null)
        }}
        isTypeOpen={isTypeOpen}
        setIsTypeOpen={setIsTypeOpen}
        typeSearch={typeSearch}
        setTypeSearch={setTypeSearch}
        onSelectType={(t) => {
          const ser = Number(t.next_serial || 0) + 1
          setFormData((prev) => ({
            ...prev,
            type_code: t.type_code,
            type_name: t.name,
            serial_no: ser,
            barcode: buildBarcodePreview(prev.group_code, t.type_code, prev.dept_code, ser, prev.start_date),
          }))
          setErrorField(null)
          setFormError(null)
        }}
        isVendorOpen={isVendorOpen}
        setIsVendorOpen={setIsVendorOpen}
        vendorSearch={vendorSearch}
        setVendorSearch={setVendorSearch}
        onSelectVendor={(v) => {
          setFormData((prev) => ({ ...prev, vendor_no: v.code, vendor_name: v.name }))
          setErrorField(null)
          setFormError(null)
        }}
      />

      <footer className="shrink-0 bg-card border-t border-border px-4 py-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-3 text-xs text-slate-500">
          <div className="flex items-center gap-1.5 font-medium text-emerald-600 dark:text-emerald-400">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>ระบบทะเบียนทรัพย์สินพร้อมใช้งาน</span>
          </div>
          <span className="text-slate-300 dark:text-slate-700">|</span>
          <span className="hidden sm:inline text-slate-500 text-[11px]">
            {step === 1 && "F6: บันทึกรายการใหม่ | ดับเบิลคลิกรายการเพื่อดูหรือแก้ไข"}
            {step === 2 && "F4: ค้นหาข้อมูลหลัก | Enter: คำนวณตารางค่าเสื่อมและตรวจสอบ | F12: กลับ"}
            {step === 3 && "Enter: ยืนยันบันทึก | F12: กลับไปแก้ไข"}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {step === 2 && (
            <Button
              type="submit"
              form="glm190-entry-form"
              size="sm"
              disabled={submittingPreview}
              className="h-8 px-4 text-xs bg-rose-700 hover:bg-rose-800 text-white font-semibold"
            >
              {submittingPreview ? "กำลังคำนวณ..." : "ตรวจสอบและคำนวณตารางค่าเสื่อม (Enter)"}
              <ArrowRight className="h-3.5 w-3.5 ml-1" />
            </Button>
          )}
          {step > 1 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => (step === 3 ? setStep(2) : setStep(1))}
              className="h-8 px-3 text-xs font-medium border-slate-300 dark:border-slate-700"
            >
              <ArrowLeft className="h-3.5 w-3.5 mr-1" />
              กลับ (F12)
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => (step > 1 ? setStep(1) : router.push("/assets"))}
            className="h-8 px-3 text-xs font-medium border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <LogOut className="h-3.5 w-3.5 mr-1.5 text-slate-500" />
            ออก (F3)
          </Button>
        </div>
      </footer>
    </div>
  )
}
