"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { CheckCircle2, CreditCard, Eye, RotateCcw } from "lucide-react"
import { cn } from "@/lib/utils"
import { RED_API_BASE } from "../_shared/redUtils"
import { Rpm240CancelView } from "./Rpm240CancelView"
import { Rpm240ClearedList } from "./Rpm240ClearedList"
import { Rpm240ClearView } from "./Rpm240ClearView"
import { RedPlateOptions, Rpm240Tab } from "./types"

export default function RPM240CPage() {
  const router = useRouter()
  const [activeTab, setActiveTab] = useState<Rpm240Tab>("clear")
  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("00")

  const [options, setOptions] = useState<RedPlateOptions>({
    companies: [
      { code: "99", name: "บ.ระยองอีซูซุเซลส์ จก." },
      { code: "88", name: "บัญชีผู้บริหาร" },
    ],
    branches: [
      { company_code: "99", code: "00", name: "สำนักงานใหญ่" },
      { company_code: "99", code: "01", name: "ปลวกแดง" },
    ],
    banks: [],
  })

  useEffect(() => {
    fetch(`${RED_API_BASE}/lookup/options`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return
        setOptions((prev) => ({
          companies: d.companies?.length ? d.companies : prev.companies,
          branches: d.branches?.length ? d.branches : prev.branches,
          banks: d.banks?.length ? d.banks : prev.banks,
        }))
      })
      .catch(() => {})
  }, [])

  const filteredBranches = useMemo(() => {
    if (companyCode === "ALL") {
      return options.branches.filter((b) => !b.company_code || b.company_code === "99")
    }
    return options.branches.filter((b) => !b.company_code || b.company_code === companyCode)
  }, [options.branches, companyCode])

  const selectedCompanyName = useMemo(
    () => options.companies.find((c) => c.code === companyCode)?.name || companyCode,
    [options.companies, companyCode]
  )

  const selectedBranchName = useMemo(
    () => filteredBranches.find((b) => b.code === branchCode)?.name || branchCode,
    [filteredBranches, branchCode]
  )

  const handleCompanyChange = (nextCmp: string) => {
    setCompanyCode(nextCmp)
    if (nextCmp === "ALL") {
      setBranchCode("ALL")
      return
    }
    const matching = options.branches.filter(
      (b) => !b.company_code || b.company_code === nextCmp
    )
    if (matching.some((b) => b.code === "00")) {
      setBranchCode("00")
    } else if (matching.length > 0) {
      setBranchCode(matching[0].code)
    } else {
      setBranchCode("ALL")
    }
  }

  const handleExit = useCallback(() => {
    router.push("/red-plates")
  }, [router])

  const handleSwitchCancel = useCallback(() => {
    setActiveTab("cancel")
  }, [])

  return (
    <div className="h-[calc(100vh-3.5rem)] flex flex-col overflow-hidden bg-slate-50 text-slate-800">
      {/* Top Title Bar (Zero Action Buttons) */}
      <div className="shrink-0 bg-white border-b border-slate-200 px-4 py-2.5 flex items-center gap-2.5">
        <div className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700">
          <CreditCard className="w-4 h-4" />
        </div>
        <h1 className="text-base font-bold text-slate-900">
          บันทึก/แก้ไข เช็คหักบัญชีธนาคาร ตามเลขที่เช็ค
        </h1>
      </div>

      {/* Shared Company/Branch Selector + 3 Mode Tabs */}
      <div className="shrink-0 bg-white border-b border-slate-200 px-4 py-2 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="flex items-center gap-2">
            <label className="font-semibold text-slate-600">บริษัท:</label>
            <select
              value={companyCode}
              onChange={(e) => handleCompanyChange(e.target.value)}
              className="h-7 px-2 rounded border border-slate-300 bg-white text-xs"
            >
              <option value="ALL">ทั้งหมด</option>
              {options.companies.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} — {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label className="font-semibold text-slate-600">สาขา:</label>
            <select
              value={branchCode}
              onChange={(e) => setBranchCode(e.target.value)}
              className="h-7 px-2 rounded border border-slate-300 bg-white text-xs"
            >
              <option value="ALL">ทั้งหมด</option>
              {filteredBranches.map((b) => (
                <option key={`${b.company_code}-${b.code}`} value={b.code}>
                  {b.code} — {b.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* 3 Mode Tabs */}
        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg border border-slate-200">
          <button
            type="button"
            onClick={() => setActiveTab("clear")}
            className={cn(
              "px-3 py-1 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors",
              activeTab === "clear"
                ? "bg-emerald-700 text-white shadow-sm"
                : "text-slate-600 hover:text-slate-900 hover:bg-white/70"
            )}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            ตัดเช็คหักบัญชี
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("cleared")}
            className={cn(
              "px-3 py-1 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors",
              activeTab === "cleared"
                ? "bg-slate-900 text-white shadow-sm"
                : "text-slate-600 hover:text-slate-900 hover:bg-white/70"
            )}
          >
            <Eye className="w-3.5 h-3.5" />
            ดูรายการที่ตัดบัญชีแล้ว
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("cancel")}
            className={cn(
              "px-3 py-1 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors",
              activeTab === "cancel"
                ? "bg-rose-600 text-white shadow-sm"
                : "text-slate-600 hover:text-slate-900 hover:bg-white/70"
            )}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            ยกเลิกการตัดบัญชี (F5)
          </button>
        </div>
      </div>

      {activeTab === "clear" && (
        <Rpm240ClearView
          companyCode={companyCode}
          branchCode={branchCode}
          banks={options.banks}
          onExit={handleExit}
          onSwitchCancel={handleSwitchCancel}
        />
      )}

      {activeTab === "cleared" && (
        <Rpm240ClearedList
          companyCode={companyCode}
          companyName={selectedCompanyName}
          branchCode={branchCode}
          branchName={selectedBranchName}
          banks={options.banks}
          onExit={handleExit}
          onSwitchCancel={handleSwitchCancel}
        />
      )}

      {activeTab === "cancel" && (
        <Rpm240CancelView
          companyCode={companyCode}
          branchCode={branchCode}
          banks={options.banks}
          onExit={handleExit}
        />
      )}
    </div>
  )
}
