"use client"

import { useState, useEffect, useMemo, useCallback } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  Search,
  RefreshCw,
  ArrowLeft,
  SearchCheck,
  ChevronLeft,
  ChevronRight,
  BookOpen,
  FileText,
  Building2,
  Receipt,
  Scale,
} from "lucide-react"
import { formatCurrency, cn, as400SortCompare } from "@/lib/utils"

const PAGE_SIZE = 14

export default function GLQ110Page() {
  const router = useRouter()
  const [activeTab, setActiveTab] = useState<"f1" | "f2" | "f3" | "f4" | "f5">("f1")
  const [period, setPeriod] = useState<number>(1)
  const [companyCode, setCompanyCode] = useState<string>("77")
  const [search, setSearch] = useState<string>("")
  const [page, setPage] = useState<number>(1)
  const [selectedRow, setSelectedRow] = useState<number | null>(null)
  const [loading, setLoading] = useState<boolean>(true)

  // Data states
  const [accounts, setAccounts] = useState<any[]>([])
  const [journals, setJournals] = useState<any[]>([])
  const [trialBalance, setTrialBalance] = useState<any[]>([])

  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      if (activeTab === "f1") {
        const res = await fetch(`/api/v1/gl/accounts?company_code=${companyCode}&limit=1000`)
        const json = await res.json()
        setAccounts(json.items || [])
      } else if (activeTab === "f2" || activeTab === "f3") {
        const res = await fetch(`/api/v1/gl/journals?limit=1000`)
        const json = await res.json()
        setJournals(json.items || [])
      } else if (activeTab === "f4" || activeTab === "f5") {
        const res = await fetch(`/api/v1/gl/trial-balance?period=${period}&company_code=${companyCode}&limit=1000`)
        const json = await res.json()
        setTrialBalance(json.items || [])
      }
      setSelectedRow(0)
    } catch (err) {
      console.error("Error loading GLQ110 data:", err)
    } finally {
      setLoading(false)
    }
  }, [activeTab, companyCode, period])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  // Current view raw dataset
  const currentDataset = useMemo(() => {
    if (activeTab === "f1") return accounts
    if (activeTab === "f2" || activeTab === "f3") return journals
    return trialBalance
  }, [activeTab, accounts, journals, trialBalance])

  // Filter & AS/400 Sort
  const filteredData = useMemo(() => {
    let result = [...currentDataset]
    if (search.trim()) {
      const q = search.trim().toLowerCase()
      result = result.filter((row) =>
        Object.values(row).some(
          (val) => val !== null && val !== undefined && String(val).toLowerCase().includes(q)
        )
      )
    }

    if (activeTab === "f1") {
      result.sort((a, b) => as400SortCompare(String(a.full_account_code || ""), String(b.full_account_code || "")))
    } else if (activeTab === "f2") {
      result.sort((a, b) => as400SortCompare(String(a.doc_no || ""), String(b.doc_no || "")))
    } else if (activeTab === "f3") {
      result.sort((a, b) => as400SortCompare(String(a.account_code || ""), String(b.account_code || "")))
    } else if (activeTab === "f4") {
      result.sort((a, b) => as400SortCompare(String(a.prefix_code || ""), String(b.prefix_code || "")))
    } else if (activeTab === "f5") {
      result.sort((a, b) => as400SortCompare(String(a.account_code || ""), String(b.account_code || "")))
    }

    return result
  }, [currentDataset, search, activeTab])

  const totalPages = Math.max(1, Math.ceil(filteredData.length / PAGE_SIZE))
  const paginatedData = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredData.slice(start, start + PAGE_SIZE)
  }, [filteredData, page])

  // Totals for journals and trial balance
  const tabTotals = useMemo(() => {
    let dr = 0
    let cr = 0
    if (activeTab === "f2" || activeTab === "f3") {
      filteredData.forEach((r) => {
        const amt = Number(r.amount) || 0
        if (r.debit_credit === "D") dr += amt
        else cr += amt
      })
    } else if (activeTab === "f4" || activeTab === "f5") {
      filteredData.forEach((r) => {
        const bal = Number(r.balance_amount) || 0
        if (bal >= 0) dr += bal
        else cr += Math.abs(bal)
      })
    }
    return { dr, cr }
  }, [filteredData, activeTab])

  // Keyboard shortcut listener for F1 - F6, F3 / F12
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F1") { e.preventDefault(); setActiveTab("f1"); setPage(1) }
      else if (e.key === "F2") { e.preventDefault(); setActiveTab("f2"); setPage(1) }
      else if (e.key === "F3") { e.preventDefault(); router.push("/gl") }
      else if (e.key === "F4") { e.preventDefault(); setActiveTab("f4"); setPage(1) }
      else if (e.key === "F5") { e.preventDefault(); setActiveTab("f5"); setPage(1) }
      else if (e.key === "F6") { e.preventDefault(); fetchData() }
      else if (e.key === "F12") { e.preventDefault(); router.push("/gl") }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [router, fetchData])

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden text-xs">
      {/* Top Banner */}
      <div className="flex items-center justify-between bg-card border-b border-border px-4 py-2 shrink-0">
        <div className="flex items-center gap-3">
          <div className="p-1.5 bg-emerald-500/10 text-emerald-600 rounded">
            <SearchCheck className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-sm text-foreground tracking-tight">
                GLQ110 — สอบถามข้อมูลระบบบัญชีแยกประเภท (Inquiry Monthly G/L Information)
              </span>
              <Badge variant="outline" className="font-mono text-[10px] text-emerald-600 bg-emerald-500/10 border-emerald-500/30">
                ISZLIB/GLSRC (GLQ110S)
              </Badge>
            </div>
            <p className="text-[11px] text-muted-foreground">
              สืบค้นข้อมูลหลายมิติ: ผังบัญชี, สมุดรายวันแยกตามเอกสาร/รหัสบัญชี, และงบทดลองตามแผนก/บริษัท
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <div className="flex items-center gap-1 bg-muted/40 px-2 py-0.5 rounded border border-border mr-1">
            <span className="text-[11px] text-muted-foreground">บริษัท:</span>
            <select
              value={companyCode}
              onChange={(e) => { setCompanyCode(e.target.value); setPage(1) }}
              className="bg-transparent font-bold font-mono text-xs outline-none cursor-pointer text-foreground"
            >
              <option value="77">77 - บจก. อีซูซุระยอง</option>
              <option value="11">11 - บจก. เอ.ที.พร็อพเพอตี้</option>
            </select>
          </div>

          <div className="flex items-center gap-1 bg-muted/40 px-2 py-0.5 rounded border border-border mr-1">
            <span className="text-[11px] text-muted-foreground">งวด:</span>
            <select
              value={period}
              onChange={(e) => { setPeriod(Number(e.target.value)); setPage(1) }}
              className="bg-transparent font-bold font-mono text-xs outline-none cursor-pointer text-foreground"
            >
              {Array.from({ length: 12 }, (_, i) => i + 1).map((p) => (
                <option key={p} value={p}>งวด {p}</option>
              ))}
            </select>
          </div>

          <Button variant="outline" size="sm" onClick={fetchData} className="h-7 text-xs px-2.5">
            <RefreshCw className={cn("mr-1 h-3 w-3", loading && "animate-spin")} /> รีเฟรช (F6)
          </Button>
        </div>
      </div>

      {/* AS/400 Function Key Navigation Tabs */}
      <div className="flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1 bg-muted/40 p-0.5 rounded border border-border">
          <Button
            size="sm"
            variant={activeTab === "f1" ? "default" : "ghost"}
            className={cn("h-6 text-[11px] px-2.5", activeTab === "f1" && "bg-emerald-600 hover:bg-emerald-700 text-white")}
            onClick={() => { setActiveTab("f1"); setPage(1) }}
          >
            <BookOpen className="mr-1 h-3 w-3" /> F1 — ผังบัญชี (ACCT. DSC)
          </Button>
          <Button
            size="sm"
            variant={activeTab === "f2" ? "default" : "ghost"}
            className={cn("h-6 text-[11px] px-2.5", activeTab === "f2" && "bg-emerald-600 hover:bg-emerald-700 text-white")}
            onClick={() => { setActiveTab("f2"); setPage(1) }}
          >
            <FileText className="mr-1 h-3 w-3" /> F2 — รายการตามเอกสาร (G/L DOC)
          </Button>
          <Button
            size="sm"
            variant={activeTab === "f3" ? "default" : "ghost"}
            className={cn("h-6 text-[11px] px-2.5", activeTab === "f3" && "bg-emerald-600 hover:bg-emerald-700 text-white")}
            onClick={() => { setActiveTab("f3"); setPage(1) }}
          >
            <Receipt className="mr-1 h-3 w-3" /> F3 — รายการตามบัญชี (G/L ACCT)
          </Button>
          <Button
            size="sm"
            variant={activeTab === "f4" ? "default" : "ghost"}
            className={cn("h-6 text-[11px] px-2.5", activeTab === "f4" && "bg-emerald-600 hover:bg-emerald-700 text-white")}
            onClick={() => { setActiveTab("f4"); setPage(1) }}
          >
            <Building2 className="mr-1 h-3 w-3" /> F4 — งบทดลองตามแผนก (T/B PREF)
          </Button>
          <Button
            size="sm"
            variant={activeTab === "f5" ? "default" : "ghost"}
            className={cn("h-6 text-[11px] px-2.5", activeTab === "f5" && "bg-emerald-600 hover:bg-emerald-700 text-white")}
            onClick={() => { setActiveTab("f5"); setPage(1) }}
          >
            <Scale className="mr-1 h-3 w-3" /> F5 — งบทดลองตามบริษัท (T/B CMP)
          </Button>
        </div>

        <div className="relative flex-1 max-w-xs">
          <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            placeholder="ค้นหาในหน้านี้..."
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1) }}
            className="pl-8 h-7 text-xs"
          />
        </div>
      </div>

      {/* Main Table Area */}
      <div className="flex-1 overflow-auto border border-border rounded-md bg-card shadow-inner">
        <Table>
          <TableHeader className="sticky top-0 bg-muted/95 backdrop-blur z-10 border-b border-border">
            {activeTab === "f1" && (
              <TableRow className="h-7 hover:bg-transparent">
                <TableHead className="w-10 text-center font-mono text-[11px] py-1 px-2">#</TableHead>
                <TableHead className="w-36 text-[11px] font-semibold font-mono">รหัสบัญชี (Account Code)</TableHead>
                <TableHead className="text-[11px] font-semibold">ชื่อบัญชี (Account Name)</TableHead>
                <TableHead className="w-24 text-center text-[11px] font-semibold">ประเภทบัญชี</TableHead>
                <TableHead className="w-20 text-center text-[11px] font-semibold">บริษัท</TableHead>
                <TableHead className="w-20 text-center text-[11px] font-semibold">สถานะ</TableHead>
              </TableRow>
            )}
            {(activeTab === "f2" || activeTab === "f3") && (
              <TableRow className="h-7 hover:bg-transparent">
                <TableHead className="w-10 text-center font-mono text-[11px] py-1 px-2">#</TableHead>
                <TableHead className="w-16 text-center text-[11px] font-semibold">ประเภท</TableHead>
                <TableHead className="w-24 text-center text-[11px] font-semibold font-mono">เลขที่ใบสำคัญ</TableHead>
                <TableHead className="w-20 text-center text-[11px] font-semibold">วันที่เอกสาร</TableHead>
                <TableHead className="w-32 text-[11px] font-semibold font-mono">รหัสบัญชี</TableHead>
                <TableHead className="text-[11px] font-semibold">คำอธิบายรายการ (Narration)</TableHead>
                <TableHead className="w-16 text-center text-[11px] font-semibold">Dr/Cr</TableHead>
                <TableHead className="w-32 text-right text-[11px] font-semibold font-mono">จำนวนเงิน</TableHead>
              </TableRow>
            )}
            {(activeTab === "f4" || activeTab === "f5") && (
              <TableRow className="h-7 hover:bg-transparent">
                <TableHead className="w-10 text-center font-mono text-[11px] py-1 px-2">#</TableHead>
                <TableHead className="w-24 text-center text-[11px] font-semibold font-mono">Prefix Code</TableHead>
                <TableHead className="w-32 text-[11px] font-semibold font-mono">รหัสบัญชี</TableHead>
                <TableHead className="text-[11px] font-semibold">ชื่อบัญชี</TableHead>
                <TableHead className="w-32 text-right text-[11px] font-semibold font-mono">ยอดยกมา (B/F)</TableHead>
                <TableHead className="w-32 text-right text-[11px] font-semibold font-mono">เคลื่อนไหวในงวด</TableHead>
                <TableHead className="w-36 text-right text-[11px] font-semibold font-mono">ยอดคงเหลือสุทธิ</TableHead>
              </TableRow>
            )}
          </TableHeader>

          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={8} className="h-64 text-center text-xs text-muted-foreground">
                  <div className="flex flex-col items-center justify-center gap-2">
                    <RefreshCw className="h-5 w-5 animate-spin text-emerald-600" />
                    <span>กำลังโหลดข้อมูลสอบถาม GLQ110...</span>
                  </div>
                </TableCell>
              </TableRow>
            ) : paginatedData.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="h-64 text-center text-xs text-muted-foreground">
                  ไม่พบข้อมูลตามเงื่อนไขที่เลือก
                </TableCell>
              </TableRow>
            ) : (
              paginatedData.map((row, rIdx) => {
                const globalIdx = (page - 1) * PAGE_SIZE + rIdx
                const isSelected = selectedRow === globalIdx

                return (
                  <TableRow
                    key={rIdx}
                    onClick={() => setSelectedRow(globalIdx)}
                    className={cn(
                      "h-8 py-1 px-2.5 cursor-pointer text-xs transition-colors border-b border-border/50",
                      isSelected
                        ? "bg-emerald-500/10 hover:bg-emerald-500/15 font-medium"
                        : "hover:bg-muted/40",
                      rIdx % 2 === 1 && !isSelected && "bg-muted/15"
                    )}
                  >
                    <TableCell className="font-mono text-center text-muted-foreground text-[10px] py-1 px-2">
                      {globalIdx + 1}
                    </TableCell>

                    {activeTab === "f1" && (
                      <>
                        <TableCell className="font-mono font-bold text-red-700 dark:text-red-400">
                          {row.full_account_code}
                        </TableCell>
                        <TableCell className="font-medium truncate max-w-xs">{row.display_name}</TableCell>
                        <TableCell className="text-center">
                          <Badge variant="outline" className="font-mono text-[10px]">
                            {row.account_type || "-"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-center font-mono">{row.company_code}</TableCell>
                        <TableCell className="text-center">
                          <Badge variant="outline" className="text-[10px] text-emerald-600 bg-emerald-500/10 border-emerald-500/30">
                            Active
                          </Badge>
                        </TableCell>
                      </>
                    )}

                    {(activeTab === "f2" || activeTab === "f3") && (
                      <>
                        <TableCell className="text-center font-mono">
                          <Badge variant="outline" className="text-[10px]">{row.doc_code}</Badge>
                        </TableCell>
                        <TableCell className="text-center font-mono font-bold text-red-700 dark:text-red-400">
                          {row.doc_no}
                        </TableCell>
                        <TableCell className="text-center font-mono">{row.doc_date_formatted || "-"}</TableCell>
                        <TableCell className="font-mono font-semibold text-emerald-600">{row.account_code}</TableCell>
                        <TableCell className="truncate max-w-xs">{row.narration || "-"}</TableCell>
                        <TableCell className="text-center font-mono font-bold">
                          <Badge
                            variant="outline"
                            className={cn(
                              "text-[10px]",
                              row.debit_credit === "D"
                                ? "text-emerald-600 bg-emerald-500/10 border-emerald-500/30"
                                : "text-indigo-600 bg-indigo-500/10 border-indigo-500/30"
                            )}
                          >
                            {row.debit_credit}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right font-mono font-bold text-foreground">
                          {formatCurrency(row.amount)}
                        </TableCell>
                      </>
                    )}

                    {(activeTab === "f4" || activeTab === "f5") && (
                      <>
                        <TableCell className="text-center">
                          <Badge variant="outline" className="font-mono text-[10px] text-emerald-600 bg-emerald-500/10 border-emerald-500/30">
                            {row.prefix_code || "0000"}
                          </Badge>
                        </TableCell>
                        <TableCell className="font-mono font-bold text-red-700 dark:text-red-400">
                          {row.account_code}
                        </TableCell>
                        <TableCell className="font-medium truncate max-w-xs">{row.account_name || "-"}</TableCell>
                        <TableCell className="text-right font-mono text-muted-foreground">{formatCurrency(row.brought_forward)}</TableCell>
                        <TableCell className="text-right font-mono">{formatCurrency(row.period_movement)}</TableCell>
                        <TableCell className="text-right font-mono font-bold text-foreground">{formatCurrency(row.balance_amount)}</TableCell>
                      </>
                    )}
                  </TableRow>
                )
              })
            )}
          </TableBody>
        </Table>
      </div>

      {/* Footer — Pinned Action Bar & Pagination (SSM111 / AGENTS.md Gold Standard) */}
      <div className="border-t bg-muted/5 shrink-0">
        {/* Pagination & Totals Row */}
        <div className="flex items-center justify-between px-3 py-1.5 border-b border-border/40 text-[11px]">
          <div className="flex items-center gap-4">
            <span className="text-muted-foreground">
              ทั้งหมด: <strong className="text-foreground font-mono">{filteredData.length.toLocaleString()}</strong> รายการ
            </span>
            {(activeTab === "f2" || activeTab === "f3") && (
              <>
                <span className="text-muted-foreground">
                  เดบิต (Dr): <strong className="text-emerald-600 font-mono font-bold">฿{formatCurrency(tabTotals.dr)}</strong>
                </span>
                <span className="text-muted-foreground">
                  เครดิต (Cr): <strong className="text-indigo-600 font-mono font-bold">฿{formatCurrency(tabTotals.cr)}</strong>
                </span>
              </>
            )}
            {(activeTab === "f4" || activeTab === "f5") && (
              <>
                <span className="text-muted-foreground">
                  เดบิตคงเหลือ: <strong className="text-emerald-600 font-mono font-bold">฿{formatCurrency(tabTotals.dr)}</strong>
                </span>
                <span className="text-muted-foreground">
                  เครดิตคงเหลือ: <strong className="text-indigo-600 font-mono font-bold">฿{formatCurrency(tabTotals.cr)}</strong>
                </span>
              </>
            )}
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-muted-foreground font-mono">
              หน้า {page} / {totalPages}
            </span>
            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="h-6 w-6 p-0"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="h-6 w-6 p-0"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </div>

        {/* Function Keys Row */}
        <div className="flex items-center gap-2 px-3 py-2">
          <Button variant="outline" size="sm" onClick={fetchData} className="h-7 text-[11px] px-2.5">
            <RefreshCw className={cn("mr-1 h-3 w-3", loading && "animate-spin")} /> รีเฟรช (F6)
          </Button>

          <div className="flex-1" />

          <Button
            variant="outline"
            size="sm"
            className="h-7 text-xs"
            onClick={() => router.push("/gl")}
          >
            <ArrowLeft className="mr-1 h-3 w-3" /> ออก (F3)
          </Button>
        </div>
      </div>
    </div>
  )
}
