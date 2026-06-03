"use client"

import { useState, useEffect, useCallback, Fragment } from "react"
import {
  Search, Plus, RefreshCw, ChevronDown, ChevronUp, Edit2, Trash2,
  ChevronLeft, ChevronRight, Package, Info, Check, Percent, Settings, Database
} from "lucide-react"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { getProducts, deleteProduct, type SetupProduct } from "@/lib/api"
import { ProductDialog } from "./ProductDialog"
import { cn } from "@/lib/utils"

const ITEM_CLASS_MAP: Record<string, { label: string; color: string }> = {
  "1": { label: "รถเก๋ง", color: "bg-blue-500/10 text-blue-600 border-blue-200" },
  "2": { label: "รถกระบะ", color: "bg-indigo-500/10 text-indigo-600 border-indigo-200" },
  "3": { label: "เชิงพาณิชย์/รถใหญ่", color: "bg-purple-500/10 text-purple-600 border-purple-200" },
  "0": { label: "ของแถม", color: "bg-amber-500/10 text-amber-600 border-amber-200" },
  "E": { label: "อะไหล่/พัสดุ", color: "bg-teal-500/10 text-teal-600 border-teal-200" },
}

export default function ProductsPage() {
  const [items, setItems] = useState<SetupProduct[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Filters
  const [search, setSearch] = useState("")
  const [company, setCompany] = useState<string>("ALL")
  const [itemClass, setItemClass] = useState<string>("ALL")
  const [page, setPage] = useState(1)
  const PAGE_SIZE = 20

  // Expanded Row keys (company-item_no)
  const [expandedRows, setExpandedRows] = useState<Record<string, boolean>>({})

  // Dialog State
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editTarget, setEditTarget] = useState<SetupProduct | null>(null)

  const loadProducts = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await getProducts({
        search: search.trim() || undefined,
        company: company === "ALL" ? undefined : company,
        item_class: itemClass === "ALL" ? undefined : itemClass,
        page,
        page_size: PAGE_SIZE,
      })
      setItems(data.items)
      setTotal(data.total)
    } catch (e: any) {
      setError(e.message || "ไม่สามารถโหลดข้อมูลชิ้นส่วน/สินค้าหลักได้")
    } finally {
      setLoading(false)
    }
  }, [search, company, itemClass, page])

  useEffect(() => {
    loadProducts()
  }, [loadProducts])

  const handleAdd = () => {
    setEditTarget(null)
    setDialogOpen(true)
  }

  const handleEdit = (item: SetupProduct) => {
    setEditTarget(item)
    setDialogOpen(true)
  }

  const handleDelete = async (item: SetupProduct) => {
    const key = `${item.company}/${item.item_no}`
    if (!confirm(`ยืนยันการลบรหัสสินค้า/อะไหล่: "${key}" (${item.thai_name_line1})?`)) return

    try {
      await deleteProduct(item.company, item.item_no)
      loadProducts()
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

  const formatNumber = (num: number) => {
    return new Intl.NumberFormat("th-TH", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(num)
  }

  const totalPages = Math.ceil(total / PAGE_SIZE)

  return (
    <div className="animate-fade-in h-[calc(100vh-52px-48px)] flex flex-col gap-3">
      {/* Header Panel */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
        <div>
          <h2 className="text-sm font-semibold text-foreground">รหัสสินค้า / อะไหล่ / พัสดุ (Product & Accessories Master)</h2>
          <p className="text-[10px] text-muted-foreground mt-0.5">
            จัดการทะเบียนสินค้าอะไหล่ รถยนต์ และพัสดุ อัตราแปลง 3 ระดับ และการตั้งค่าต้นทุน/ราคาบัญชี (MT_ERPPM1)
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" className="h-8 text-xs gap-1.5" onClick={loadProducts}>
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
            รีเฟรช
          </Button>
          <Button size="sm" className="h-8 text-xs bg-red-600 hover:bg-red-700 text-white gap-1.5" onClick={handleAdd}>
            <Plus className="h-3.5 w-3.5" />
            ลงทะเบียนสินค้าใหม่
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
              placeholder="ค้นหาด้วยรหัสสินค้า, ชื่อไทย หรือชื่ออังกฤษ..."
              className="pl-8 h-9 text-xs"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
            />
          </div>

          {/* Item Class Filter */}
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-medium text-muted-foreground shrink-0">กลุ่มสินค้า:</span>
            <select
              value={itemClass}
              onChange={(e) => {
                setItemClass(e.target.value)
                setPage(1)
              }}
              className="h-9 w-full rounded-md border border-input bg-card px-2 py-1 text-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-red-600/30"
            >
              <option value="ALL">ทั้งหมดทุกกลุ่ม</option>
              <option value="1">1 - รถเก่ง</option>
              <option value="2">2 - รถกระบะ</option>
              <option value="3">3 - เชิงพาณิชย์/รถใหญ่</option>
              <option value="0">0 - ของแถม</option>
              <option value="E">E - อะไหล่/พัสดุ</option>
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
        </div>
      </Card>

      {/* Main Grid View Table */}
      <Card className="flex-1 flex flex-col overflow-hidden border shadow-sm">
        <div className="flex-1 overflow-auto">
          {loading ? (
            <div className="flex flex-col items-center justify-center h-full gap-2 text-xs text-muted-foreground">
              <RefreshCw className="h-5 w-5 animate-spin text-primary" />
              <span>กำลังดึงข้อมูลรายการสินค้า...</span>
            </div>
          ) : error ? (
            <div className="flex flex-col items-center justify-center h-full gap-3">
              <p className="text-xs text-destructive">{error}</p>
              <Button variant="outline" size="sm" onClick={loadProducts}>ลองใหม่</Button>
            </div>
          ) : items.length === 0 ? (
            <div className="flex items-center justify-center h-full text-xs text-muted-foreground">
              ไม่พบรายการสินค้าที่ระบุเงื่อนไขค้นหา
            </div>
          ) : (
            <div className="min-w-full inline-block align-middle">
              <Table>
                <TableHeader className="sticky top-0 bg-muted/80 backdrop-blur-sm z-10">
                  <TableRow className="border-b">
                    <TableHead className="w-10"></TableHead>
                    <TableHead className="font-semibold w-24">บริษัท</TableHead>
                    <TableHead className="font-semibold w-40">รหัสสินค้า</TableHead>
                    <TableHead className="font-semibold">ชื่อสินค้า/รายละเอียดไทย</TableHead>
                    <TableHead className="font-semibold w-36">กลุ่มสินค้า</TableHead>
                    <TableHead className="font-semibold w-20">หน่วยหลัก</TableHead>
                    <TableHead className="font-semibold text-right w-28">ต้นทุนมาตรฐาน</TableHead>
                    <TableHead className="font-semibold text-right w-28">ราคาขาย (L1)</TableHead>
                    <TableHead className="font-semibold text-center w-24">สถานะ</TableHead>
                    <TableHead className="font-semibold text-center w-24">จัดการ</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((item) => {
                    const rowKey = `${item.company}-${item.item_no}`
                    const isExpanded = !!expandedRows[rowKey]
                    const classInfo = ITEM_CLASS_MAP[item.item_class || ""] || { label: item.item_class || "อื่นๆ", color: "bg-slate-100 text-slate-700" }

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
                          <TableCell className="font-mono font-medium text-xs text-slate-500">
                            {item.company}
                          </TableCell>
                          <TableCell className="font-mono font-bold text-red-600 text-xs py-3 flex items-center gap-1.5">
                            <Package className="h-3.5 w-3.5 text-red-500/70" />
                            {item.item_no}
                          </TableCell>
                          <TableCell className="text-xs">
                            <div className="font-medium text-foreground">{item.thai_name_line1}</div>
                            {item.thai_name_line2 && (
                              <div className="text-[10px] text-muted-foreground leading-none mt-0.5">{item.thai_name_line2}</div>
                            )}
                          </TableCell>
                          <TableCell className="py-2">
                            <Badge variant="outline" className={cn("text-[9px] font-medium py-0 px-2 border", classInfo.color)}>
                              {classInfo.label}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-xs text-slate-700 font-medium">
                            {item.unit_name_th1 || <span className="text-muted-foreground/30">-</span>}
                          </TableCell>
                          <TableCell className="font-mono text-right text-xs font-semibold text-foreground">
                            {formatNumber(item.std_cost1)}
                          </TableCell>
                          <TableCell className="font-mono text-right text-xs font-semibold text-emerald-600">
                            {formatNumber(item.price1)}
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

                        {/* Expanded Unit Conversions and Costs Grid */}
                        {isExpanded && (
                          <TableRow className="bg-slate-50/50 dark:bg-slate-900/20 border-b">
                            <TableCell colSpan={10} className="p-3">
                              <div className="border border-border/40 rounded-lg p-3.5 bg-card shadow-inner max-w-4xl mx-auto flex flex-col gap-3">
                                {/* Title and Conversion Ratios Graph */}
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b pb-2 gap-2">
                                  <div className="flex items-center gap-1.5">
                                    <Database className="h-4 w-4 text-slate-500" />
                                    <span className="text-[10px] font-bold text-slate-600 uppercase tracking-wider">
                                      โครงสร้างหน่วยนับและการแปลงบรรจุ (Packaging & Conversions)
                                    </span>
                                  </div>
                                  
                                  {item.unit_name_th2 ? (
                                    <div className="text-[10px] font-mono font-semibold bg-red-500/5 text-red-600 border border-red-200/50 px-2.5 py-0.5 rounded-full">
                                      1 {item.unit_name_th1} = {item.conv_qty1} {item.unit_name_th2}
                                      {item.unit_name_th3 && ` = ${item.conv_qty1 * item.conv_qty2} ${item.unit_name_th3}`}
                                    </div>
                                  ) : (
                                    <div className="text-[10px] font-medium text-muted-foreground bg-slate-100 px-2 py-0.5 rounded">
                                      สินค้าหน่วยนับระดับเดียว (Single Tier Packaging)
                                    </div>
                                  )}
                                </div>

                                {/* Financial Tier Matrix Table */}
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                  {/* Pricing Matrix Column */}
                                  <div className="md:col-span-2 border rounded-md overflow-hidden bg-background">
                                    <Table className="text-[11px]">
                                      <TableHeader className="bg-slate-50 dark:bg-slate-900/60">
                                        <TableRow className="h-7 border-b">
                                          <TableHead className="font-semibold py-1">ระดับหน่วยบรรจุ</TableHead>
                                          <TableHead className="font-semibold text-right py-1">ต้นทุนมาตรฐาน</TableHead>
                                          <TableHead className="font-semibold text-right py-1">ต้นทุนเฉลี่ย</TableHead>
                                          <TableHead className="font-semibold text-right py-1">ราคาขาย</TableHead>
                                        </TableRow>
                                      </TableHeader>
                                      <TableBody>
                                        <TableRow className="h-7 border-b">
                                          <TableCell className="font-semibold py-1">L1: {item.unit_name_th1 || "-"}</TableCell>
                                          <TableCell className="font-mono text-right py-1">{formatNumber(item.std_cost1)}</TableCell>
                                          <TableCell className="font-mono text-right py-1">{formatNumber(item.avg_cost1)}</TableCell>
                                          <TableCell className="font-mono text-right py-1 text-emerald-600 font-semibold">{formatNumber(item.price1)}</TableCell>
                                        </TableRow>
                                        {item.unit_name_th2 && (
                                          <TableRow className="h-7 border-b">
                                            <TableCell className="font-semibold text-slate-500 py-1">L2: {item.unit_name_th2}</TableCell>
                                            <TableCell className="font-mono text-right py-1">{formatNumber(item.std_cost2)}</TableCell>
                                            <TableCell className="font-mono text-right py-1">{formatNumber(item.avg_cost2)}</TableCell>
                                            <TableCell className="font-mono text-right py-1 text-emerald-600">{formatNumber(item.price2)}</TableCell>
                                          </TableRow>
                                        )}
                                        {item.unit_name_th3 && (
                                          <TableRow className="h-7 border-b">
                                            <TableCell className="font-semibold text-slate-500 py-1">L3: {item.unit_name_th3}</TableCell>
                                            <TableCell className="font-mono text-right py-1">{formatNumber(item.std_cost3)}</TableCell>
                                            <TableCell className="font-mono text-right py-1">{formatNumber(item.avg_cost3)}</TableCell>
                                            <TableCell className="font-mono text-right py-1 text-emerald-600">{formatNumber(item.price3)}</TableCell>
                                          </TableRow>
                                        )}
                                      </TableBody>
                                    </Table>
                                  </div>

                                  {/* Right Parameters Box */}
                                  <div className="flex flex-col gap-2 p-3 rounded-md bg-slate-50 dark:bg-slate-900/60 border text-[11px] justify-between">
                                    <div className="space-y-1.5">
                                      <div className="flex justify-between border-b pb-1 border-slate-200/50">
                                        <span className="text-muted-foreground">คลังหลักเริ่มต้น:</span>
                                        <span className="font-mono font-bold text-foreground">{item.def_whs || "-"}</span>
                                      </div>
                                      <div className="flex justify-between border-b pb-1 border-slate-200/50">
                                        <span className="text-muted-foreground">ยี่ห้อ/กลุ่มส่วนลด:</span>
                                        <span className="font-mono text-foreground">{item.discount_code || "-"}</span>
                                      </div>
                                      <div className="flex justify-between border-b pb-1 border-slate-200/50">
                                        <span className="text-muted-foreground">วิธีการตัดสต็อกล็อต:</span>
                                        <span className="text-foreground">
                                          {item.lot_process === "Y" 
                                            ? `ใช่ (${item.lot_calculation_method === "1" ? "FIFO" : item.lot_calculation_method === "2" ? "LIFO" : "Specific"})`
                                            : "ไม่มีระบบล็อต"}
                                        </span>
                                      </div>
                                      <div className="flex justify-between border-b pb-1 border-slate-200/50">
                                        <span className="text-muted-foreground">คิดค่าเสื่อมราคา:</span>
                                        <span className="text-foreground">{item.cal_depreciation === "Y" ? `${item.depreciation_years} ปี` : "ไม่ใช่"}</span>
                                      </div>
                                      {item.pct_commission > 0 && (
                                        <div className="flex justify-between border-b pb-1 border-slate-200/50 text-red-600 font-semibold">
                                          <span className="flex items-center gap-0.5"><Percent className="h-3 w-3" /> คอมมิชชันฝ่ายขาย:</span>
                                          <span className="font-mono">{item.pct_commission}%</span>
                                        </div>
                                      )}
                                    </div>
                                    
                                    {/* Stock Limits Badges */}
                                    <div className="pt-2">
                                      <p className="text-[9px] font-bold text-muted-foreground uppercase mb-1">จุดสต็อกต่ำวิกฤต (Min Limits)</p>
                                      <div className="flex gap-1.5 font-mono text-[9px]">
                                        <div className="bg-red-500/5 border border-red-200/30 text-red-600 px-1.5 py-0.5 rounded">
                                          L1: {item.crit_stock1} {item.unit_name_th1}
                                        </div>
                                        {item.unit_name_th2 && (
                                          <div className="bg-slate-100 border border-slate-200 text-slate-600 px-1.5 py-0.5 rounded">
                                            L2: {item.crit_stock2} {item.unit_name_th2}
                                          </div>
                                        )}
                                        {item.unit_name_th3 && (
                                          <div className="bg-slate-100 border border-slate-200 text-slate-600 px-1.5 py-0.5 rounded">
                                            L3: {item.crit_stock3} {item.unit_name_th3}
                                          </div>
                                        )}
                                      </div>
                                    </div>
                                  </div>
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

      {/* Product Register/Edit dialog */}
      <ProductDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        editTarget={editTarget}
        onSuccess={() => {
          setDialogOpen(false)
          loadProducts()
        }}
      />
    </div>
  )
}
