"use client"

import { useState, useEffect, useCallback, Fragment } from "react"
import { Search, Plus, RefreshCw, ChevronDown, ChevronUp, Edit2, Trash2, ChevronLeft, ChevronRight, FileText } from "lucide-react"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { getDocNumbers, deleteDocNumber, type SetupDocumentNumber } from "@/lib/api"
import { DocNumberDialog } from "./DocNumberDialog"
import { cn } from "@/lib/utils"

const MONTHS_MAP = [
  { key: "n01", name: "ม.ค." },
  { key: "n02", name: "ก.พ." },
  { key: "n03", name: "มี.ค." },
  { key: "n04", name: "เม.ย." },
  { key: "n05", name: "พ.ค." },
  { key: "n06", name: "มิ.ย." },
  { key: "n07", name: "ก.ค." },
  { key: "n08", name: "ส.ค." },
  { key: "n09", name: "ก.ย." },
  { key: "n10", name: "ต.ค." },
  { key: "n11", name: "พ.ย." },
  { key: "n12", name: "ธ.ค." },
] as const

export default function DocNumbersPage() {
  const [items, setItems] = useState<SetupDocumentNumber[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Filters
  const [search, setSearch] = useState("")
  const [company, setCompany] = useState<string>("ALL")
  const [branch, setBranch] = useState<string>("ALL")
  const [page, setPage] = useState(1)
  const PAGE_SIZE = 25

  // Expanded Row keys (company-branch-doc_code-year)
  const [expandedRows, setExpandedRows] = useState<Record<string, boolean>>({})

  // Dialog State
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editTarget, setEditTarget] = useState<SetupDocumentNumber | null>(null)

  const loadDocNumbers = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await getDocNumbers({
        search: search.trim() || undefined,
        company: company === "ALL" ? undefined : company,
        branch: branch === "ALL" ? undefined : branch,
        page,
        page_size: PAGE_SIZE,
      })
      setItems(data.items)
      setTotal(data.total)
    } catch (e: any) {
      setError(e.message || "ไม่สามารถโหลดข้อมูลการรันเลขที่เอกสารได้")
    } finally {
      setLoading(false)
    }
  }, [search, company, branch, page])

  useEffect(() => {
    loadDocNumbers()
  }, [loadDocNumbers])

  const handleAdd = () => {
    setEditTarget(null)
    setDialogOpen(true)
  }

  const handleEdit = (item: SetupDocumentNumber) => {
    setEditTarget(item)
    setDialogOpen(true)
  }

  const handleDelete = async (item: SetupDocumentNumber) => {
    const key = `${item.company}/${item.branch}/${item.doc_code}/${item.year}`
    if (!confirm(`ยืนยันการลบโครงสร้างรันเลขที่เอกสาร: "${key}"?`)) return
    
    try {
      await deleteDocNumber(item.company, item.branch, item.doc_code, item.year)
      loadDocNumbers()
    } catch (e: any) {
      alert(e.message || "ลบรายการไม่สำเร็จ")
    }
  }

  const toggleRow = (rowKey: string) => {
    setExpandedRows((prev) => ({
      ...prev,
      [rowKey]: !prev[rowKey],
    }))
  }

  const totalPages = Math.ceil(total / PAGE_SIZE)

  return (
    <div className="animate-fade-in h-[calc(100vh-52px-48px)] flex flex-col gap-3">
      {/* Header Panel */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
        <div>
          <h2 className="text-sm font-semibold text-foreground">ตั้งค่าเลขที่เอกสาร (Document Numbers)</h2>
          <p className="text-[10px] text-muted-foreground mt-0.5">
            กำหนดรูปแบบ คำนำหน้า และการรันตัวเลขประจำงวดแต่ละเดือน (CT_ERPNB1 / CT_DOCNUM)
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" className="h-8 text-xs gap-1.5" onClick={loadDocNumbers}>
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
            รีเฟรช
          </Button>
          <Button size="sm" className="h-8 text-xs bg-red-600 hover:bg-red-700 text-white gap-1.5" onClick={handleAdd}>
            <Plus className="h-3.5 w-3.5" />
            เพิ่มเลขรันนิ่งใหม่
          </Button>
        </div>
      </div>

      {/* Filter Toolbar Panel */}
      <Card className="p-3 border shadow-sm shrink-0 bg-card">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          {/* Quick Search */}
          <div className="relative md:col-span-2">
            <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              placeholder="ค้นหารหัสประเภทเอกสาร หรือคำนำหน้า..."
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
              <span>กำลังดึงข้อมูลเลขรันนิ่งเอกสาร...</span>
            </div>
          ) : error ? (
            <div className="flex flex-col items-center justify-center h-full gap-3">
              <p className="text-xs text-destructive">{error}</p>
              <Button variant="outline" size="sm" onClick={loadDocNumbers}>ลองใหม่</Button>
            </div>
          ) : items.length === 0 ? (
            <div className="flex items-center justify-center h-full text-xs text-muted-foreground">
              ไม่พบโครงสร้างรันเลขที่เอกสารที่ตั้งค่าไว้
            </div>
          ) : (
            <div className="min-w-full inline-block align-middle">
              <Table>
                <TableHeader className="sticky top-0 bg-muted/80 backdrop-blur-sm z-10">
                  <TableRow className="border-b">
                    <TableHead className="w-10"></TableHead>
                    <TableHead className="font-semibold w-24">บริษัท</TableHead>
                    <TableHead className="font-semibold w-24">สาขา</TableHead>
                    <TableHead className="font-semibold">ประเภทเอกสาร</TableHead>
                    <TableHead className="font-semibold w-20">ปีภาษี</TableHead>
                    <TableHead className="font-semibold">Prefix 1</TableHead>
                    <TableHead className="font-semibold">Prefix 2</TableHead>
                    <TableHead className="font-semibold text-center w-24">สถานะ</TableHead>
                    <TableHead className="font-semibold text-center w-28">จัดการ</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((item) => {
                    const rowKey = `${item.company}-${item.branch}-${item.doc_code}-${item.year}`
                    const isExpanded = !!expandedRows[rowKey]
                    return (
                      <Fragment key={rowKey}>
                        <TableRow className="hover:bg-muted/30 transition-colors border-b">
                          <TableCell className="p-0 text-center">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7"
                              onClick={() => toggleRow(rowKey)}
                            >
                              {isExpanded ? (
                                <ChevronUp className="h-3.5 w-3.5 text-slate-500" />
                              ) : (
                                <ChevronDown className="h-3.5 w-3.5 text-slate-500" />
                              )}
                            </Button>
                          </TableCell>
                          <TableCell className="font-mono font-medium text-xs text-slate-600">
                            {item.company}
                          </TableCell>
                          <TableCell className="font-mono font-medium text-xs text-slate-600">
                            {item.branch}
                          </TableCell>
                          <TableCell className="font-mono font-bold text-red-600 text-xs flex items-center gap-1.5 py-3">
                            <FileText className="h-3.5 w-3.5 text-red-500/70" />
                            {item.doc_code}
                          </TableCell>
                          <TableCell className="font-mono text-xs text-slate-700">
                            {item.year}
                          </TableCell>
                          <TableCell className="font-mono text-xs text-foreground/80">
                            {item.prefix1 || <span className="text-muted-foreground/30">-</span>}
                          </TableCell>
                          <TableCell className="font-mono text-xs text-foreground/80">
                            {item.prefix2 || <span className="text-muted-foreground/30">-</span>}
                          </TableCell>
                          <TableCell className="text-center">
                            <Badge
                              variant="outline"
                              className={cn(
                                "text-[9px] font-semibold px-1.5 py-0 border-none",
                                item.status === "A"
                                  ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                                  : "bg-rose-500/10 text-rose-600 dark:text-rose-400"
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

                        {/* Expanded Month View Details */}
                        {isExpanded && (
                          <TableRow className="bg-slate-50/50 dark:bg-slate-900/20 border-b">
                            <TableCell colSpan={9} className="p-3">
                              <div className="border border-border/40 rounded-lg p-3 bg-card shadow-inner max-w-4xl mx-auto">
                                <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-2">
                                  ตัวเลขรันนิ่งสะสมรายเดือน (Monthly Counter Status)
                                </p>
                                <div className="grid grid-cols-3 sm:grid-cols-6 gap-x-4 gap-y-2">
                                  {MONTHS_MAP.map(({ key, name }) => {
                                    const val = (item as any)[key] as number
                                    return (
                                      <div key={key} className="flex items-center justify-between border-b border-border/40 pb-1">
                                        <span className="text-[10px] text-muted-foreground">{name}</span>
                                        <span className="font-mono text-xs font-semibold text-foreground pr-1">
                                          {val.toLocaleString()}
                                        </span>
                                      </div>
                                    )
                                  })}
                                </div>
                              </div>
                            </TableCell>
                          </TableRow>
                        )}
                      </Fragment>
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
      <DocNumberDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        editTarget={editTarget}
        onSuccess={() => {
          setDialogOpen(false)
          loadDocNumbers()
        }}
      />
    </div>
  )
}
