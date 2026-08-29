"use client"

import { useEffect, useState, useCallback, useTransition, Suspense } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card"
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
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs"
import {
  Search,
  RefreshCw,
  ArrowLeft,
  Banknote,
  CheckCircle2,
  Plus,
  Layers,
  Users,
} from "lucide-react"
import { formatCurrency, cn } from "@/lib/utils"
import {
  getKickBackRecords,
  getKickBackDetails,
  approveKickBackRecord,
  createKickBackRecord,
  getKickBackSummary,
  KickBackItem,
  KickBackSummaryResponse,
} from "@/lib/api"

export default function KickBackPage() {
  return (
    <Suspense fallback={<div className="p-6 text-xs text-muted-foreground">กำลังโหลดระบบควบคุมเงินคืน/คอมมิชชั่น...</div>}>
      <KickBackContent />
    </Suspense>
  )
}

function KickBackContent() {
  const router = useRouter()
  const searchParams = useSearchParams()

  // State
  const [activeTab, setActiveTab] = useState<string>("records")
  const [searchQuery, setSearchQuery] = useState<string>("")
  const [approvedFilter, setApprovedFilter] = useState<string>("")

  // Sync tab with URL
  useEffect(() => {
    const t = searchParams.get("tab")
    if (t) setActiveTab(t)
  }, [searchParams])
  const [selectedSeqNo, setSelectedSeqNo] = useState<number | null>(null)
  const [selectedRecord, setSelectedRecord] = useState<KickBackItem | null>(null)

  // Data states
  const [records, setRecords] = useState<KickBackItem[]>([])
  const [recordTotal, setRecordTotal] = useState<number>(0)
  const [recordTotalAmt, setRecordTotalAmt] = useState<number>(0)
  const [summaryData, setSummaryData] = useState<KickBackSummaryResponse | null>(null)
  const [loading, setLoading] = useState<boolean>(false)

  // Form states for new Kick Back
  const [payeeCode, setPayeeCode] = useState<string>("")
  const [itemCode, setItemCode] = useState<string>("")
  const [serialNo, setSerialNo] = useState<string>("")
  const [unitRate, setUnitRate] = useState<string>("500")
  const [qty, setQty] = useState<string>("1")
  const [desc, setDesc] = useState<string>("")

  // 1. Fetch Records (KBM110)
  const fetchRecordsList = useCallback(async (query = "", app = "") => {
    setLoading(true)
    try {
      const res = await getKickBackRecords(query, app || undefined, 100, 0)
      setRecords(res.items)
      setRecordTotal(res.total)
      setRecordTotalAmt(res.total_amount)
      if (res.items.length > 0 && !selectedSeqNo) {
        setSelectedSeqNo(res.items[0].seq_no)
        setSelectedRecord(res.items[0])
      }
    } catch (err) {
      console.error("Failed to load kick back records:", err)
    } finally {
      setLoading(false)
    }
  }, [selectedSeqNo])

  // 2. Fetch Tab data
  const fetchTabData = useCallback(async (tab: string) => {
    setLoading(true)
    try {
      if (tab === "records") {
        fetchRecordsList(searchQuery, approvedFilter)
      } else if (tab === "summary") {
        const data = await getKickBackSummary()
        setSummaryData(data)
      }
    } catch (err) {
      console.error(`Failed to load data for tab ${tab}:`, err)
    } finally {
      setLoading(false)
    }
  }, [fetchRecordsList, searchQuery, approvedFilter])

  // Initial load
  useEffect(() => {
    fetchRecordsList()
  }, [fetchRecordsList])

  // Tab switch
  useEffect(() => {
    fetchTabData(activeTab)
  }, [activeTab, fetchTabData])

  // Keyboard shortcut listener for F1 - F12
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault()
        setActiveTab("records")
      } else if (e.key === "F2") {
        e.preventDefault()
        setActiveTab("approve")
      } else if (e.key === "F3") {
        e.preventDefault()
        setActiveTab("create")
      } else if (e.key === "F5") {
        e.preventDefault()
        setActiveTab("summary")
      } else if (e.key === "F10") {
        e.preventDefault()
        fetchRecordsList(searchQuery, approvedFilter)
      } else if (e.key === "F12" || (e.key === "F3" && e.altKey)) {
        e.preventDefault()
        router.back()
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [searchQuery, approvedFilter, fetchRecordsList, router])

  // Handle Approve
  const handleApprove = async () => {
    if (!selectedSeqNo) return
    setLoading(true)
    try {
      await approveKickBackRecord(selectedSeqNo, "SYSTEM")
      alert(`อนุมัติรายการเงินคืนลำดับที่ #${selectedSeqNo} สำเร็จ`)
      fetchRecordsList(searchQuery, approvedFilter)
    } catch (err: any) {
      alert(`ผิดพลาด: ${err.message}`)
    } finally {
      setLoading(false)
    }
  }

  // Handle Create
  const handleCreate = async () => {
    if (!payeeCode || !itemCode || !unitRate) {
      alert("กรุณากรอกข้อมูลผู้รับเงิน, รหัสสินค้า และอัตราเงินคืน")
      return
    }
    setLoading(true)
    try {
      const now = new Date()
      const yymmdd = Number(`${String(now.getFullYear()).slice(-2)}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`)
      await createKickBackRecord({
        order_date: yymmdd,
        payee_code: payeeCode,
        item_code: itemCode,
        serial_no: serialNo,
        qty: Number(qty) || 1,
        unit_rate: Number(unitRate) || 0,
        description: desc,
      })
      alert("บันทึกรายการเงินคืนใหม่สำเร็จ")
      setPayeeCode("")
      setItemCode("")
      setSerialNo("")
      setDesc("")
      setActiveTab("records")
      fetchRecordsList()
    } catch (err: any) {
      alert(`ผิดพลาด: ${err.message}`)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex flex-col h-full space-y-3">
      {/* Header Banner */}
      <div className="flex items-center justify-between bg-card p-3 rounded-lg border border-border shadow-sm">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-emerald-500/10 text-emerald-500 rounded-lg">
            <Banknote className="h-6 w-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold text-foreground">KBM110 — ระบบควบคุมเงินคืนและคอมมิชชั่น (Kick Back Control)</h1>
              <Badge variant="outline" className="font-mono text-xs bg-emerald-500/5 text-emerald-600 border-emerald-500/20">
                Kick Back & Commission Control
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              กำหนดอัตราส่วนลดเงินคืน, อนุมัติการจ่ายเงินคืน และรายงานสรุปเงินคืนตามผู้รับเงิน (ISZLIB/KBSRC)
            </p>
          </div>
        </div>

        {selectedRecord && (
          <div className="hidden md:flex items-center gap-4 bg-muted/40 px-3 py-1.5 rounded-lg border border-border text-xs">
            <div>
              <span className="text-muted-foreground">ลำดับ: </span>
              <span className="font-mono font-bold text-foreground">#{selectedRecord.seq_no}</span>
            </div>
            <div className="h-4 w-[1px] bg-border" />
            <div>
              <span className="text-muted-foreground">ผู้รับเงิน: </span>
              <span className="font-mono font-bold text-foreground">{selectedRecord.payee_code}</span>
            </div>
            <div className="h-4 w-[1px] bg-border" />
            <div>
              <span className="text-muted-foreground">ยอดเงินคืน: </span>
              <span className="font-mono font-bold text-emerald-600">{formatCurrency(selectedRecord.total_amount)}</span>
            </div>
          </div>
        )}
      </div>

      {/* Main Subfile Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col overflow-hidden">
        {/* Tab List */}
        <div className="bg-card border border-border rounded-t-lg p-1">
          <TabsList className="grid grid-cols-4 h-auto p-1 gap-1 bg-muted/50 text-xs">
            <TabsTrigger value="records" className="text-xs py-1.5 px-2">
              F1 รายการเงินคืน (Records)
            </TabsTrigger>
            <TabsTrigger value="approve" className="text-xs py-1.5 px-2">
              F2 อนุมัติเงินคืน (Approve)
            </TabsTrigger>
            <TabsTrigger value="create" className="text-xs py-1.5 px-2">
              F3 บันทึกเงินคืนใหม่ (Create)
            </TabsTrigger>
            <TabsTrigger value="summary" className="text-xs py-1.5 px-2">
              F5 สรุปยอดเงินคืน (Summary)
            </TabsTrigger>
          </TabsList>
        </div>

        {/* Tab 1: F1 - Records (KBM110 - BIKKB3) */}
        <TabsContent value="records" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-3 m-0 flex flex-col overflow-hidden">
          <div className="flex items-center gap-2 mb-3">
            <div className="relative flex-1">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="ค้นหารหัสผู้รับเงิน, รหัสสินค้า, หรือ Serial No..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") fetchRecordsList(searchQuery, approvedFilter)
                }}
                className="pl-8 h-9 text-xs"
              />
            </div>
            <select
              value={approvedFilter}
              onChange={(e) => {
                setApprovedFilter(e.target.value)
                fetchRecordsList(searchQuery, e.target.value)
              }}
              className="h-9 px-2.5 bg-muted/50 border border-border rounded-md text-xs outline-none cursor-pointer"
            >
              <option value="">ทุกสถานะอนุมัติ</option>
              <option value="Y">อนุมัติแล้ว (Approved)</option>
              <option value="N">รออนุมัติ (Pending)</option>
            </select>
            <Button size="sm" className="h-9 text-xs" onClick={() => fetchRecordsList(searchQuery, approvedFilter)}>
              <Search className="mr-1.5 h-3.5 w-3.5" /> ค้นหา (Enter)
            </Button>
          </div>

          <div className="flex-1 overflow-auto border border-border rounded-lg">
            <Table>
              <TableHeader className="sticky top-0 bg-muted/90 backdrop-blur z-10">
                <TableRow>
                  <TableHead className="w-[80px] text-xs font-semibold text-center font-mono">ลำดับ</TableHead>
                  <TableHead className="w-[95px] text-xs font-semibold font-mono">วันที่</TableHead>
                  <TableHead className="w-[110px] text-xs font-semibold font-mono">รหัสผู้รับเงิน</TableHead>
                  <TableHead className="w-[120px] text-xs font-semibold font-mono">รหัสสินค้า</TableHead>
                  <TableHead className="text-xs font-semibold">ชื่อสินค้า / คำอธิบาย</TableHead>
                  <TableHead className="w-[130px] text-xs font-semibold font-mono">Serial No.</TableHead>
                  <TableHead className="w-[70px] text-xs font-semibold text-center font-mono">จำนวน</TableHead>
                  <TableHead className="w-[110px] text-xs font-semibold text-right font-mono">อัตราเงินคืน</TableHead>
                  <TableHead className="w-[120px] text-xs font-semibold text-right font-mono text-emerald-600">ยอดเงินคืนรวม</TableHead>
                  <TableHead className="w-[90px] text-xs font-semibold text-center">สถานะ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {records.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={10} className="h-40 text-center text-muted-foreground text-xs">
                      {loading ? "กำลังโหลดรายการเงินคืน..." : "ไม่พบรายการเงินคืน"}
                    </TableCell>
                  </TableRow>
                ) : (
                  records.map((r) => {
                    const isSelected = r.seq_no === selectedSeqNo
                    return (
                      <TableRow
                        key={r.seq_no}
                        onClick={() => {
                          setSelectedSeqNo(r.seq_no)
                          setSelectedRecord(r)
                        }}
                        onDoubleClick={() => {
                          setSelectedSeqNo(r.seq_no)
                          setSelectedRecord(r)
                          setActiveTab("approve")
                        }}
                        className={cn(
                          "cursor-pointer transition-colors text-xs",
                          isSelected ? "bg-emerald-500/10 hover:bg-emerald-500/15 font-medium" : "hover:bg-muted/50"
                        )}
                      >
                        <TableCell className="font-mono font-bold text-center">{r.seq_no}</TableCell>
                        <TableCell className="font-mono">{r.order_date_formatted || "-"}</TableCell>
                        <TableCell className="font-mono font-bold text-foreground">{r.payee_code}</TableCell>
                        <TableCell className="font-mono font-semibold">{r.item_code}</TableCell>
                        <TableCell className="truncate max-w-xs">{r.item_name || r.description || "-"}</TableCell>
                        <TableCell className="font-mono text-emerald-600">{r.serial_no || "-"}</TableCell>
                        <TableCell className="font-mono text-center">{r.qty}</TableCell>
                        <TableCell className="font-mono text-right">{formatCurrency(r.unit_rate)}</TableCell>
                        <TableCell className="font-mono text-right font-bold text-emerald-600">{formatCurrency(r.total_amount)}</TableCell>
                        <TableCell className="text-center">
                          {r.is_approved ? (
                            <Badge variant="outline" className="bg-emerald-500/10 text-emerald-600 border-emerald-500/20 text-[10px]">
                              Approved
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="bg-amber-500/10 text-amber-600 border-amber-500/20 text-[10px]">
                              Pending
                            </Badge>
                          )}
                        </TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        {/* Tab 2: F2 - Approve (KBM210) */}
        <TabsContent value="approve" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-6 m-0 overflow-auto">
          {selectedRecord ? (
            <div className="max-w-xl mx-auto space-y-4">
              <Card className="border border-border">
                <CardHeader className="py-3 px-4 bg-muted/40 border-b border-border">
                  <CardTitle className="text-sm font-semibold flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    <span>อนุมัติการจ่ายเงินคืน / คอมมิชชั่น (KBM210)</span>
                  </CardTitle>
                  <CardDescription className="text-xs">
                    ยืนยันการอนุมัติเพื่อส่งยอดเข้าสู่ระบบการจ่ายชำระ
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-4 space-y-3 text-xs">
                  <div className="bg-muted/30 p-3 rounded-lg border border-border space-y-2">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">ลำดับที่:</span>
                      <span className="font-mono font-bold">#{selectedRecord.seq_no}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">รหัสผู้รับเงิน:</span>
                      <span className="font-mono font-bold">{selectedRecord.payee_code}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">รหัสสินค้า / Serial No:</span>
                      <span className="font-mono">{selectedRecord.item_code} ({selectedRecord.serial_no || "-"})</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">จำนวน / อัตราเงินคืน:</span>
                      <span className="font-mono">{selectedRecord.qty} x {formatCurrency(selectedRecord.unit_rate)}</span>
                    </div>
                    <div className="flex justify-between pt-1 border-t border-border/40">
                      <span className="font-bold text-foreground">ยอดเงินคืนสุทธิ:</span>
                      <span className="font-mono font-bold text-emerald-600 text-sm">{formatCurrency(selectedRecord.total_amount)}</span>
                    </div>
                  </div>

                  <Button
                    className="w-full h-9 text-xs bg-emerald-600 hover:bg-emerald-700 text-white mt-3"
                    onClick={handleApprove}
                  >
                    <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" /> ยืนยันการอนุมัติ (Approve Payout)
                  </Button>
                </CardContent>
              </Card>
            </div>
          ) : (
            <div className="h-60 flex items-center justify-center text-xs text-muted-foreground">
              กรุณาเลือกรายการเงินคืนจากหน้า F1 ก่อนทำการอนุมัติ
            </div>
          )}
        </TabsContent>

        {/* Tab 3: F3 - Create */}
        <TabsContent value="create" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-6 m-0 overflow-auto">
          <div className="max-w-xl mx-auto space-y-4">
            <Card className="border border-border">
              <CardHeader className="py-3 px-4 bg-muted/40 border-b border-border">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <Plus className="h-4 w-4 text-emerald-600" />
                  <span>บันทึกรายการเงินคืน/คอมมิชชั่นใหม่ (KBM110)</span>
                </CardTitle>
                <CardDescription className="text-xs">
                  บันทึกเงินคืนส่วนลดการค้าหรือคอมมิชชั่นตามรายสินค้า
                </CardDescription>
              </CardHeader>
              <CardContent className="p-4 space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-muted-foreground font-semibold">รหัสผู้รับเงิน (Payee Code):</label>
                    <Input
                      placeholder="เช่น 10001"
                      value={payeeCode}
                      onChange={(e) => setPayeeCode(e.target.value)}
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-muted-foreground font-semibold">รหัสสินค้า (Item Code):</label>
                    <Input
                      placeholder="เช่น KB-500"
                      value={itemCode}
                      onChange={(e) => setItemCode(e.target.value)}
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-muted-foreground font-semibold">Serial No / Chassis:</label>
                    <Input
                      placeholder="เช่น T-001"
                      value={serialNo}
                      onChange={(e) => setSerialNo(e.target.value)}
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-muted-foreground font-semibold">อัตราเงินคืนต่อหน่วย:</label>
                    <Input
                      type="number"
                      placeholder="500"
                      value={unitRate}
                      onChange={(e) => setUnitRate(e.target.value)}
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-muted-foreground font-semibold">คำอธิบายเพิ่มเติม:</label>
                  <Input
                    placeholder="ระบุหมายเหตุหรือข้อความกำกับ..."
                    value={desc}
                    onChange={(e) => setDesc(e.target.value)}
                    className="h-8 text-xs"
                  />
                </div>

                <Button
                  className="w-full h-9 text-xs bg-emerald-600 hover:bg-emerald-700 text-white mt-2"
                  onClick={handleCreate}
                >
                  <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" /> บันทึกรายการเงินคืน
                </Button>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Tab 4: F5 - Summary (KBR110) */}
        <TabsContent value="summary" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-6 m-0 overflow-auto">
          {summaryData ? (
            <div className="max-w-4xl mx-auto space-y-4">
              <div className="flex items-center justify-between bg-muted/40 p-3 rounded-lg border border-border text-xs">
                <span>จำนวนผู้รับเงินทั้งหมด: <strong>{summaryData.total_payees} ราย</strong></span>
                <span className="font-mono font-bold text-emerald-600 bg-emerald-500/10 px-2.5 py-1 rounded border border-emerald-500/20">
                  ยอดรวมคอมมิชชั่นทั้งสิ้น: {formatCurrency(summaryData.grand_total_commission)}
                </span>
              </div>

              <Card className="border border-border">
                <CardHeader className="py-3 px-4 bg-muted/40 border-b border-border">
                  <CardTitle className="text-xs font-semibold">สรุปยอดเงินคืนแยกตามผู้รับเงิน (By Payee)</CardTitle>
                </CardHeader>
                <CardContent className="p-0">
                  <Table>
                    <TableHeader className="bg-muted/50">
                      <TableRow>
                        <TableHead className="w-[140px] text-xs font-semibold font-mono">รหัสผู้รับเงิน</TableHead>
                        <TableHead className="w-[120px] text-xs font-semibold text-center font-mono">จำนวนรายการ</TableHead>
                        <TableHead className="w-[120px] text-xs font-semibold text-center font-mono">จำนวนหน่วย</TableHead>
                        <TableHead className="w-[120px] text-xs font-semibold text-center font-mono">อนุมัติแล้ว</TableHead>
                        <TableHead className="text-xs font-semibold text-right font-mono text-emerald-600">ยอดเงินรวม</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {summaryData.by_payee.map((p, idx) => (
                        <TableRow key={idx} className="text-xs hover:bg-muted/40">
                          <TableCell className="font-mono font-bold text-foreground">{p.payee_code}</TableCell>
                          <TableCell className="font-mono text-center">{p.total_records}</TableCell>
                          <TableCell className="font-mono text-center font-bold">{p.total_units}</TableCell>
                          <TableCell className="font-mono text-center text-emerald-600 font-semibold">{p.approved_records}</TableCell>
                          <TableCell className="font-mono text-right font-bold text-emerald-600">{formatCurrency(p.total_commission_amount)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            </div>
          ) : (
            <div className="h-60 flex items-center justify-center text-xs text-muted-foreground">
              {loading ? "กำลังโหลดข้อมูลสรุป..." : "ไม่พบข้อมูลสรุป"}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Footer Function Key Toolbar (F1 - F12) */}
      <div className="bg-card border border-border p-2 rounded-lg flex items-center flex-wrap gap-1.5 shrink-0 shadow-sm">
        <Button
          size="sm"
          variant={activeTab === "records" ? "default" : "outline"}
          className="h-7 text-xs px-2.5"
          onClick={() => setActiveTab("records")}
        >
          รายการเงินคืน (F1)
        </Button>
        <Button
          size="sm"
          variant={activeTab === "approve" ? "default" : "outline"}
          className="h-7 text-xs px-2.5"
          onClick={() => setActiveTab("approve")}
        >
          อนุมัติเงินคืน (F2)
        </Button>
        <Button
          size="sm"
          variant={activeTab === "create" ? "default" : "outline"}
          className="h-7 text-xs px-2.5"
          onClick={() => setActiveTab("create")}
        >
          บันทึกใหม่ (F3)
        </Button>
        <Button
          size="sm"
          variant={activeTab === "summary" ? "default" : "outline"}
          className="h-7 text-xs px-2.5"
          onClick={() => setActiveTab("summary")}
        >
          สรุปยอด (F5)
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="h-7 text-xs px-2.5"
          onClick={() => fetchRecordsList(searchQuery, approvedFilter)}
        >
          <RefreshCw className="mr-1 h-3 w-3" /> รีเฟรช (F10)
        </Button>
        <div className="flex-1" />
        <Button
          variant="outline"
          size="sm"
          className="h-7 text-xs px-2.5"
          onClick={() => router.back()}
        >
          <ArrowLeft className="mr-1 h-3 w-3" /> ออก (F12)
        </Button>
      </div>
    </div>
  )
}
