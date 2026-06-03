"use client"

import { useState, useEffect, useCallback, Fragment } from "react"
import {
  Search, Plus, RefreshCw, ChevronDown, ChevronUp, Edit2, Trash2,
  ChevronLeft, ChevronRight, UserCheck, ShieldAlert, Landmark, Percent, MapPin, Contact
} from "lucide-react"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { getVendors, deleteVendor, type SetupVendor } from "@/lib/api"
import { CreditorDialog } from "./CreditorDialog"
import { cn } from "@/lib/utils"

const REGION_MAP: Record<string, string> = {
  "1": "กรุงเทพฯ",
  "2": "ต่างจังหวัด",
  "3": "ต่างประเทศ",
}

const ORDER_MAP: Record<string, string> = {
  "P": "โทรศัพท์ (Phone)",
  "S": "พนักงานขาย (Salesman)",
  "E": "อีเมล (Email)",
}

export default function CreditorsPage() {
  const [items, setItems] = useState<SetupVendor[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Filters
  const [search, setSearch] = useState("")
  const [company, setCompany] = useState<string>("ALL")
  const [branch, setBranch] = useState<string>("ALL")
  const [page, setPage] = useState(1)
  const PAGE_SIZE = 25

  // Expanded Row keys (company-branch-vend_no)
  const [expandedRows, setExpandedRows] = useState<Record<string, boolean>>({})
  
  // Expanded address sub-tabs inside rows (key is rowKey)
  const [addrTabs, setAddrTabs] = useState<Record<string, "addr1" | "addr2" | "addr3">>({})

  // Dialog State
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editTarget, setEditTarget] = useState<SetupVendor | null>(null)

  const loadVendors = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await getVendors({
        search: search.trim() || undefined,
        company: company === "ALL" ? undefined : company,
        branch: branch === "ALL" ? undefined : branch,
        page,
        page_size: PAGE_SIZE,
      })
      setItems(data.items)
      setTotal(data.total)
    } catch (e: any) {
      setError(e.message || "ไม่สามารถโหลดข้อมูลเจ้าหนี้การค้าได้")
    } finally {
      setLoading(false)
    }
  }, [search, company, branch, page])

  useEffect(() => {
    loadVendors()
  }, [loadVendors])

  const handleAdd = () => {
    setEditTarget(null)
    setDialogOpen(true)
  }

  const handleEdit = (item: SetupVendor) => {
    setEditTarget(item)
    setDialogOpen(true)
  }

  const handleDelete = async (item: SetupVendor) => {
    const key = `${item.company}/${item.branch}/${item.vend_no}`
    if (!confirm(`ยืนยันการลบข้อมูลเจ้าหนี้: "${key}" (${item.vend_name_th})?`)) return

    try {
      await deleteVendor(item.company, item.branch, item.vend_no)
      loadVendors()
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
          <h2 className="text-sm font-semibold text-foreground">รหัสคู่ค้า / เจ้าหนี้การค้า (Creditors / Vendors Master)</h2>
          <p className="text-[10px] text-muted-foreground mt-0.5">
            จัดการทะเบียนข้อมูลคู่ค้า เจ้าหนี้ค้าส่ง ยี่ห้อ/อะไหล่ ข้อมูลบัญชีธนาคาร และรายละเอียดภาษีหัก ณ ที่จ่าย (VM_ERPVM1)
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" className="h-8 text-xs gap-1.5" onClick={loadVendors}>
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
            รีเฟรช
          </Button>
          <Button size="sm" className="h-8 text-xs bg-red-600 hover:bg-red-700 text-white gap-1.5" onClick={handleAdd}>
            <Plus className="h-3.5 w-3.5" />
            ลงทะเบียนเจ้าหนี้ใหม่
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
              placeholder="ค้นหารหัสเจ้าหนี้, ชื่อคู่ค้าภาษาไทย หรือภาษาอังกฤษ..."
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
              <span>กำลังดึงข้อมูลคู่ค้า/เจ้าหนี้...</span>
            </div>
          ) : error ? (
            <div className="flex flex-col items-center justify-center h-full gap-3">
              <p className="text-xs text-destructive">{error}</p>
              <Button variant="outline" size="sm" onClick={loadVendors}>ลองใหม่</Button>
            </div>
          ) : items.length === 0 ? (
            <div className="flex items-center justify-center h-full text-xs text-muted-foreground">
              ไม่พบรายการเจ้าหนี้ที่ระบุเงื่อนไขค้นหา
            </div>
          ) : (
            <div className="min-w-full inline-block align-middle">
              <Table>
                <TableHeader className="sticky top-0 bg-muted/80 backdrop-blur-sm z-10">
                  <TableRow className="border-b">
                    <TableHead className="w-10"></TableHead>
                    <TableHead className="font-semibold w-16">บริษัท</TableHead>
                    <TableHead className="font-semibold w-20">สาขา</TableHead>
                    <TableHead className="font-semibold w-28">รหัสเจ้าหนี้</TableHead>
                    <TableHead className="font-semibold">ชื่อบริษัทคู่ค้า / ผู้จัดจำหน่าย</TableHead>
                    <TableHead className="font-semibold w-24">ประเภท</TableHead>
                    <TableHead className="font-semibold w-24">รหัสผังบัญชี</TableHead>
                    <TableHead className="font-semibold w-36">เลขประจำตัวผู้เสียภาษี</TableHead>
                    <TableHead className="font-semibold text-center w-24">สถานะ</TableHead>
                    <TableHead className="font-semibold text-center w-24">จัดการ</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((item) => {
                    const rowKey = `${item.company}-${item.branch}-${item.vend_no}`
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
                            <UserCheck className="h-3.5 w-3.5 text-red-500/70" />
                            {item.vend_no}
                          </TableCell>
                          <TableCell className="text-xs">
                            <div className="font-semibold text-foreground">{item.vend_name_th}</div>
                            {item.vend_name_en && (
                              <div className="text-[10px] text-muted-foreground leading-none mt-0.5">{item.vend_name_en}</div>
                            )}
                          </TableCell>
                          <TableCell className="font-mono text-xs text-slate-600">
                            {item.vend_type || "-"}
                          </TableCell>
                          <TableCell className="font-mono text-xs text-slate-600">
                            {item.acc_code || "-"}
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
                                        addr2: "2. ที่อยู่สำนักงาน",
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
                                  <div className="p-2.5 bg-slate-50/50 dark:bg-slate-900/30 rounded border border-border/30 text-xs min-h-[96px] flex flex-col justify-center">
                                    {currentAddrTab === "addr1" && (
                                      <div className="space-y-1">
                                        <p className="font-semibold text-slate-800 dark:text-slate-200">ที่อยู่ออกใบกำกับภาษีหลัก</p>
                                        <p className="text-muted-foreground">
                                          {item.addr1_line1 || "-"} {item.addr1_line2} {item.addr1_line3} {item.zip_code1}
                                        </p>
                                        {item.tel_no1 && <p className="font-mono text-[10px] text-slate-500">โทรติดต่อ: {item.tel_no1}</p>}
                                      </div>
                                    )}
                                    {currentAddrTab === "addr2" && (
                                      <div className="space-y-1">
                                        <p className="font-semibold text-slate-800 dark:text-slate-200">ที่อยู่คลัง/จุดรับสินค้า</p>
                                        <p className="text-muted-foreground">
                                          {item.addr2_line1 || "-"} {item.addr2_line2} {item.addr2_line3} {item.zip_code2}
                                        </p>
                                        {item.tel_no2 && <p className="font-mono text-[10px] text-slate-500">โทรติดต่อ: {item.tel_no2}</p>}
                                      </div>
                                    )}
                                    {currentAddrTab === "addr3" && (
                                      <div className="space-y-1">
                                        <p className="font-semibold text-slate-800 dark:text-slate-200">ที่อยู่อื่นๆ / ประสานงาน</p>
                                        <p className="text-muted-foreground">
                                          {item.addr3_line1 || "-"} {item.addr3_line2} {item.addr3_line3} {item.zip_code3}
                                        </p>
                                        {item.tel_no3 && <p className="font-mono text-[10px] text-slate-500">โทรติดต่อ: {item.tel_no3}</p>}
                                      </div>
                                    )}
                                  </div>

                                  <div className="grid grid-cols-2 gap-2.5 text-[11px] pt-1">
                                    <div className="flex items-center gap-1.5">
                                      <MapPin className="h-3.5 w-3.5 text-slate-400" />
                                      <span className="text-muted-foreground">รหัสภูมิภาค:</span>
                                      <span className="font-medium text-foreground">{REGION_MAP[item.region_code || ""] || "ไม่ได้กำหนด"}</span>
                                    </div>
                                    <div className="flex items-center gap-1.5">
                                      <Contact className="h-3.5 w-3.5 text-slate-400" />
                                      <span className="text-muted-foreground">สั่งซื้อผ่าน:</span>
                                      <span className="font-medium text-foreground">{ORDER_MAP[item.order_type || ""] || "-"}</span>
                                    </div>
                                  </div>
                                </div>

                                {/* Right Section: Tax & Banking Parameters (Span 5) */}
                                <div className="md:col-span-5 border-l pl-4 border-slate-200/50 flex flex-col gap-2 text-[11px]">
                                  {/* Withholding tax info */}
                                  <div className="space-y-1">
                                    <h5 className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1">
                                      <Percent className="h-3.5 w-3.5 text-red-500" /> ข้อมูลภาษี ณ ที่จ่าย (Withholding Tax)
                                    </h5>
                                    <div className="bg-slate-50 p-2 rounded border space-y-1">
                                      <div className="flex justify-between">
                                        <span className="text-muted-foreground">ประเภทภาษี:</span>
                                        <span className="font-semibold">{item.withholding_tax_type === "1" ? "ภ.ง.ด. 3 (บุคคล)" : "ภ.ง.ด. 53 (นิติบุคคล)"}</span>
                                      </div>
                                      <div className="flex justify-between">
                                        <span className="text-muted-foreground">ประเภทเงินได้:</span>
                                        <span className="font-mono font-semibold">{item.type_income || "-"}</span>
                                      </div>
                                      <div className="flex justify-between text-red-600 font-bold">
                                        <span>อัตราหักภาษี:</span>
                                        <span className="font-mono">{item.pct_tax}%</span>
                                      </div>
                                    </div>
                                  </div>

                                  {/* Bank details */}
                                  <div className="space-y-1 pt-1.5">
                                    <h5 className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1">
                                      <Landmark className="h-3.5 w-3.5 text-blue-500" /> รายละเอียดบัญชีธนาคาร (Bank Account)
                                    </h5>
                                    <div className="bg-slate-50 p-2 rounded border space-y-1">
                                      <div className="flex justify-between">
                                        <span className="text-muted-foreground">ธนาคาร:</span>
                                        <span className="font-bold text-slate-700 uppercase">{item.bank_code || "-"}</span>
                                      </div>
                                      <div className="flex justify-between">
                                        <span className="text-muted-foreground">เลขที่บัญชี:</span>
                                        <span className="font-mono font-semibold text-slate-700">{item.bank_acc_no || "-"}</span>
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
      <CreditorDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        editTarget={editTarget}
        onSuccess={() => {
          setDialogOpen(false)
          loadVendors()
        }}
      />
    </div>
  )
}
