"use client"

import { useState, useEffect, useCallback, Fragment } from "react"
import {
  Search, Plus, RefreshCw, ChevronDown, ChevronUp, Edit2, Trash2,
  ChevronLeft, ChevronRight, Users, MapPin, Contact, DollarSign, Truck, FileText
} from "lucide-react"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { getCustomers, deleteCustomer, type SetupCustomer } from "@/lib/api"
import { DebtorDialog } from "./DebtorDialog"
import { cn } from "@/lib/utils"

const REGION_MAP: Record<string, string> = {
  "1": "กรุงเทพฯ",
  "2": "ต่างจังหวัด",
  "3": "ต่างประเทศ",
}

const SHIP_BY_MAP: Record<string, string> = {
  "L": "ทางบก (Land)",
  "S": "ทางทะเล (Sea)",
  "A": "ทางอากาศ (Air)",
}

const ADDR_REF_MAP: Record<string, string> = {
  "1": "ตามที่อยู่ทะเบียนภาษี",
  "2": "ตามที่อยู่สำนักงาน/ส่งของ",
  "3": "ตามที่อยู่อื่นๆ",
}

export default function DebtorsPage() {
  const [items, setItems] = useState<SetupCustomer[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Filters
  const [search, setSearch] = useState("")
  const [company, setCompany] = useState<string>("ALL")
  const [branch, setBranch] = useState<string>("ALL")
  const [page, setPage] = useState(1)
  const PAGE_SIZE = 25

  // Expanded Row keys (company-branch-cust_no)
  const [expandedRows, setExpandedRows] = useState<Record<string, boolean>>({})
  
  // Expanded address sub-tabs inside rows (key is rowKey)
  const [addrTabs, setAddrTabs] = useState<Record<string, "addr1" | "addr2" | "addr3">>({})

  // Dialog State
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editTarget, setEditTarget] = useState<SetupCustomer | null>(null)

  const loadCustomers = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await getCustomers({
        search: search.trim() || undefined,
        company: company === "ALL" ? undefined : company,
        branch: branch === "ALL" ? undefined : branch,
        page,
        page_size: PAGE_SIZE,
      })
      setItems(data.items)
      setTotal(data.total)
    } catch (e: any) {
      setError(e.message || "ไม่สามารถโหลดข้อมูลลูกหนี้การค้าได้")
    } finally {
      setLoading(false)
    }
  }, [search, company, branch, page])

  useEffect(() => {
    loadCustomers()
  }, [loadCustomers])

  const handleAdd = () => {
    setEditTarget(null)
    setDialogOpen(true)
  }

  const handleEdit = (item: SetupCustomer) => {
    setEditTarget(item)
    setDialogOpen(true)
  }

  const handleDelete = async (item: SetupCustomer) => {
    const key = `${item.company}/${item.branch}/${item.cust_no}`
    if (!confirm(`ยืนยันการลบข้อมูลลูกหนี้: "${key}" (${item.cust_name_th})?`)) return

    try {
      await deleteCustomer(item.company, item.branch, item.cust_no)
      loadCustomers()
    } catch (e: any) {
      alert(e.message || "ลบรายการไม่สำเร็จ")
    }
  }

  const toggleRow = (rowKey: string) => {
    setExpandedRows((prev) => ({
      ...prev,
      [rowKey]: !prev[rowKey],
    }))
    if (!addrTabs[rowKey]) {
      setAddrTabs((prev) => ({ ...prev, [rowKey]: "addr1" }))
    }
  }

  const setRowAddrTab = (rowKey: string, tab: "addr1" | "addr2" | "addr3") => {
    setAddrTabs((prev) => ({ ...prev, [rowKey]: tab }))
  }

  const totalPages = Math.ceil(total / PAGE_SIZE)

  return (
    <div className="animate-fade-in h-[calc(100vh-52px-48px)] flex flex-col gap-3">
      {/* Header Panel */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
        <div>
          <h2 className="text-sm font-semibold text-foreground">รหัสลูกค้า / ลูกหนี้การค้า (Debtors / Customers Master)</h2>
          <p className="text-[10px] text-muted-foreground mt-0.5">
            จัดการทะเบียนลูกหนี้การค้า ลูกค้าบุคคลและองค์กร ผังลงบัญชีแยกประเภท ข้อมูลขนส่ง และการพิมพ์ใบกำกับภาษี (CM_ERPCSM)
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" className="h-8 text-xs gap-1.5" onClick={loadCustomers}>
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
            รีเฟรช
          </Button>
          <Button size="sm" className="h-8 text-xs bg-red-600 hover:bg-red-700 text-white gap-1.5" onClick={handleAdd}>
            <Plus className="h-3.5 w-3.5" />
            ลงทะเบียนลูกค้าใหม่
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
              placeholder="ค้นหารหัสลูกค้า, ชื่อคู่ค้าภาษาไทย หรือภาษาอังกฤษ..."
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
              className="h-9 w-full rounded-md border border-input bg-card px-2 py-1 text-xs focus-visible:outline-none"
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
              className="h-9 w-full rounded-md border border-input bg-card px-2 py-1 text-xs focus-visible:outline-none"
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
              <span>กำลังดึงข้อมูลลูกค้า...</span>
            </div>
          ) : error ? (
            <div className="flex flex-col items-center justify-center h-full gap-3">
              <p className="text-xs text-destructive">{error}</p>
              <Button variant="outline" size="sm" onClick={loadCustomers}>ลองใหม่</Button>
            </div>
          ) : items.length === 0 ? (
            <div className="flex items-center justify-center h-full text-xs text-muted-foreground">
              ไม่พบรายการลูกค้าที่ระบุเงื่อนไขค้นหา
            </div>
          ) : (
            <div className="min-w-full inline-block align-middle">
              <Table>
                <TableHeader className="sticky top-0 bg-muted/80 backdrop-blur-sm z-10">
                  <TableRow className="border-b">
                    <TableHead className="w-10"></TableHead>
                    <TableHead className="font-semibold w-16">บริษัท</TableHead>
                    <TableHead className="font-semibold w-20">สาขา</TableHead>
                    <TableHead className="font-semibold w-28">รหัสลูกค้า</TableHead>
                    <TableHead className="font-semibold">ชื่อบริษัทคู่ค้า / ลูกค้าทั่วไป</TableHead>
                    <TableHead className="font-semibold w-24">ประเภท</TableHead>
                    <TableHead className="font-semibold w-28">พนักงานขาย</TableHead>
                    <TableHead className="font-semibold w-36">เลขประจำตัวผู้เสียภาษี</TableHead>
                    <TableHead className="font-semibold text-center w-24">สถานะ</TableHead>
                    <TableHead className="font-semibold text-center w-24">จัดการ</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((item) => {
                    const rowKey = `${item.company}-${item.branch}-${item.cust_no}`
                    const isExpanded = !!expandedRows[rowKey]
                    const currentAddrTab = addrTabs[rowKey] || "addr1"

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
                          <TableCell className="font-mono font-medium text-xs text-slate-500">
                            {item.branch}
                          </TableCell>
                          <TableCell className="font-mono font-bold text-red-600 text-xs py-3 flex items-center gap-1.5">
                            <Users className="h-3.5 w-3.5 text-red-500/70" />
                            {item.cust_no}
                          </TableCell>
                          <TableCell className="text-xs">
                            <div className="font-semibold text-foreground">{item.cust_name_th}</div>
                            {item.cust_name_en && (
                              <div className="text-[10px] text-muted-foreground leading-none mt-0.5">{item.cust_name_en}</div>
                            )}
                          </TableCell>
                          <TableCell className="font-mono text-xs text-slate-600">
                            {item.cust_type || "-"}
                          </TableCell>
                          <TableCell className="font-mono text-xs text-slate-600">
                            {item.salesman_code || "-"}
                          </TableCell>
                          <TableCell className="font-mono text-xs text-slate-600">
                            {item.tax_id || "-"}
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

                        {/* Expanded details row */}
                        {isExpanded && (
                          <TableRow className="bg-slate-50/50 dark:bg-slate-900/20 border-b">
                            <TableCell colSpan={10} className="p-3">
                              <div className="border border-border/40 rounded-lg p-3.5 bg-card shadow-inner max-w-4xl mx-auto grid grid-cols-1 md:grid-cols-12 gap-4">
                                {/* Left Section: Tabbed Addresses (Span 7) */}
                                <div className="md:col-span-7 flex flex-col gap-2">
                                  {/* Sub Address Tabs */}
                                  <div className="flex border-b border-border/50 text-[10px] font-medium gap-1 shrink-0">
                                    {(["addr1", "addr2", "addr3"] as const).map((tab) => {
                                      const labels = {
                                        addr1: "1. ที่อยู่ทะเบียนภาษี",
                                        addr2: "2. ที่อยู่สำนักงาน/ส่งของ",
                                        addr3: "3. ที่อยู่อื่นๆ"
                                      }
                                      return (
                                        <button
                                          key={tab}
                                          type="button"
                                          onClick={() => setRowAddrTab(rowKey, tab)}
                                          className={cn(
                                            "pb-1.5 px-2 border-b-2 transition-colors",
                                            currentAddrTab === tab
                                              ? "border-red-600 text-red-600 font-semibold"
                                              : "border-transparent text-muted-foreground hover:text-foreground"
                                          )}
                                        >
                                          {labels[tab]}
                                        </button>
                                      )
                                    })}
                                  </div>

                                  {/* Address contents */}
                                  <div className="p-2.5 bg-slate-50/50 dark:bg-slate-900/30 rounded border border-border/30 text-xs min-h-[110px] flex flex-col justify-center gap-1.5">
                                    {currentAddrTab === "addr1" && (
                                      <>
                                        <div className="space-y-0.5">
                                          <p className="font-semibold text-slate-800 dark:text-slate-200">ที่อยู่จดทะเบียนภาษาไทย</p>
                                          <p className="text-muted-foreground">{item.addr1_th_line1 || "-"} {item.addr1_th_line2}</p>
                                        </div>
                                        {item.addr1_en_line1 && (
                                          <div className="space-y-0.5 border-t pt-1 border-slate-200/50">
                                            <p className="text-[10px] font-semibold text-slate-500">English Address</p>
                                            <p className="text-[11px] text-muted-foreground/90">{item.addr1_en_line1} {item.addr1_en_line2}</p>
                                          </div>
                                        )}
                                        <div className="flex gap-4 font-mono text-[10px] text-slate-500 pt-0.5">
                                          <span>รหัสไปรษณีย์: {item.zip_code1 || "-"}</span>
                                          {item.tel_no1 && <span>โทร: {item.tel_no1}</span>}
                                        </div>
                                      </>
                                    )}
                                    {currentAddrTab === "addr2" && (
                                      <>
                                        <div className="space-y-0.5">
                                          <p className="font-semibold text-slate-800 dark:text-slate-200">ที่อยู่สำนักงาน / จุดส่งของภาษาไทย</p>
                                          <p className="text-muted-foreground">{item.addr2_th_line1 || "-"} {item.addr2_th_line2}</p>
                                        </div>
                                        {item.addr2_en_line1 && (
                                          <div className="space-y-0.5 border-t pt-1 border-slate-200/50">
                                            <p className="text-[10px] font-semibold text-slate-500">English Address</p>
                                            <p className="text-[11px] text-muted-foreground/90">{item.addr2_en_line1} {item.addr2_en_line2}</p>
                                          </div>
                                        )}
                                        <div className="flex gap-4 font-mono text-[10px] text-slate-500 pt-0.5">
                                          <span>รหัสไปรษณีย์: {item.zip_code2 || "-"}</span>
                                          {item.tel_no2 && <span>โทร: {item.tel_no2}</span>}
                                        </div>
                                      </>
                                    )}
                                    {currentAddrTab === "addr3" && (
                                      <>
                                        <div className="space-y-0.5">
                                          <p className="font-semibold text-slate-800 dark:text-slate-200">ที่อยู่อื่นๆ ภาษาไทย</p>
                                          <p className="text-muted-foreground">{item.addr3_th_line1 || "-"} {item.addr3_th_line2}</p>
                                        </div>
                                        {item.addr3_en_line1 && (
                                          <div className="space-y-0.5 border-t pt-1 border-slate-200/50">
                                            <p className="text-[10px] font-semibold text-slate-500">English Address</p>
                                            <p className="text-[11px] text-muted-foreground/90">{item.addr3_en_line1} {item.addr3_en_line2}</p>
                                          </div>
                                        )}
                                        <div className="flex gap-4 font-mono text-[10px] text-slate-500 pt-0.5">
                                          <span>รหัสไปรษณีย์: {item.zip_code3 || "-"}</span>
                                          {item.tel_no3 && <span>โทร: {item.tel_no3}</span>}
                                        </div>
                                      </>
                                    )}
                                  </div>

                                  <div className="grid grid-cols-3 gap-2 text-[11px] pt-1">
                                    <div className="flex items-center gap-1.5">
                                      <MapPin className="h-3.5 w-3.5 text-slate-400" />
                                      <span className="text-muted-foreground">ภูมิภาค:</span>
                                      <span className="font-medium text-foreground">{REGION_MAP[item.region_code || ""] || "-"}</span>
                                    </div>
                                    <div className="flex items-center gap-1.5">
                                      <Contact className="h-3.5 w-3.5 text-slate-400" />
                                      <span className="text-muted-foreground">พื้นที่ดูแล:</span>
                                      <span className="font-medium text-foreground font-mono">{item.area_code || "-"}</span>
                                    </div>
                                    <div className="flex items-center gap-1.5">
                                      <DollarSign className="h-3.5 w-3.5 text-slate-400" />
                                      <span className="text-muted-foreground">สกุลเงิน:</span>
                                      <span className="font-medium text-foreground font-mono">{item.currency_type || "THB"}</span>
                                    </div>
                                  </div>
                                </div>

                                {/* Right Section: Shipping Prefs & Control (Span 5) */}
                                <div className="md:col-span-5 border-l pl-4 border-slate-200/50 flex flex-col gap-2.5 text-[11px]">
                                  {/* Shipping settings */}
                                  <div className="space-y-1.5">
                                    <h5 className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1">
                                      <Truck className="h-3.5 w-3.5 text-blue-500" /> นโยบายการจัดส่ง (Shipping Profile)
                                    </h5>
                                    <div className="bg-slate-50 p-2.5 rounded border space-y-1">
                                      <div className="flex justify-between">
                                        <span className="text-muted-foreground">จัดส่งสินค้าไปยัง:</span>
                                        <span className="font-semibold text-slate-700">{ADDR_REF_MAP[item.product_ship_to || ""] || "-"}</span>
                                      </div>
                                      <div className="flex justify-between">
                                        <span className="text-muted-foreground">ส่งเอกสาร/บิลไปยัง:</span>
                                        <span className="font-semibold text-slate-700">{ADDR_REF_MAP[item.document_ship_to || ""] || "-"}</span>
                                      </div>
                                      <div className="flex justify-between">
                                        <span className="text-muted-foreground">จัดส่งโดย:</span>
                                        <span className="font-semibold text-slate-700">{SHIP_BY_MAP[item.ship_by || ""] || "-"}</span>
                                      </div>
                                    </div>
                                  </div>

                                  {/* Tax specs */}
                                  <div className="space-y-1.5">
                                    <h5 className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1">
                                      <FileText className="h-3.5 w-3.5 text-slate-500" /> รายละเอียดด้านภาษี (Tax Parameters)
                                    </h5>
                                    <div className="bg-slate-50 p-2.5 rounded border space-y-1">
                                      <div className="flex justify-between">
                                        <span className="text-muted-foreground">ฐานประกอบการ:</span>
                                        <span className="font-semibold text-slate-700">{item.head_office === "Y" ? "สำนักงานใหญ่" : `สาขาที่ ${item.branch_no}`}</span>
                                      </div>
                                      <div className="flex justify-between">
                                        <span className="text-muted-foreground">ผังบัญชีลูกหนี้:</span>
                                        <span className="font-mono font-semibold text-slate-700">{item.acc_code || "-"}</span>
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

      {/* Editor dialog */}
      <DebtorDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        editTarget={editTarget}
        onSuccess={() => {
          setDialogOpen(false)
          loadCustomers()
        }}
      />
    </div>
  )
}
