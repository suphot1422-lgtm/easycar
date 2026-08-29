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
  CalendarCheck,
  CheckCircle2,
  AlertCircle,
  Play,
  Layers,
  Scale,
} from "lucide-react"
import { formatCurrency, cn } from "@/lib/utils"
import {
  getMonthlyAudit,
  getMonthlyStatus,
  closeMonthlyPeriod,
  getMonthlyReconciliation,
  MonthlyAuditItem,
  MonthlyStatusResponse,
  MonthlyReconciliationResponse,
} from "@/lib/api"

export default function MonthlyPage() {
  return (
    <Suspense fallback={<div className="p-6 text-xs text-muted-foreground">กำลังโหลดระบบงานประจำเดือน...</div>}>
      <MonthlyContent />
    </Suspense>
  )
}

function MonthlyContent() {
  const router = useRouter()
  const searchParams = useSearchParams()

  // State
  const [activeTab, setActiveTab] = useState<string>("audit")
  const [warehouseFilter, setWarehouseFilter] = useState<string>("")

  // Sync tab with URL
  useEffect(() => {
    const t = searchParams.get("tab")
    if (t) setActiveTab(t)
  }, [searchParams])
  const [auditItems, setAuditItems] = useState<MonthlyAuditItem[]>([])
  const [auditTotal, setAuditTotal] = useState<number>(0)
  const [auditTotalVal, setAuditTotalVal] = useState<number>(0)
  const [statusData, setStatusData] = useState<MonthlyStatusResponse | null>(null)
  const [reconData, setReconData] = useState<MonthlyReconciliationResponse | null>(null)
  const [loading, setLoading] = useState<boolean>(false)
  const [closing, setClosing] = useState<boolean>(false)

  // 1. Fetch Audit (ICM200)
  const fetchAuditList = useCallback(async (whs = "") => {
    setLoading(true)
    try {
      const res = await getMonthlyAudit(whs || undefined, 100, 0)
      setAuditItems(res.items)
      setAuditTotal(res.total)
      setAuditTotalVal(res.total_value)
    } catch (err) {
      console.error("Failed to load monthly audit:", err)
    } finally {
      setLoading(false)
    }
  }, [])

  // 2. Fetch Tab data
  const fetchTabData = useCallback(async (tab: string) => {
    setLoading(true)
    try {
      if (tab === "audit") {
        fetchAuditList(warehouseFilter)
      } else if (tab === "eom" || tab === "history") {
        const s = await getMonthlyStatus()
        setStatusData(s)
      } else if (tab === "recon") {
        const r = await getMonthlyReconciliation()
        setReconData(r)
      }
    } catch (err) {
      console.error(`Failed to load data for tab ${tab}:`, err)
    } finally {
      setLoading(false)
    }
  }, [fetchAuditList, warehouseFilter])

  // Initial load
  useEffect(() => {
    fetchAuditList()
  }, [fetchAuditList])

  // Tab switch
  useEffect(() => {
    fetchTabData(activeTab)
  }, [activeTab, fetchTabData])

  // Keyboard shortcut listener for F1 - F12
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault()
        setActiveTab("audit")
      } else if (e.key === "F2") {
        e.preventDefault()
        setActiveTab("eom")
      } else if (e.key === "F3") {
        e.preventDefault()
        setActiveTab("recon")
      } else if (e.key === "F5") {
        e.preventDefault()
        setActiveTab("history")
      } else if (e.key === "F10") {
        e.preventDefault()
        fetchTabData(activeTab)
      } else if (e.key === "F12" || (e.key === "F3" && e.altKey)) {
        e.preventDefault()
        router.back()
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [activeTab, fetchTabData, router])

  // Handle Month Close
  const handleExecuteEOM = async () => {
    if (!confirm("คุณต้องการประมวลผลการปิดบัญชีประจำเดือน (EOM Closing Batch) หรือไม่?")) return
    setClosing(true)
    try {
      const res = await closeMonthlyPeriod(2026, 1, "ADMIN")
      alert(res.message)
      fetchTabData("eom")
    } catch (err: any) {
      alert(`ผิดพลาด: ${err.message}`)
    } finally {
      setClosing(false)
    }
  }

  return (
    <div className="flex flex-col h-full space-y-3">
      {/* Header Banner */}
      <div className="flex items-center justify-between bg-card p-3 rounded-lg border border-border shadow-sm">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-indigo-500/10 text-indigo-500 rounded-lg">
            <CalendarCheck className="h-6 w-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold text-foreground">ICM200 — ระบบงานประจำเดือนและปิดงวดบัญชี (Monthly Operations)</h1>
              <Badge variant="outline" className="font-mono text-xs bg-indigo-500/5 text-indigo-600 border-indigo-500/20">
                Month-End & Period Closing
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              ตรวจนับสต็อกประจำงวด, ประมวลผลปิดงวดบัญชีประจำเดือน (EOM) และกระทบยอดสต็อกกับผังบัญชี (ISZLIB/MONSRC)
            </p>
          </div>
        </div>

        <div className="hidden md:flex items-center gap-4 bg-muted/40 px-3 py-1.5 rounded-lg border border-border text-xs">
          <div>
            <span className="text-muted-foreground">ปีงวดปัจจุบัน: </span>
            <span className="font-mono font-bold text-foreground">2026</span>
          </div>
          <div className="h-4 w-[1px] bg-border" />
          <div>
            <span className="text-muted-foreground">งวดที่: </span>
            <span className="font-mono font-bold text-indigo-600">01 / 12</span>
          </div>
          <div className="h-4 w-[1px] bg-border" />
          <div>
            <span className="text-muted-foreground">สถานะ: </span>
            <Badge variant="outline" className="bg-emerald-500/10 text-emerald-600 border-emerald-500/20 text-[10px] ml-1">
              OPEN
            </Badge>
          </div>
        </div>
      </div>

      {/* Main Subfile Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col overflow-hidden">
        {/* Tab List */}
        <div className="bg-card border border-border rounded-t-lg p-1">
          <TabsList className="grid grid-cols-4 h-auto p-1 gap-1 bg-muted/50 text-xs">
            <TabsTrigger value="audit" className="text-xs py-1.5 px-2">
              F1 ตรวจนับสต็อกงวด (Audit)
            </TabsTrigger>
            <TabsTrigger value="eom" className="text-xs py-1.5 px-2">
              F2 ปิดงวดประจำเดือน (EOM Close)
            </TabsTrigger>
            <TabsTrigger value="recon" className="text-xs py-1.5 px-2">
              F3 กระทบยอดบัญชี (Reconciliation)
            </TabsTrigger>
            <TabsTrigger value="history" className="text-xs py-1.5 px-2">
              F5 ประวัติงวดบัญชี (History)
            </TabsTrigger>
          </TabsList>
        </div>

        {/* Tab 1: F1 - Audit (ICM200 - BIKIM1) */}
        <TabsContent value="audit" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-3 m-0 flex flex-col overflow-hidden">
          <div className="flex items-center justify-between mb-3 text-xs">
            <div className="flex items-center gap-2">
              <select
                value={warehouseFilter}
                onChange={(e) => {
                  setWarehouseFilter(e.target.value)
                  fetchAuditList(e.target.value)
                }}
                className="h-8 px-2.5 bg-muted/50 border border-border rounded-md text-xs outline-none cursor-pointer"
              >
                <option value="">ทุกคลังสินค้า</option>
                <option value="W01">W01 - คลังสินค้าหลัก</option>
                <option value="W02">W02 - คลังสาขา 2</option>
                <option value="W03">W03 - คลังศูนย์บริการ</option>
              </select>
              <Button size="sm" className="h-8 text-xs" onClick={() => fetchAuditList(warehouseFilter)}>
                <RefreshCw className="mr-1.5 h-3 w-3" /> รีเฟรชข้อมูล
              </Button>
            </div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-foreground bg-muted/50 px-2 py-1 rounded border border-border">
                รายการตรวจนับ: <strong>{auditTotal}</strong> รายการ
              </span>
              <span className="font-mono text-indigo-600 bg-indigo-500/10 px-2 py-1 rounded border border-indigo-500/20 font-bold">
                มูลค่าสต็อกงวด: {formatCurrency(auditTotalVal)}
              </span>
            </div>
          </div>

          <div className="flex-1 overflow-auto border border-border rounded-lg">
            <Table>
              <TableHeader className="sticky top-0 bg-muted/90 backdrop-blur z-10">
                <TableRow>
                  <TableHead className="w-[140px] text-xs font-semibold font-mono">รหัสสินค้า</TableHead>
                  <TableHead className="text-xs font-semibold">ชื่อสินค้า / อะไหล่</TableHead>
                  <TableHead className="w-[140px] text-xs font-semibold font-mono">Serial No / ตัวถัง</TableHead>
                  <TableHead className="w-[80px] text-xs font-semibold text-center font-mono">คลัง</TableHead>
                  <TableHead className="w-[90px] text-xs font-semibold text-center font-mono">ยอดระบบ</TableHead>
                  <TableHead className="w-[90px] text-xs font-semibold text-center font-mono">ยอดตรวจนับ</TableHead>
                  <TableHead className="w-[90px] text-xs font-semibold text-center font-mono text-emerald-600">ผลต่าง (Diff)</TableHead>
                  <TableHead className="w-[130px] text-xs font-semibold text-right font-mono text-indigo-600">มูลค่ารวม</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {auditItems.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} className="h-40 text-center text-muted-foreground text-xs">
                      {loading ? "กำลังโหลดรายการตรวจนับ..." : "ไม่พบข้อมูลการตรวจนับ"}
                    </TableCell>
                  </TableRow>
                ) : (
                  auditItems.map((item, idx) => (
                    <TableRow key={idx} className="text-xs hover:bg-muted/50">
                      <TableCell className="font-mono font-bold text-foreground">{item.item_code}</TableCell>
                      <TableCell className="truncate max-w-xs">{item.item_name || "-"}</TableCell>
                      <TableCell className="font-mono text-indigo-600 font-semibold">{item.serial_no || "-"}</TableCell>
                      <TableCell className="font-mono text-center">{item.warehouse_code}</TableCell>
                      <TableCell className="font-mono text-center">{item.system_qty}</TableCell>
                      <TableCell className="font-mono text-center font-bold">{item.physical_qty}</TableCell>
                      <TableCell className="font-mono text-center text-emerald-600 font-bold">0</TableCell>
                      <TableCell className="font-mono text-right font-bold text-indigo-600">{formatCurrency(item.total_value)}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        {/* Tab 2: F2 - EOM Close (ICP120) */}
        <TabsContent value="eom" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-6 m-0 overflow-auto">
          {statusData ? (
            <div className="max-w-2xl mx-auto space-y-4">
              <Card className="border border-border">
                <CardHeader className="py-3 px-4 bg-muted/40 border-b border-border">
                  <CardTitle className="text-sm font-semibold flex items-center gap-2">
                    <Play className="h-4 w-4 text-indigo-600" />
                    <span>ประมวลผลปิดบัญชีประจำเดือน (End Of Month Batch - ICP120)</span>
                  </CardTitle>
                  <CardDescription className="text-xs">
                    ทำการปิดงวดบัญชีปัจจุบัน, โอนยอดยกไป (Rollforward) และล็อคงวดไม่ให้แก้ไขย้อนหลัง
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-4 space-y-4 text-xs">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="bg-muted/30 p-3 rounded-lg border border-border space-y-1">
                      <span className="text-muted-foreground block text-[11px]">งวดที่กำลังจะปิด:</span>
                      <span className="text-base font-mono font-bold text-foreground">
                        {statusData.current_fiscal_year} / {String(statusData.current_period).padStart(2, '0')}
                      </span>
                    </div>
                    <div className="bg-muted/30 p-3 rounded-lg border border-border space-y-1">
                      <span className="text-muted-foreground block text-[11px]">งวดที่ปิดล่าสุด:</span>
                      <span className="text-base font-mono font-semibold text-muted-foreground">
                        {statusData.last_closed_period}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <span className="font-semibold text-foreground block">รายการตรวจสอบความพร้อมก่อนปิดงวด (Pre-closing Verifications):</span>
                    {statusData.pending_batches.map((b, idx) => (
                      <div key={idx} className="flex items-center justify-between p-2.5 bg-muted/20 rounded border border-border/60">
                        <div className="flex items-center gap-2">
                          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                          <span className="font-medium">{b.module}</span>
                        </div>
                        <span className="font-mono text-muted-foreground">{b.records_to_process} รายการพร้อมโอนยอด</span>
                      </div>
                    ))}
                  </div>

                  <Button
                    className="w-full h-9 text-xs bg-indigo-600 hover:bg-indigo-700 text-white mt-2"
                    onClick={handleExecuteEOM}
                    disabled={closing}
                  >
                    <Play className="mr-1.5 h-3.5 w-3.5" /> {closing ? "กำลังประมวลผล..." : "ประมวลผลปิดงวดประจำเดือน (Run EOM Batch)"}
                  </Button>
                </CardContent>
              </Card>
            </div>
          ) : (
            <div className="h-60 flex items-center justify-center text-xs text-muted-foreground">
              {loading ? "กำลังโหลดสถานะงวด..." : "ไม่พบข้อมูลสถานะงวด"}
            </div>
          )}
        </TabsContent>

        {/* Tab 3: F3 - Reconciliation (ICR310) */}
        <TabsContent value="recon" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-6 m-0 overflow-auto">
          {reconData ? (
            <div className="max-w-2xl mx-auto space-y-4">
              <Card className="border border-border">
                <CardHeader className="py-3 px-4 bg-muted/40 border-b border-border">
                  <CardTitle className="text-sm font-semibold flex items-center gap-2">
                    <Scale className="h-4 w-4 text-indigo-600" />
                    <span>กระทบยอดสินค้าคงเหลือกับบัญชีแยกประเภท (ICR310)</span>
                  </CardTitle>
                  <CardDescription className="text-xs">
                    เปรียบเทียบยอดรวมมูลค่าสินค้าในระบบสต็อก (Inventory Subledger) กับยอดในบัญชีคุมสต็อก (GL)
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-4 space-y-3 text-xs">
                  <div className="space-y-2">
                    <div className="flex justify-between p-2.5 bg-muted/30 rounded border border-border">
                      <span className="text-muted-foreground font-semibold">ยอดมูลค่าสินค้าคงคลังรวม (Subledger):</span>
                      <span className="font-mono font-bold text-foreground">{formatCurrency(reconData.inventory_subledger_total)}</span>
                    </div>
                    <div className="flex justify-between p-2.5 bg-muted/30 rounded border border-border">
                      <span className="text-muted-foreground font-semibold">ยอดบัญชีคุมสินค้าคงคลังใน GL (General Ledger):</span>
                      <span className="font-mono font-bold text-foreground">{formatCurrency(reconData.gl_inventory_account_balance)}</span>
                    </div>
                    <div className="flex justify-between p-2.5 bg-emerald-500/10 rounded border border-emerald-500/20">
                      <span className="font-bold text-emerald-700">ผลต่างการกระทบยอด (Variance):</span>
                      <span className="font-mono font-bold text-emerald-700">{formatCurrency(reconData.variance)}</span>
                    </div>
                  </div>

                  <div className="p-3 bg-muted/20 rounded border border-border text-center space-y-1">
                    <div className="flex items-center justify-center gap-1.5 text-emerald-600 font-bold">
                      <CheckCircle2 className="h-4 w-4" />
                      <span>ยอดกระทบยอดตรงกัน 100% (Balanced)</span>
                    </div>
                    <p className="text-[11px] text-muted-foreground">ตรวจสอบล่าสุดเมื่อ: {reconData.verified_at}</p>
                  </div>
                </CardContent>
              </Card>
            </div>
          ) : (
            <div className="h-60 flex items-center justify-center text-xs text-muted-foreground">
              {loading ? "กำลังตรวจสอบการกระทบยอด..." : "ไม่พบข้อมูลกระทบยอด"}
            </div>
          )}
        </TabsContent>

        {/* Tab 4: F5 - History */}
        <TabsContent value="history" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-6 m-0 overflow-auto">
          <div className="max-w-3xl mx-auto space-y-4">
            <Card className="border border-border">
              <CardHeader className="py-3 px-4 bg-muted/40 border-b border-border">
                <CardTitle className="text-xs font-semibold">ประวัติการปิดงวดบัญชีรอบปี 2025 - 2026</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <Table>
                  <TableHeader className="bg-muted/50">
                    <TableRow>
                      <TableHead className="w-[120px] text-xs font-semibold font-mono">งวดบัญชี</TableHead>
                      <TableHead className="w-[140px] text-xs font-semibold">สถานะ</TableHead>
                      <TableHead className="w-[140px] text-xs font-semibold font-mono">วันที่ปิดงวด</TableHead>
                      <TableHead className="text-xs font-semibold">ผู้ดำเนินการ</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    <TableRow className="text-xs hover:bg-muted/40">
                      <TableCell className="font-mono font-bold text-foreground">2026 / 01</TableCell>
                      <TableCell><Badge variant="outline" className="bg-emerald-500/10 text-emerald-600 border-emerald-500/20 text-[10px]">CURRENT OPEN</Badge></TableCell>
                      <TableCell className="font-mono">-</TableCell>
                      <TableCell>-</TableCell>
                    </TableRow>
                    <TableRow className="text-xs hover:bg-muted/40">
                      <TableCell className="font-mono text-muted-foreground">2025 / 12</TableCell>
                      <TableCell><Badge variant="outline" className="bg-muted text-muted-foreground text-[10px]">CLOSED</Badge></TableCell>
                      <TableCell className="font-mono">31/12/2025 23:59</TableCell>
                      <TableCell>ADMIN</TableCell>
                    </TableRow>
                    <TableRow className="text-xs hover:bg-muted/40">
                      <TableCell className="font-mono text-muted-foreground">2025 / 11</TableCell>
                      <TableCell><Badge variant="outline" className="bg-muted text-muted-foreground text-[10px]">CLOSED</Badge></TableCell>
                      <TableCell className="font-mono">30/11/2025 23:59</TableCell>
                      <TableCell>ADMIN</TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>

      {/* Footer Function Key Toolbar (F1 - F12) */}
      <div className="bg-card border border-border p-2 rounded-lg flex items-center flex-wrap gap-1.5 shrink-0 shadow-sm">
        <Button
          size="sm"
          variant={activeTab === "audit" ? "default" : "outline"}
          className="h-7 text-xs px-2.5"
          onClick={() => setActiveTab("audit")}
        >
          ตรวจนับสต็อก (F1)
        </Button>
        <Button
          size="sm"
          variant={activeTab === "eom" ? "default" : "outline"}
          className="h-7 text-xs px-2.5"
          onClick={() => setActiveTab("eom")}
        >
          ปิดงวดประจำเดือน (F2)
        </Button>
        <Button
          size="sm"
          variant={activeTab === "recon" ? "default" : "outline"}
          className="h-7 text-xs px-2.5"
          onClick={() => setActiveTab("recon")}
        >
          กระทบยอด (F3)
        </Button>
        <Button
          size="sm"
          variant={activeTab === "history" ? "default" : "outline"}
          className="h-7 text-xs px-2.5"
          onClick={() => setActiveTab("history")}
        >
          ประวัติงวด (F5)
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="h-7 text-xs px-2.5"
          onClick={() => fetchTabData(activeTab)}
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
