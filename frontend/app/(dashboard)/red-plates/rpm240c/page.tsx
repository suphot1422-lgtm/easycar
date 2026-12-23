"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { RED_API_BASE } from "../_shared/redUtils"
import { Rpm240CancelView } from "./Rpm240CancelView"
import { Rpm240ClearedList } from "./Rpm240ClearedList"
import { Rpm240ClearView } from "./Rpm240ClearView"
import { RedPlateOptions, Rpm240Screen } from "./types"

export default function RPM240CPage() {
  const router = useRouter()
  const [screen, setScreen] = useState<Rpm240Screen>("list")
  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("ALL")
  const [refreshTick, setRefreshTick] = useState(0)
  const [bannerMsg, setBannerMsg] = useState<string | null>(null)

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
    const matched = options.branches.filter((b) => !b.company_code || b.company_code === companyCode)
    return matched.length > 0 ? matched : options.branches.filter((b) => b.company_code === "99")
  }, [options.branches, companyCode])

  const selectedCompanyName = useMemo(
    () => options.companies.find((c) => c.code === companyCode)?.name || companyCode,
    [options.companies, companyCode]
  )

  const selectedBranchName = useMemo(
    () => filteredBranches.find((b) => b.code === branchCode)?.name || branchCode,
    [filteredBranches, branchCode]
  )

  const handleCompanyChange = useCallback((nextCmp: string) => {
    setCompanyCode(nextCmp)
    setBranchCode("ALL")
  }, [])

  const handleExit = useCallback(() => {
    router.push("/red-plates")
  }, [router])

  const handleReturnedWithMessage = useCallback((msg: string) => {
    setBannerMsg(msg)
    setRefreshTick((t) => t + 1)
    setScreen("list")
  }, [])

  return (
    <div className="h-[calc(100vh-3.5rem)] flex flex-col overflow-hidden bg-slate-50 text-slate-800">
      {screen === "list" && (
        <Rpm240ClearedList
          companyCode={companyCode}
          companyName={selectedCompanyName}
          branchCode={branchCode}
          branchName={selectedBranchName}
          companies={options.companies}
          branches={filteredBranches}
          banks={options.banks}
          refreshTick={refreshTick}
          bannerMsg={bannerMsg}
          onClearBanner={() => setBannerMsg(null)}
          onChangeCompany={handleCompanyChange}
          onChangeBranch={setBranchCode}
          onOpenClear={() => {
            setBannerMsg(null)
            setScreen("clear")
          }}
          onOpenCancelBatch={() => {
            setBannerMsg(null)
            setScreen("cancel")
          }}
          onExit={handleExit}
        />
      )}

      {screen === "clear" && (
        <Rpm240ClearView
          companyCode={companyCode}
          branchCode={branchCode}
          companies={options.companies}
          branches={filteredBranches}
          banks={options.banks}
          onChangeCompany={handleCompanyChange}
          onChangeBranch={setBranchCode}
          onBack={() => setScreen("list")}
          onSaved={handleReturnedWithMessage}
        />
      )}

      {screen === "cancel" && (
        <Rpm240CancelView
          companyCode={companyCode}
          branchCode={branchCode}
          companies={options.companies}
          branches={filteredBranches}
          banks={options.banks}
          onChangeCompany={handleCompanyChange}
          onChangeBranch={setBranchCode}
          onBack={() => setScreen("list")}
          onSaved={handleReturnedWithMessage}
        />
      )}
    </div>
  )
}
