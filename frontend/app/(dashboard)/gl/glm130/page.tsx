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
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Eye,
  Building2,
} from "lucide-react"
import { cn, as400SortCompare } from "@/lib/utils"
import { GLAccountDetailModal } from "../components/GLVoucherModals"

const PAGE_SIZE = 10

export default function GLM130Page() {
  const router = useRouter()
  const [data, setData] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [companyCode, setCompanyCode] = useState("99")
  const [accountType, setAccountType] = useState("")
  const [page, setPage] = useState(1)
  const [selectedRow, setSelectedRow] = useState<number | null>(null)
  const [selectedAccount, setSelectedAccount] = useState<string | null>(null)

  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      let url = `/api/v1/gl/accounts?company_code=${companyCode}&limit=1000`
      if (accountType) url += `&account_type=${accountType}`
      const res = await fetch(url)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const json = await res.json()
      const items = json.items || []
      setData(items)
      if (items.length > 0) setSelectedRow(0)
    } catch (err) {
      console.error("Error loading GSKAC1:", err)
      setData([])
    } finally {
      setLoading(false)
    }
  }, [companyCode, accountType])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  const filteredData = useMemo(() => {
    let result = [...data]
    if (search.trim()) {
      const q = search.trim().toLowerCase()
      result = result.filter(
        (r) =>
          (r.full_account_code && r.full_account_code.toLowerCase().includes(q)) ||
          (r.thai_name && r.thai_name.toLowerCase().includes(q)) ||
          (r.eng_name && r.eng_name.toLowerCase().includes(q)) ||
          (r.acc_grp && String(r.acc_grp).includes(q))
      )
    }
    result.sort((a, b) => as400SortCompare(String(a.full_account_code || ""), String(b.full_account_code || "")))
    return result
  }, [data, search])

  const totalPages = Math.max(1, Math.ceil(filteredData.length / PAGE_SIZE))
  const paginatedData = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredData.slice(start, start + PAGE_SIZE)
  }, [filteredData, page])

  const getTypeLabel = (typ: string, r?: any) => {
    if (r && r.category_name) {
      const col =
        r.category_color === "emerald"
          ? "text-emerald-700 bg-emerald-50 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400"
          : r.category_color === "amber"
          ? "text-amber-700 bg-amber-50 border-amber-300 dark:bg-amber-950/40 dark:text-amber-400"
          : r.category_color === "purple"
          ? "text-purple-700 bg-purple-50 border-purple-300 dark:bg-purple-950/40 dark:text-purple-400"
          : r.category_color === "blue"
          ? "text-blue-700 bg-blue-50 border-blue-300 dark:bg-blue-950/40 dark:text-blue-400"
          : "text-rose-700 bg-rose-50 border-rose-300 dark:bg-rose-950/40 dark:text-rose-400"
      return { label: r.category_name, color: col }
    }
    const grp = String(r?.acc_grp || typ || "").trim()
    if (["0", "1", "2", "3", "4", "A"].includes(grp)) {
      return { label: "สินทรัพย์ (Asset)", color: "text-emerald-700 bg-emerald-50 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400" }
    } else if (["5", "6", "L"].includes(grp)) {
      return { label: "หนี้สิน (Liability)", color: "text-amber-700 bg-amber-50 border-amber-300 dark:bg-amber-950/40 dark:text-amber-400" }
    } else if (["7", "Q"].includes(grp)) {
      return { label: "ส่วนของผู้ถือหุ้น (Equity)", color: "text-purple-700 bg-purple-50 border-purple-300 dark:bg-purple-950/40 dark:text-purple-400" }
    } else if (["8", "R"].includes(grp)) {
      return { label: "รายได้ (Revenue)", color: "text-blue-700 bg-blue-50 border-blue-300 dark:bg-blue-950/40 dark:text-blue-400" }
    } else if (["9", "E"].includes(grp)) {
      return { label: "ค่าใช้จ่าย (Expense)", color: "text-rose-700 bg-rose-50 border-rose-300 dark:bg-rose-950/40 dark:text-rose-400" }
    }
    return { label: "สินทรัพย์ (Asset)", color: "text-emerald-700 bg-emerald-50 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400" }
  }

  const handleRowDoubleClick = (row: any) => {
    if (row && row.full_account_code) {
      setSelectedAccount(row.full_account_code)
    }
  }

  const handleViewCurrent = () => {
    if (selectedRow !== null && paginatedData[selectedRow % PAGE_SIZE]) {
      handleRowDoubleClick(paginatedData[selectedRow % PAGE_SIZE])
    } else if (paginatedData.length > 0) {
      handleRowDoubleClick(paginatedData[0])
    }
  }

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        router.push("/gl")
      } else if (e.key === "F5") {
        e.preventDefault()
        fetchData()
      } else if (e.key === "Enter" && !selectedAccount) {
        if (selectedRow !== null) {
          e.preventDefault()
          handleViewCurrent()
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [router, fetchData, selectedRow, paginatedData, selectedAccount])

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden text-xs">
      {/* Top Banner */}
      <div className="flex items-center justify-between bg-card border-b border-border px-4 py-2 shrink-0">
        <div className="flex items-center gap-3">
          <div className="p-1.5 bg-emerald-500/10 text-emerald-600 rounded">
            <BookOpen className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-sm text-foreground tracking-tight">
                GLM130 — กำหนดผังบัญชีแยกประเภท (Maintain Account Code Master File)
              </span>
              <Badge variant="outline" className="font-mono text-[10px] text-emerald-600 bg-emerald-500/10 border-emerald-500/30">
                ISZLIB/GLSRC (GLM130S / GSKAC1)
              </Badge>
            </div>
            <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
              <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                99 — บ.ระยองอีซูซุเซลส์ จก. (00 — สำนักงานใหญ่)
              </span>
              <span>•</span>
              <span>กำหนดหมวดบัญชี, ประเภท, ลำดับรหัส (ดับเบิลคลิกแถวเพื่อดูการ์ดบัญชี 12 งวด และสั่งพิมพ์)</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 bg-muted/40 px-2 py-0.5 rounded border border-border">
            <Building2 className="h-3.5 w-3.5 text-muted-foreground" />
            <select
              value={companyCode}
              onChange={(e) => {
                setCompanyCode(e.target.value)
                setPage(1)
              }}
              className="bg-transparent font-bold font-mono text-xs outline-none cursor-pointer text-foreground"
            >
              <option value="99">99 - บ.ระยองอีซูซุเซลส์ จก.</option>
              <option value="88">88 - บจก. สงวนไทยสเตนเลส</option>
              <option value="77">77 - บจก. อีซูซุระยอง</option>
              <option value="11">11 - บจก. เอ.ที.พร็อพเพอตี้</option>
            </select>
          </div>

          <div className="flex items-center gap-1 bg-muted/40 px-2 py-0.5 rounded border border-border mr-1">
            <span className="text-[11px] text-muted-foreground">ประเภท:</span>
            <select
              value={accountType}
              onChange={(e) => {
                setAccountType(e.target.value)
                setPage(1)
              }}
              className="bg-transparent font-bold font-mono text-xs outline-none cursor-pointer text-foreground"
            >
              <option value="">ทั้งหมด (All)</option>
              <option value="A">1 - สินทรัพย์ (Asset)</option>
              <option value="L">2 - หนี้สิน (Liability)</option>
              <option value="Q">3 - ส่วนของผู้ถือหุ้น (Equity)</option>
              <option value="R">4 - รายได้ (Revenue)</option>
              <option value="E">5 - ค่าใช้จ่าย (Expense)</option>
            </select>
          </div>

          <div className="relative">
            <Search className="absolute left-2.5 top-1.5 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              type="text"
              placeholder="ค้นหารหัส / ชื่อบัญชี..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
              className="pl-8 h-7 text-xs w-48"
            />
          </div>
        </div>
      </div>

      {/* Main Table */}
      <div className="flex-1 overflow-auto border-b border-border bg-card shadow-inner">
        <Table>
          <TableHeader className="sticky top-0 bg-muted/95 backdrop-blur z-10 border-b border-border">
            <TableRow className="h-7 hover:bg-transparent">
              <TableHead className="w-10 text-center font-mono text-[11px] py-1 px-2">#</TableHead>
              <TableHead className="w-36 text-[11px] font-semibold font-mono">รหัสบัญชี (Account Code)</TableHead>
              <TableHead className="w-14 text-center text-[11px] font-semibold">หมวด</TableHead>
              <TableHead className="w-16 text-center text-[11px] font-semibold">หมวดย่อย</TableHead>
              <TableHead className="w-16 text-center text-[11px] font-semibold">ประเภท</TableHead>
              <TableHead className="w-16 text-center text-[11px] font-semibold">ลำดับ</TableHead>
              <TableHead className="text-[11px] font-semibold">ชื่อบัญชี (ภาษาไทย)</TableHead>
              <TableHead className="text-[11px] font-semibold">ชื่อบัญชี (ภาษาอังกฤษ)</TableHead>
              <TableHead className="w-40 text-center text-[11px] font-semibold">ประเภทบัญชี</TableHead>
              <TableHead className="w-16 text-center text-[11px] font-semibold">สถานะ</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={10} className="h-64 text-center text-xs text-muted-foreground">
                  <div className="flex flex-col items-center justify-center gap-2">
                    <RefreshCw className="h-5 w-5 animate-spin text-emerald-600" />
                    <span>กำลังโหลดผังบัญชีแยกประเภท GSKAC1...</span>
                  </div>
                </TableCell>
              </TableRow>
            ) : paginatedData.length === 0 ? (
              <TableRow>
                <TableCell colSpan={10} className="h-64 text-center text-xs text-muted-foreground">
                  ไม่พบข้อมูลผังบัญชี (บริษัท {companyCode})
                </TableCell>
              </TableRow>
            ) : (
              paginatedData.map((row, rIdx) => {
                const globalIdx = (page - 1) * PAGE_SIZE + rIdx
                const isSelected = selectedRow === globalIdx
                const typeInfo = getTypeLabel(row.account_type, row)
                return (
                  <TableRow
                    key={rIdx}
                    onClick={() => setSelectedRow(globalIdx)}
                    onDoubleClick={() => handleRowDoubleClick(row)}
                    title="ดับเบิลคลิกเพื่อดูการ์ดบัญชี 12 งวด และสั่งพิมพ์"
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
                    <TableCell className="font-mono font-bold text-red-700 dark:text-red-400">
                      {row.full_account_code}
                    </TableCell>
                    <TableCell className="text-center font-mono">{row.acc_grp || "-"}</TableCell>
                    <TableCell className="text-center font-mono">{row.acc_subgrp || "-"}</TableCell>
                    <TableCell className="text-center font-mono">{row.acc_type_code || "-"}</TableCell>
                    <TableCell className="text-center font-mono">{row.acc_running || "-"}</TableCell>
                    <TableCell className="font-medium truncate max-w-xs">{row.thai_name || "-"}</TableCell>
                    <TableCell className="text-muted-foreground truncate max-w-xs">{row.eng_name || "-"}</TableCell>
                    <TableCell className="text-center">
                      <Badge variant="outline" className={cn("font-mono text-[10px] py-0 px-1.5", typeInfo.color)}>
                        {typeInfo.label}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-center">
                      <Badge variant="outline" className="text-[10px] text-emerald-600 bg-emerald-500/10 border-emerald-500/30">
                        Active
                      </Badge>
                    </TableCell>
                  </TableRow>
                )
              })
            )}
          </TableBody>
        </Table>
      </div>

      {/* Footer — Pinned Action Bar & Pagination */}
      <div className="border-t bg-muted/5 shrink-0">
        <div className="flex items-center justify-between px-3 py-1.5 border-b border-border/40 text-[11px]">
          <div className="text-muted-foreground">
            ทั้งหมด: <strong className="text-foreground font-mono">{filteredData.length.toLocaleString()}</strong> บัญชีในผัง (แสดงหน้าละ {PAGE_SIZE} แถว)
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
          <Button
            variant="outline"
            size="sm"
            onClick={handleViewCurrent}
            disabled={paginatedData.length === 0}
            className="h-7 text-[11px] px-2.5 text-blue-600 hover:text-blue-700 hover:bg-blue-50 border-blue-200"
          >
            <Eye className="mr-1 h-3.5 w-3.5" /> ดูการ์ดบัญชี / สั่งพิมพ์ (Enter)
          </Button>

          <Button variant="outline" size="sm" onClick={fetchData} className="h-7 text-[11px] px-2.5">
            <RefreshCw className={cn("mr-1 h-3 w-3", loading && "animate-spin")} /> รีเฟรช (F5)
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

      {/* Universal Account Ledger Card Preview & Print Modal */}
      <GLAccountDetailModal
        isOpen={!!selectedAccount}
        onClose={() => setSelectedAccount(null)}
        accountCode={selectedAccount}
        companyCode={companyCode}
      />
    </div>
  )
}
