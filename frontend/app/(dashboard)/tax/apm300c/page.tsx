"use client"

import React, { useCallback, useEffect, useState } from "react"
import { Apm300ListView } from "./Apm300ListView"
import { Apm300EntryView } from "./Apm300EntryView"
import type { Apm300Meta, Apm300Mode } from "./types"

function getDefaultMonthRange(todayDmy?: string): { from: string; to: string } {
  if (todayDmy && todayDmy.includes("/")) {
    const parts = todayDmy.split("/")
    if (parts.length === 3) {
      return { from: `01/${parts[1]}/${parts[2]}`, to: todayDmy }
    }
  }
  const now = new Date()
  const dd = String(now.getDate()).padStart(2, "0")
  const mm = String(now.getMonth() + 1).padStart(2, "0")
  const yy = String(now.getFullYear()).slice(-2)
  return { from: `01/${mm}/${yy}`, to: `${dd}/${mm}/${yy}` }
}

function dmyToYmdInt(dmy: string): number {
  const parts = (dmy || "").trim().split("/")
  if (parts.length !== 3) return 0
  const dd = parseInt(parts[0], 10) || 0
  const mm = parseInt(parts[1], 10) || 0
  const yy = (parseInt(parts[2], 10) || 0) % 100
  return yy * 10000 + mm * 100 + dd
}

export default function APM300CPage() {
  const [meta, setMeta] = useState<Apm300Meta | null>(null)
  const [view, setView] = useState<"list" | "entry">("list")
  const [entryInitialMode, setEntryInitialMode] = useState<Apm300Mode>("NEW")

  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("00")

  const defaultRange = getDefaultMonthRange()
  const [dateFrom, setDateFrom] = useState(defaultRange.from)
  const [dateTo, setDateTo] = useState(defaultRange.to)

  const [successMessage, setSuccessMessage] = useState("")
  const [refreshToken, setRefreshToken] = useState(0)

  const fetchMeta = useCallback(async (cmp: string) => {
    try {
      const res = await fetch(`/api/v1/tax/apm300c/meta?company_code=${encodeURIComponent(cmp)}`)
      if (res.ok) {
        const json: Apm300Meta = await res.json()
        setMeta(json)
        if (json.today_dmy) {
          const rng = getDefaultMonthRange(json.today_dmy)
          setDateFrom((prev) => prev || rng.from)
          setDateTo((prev) => prev || rng.to)
        }
      }
    } catch {
      // ignore meta error
    }
  }, [])

  useEffect(() => {
    fetchMeta(companyCode)
  }, [companyCode, fetchMeta])

  const handleOpenEntry = useCallback((initialMode: Apm300Mode) => {
    setSuccessMessage("")
    setEntryInitialMode(initialMode)
    setView("entry")
  }, [])

  const handleSavedReturnToList = useCallback(
    (msg: string, savedProcessDate: string) => {
      const savedYmd = dmyToYmdInt(savedProcessDate)
      if (savedYmd > 0) {
        if (dmyToYmdInt(dateFrom) > savedYmd) setDateFrom(savedProcessDate)
        if (dmyToYmdInt(dateTo) < savedYmd) setDateTo(savedProcessDate)
      }
      setSuccessMessage(msg)
      setRefreshToken((t) => t + 1)
      setView("list")
    },
    [dateFrom, dateTo]
  )

  if (view === "entry") {
    return (
      <Apm300EntryView
        meta={meta}
        companyCode={companyCode}
        onCompanyChange={setCompanyCode}
        branchCode={branchCode}
        onBranchChange={setBranchCode}
        initialMode={entryInitialMode}
        onBackToList={() => setView("list")}
        onSavedReturnToList={handleSavedReturnToList}
      />
    )
  }

  return (
    <Apm300ListView
      meta={meta}
      companyCode={companyCode}
      onCompanyChange={(v) => {
        setCompanyCode(v)
        setBranchCode("00")
      }}
      branchCode={branchCode}
      onBranchChange={setBranchCode}
      dateFrom={dateFrom}
      onDateFromChange={setDateFrom}
      dateTo={dateTo}
      onDateToChange={setDateTo}
      successMessage={successMessage}
      onClearSuccess={() => setSuccessMessage("")}
      onSuccessMessage={(msg) => setSuccessMessage(msg)}
      refreshToken={refreshToken}
      onOpenEntry={handleOpenEntry}
    />
  )
}
