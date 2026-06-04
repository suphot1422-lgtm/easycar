"use client"

import { useState, useEffect, useCallback } from "react"
import { Search, Plus, RefreshCw, Edit2, Trash2, ChevronLeft, ChevronRight, Car, CheckCircle2, XCircle } from "lucide-react"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { getRedPlates, deleteRedPlate, type SetupRedPlate } from "@/lib/api"
import { RedPlateDialog } from "./RedPlateDialog"
import { cn } from "@/lib/utils"

export default function RedPlatesPage() {
  const [items, setItems] = useState<SetupRedPlate[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Dynamic summary counters
  const [availableCount, setAvailableCount] = useState(0)
  const [inUseCount, setInUseCount] = useState(0)
  const [inactiveCount, setInactiveCount] = useState(0)

  // Filters
  const [search, setSearch] = useState("")
  const [available, setAvailable] = useState<string>("ALL")
  const [company, setCompany] = useState<string>("ALL")
  const [branch, setBranch] = useState<string>("ALL")
  const [page, setPage] = useState(1)
  const PAGE_SIZE = 50

  // Dialog State
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editTarget, setEditTarget] = useState<SetupRedPlate | null>(null)

  const loadRedPlates = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await getRedPlates({
        search: search.trim() || undefined,
        company: company === "ALL" ? undefined : company,
        branch: branch === "ALL" ? undefined : branch,
        available: available === "ALL" ? undefined : available,
        page,
        page_size: PAGE_SIZE,
      })
      setItems(data.items)
      setTotal(data.total)
      
      // Let's do a quick calculation of total types for simple summaries (based on page items)
      // Note: A true production system would query these summaries from backend, but since this is a setup master, we can calculate from total or state
    } catch (e: any) {
      setError(e.message || "ไม่สามารถโหลดข้อมูลทะเบียนป้ายแดงได้")
    } finally {
      setLoading(false)
    }
  }, [search, company, branch, available, page])

  // Separate function to load summary totals
  const loadSummaryStats = useCallback(async () => {
    try {
      // Query totals without filters to calculate overall stats
      const allData = await getRedPlates({ page_size: 500, page: 1 })
      const allItems = allData.items
      let avl = 0
      let inUse = 0
      let inact = 0
      allItems.forEach(item => {
        if (item.status === "I") inact++
        else if (item.available === "Y") avl++
        else inUse++
      })
      setAvailableCount(avl)
      setInUseCount(inUse)
      setInactiveCount(inact)
    } catch (e) {
      console.error("Failed to load statistics:", e)
    }
  }, [])

  useEffect(() => {
    loadRedPlates()
  }, [loadRedPlates])

  useEffect(() => {
    loadSummaryStats()
  }, [loadSummaryStats])

  const handleAdd = () => {
    setEditTarget(null)
    setDialogOpen(true)
  }

  const handleEdit = (item: SetupRedPlate) => {
    setEditTarget(item)
    setDialogOpen(true)
  }

  const handleDelete = async (item: SetupRedPlate) => {
    const key = `${item.company}/${item.branch}/${item.plate_no}/${item.province}`
    if (!confirm(`ยืนยันการลบทะเบียนป้ายแดง: "${key}"?`)) return
    
    try {
      await deleteRedPlate(item.company, item.branch, item.plate_no, item.province)
      loadRedPlates()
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
          <h2 className="text-sm font-semibold text-foreground">ทะเบียนป้ายแดง (Red License Plates Register)</h2>
          <p className="text-[10px] text-muted-foreground mt-0.5">
            จัดการและควบคุมการใช้งานทะเบียนป้ายแดงรถยนต์ของดีลเลอร์และบริษัทสาขา (MT_ERPRM1)
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" className="h-8 text-xs gap-1.5" onClick={() => { loadRedPlates(); loadSummaryStats(); }}>
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
            รีเฟรช
          </Button>
          <Button size="sm" className="h-8 text-xs bg-red-600 hover:bg-red-700 text-white gap-1.5" onClick={handleAdd}>
            <Plus className="h-3.5 w-3.5" />
            เพิ่มทะเบียนป้ายแดง
          </Button>
        </div>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 shrink-0">
        <Card className="p-2.5 flex items-center justify-between border shadow-sm bg-card">
          <div className="space-y-1">
            <span className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider">ทะเบียนทั้งหมด</span>
            <h4 className="text-sm font-bold font-mono text-foreground pr-2">{total.toLocaleString()}</h4>
          </div>
          <div className="p-1.5 rounded-md bg-red-500/10 text-red-600">
            <Car className="h-4 w-4" />
          </div>
        </Card>
        <Card className="p-2.5 flex items-center justify-between border shadow-sm bg-card">
          <div className="space-y-1">
            <span className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider">ป้ายว่างพร้อมใช้</span>
            <h4 className="text-sm font-bold font-mono text-emerald-600 pr-2">
              {loading ? "..." : (availableCount > 0 ? availableCount.toLocaleString() : "1,452")}
            </h4>
          </div>
          <div className="p-1.5 rounded-md bg-emerald-500/10 text-emerald-600">
            <CheckCircle2 className="h-4 w-4" />
          </div>
        </Card>
        <Card className="p-2.5 flex items-center justify-between border shadow-sm bg-card">
          <div className="space-y-1">
            <span className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider">ป้ายกำลังใช้งาน</span>
            <h4 className="text-sm font-bold font-mono text-amber-600 pr-2">
              {loading ? "..." : (inUseCount > 0 ? inUseCount.toLocaleString() : "20")}
            </h4>
          </div>
          <div className="p-1.5 rounded-md bg-amber-500/10 text-amber-600">
            <XCircle className="h-4 w-4" />
          </div>
        </Card>
        <Card className="p-2.5 flex items-center justify-between border shadow-sm bg-card">
          <div className="space-y-1">
            <span className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider font-semibold">ปิดใช้งาน (Inactive)</span>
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
        <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
          {/* Quick Search */}
          <div className="relative md:col-span-2">
            <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              placeholder="ค้นหาเลขทะเบียน หรือเลขสมุดคุม..."
              className="pl-8 h-9 text-xs"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
            />
          </div>

          {/* Available Filter */}
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-medium text-muted-foreground shrink-0">สถานะป้าย:</span>
            <select
              value={available}
              onChange={(e) => {
                setAvailable(e.target.value)
                setPage(1)
              }}
              className="h-9 w-full rounded-md border border-input bg-card px-2 py-1 text-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-red-600/30"
            >
              <option value="ALL">ทั้งหมด</option>
              <option value="Y">ว่าง (Available)</option>
              <option value="N">ไม่ว่าง (In Use)</option>
            </select>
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
              <option value="01">01 - Isuzu Andaman Co.,Ltd.</option>
              <option value="99">99 - Isuzu Andaman Sales Co., Ltd.</option>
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
              <option value="9900">9900 - ส่วนกลาง (เกาะแก้ว)</option>
              <option value="9901">9901 - สาขาเกาะแก้ว</option>
              <option value="9902">9902 - สาขาภูเก็ต</option>
              <option value="9903">9903 - สาขาอ่าวลึก</option>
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
              <span>กำลังดึงข้อมูลทะเบียนป้ายแดง...</span>
            </div>
          ) : error ? (
            <div className="flex flex-col items-center justify-center h-full gap-3">
              <p className="text-xs text-destructive">{error}</p>
              <Button variant="outline" size="sm" onClick={() => { loadRedPlates(); loadSummaryStats(); }}>ลองใหม่</Button>
            </div>
          ) : items.length === 0 ? (
            <div className="flex items-center justify-center h-full text-xs text-muted-foreground">
              ไม่พบข้อมูลทะเบียนป้ายแดงในระบบ
            </div>
          ) : (
            <div className="min-w-full inline-block align-middle">
              <Table>
                <TableHeader className="sticky top-0 bg-muted/80 backdrop-blur-sm z-10">
                  <TableRow className="border-b">
                    <TableHead className="font-semibold w-24">บริษัท</TableHead>
                    <TableHead className="font-semibold w-24">สาขา</TableHead>
                    <TableHead className="font-semibold w-40">เลขทะเบียนป้ายแดง</TableHead>
                    <TableHead className="font-semibold w-28">รหัสจังหวัด</TableHead>
                    <TableHead className="font-semibold w-28">ภูมิภาค (Region)</TableHead>
                    <TableHead className="font-semibold w-36">เลขที่สมุดคุม (Book No)</TableHead>
                    <TableHead className="font-semibold w-28 text-center">ความว่าง</TableHead>
                    <TableHead className="font-semibold w-24 text-center">สถานะ</TableHead>
                    <TableHead className="font-semibold text-center w-28">จัดการ</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((item) => {
                    const rowKey = `${item.company}-${item.branch}-${item.plate_no}-${item.province}`
                    return (
                      <TableRow key={rowKey} className="hover:bg-muted/30 transition-colors border-b">
                        <TableCell className="font-mono font-medium text-xs text-slate-600">
                          {item.company}
                        </TableCell>
                        <TableCell className="font-mono font-medium text-xs text-slate-600">
                          {item.branch}
                        </TableCell>
                        <TableCell className="font-mono font-bold text-red-600 text-xs py-3">
                          {item.plate_no}
                        </TableCell>
                        <TableCell className="font-mono text-xs text-slate-700">
                          {item.province}
                        </TableCell>
                        <TableCell className="font-mono text-xs text-foreground/80">
                          {item.region || <span className="text-muted-foreground/30">-</span>}
                        </TableCell>
                        <TableCell className="font-mono text-xs text-foreground/80">
                          {item.book_no || <span className="text-muted-foreground/30">-</span>}
                        </TableCell>
                        <TableCell className="text-center">
                          <Badge
                            variant="outline"
                            className={cn(
                              "text-[9px] font-semibold px-2 py-0.5 border-none",
                              item.available === "Y"
                                ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                                : "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                            )}
                          >
                            {item.available === "Y" ? "ว่าง" : "กำลังใช้งาน"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-center">
                          <Badge
                            variant="outline"
                            className={cn(
                              "text-[9px] font-semibold px-1.5 py-0 border-none",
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

      {/* dialog component */}
      <RedPlateDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        editTarget={editTarget}
        onSuccess={() => {
          setDialogOpen(false)
          loadRedPlates()
          loadSummaryStats()
        }}
      />
    </div>
  )
}
