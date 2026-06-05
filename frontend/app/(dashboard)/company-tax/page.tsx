"use client"

import { useState, useEffect, useCallback } from "react"
import { Search, Plus, RefreshCw, Edit2, Trash2, ChevronLeft, ChevronRight, Building, CheckCircle2, XCircle, FileSpreadsheet } from "lucide-react"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { getCompanyTaxes, deleteCompanyTax, type SetupCompanyTax } from "@/lib/api"
import { CompanyTaxDialog } from "./CompanyTaxDialog"
import { cn } from "@/lib/utils"

export default function CompanyTaxPage() {
  const [items, setItems] = useState<SetupCompanyTax[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Stats
  const [activeCount, setActiveCount] = useState(0)
  const [inactiveCount, setInactiveCount] = useState(0)

  // Filters
  const [search, setSearch] = useState("")
  const [company, setCompany] = useState<string>("ALL")
  const [branch, setBranch] = useState<string>("ALL")
  const [page, setPage] = useState(1)
  const PAGE_SIZE = 50

  // Dialog State
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editTarget, setEditTarget] = useState<SetupCompanyTax | null>(null)

  const loadCompanyTaxes = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await getCompanyTaxes({
        search: search.trim() || undefined,
        company: company === "ALL" ? undefined : company,
        branch: branch === "ALL" ? undefined : branch,
        page,
        page_size: PAGE_SIZE,
      })
      setItems(data.items)
      setTotal(data.total)
    } catch (e: any) {
      setError(e.message || "ไม่สามารถโหลดข้อมูลที่อยู่ตามทะเบียนผู้เสียภาษีได้")
    } finally {
      setLoading(false)
    }
  }, [search, company, branch, page])

  const loadSummaryStats = useCallback(async () => {
    try {
      const allData = await getCompanyTaxes({ page_size: 500, page: 1 })
      let act = 0
      let inact = 0
      allData.items.forEach(item => {
        if (item.status === "A") act++
        else inact++
      })
      setActiveCount(act)
      setInactiveCount(inact)
    } catch (e) {
      console.error("Failed to load statistics:", e)
    }
  }, [])

  useEffect(() => {
    loadCompanyTaxes()
  }, [loadCompanyTaxes])

  useEffect(() => {
    loadSummaryStats()
  }, [loadSummaryStats])

  const handleAdd = () => {
    setEditTarget(null)
    setDialogOpen(true)
  }

  const handleEdit = (item: SetupCompanyTax) => {
    setEditTarget(item)
    setDialogOpen(true)
  }

  const handleDelete = async (item: SetupCompanyTax) => {
    const key = `${item.company}/${item.branch}`
    if (!confirm(`ยืนยันการลบที่อยู่ตามทะเบียนผู้เสียภาษี: "${key}"?`)) return
    
    try {
      await deleteCompanyTax(item.company, item.branch)
      loadCompanyTaxes()
      loadSummaryStats()
    } catch (e: any) {
      alert(e.message || "ลบรายการไม่สำเร็จ")
    }
  }

  const totalPages = Math.ceil(total / PAGE_SIZE)

  return (
    <div className="animate-fade-in h-[calc(100vh-52px-48px)] flex flex-col gap-3">
      {/* Header Panel */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
        <div>
          <h2 className="text-sm font-semibold text-foreground">รหัสและชื่อที่อยู่บริษัท ตามทะเบียนผู้เสียภาษี (Company Tax Registry)</h2>
          <p className="text-[10px] text-muted-foreground mt-0.5">
            จัดการและกำหนดรหัส ข้อมูลชื่อ ที่อยู่ออกใบกำกับภาษี และเลขประจำตัวผู้เสียภาษี 13 หลัก ของแต่ละสาขา (MT_ERPCM3)
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" className="h-8 text-xs gap-1.5" onClick={() => { loadCompanyTaxes(); loadSummaryStats(); }}>
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
            รีเฟรช
          </Button>
          <Button size="sm" className="h-8 text-xs bg-red-600 hover:bg-red-700 text-white gap-1.5" onClick={handleAdd}>
            <Plus className="h-3.5 w-3.5" />
            เพิ่มที่อยู่บริษัท
          </Button>
        </div>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3 shrink-0">
        <Card className="p-2.5 flex items-center justify-between border shadow-sm bg-card">
          <div className="space-y-1">
            <span className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider">ทะเบียนสาขาทั้งหมด</span>
            <h4 className="text-sm font-bold font-mono text-foreground pr-2">{total.toLocaleString()}</h4>
          </div>
          <div className="p-1.5 rounded-md bg-red-500/10 text-red-600">
            <Building className="h-4 w-4" />
          </div>
        </Card>
        <Card className="p-2.5 flex items-center justify-between border shadow-sm bg-card">
          <div className="space-y-1">
            <span className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider">เปิดใช้งาน (Active)</span>
            <h4 className="text-sm font-bold font-mono text-emerald-600 pr-2">
              {loading ? "..." : activeCount.toLocaleString()}
            </h4>
          </div>
          <div className="p-1.5 rounded-md bg-emerald-500/10 text-emerald-600">
            <CheckCircle2 className="h-4 w-4" />
          </div>
        </Card>
        <Card className="p-2.5 flex items-center justify-between border shadow-sm bg-card">
          <div className="space-y-1">
            <span className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider">ปิดใช้งาน (Inactive)</span>
            <h4 className="text-sm font-bold font-mono text-slate-500 pr-2">
              {loading ? "..." : inactiveCount.toLocaleString()}
            </h4>
          </div>
          <div className="p-1.5 rounded-md bg-slate-500/10 text-slate-500">
            <XCircle className="h-4 w-4" />
          </div>
        </Card>
      </div>

      {/* Filter Toolbar Panel */}
      <Card className="p-3 border shadow-sm shrink-0 bg-card">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          {/* Quick Search */}
          <div className="relative md:col-span-2">
            <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              placeholder="ค้นหาชื่อบริษัท, รหัสบริษัท, รหัสสาขา หรือ เลขผู้เสียภาษี..."
              className="pl-8 h-9 text-xs"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
            />
          </div>

          {/* Company Filter */}
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-medium text-muted-foreground shrink-0">บริษัท:</span>
            <select
              value={company}
              onChange={(e) => {
                setCompany(e.target.value)
                setPage(1)
              }}
              className="h-9 w-full rounded-md border border-input bg-card px-2 py-1 text-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-red-600/30"
            >
              <option value="ALL">ทั้งหมด</option>
              <option value="99">99 - Advance Auto Trading</option>
            </select>
          </div>

          {/* Branch Filter */}
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-medium text-muted-foreground shrink-0">สาขา:</span>
            <select
              value={branch}
              onChange={(e) => {
                setBranch(e.target.value)
                setPage(1)
              }}
              className="h-9 w-full rounded-md border border-input bg-card px-2 py-1 text-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-red-600/30"
            >
              <option value="ALL">ทั้งหมด</option>
              <option value="9900">9900 - สำนักงานใหญ่</option>
              <option value="9901">9901 - สาขาเกาะแก้ว</option>
              <option value="9902">9902 - สาขากะทู้</option>
            </select>
          </div>
        </div>
      </Card>

      {/* Main Grid View Table */}
      <Card className="flex-1 flex flex-col overflow-hidden border shadow-sm">
        <div className="flex-1 overflow-auto">
          {loading ? (
            <div className="flex flex-col items-center justify-center h-full gap-2 text-xs text-muted-foreground">
              <RefreshCw className="h-5 w-5 animate-spin text-primary" />
              <span>กำลังดึงข้อมูล...</span>
            </div>
          ) : error ? (
            <div className="flex flex-col items-center justify-center h-full gap-3">
              <p className="text-xs text-destructive">{error}</p>
              <Button variant="outline" size="sm" onClick={() => { loadCompanyTaxes(); loadSummaryStats(); }}>ลองใหม่</Button>
            </div>
          ) : items.length === 0 ? (
            <div className="flex items-center justify-center h-full text-xs text-muted-foreground">
              ไม่พบข้อมูลที่อยู่ออกใบกำกับภาษีในระบบ
            </div>
          ) : (
            <div className="min-w-full inline-block align-middle">
              <Table>
                <TableHeader className="sticky top-0 bg-muted/80 backdrop-blur-sm z-10">
                  <TableRow className="border-b">
                    <TableHead className="font-semibold w-20">บริษัท</TableHead>
                    <TableHead className="font-semibold w-24">รหัสสาขา</TableHead>
                    <TableHead className="font-semibold w-72">ชื่อบริษัทภาษาไทย (ชื่อสาขา)</TableHead>
                    <TableHead className="font-semibold w-56">เลขประจำตัวผู้เสียภาษี</TableHead>
                    <TableHead className="font-semibold">ที่อยู่ออกใบกำกับภาษี (บรรทัดที่ 1 & 2)</TableHead>
                    <TableHead className="font-semibold w-24 text-center">สถานะ</TableHead>
                    <TableHead className="font-semibold text-center w-28">จัดการ</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((item) => {
                    const rowKey = `${item.company}-${item.branch}`
                    return (
                      <TableRow key={rowKey} className="hover:bg-muted/30 transition-colors border-b">
                        <TableCell className="font-mono font-medium text-xs text-slate-600">
                          {item.company}
                        </TableCell>
                        <TableCell className="font-mono font-semibold text-xs text-slate-600">
                          {item.branch}
                        </TableCell>
                        <TableCell className="text-xs py-3 font-medium text-slate-900 dark:text-slate-100">
                          <div>{item.company_name_th}</div>
                          <div className="text-[10px] text-muted-foreground">{item.company_name_en}</div>
                        </TableCell>
                        <TableCell className="font-mono text-xs text-slate-800 dark:text-slate-200">
                          {item.tax_id || <span className="text-muted-foreground/30">-</span>}
                        </TableCell>
                        <TableCell className="text-[11px] text-slate-600 dark:text-slate-400 max-w-sm truncate">
                          <div>{item.tax_addr1}</div>
                          <div className="text-[10px] text-muted-foreground">{item.tax_addr2}</div>
                        </TableCell>
                        <TableCell className="text-center">
                          <Badge
                            variant="outline"
                            className={cn(
                              "text-[9px] font-semibold px-1.5 py-0.5 border-none",
                              item.status === "A"
                                ? "bg-emerald-500/10 text-emerald-600"
                                : "bg-rose-500/10 text-rose-600"
                            )}
                          >
                            {item.status === "A" ? "ACTIVE" : "INACTIVE"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-center py-2">
                          <div className="flex items-center justify-center gap-1">
                            <Button
                              variant="outline"
                              size="icon"
                              className="h-7 w-7 text-slate-600 hover:text-red-600"
                              onClick={() => handleEdit(item)}
                            >
                              <Edit2 className="h-3 w-3" />
                            </Button>
                            <Button
                              variant="outline"
                              size="icon"
                              className="h-7 w-7 text-destructive hover:bg-destructive/10"
                              onClick={() => handleDelete(item)}
                            >
                              <Trash2 className="h-3 w-3" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </div>

        {/* Pagination Toolbar */}
        <div className="flex flex-col sm:flex-row items-center justify-between border-t p-2.5 bg-muted/10 shrink-0 gap-3">
          <div className="text-xs text-muted-foreground w-full sm:w-auto text-center sm:text-left">
            หน้า {page} จาก {totalPages || 1} (แสดง {items.length} จาก {total} รายการ)
          </div>

          {totalPages > 1 && (
            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="icon"
                className="h-7 w-7"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1}
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </Button>
              <Button
                variant="outline"
                size="icon"
                className="h-7 w-7"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page === totalPages}
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          )}
        </div>
      </Card>

      {/* Dialog component */}
      <CompanyTaxDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        editTarget={editTarget}
        onSuccess={() => {
          setDialogOpen(false)
          loadCompanyTaxes()
          loadSummaryStats()
        }}
      />
    </div>
  )
}
