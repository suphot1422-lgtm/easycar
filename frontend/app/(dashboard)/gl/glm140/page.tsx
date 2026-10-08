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
  Coins,
  ChevronLeft,
  ChevronRight,
} from "lucide-react"
import { formatCurrency, cn, as400SortCompare } from "@/lib/utils"
import { GLAccountDetailModal } from "../components/GLVoucherModals"

const PAGE_SIZE = 10

export default function GLM140Page() {
  const router = useRouter()
  const [data, setData] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [period, setPeriod] = useState(1)
  const [page, setPage] = useState(1)
  const [selectedRow, setSelectedRow] = useState<number | null>(null)
  const [selectedAccount, setSelectedAccount] = useState<string | null>(null)

  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(`/api/v1/gl/trial-balance?period=${period}&limit=500`)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const json = await res.json()
      setData(json.items || [])
      if (json.items?.length > 0) setSelectedRow(0)
    } catch (err) {
      console.error("Error loading GLM140 budget:", err)
      setData([])
    } finally {
      setLoading(false)
    }
  }, [period])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  const filteredData = useMemo(() => {
    let result = [...data]
    if (search.trim()) {
      const q = search.trim().toLowerCase()
      result = result.filter(
        (r) =>
          (r.account_code && r.account_code.toLowerCase().includes(q)) ||
          (r.account_name && r.account_name.toLowerCase().includes(q)) ||
          (r.prefix_code && r.prefix_code.toLowerCase().includes(q))
      )
    }
    result.sort((a, b) => as400SortCompare(String(a.account_code || ""), String(b.account_code || "")))
    return result
  }, [data, search])

  const totalPages = Math.max(1, Math.ceil(filteredData.length / PAGE_SIZE))
  const paginatedData = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredData.slice(start, start + PAGE_SIZE)
  }, [filteredData, page])

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        router.push("/gl")
      } else if (e.key === "F5") {
        e.preventDefault()
        fetchData()
      }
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
            <Coins className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-sm text-foreground tracking-tight">
                GLM140 — บันทึกงบประมาณงบทดลอง (Maintain Budget Value For Trial Balance)
              </span>
              <Badge variant="outline" className="font-mono text-[10px] text-emerald-600 bg-emerald-500/10 border-emerald-500/30">
                ISZLIB/GLSRC (GLM140S / GSKBYY)
              </Badge>
            </div>
            <p className="text-[11px] text-muted-foreground">
              กำหนดเป้าหมายงบประมาณรายรับ-รายจ่าย 12 งวด สำหรับเปรียบเทียบในงบทดลอง
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 bg-muted/40 px-2 py-0.5 rounded border border-border">
            <span className="text-[11px] text-muted-foreground">งวดที่:</span>
            <select
              value={period}
              onChange={(e) => {
                setPeriod(Number(e.target.value))
                setPage(1)
              }}
              className="bg-transparent font-bold font-mono text-xs outline-none cursor-pointer text-foreground"
            >
              {Array.from({ length: 12 }, (_, i) => i + 1).map((p) => (
                <option key={p} value={p}>งวด {p} (เดือน {p})</option>
              ))}
            </select>
          </div>

          <div className="relative">
            <Search className="absolute left-2.5 top-1.5 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              type="text"
              placeholder="ค้นหารหัสบัญชี / ชื่อบัญชี..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
              className="pl-8 h-7 text-xs w-52"
            />
          </div>
        </div>
      </div>

      {/* Main Table */}
      <div className="flex-1 overflow-auto border border-border rounded-md bg-card shadow-inner">
        <Table>
          <TableHeader className="sticky top-0 bg-muted/95 backdrop-blur z-10 border-b border-border">
            <TableRow className="h-7 hover:bg-transparent">
              <TableHead className="w-10 text-center font-mono text-[11px] py-1 px-2">#</TableHead>
              <TableHead className="w-36 text-[11px] font-semibold font-mono">รหัสบัญชี (Account Code)</TableHead>
              <TableHead className="text-[11px] font-semibold">ชื่อบัญชี</TableHead>
              <TableHead className="w-24 text-center text-[11px] font-semibold font-mono">Prefix Code</TableHead>
              <TableHead className="w-20 text-center text-[11px] font-semibold">ประเภท</TableHead>
              <TableHead className="w-36 text-right text-[11px] font-semibold font-mono">งบประมาณงวดนี้</TableHead>
              <TableHead className="w-36 text-right text-[11px] font-semibold font-mono">งบประมาณสะสม</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={7} className="h-64 text-center text-xs text-muted-foreground">
                  <div className="flex flex-col items-center justify-center gap-2">
                    <RefreshCw className="h-5 w-5 animate-spin text-emerald-600" />
                    <span>กำลังโหลดข้อมูลงบประมาณ...</span>
                  </div>
                </TableCell>
              </TableRow>
            ) : paginatedData.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="h-64 text-center text-xs text-muted-foreground">
                  ไม่พบข้อมูลงบประมาณ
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
                    onDoubleClick={() => row.account_code && setSelectedAccount(row.account_code)}
                    title="ดับเบิลคลิกเพื่อดูการ์ดบัญชีและสั่งพิมพ์"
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
                      {row.account_code}
                    </TableCell>
                    <TableCell className="font-medium truncate max-w-xs">{row.account_name || "-"}</TableCell>
                    <TableCell className="text-center font-mono">
                      <Badge variant="outline" className="font-mono text-[10px]">
                        {row.prefix_code || "0000"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-center">
                      <Badge variant="outline" className="text-[10px]">
                        {row.account_type || "-"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right font-mono font-bold text-foreground">
                      {formatCurrency(row.period_movement)}
                    </TableCell>
                    <TableCell className="text-right font-mono font-bold text-emerald-600">
                      {formatCurrency(row.balance_amount)}
                    </TableCell>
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
          <div className="text-muted-foreground">
            ทั้งหมด: <strong className="text-foreground font-mono">{filteredData.length.toLocaleString()}</strong> รายการบัญชี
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

      <GLAccountDetailModal
        isOpen={!!selectedAccount}
        onClose={() => setSelectedAccount(null)}
        accountCode={selectedAccount}
      />
    </div>
  )
}
