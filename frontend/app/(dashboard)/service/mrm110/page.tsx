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
  Wrench,
  Cog,
  Plus,
  CheckCircle2,
  Car,
  Package,
  FileSpreadsheet,
} from "lucide-react"
import { formatCurrency, cn } from "@/lib/utils"
import {
  getServiceJobs,
  createServiceJob,
  completeServiceJob,
  getPartsRequisitions,
  getServiceSummary,
  ServiceJobItem,
  PartsRequisitionItem,
  ServiceSummaryResponse,
} from "@/lib/api"

export default function ServicePage() {
  return (
    <Suspense fallback={<div className="p-6 text-xs text-muted-foreground">กำลังโหลดระบบงานศูนย์บริการและอะไหล่...</div>}>
      <ServiceContent />
    </Suspense>
  )
}

function ServiceContent() {
  const router = useRouter()
  const searchParams = useSearchParams()

  // State
  const [activeTab, setActiveTab] = useState<string>("jobs")
  const [searchQuery, setSearchQuery] = useState<string>("")
  const [statusFilter, setStatusFilter] = useState<string>("")

  // Sync tab with URL
  useEffect(() => {
    const t = searchParams.get("tab")
    if (t) setActiveTab(t)
  }, [searchParams])
  const [selectedJob, setSelectedJob] = useState<ServiceJobItem | null>(null)

  // Data states
  const [jobs, setJobs] = useState<ServiceJobItem[]>([])
  const [jobTotal, setJobTotal] = useState<number>(0)
  const [revenueTotal, setRevenueTotal] = useState<number>(0)
  const [parts, setParts] = useState<PartsRequisitionItem[]>([])
  const [summaryData, setSummaryData] = useState<ServiceSummaryResponse | null>(null)
  const [loading, setLoading] = useState<boolean>(false)

  // Form states for new repair order
  const [customerNo, setCustomerNo] = useState<string>("CUS10023")
  const [plateNo, setPlateNo] = useState<string>("7กง-4421")
  const [repairDate, setRepairDate] = useState<string>("260115")
  const [laborCharge, setLaborCharge] = useState<string>("850")
  const [partsCharge, setPartsCharge] = useState<string>("1650")
  const [description, setDescription] = useState<string>("ตรวจเช็คระยะ 50,000 กม. และเปลี่ยนถ่ายน้ำมันเครื่อง")

  // 1. Fetch Service Jobs (MRM110)
  const fetchJobsList = useCallback(async (query = "", st = "") => {
    setLoading(true)
    try {
      const res = await getServiceJobs(query, st || undefined, 100, 0)
      setJobs(res.items)
      setJobTotal(res.total)
      setRevenueTotal(res.total_revenue_value)
      if (res.items.length > 0 && !selectedJob) {
        setSelectedJob(res.items[0])
      }
    } catch (err) {
      console.error("Failed to load service jobs:", err)
    } finally {
      setLoading(false)
    }
  }, [selectedJob])

  // 2. Fetch Tab data
  const fetchTabData = useCallback(async (tab: string, query = "") => {
    setLoading(true)
    try {
      if (tab === "jobs") {
        fetchJobsList(query, statusFilter)
      } else if (tab === "parts") {
        const p = await getPartsRequisitions()
        setParts(p.items)
      } else if (tab === "summary") {
        const s = await getServiceSummary()
        setSummaryData(s)
      }
    } catch (err) {
      console.error(`Failed to load data for tab ${tab}:`, err)
    } finally {
      setLoading(false)
    }
  }, [fetchJobsList, statusFilter])

  // Initial load
  useEffect(() => {
    fetchJobsList()
  }, [fetchJobsList])

  // Tab switch
  useEffect(() => {
    fetchTabData(activeTab, searchQuery)
  }, [activeTab, searchQuery, fetchTabData])

  // Keyboard shortcut listener for F1 - F12
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault()
        setActiveTab("jobs")
      } else if (e.key === "F2") {
        e.preventDefault()
        setActiveTab("create")
      } else if (e.key === "F3") {
        e.preventDefault()
        setActiveTab("parts")
      } else if (e.key === "F5") {
        e.preventDefault()
        setActiveTab("summary")
      } else if (e.key === "F10") {
        e.preventDefault()
        fetchTabData(activeTab, searchQuery)
      } else if (e.key === "F12" || (e.key === "F3" && e.altKey)) {
        e.preventDefault()
        router.back()
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [activeTab, searchQuery, fetchTabData, router])

  // Create Service Job
  const handleCreateJob = async () => {
    if (!customerNo || !plateNo) {
      alert("กรุณากรอกรหัสลูกค้าและหมายเลขทะเบียนรถ")
      return
    }
    setLoading(true)
    try {
      const res = await createServiceJob({
        customer_no: customerNo,
        plate_no: plateNo,
        repair_date: Number(repairDate) || 260115,
        labor_charge: Number(laborCharge) || 0,
        parts_charge: Number(partsCharge) || 0,
        description: description,
      })
      alert(`เปิดใบสั่งซ่อม #${res.job_no} ทะเบียน ${plateNo} ยอดประมาณการ ${formatCurrency(res.total_amount)} สำเร็จ`)
      setActiveTab("jobs")
      fetchJobsList()
    } catch (err: any) {
      alert(`ผิดพลาด: ${err.message}`)
    } finally {
      setLoading(false)
    }
  }

  // Complete Service Job (MRM210)
  const handleCompleteJob = async (jobNo: string) => {
    if (!confirm(`ต้องการยืนยันปิดงานซ่อมและออกใบแจ้งหนี้สำหรับใบสั่งซ่อม #${jobNo} หรือไม่?`)) return
    setLoading(true)
    try {
      await completeServiceJob(jobNo)
      alert(`ปิดงานซ่อม #${jobNo} และออกใบแจ้งหนี้เสร็จสิ้น`)
      fetchJobsList(searchQuery, statusFilter)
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
          <div className="p-2 bg-amber-500/10 text-amber-600 rounded-lg">
            <Wrench className="h-6 w-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold text-foreground">MRM110 — ระบบศูนย์บริการและอะไหล่ (Parts & Service)</h1>
              <Badge variant="outline" className="font-mono text-xs bg-amber-500/5 text-amber-600 border-amber-500/20">
                Service & Workshop
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              เปิดใบสั่งซ่อม (RO), เบิกจ่ายอะไหล่ซ่อมบำรุง, ค่าแรงช่าง และปิดงานออกใบเสร็จศูนย์บริการ (ISZLIB/SERVSRC)
            </p>
          </div>
        </div>

        {selectedJob && (
          <div className="hidden md:flex items-center gap-4 bg-muted/40 px-3 py-1.5 rounded-lg border border-border text-xs">
            <div>
              <span className="text-muted-foreground">ใบสั่งซ่อม: </span>
              <span className="font-mono font-bold text-foreground">#{selectedJob.job_no}</span>
            </div>
            <div className="h-4 w-[1px] bg-border" />
            <div>
              <span className="text-muted-foreground">ทะเบียน: </span>
              <span className="font-mono font-bold text-amber-600 bg-amber-500/10 px-1.5 py-0.5 rounded">
                {selectedJob.plate_no || "-"}
              </span>
            </div>
            <div className="h-4 w-[1px] bg-border" />
            <div>
              <span className="text-muted-foreground">ยอดรวม: </span>
              <span className="font-mono font-bold text-foreground">{formatCurrency(selectedJob.total_amount)}</span>
            </div>
          </div>
        )}
      </div>

      {/* Main Subfile Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col overflow-hidden">
        {/* Tab List */}
        <div className="bg-card border border-border rounded-t-lg p-1">
          <TabsList className="grid grid-cols-4 h-auto p-1 gap-1 bg-muted/50 text-xs">
            <TabsTrigger value="jobs" className="text-xs py-1.5 px-2">
              F1 รายการใบสั่งซ่อม (Work Orders)
            </TabsTrigger>
            <TabsTrigger value="create" className="text-xs py-1.5 px-2">
              F2 เปิดใบสั่งซ่อม (Open Job)
            </TabsTrigger>
            <TabsTrigger value="parts" className="text-xs py-1.5 px-2">
              F3 เบิกอะไหล่ศูนย์ (Parts Requisition)
            </TabsTrigger>
            <TabsTrigger value="summary" className="text-xs py-1.5 px-2">
              F5 สรุปรายได้และสถิติ (Summary)
            </TabsTrigger>
          </TabsList>
        </div>

        {/* Tab 1: F1 - Work Orders (MRM110 - BIKSV1) */}
        <TabsContent value="jobs" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-3 m-0 flex flex-col overflow-hidden">
          <div className="flex items-center justify-between mb-3 text-xs">
            <div className="flex items-center gap-2 flex-1 max-w-md">
              <div className="relative flex-1">
                <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  placeholder="ค้นหาเลขที่ใบสั่งซ่อม, ลูกค้า หรือทะเบียน..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") fetchJobsList(searchQuery, statusFilter)
                  }}
                  className="pl-8 h-8 text-xs"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value)
                  fetchJobsList(searchQuery, e.target.value)
                }}
                className="h-8 px-2.5 bg-muted/50 border border-border rounded-md text-xs outline-none cursor-pointer font-mono"
              >
                <option value="">ทุกสถานะ</option>
                <option value="A">อยู่ระหว่างซ่อม (In-Progress)</option>
                <option value="C">เสร็จสมบูรณ์ (Closed)</option>
              </select>
            </div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-foreground bg-muted/50 px-2 py-1 rounded border border-border">
                ใบสั่งซ่อมทั้งหมด: <strong>{jobTotal}</strong> รายการ
              </span>
              <span className="font-mono text-amber-600 bg-amber-500/10 px-2 py-1 rounded border border-amber-500/20 font-bold">
                รายได้รวม: {formatCurrency(revenueTotal)}
              </span>
            </div>
          </div>

          <div className="flex-1 overflow-auto border border-border rounded-lg">
            <Table>
              <TableHeader className="sticky top-0 bg-muted/90 backdrop-blur z-10">
                <TableRow>
                  <TableHead className="w-[110px] text-xs font-semibold font-mono">เลขที่ใบสั่งซ่อม</TableHead>
                  <TableHead className="w-[95px] text-xs font-semibold font-mono">วันที่เข้าซ่อม</TableHead>
                  <TableHead className="w-[110px] text-xs font-semibold font-mono">ทะเบียนรถ</TableHead>
                  <TableHead className="text-xs font-semibold">ชื่อลูกค้า / รายละเอียด</TableHead>
                  <TableHead className="w-[100px] text-xs font-semibold text-right font-mono">ค่าแรงช่าง</TableHead>
                  <TableHead className="w-[100px] text-xs font-semibold text-right font-mono">ค่าอะไหล่</TableHead>
                  <TableHead className="w-[120px] text-xs font-semibold text-right font-mono text-amber-600">ยอดรวมทั้งสิ้น</TableHead>
                  <TableHead className="w-[90px] text-xs font-semibold text-center">สถานะ</TableHead>
                  <TableHead className="w-[90px] text-xs font-semibold text-center">จัดการ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {jobs.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={9} className="h-40 text-center text-muted-foreground text-xs">
                      {loading ? "กำลังโหลดใบสั่งซ่อม..." : "ไม่พบข้อมูลใบสั่งซ่อม"}
                    </TableCell>
                  </TableRow>
                ) : (
                  jobs.map((j) => {
                    const isSelected = selectedJob && selectedJob.job_no === j.job_no
                    return (
                      <TableRow
                        key={j.job_no}
                        onClick={() => setSelectedJob(j)}
                        className={cn(
                          "cursor-pointer transition-colors text-xs",
                          isSelected ? "bg-amber-500/10 hover:bg-amber-500/15 font-medium" : "hover:bg-muted/50"
                        )}
                      >
                        <TableCell className="font-mono font-bold text-foreground">#{j.job_no}</TableCell>
                        <TableCell className="font-mono">{j.repair_date_formatted || "-"}</TableCell>
                        <TableCell className="font-mono font-bold text-amber-600">{j.plate_no || "-"}</TableCell>
                        <TableCell className="truncate max-w-xs">
                          <span className="font-semibold">{j.customer_name}</span>
                          <span className="text-muted-foreground block text-[11px] truncate">{j.job_description}</span>
                        </TableCell>
                        <TableCell className="font-mono text-right">{formatCurrency(j.labor_amount)}</TableCell>
                        <TableCell className="font-mono text-right">{formatCurrency(j.parts_amount)}</TableCell>
                        <TableCell className="font-mono text-right font-bold text-amber-600">{formatCurrency(j.total_amount)}</TableCell>
                        <TableCell className="text-center">
                          {j.status === "C" ? (
                            <Badge variant="outline" className="bg-emerald-500/10 text-emerald-600 border-emerald-500/20 text-[10px]">
                              Closed
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="bg-amber-500/10 text-amber-600 border-amber-500/20 text-[10px]">
                              In-Progress
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-center">
                          {j.status !== "C" && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-6 text-[11px] px-2 text-emerald-600 hover:bg-emerald-500/10"
                              onClick={(e) => {
                                e.stopPropagation()
                                handleCompleteJob(j.job_no)
                              }}
                            >
                              ปิดงาน
                            </Button>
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

        {/* Tab 2: F2 - Open Work Order */}
        <TabsContent value="create" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-6 m-0 overflow-auto">
          <div className="max-w-xl mx-auto space-y-4">
            <Card className="border border-border">
              <CardHeader className="py-3 px-4 bg-muted/40 border-b border-border">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <Plus className="h-4 w-4 text-amber-600" />
                  <span>เปิดใบสั่งซ่อมและบันทึกงานบริการใหม่ (MRM110)</span>
                </CardTitle>
                <CardDescription className="text-xs">
                  รับรถเข้าศูนย์บริการ, บันทึกอาการและประมาณการค่าแรงค่าอะไหล่
                </CardDescription>
              </CardHeader>
              <CardContent className="p-4 space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-muted-foreground font-semibold">รหัสลูกค้า (Customer No):</label>
                    <Input
                      placeholder="เช่น CUS10023"
                      value={customerNo}
                      onChange={(e) => setCustomerNo(e.target.value)}
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-muted-foreground font-semibold">หมายเลขทะเบียนรถ (Plate No):</label>
                    <Input
                      placeholder="เช่น 7กง-4421"
                      value={plateNo}
                      onChange={(e) => setPlateNo(e.target.value)}
                      className="h-8 text-xs font-mono font-bold text-amber-600"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-muted-foreground font-semibold">วันที่รับรถเข้าซ่อม (YYMMDD):</label>
                  <Input
                    type="number"
                    placeholder="260115"
                    value={repairDate}
                    onChange={(e) => setRepairDate(e.target.value)}
                    className="h-8 text-xs font-mono"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-muted-foreground font-semibold">รายละเอียดงานซ่อม / อาการเสีย:</label>
                  <Input
                    placeholder="เช่น ตรวจเช็คระยะ 50,000 กม. และเปลี่ยนถ่ายน้ำมันเครื่อง"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="h-8 text-xs"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-muted-foreground font-semibold">ประมาณการค่าแรงช่าง (Labor Charge):</label>
                    <Input
                      type="number"
                      placeholder="850"
                      value={laborCharge}
                      onChange={(e) => setLaborCharge(e.target.value)}
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-muted-foreground font-semibold">ประมาณการค่าอะไหล่ (Parts Charge):</label>
                    <Input
                      type="number"
                      placeholder="1650"
                      value={partsCharge}
                      onChange={(e) => setPartsCharge(e.target.value)}
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                </div>

                <Button
                  className="w-full h-9 text-xs bg-amber-600 hover:bg-amber-700 text-white mt-2"
                  onClick={handleCreateJob}
                >
                  <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" /> ยืนยันการเปิดใบสั่งซ่อม
                </Button>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Tab 3: F3 - Parts Requisition (MRM130) */}
        <TabsContent value="parts" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-3 m-0 flex flex-col overflow-hidden">
          <div className="flex-1 overflow-auto border border-border rounded-lg">
            <Table>
              <TableHeader className="sticky top-0 bg-muted/90 backdrop-blur z-10">
                <TableRow>
                  <TableHead className="w-[100px] text-xs font-semibold font-mono">รหัสเอกสาร</TableHead>
                  <TableHead className="w-[110px] text-xs font-semibold font-mono">เลขที่ใบเบิก</TableHead>
                  <TableHead className="w-[95px] text-xs font-semibold font-mono">วันที่</TableHead>
                  <TableHead className="w-[130px] text-xs font-semibold font-mono">รหัสอะไหล่</TableHead>
                  <TableHead className="w-[80px] text-xs font-semibold text-center font-mono">จำนวนเบิก</TableHead>
                  <TableHead className="w-[110px] text-xs font-semibold text-right font-mono">ราคาต่อหน่วย</TableHead>
                  <TableHead className="w-[130px] text-xs font-semibold text-right font-mono text-amber-600">มูลค่ารวม</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {parts.map((p, idx) => (
                  <TableRow key={idx} className="text-xs hover:bg-muted/50">
                    <TableCell className="font-mono font-bold text-foreground">{p.doc_code}</TableCell>
                    <TableCell className="font-mono font-semibold">#{p.doc_no}</TableCell>
                    <TableCell className="font-mono">{p.trans_date_formatted || "-"}</TableCell>
                    <TableCell className="font-mono font-bold text-amber-600">{p.part_no}</TableCell>
                    <TableCell className="font-mono text-center font-bold">{p.issue_qty}</TableCell>
                    <TableCell className="font-mono text-right">{formatCurrency(p.unit_price)}</TableCell>
                    <TableCell className="font-mono text-right font-bold text-amber-600">{formatCurrency(p.total_amount)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        {/* Tab 4: F5 - Summary (MRR210) */}
        <TabsContent value="summary" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-6 m-0 overflow-auto">
          {summaryData ? (
            <div className="max-w-3xl mx-auto space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <Card className="p-3 bg-muted/30 border border-border">
                  <span className="text-[11px] text-muted-foreground block">งานซ่อมทั้งหมด</span>
                  <span className="text-base font-mono font-bold text-foreground">{summaryData.total_jobs} งาน</span>
                </Card>
                <Card className="p-3 bg-muted/30 border border-border">
                  <span className="text-[11px] text-muted-foreground block">อยู่ระหว่างดำเนินการ</span>
                  <span className="text-base font-mono font-bold text-amber-600">{summaryData.in_progress_jobs} งาน</span>
                </Card>
                <Card className="p-3 bg-muted/30 border border-border">
                  <span className="text-[11px] text-muted-foreground block">ปิดงานซ่อมแล้ว</span>
                  <span className="text-base font-mono font-bold text-emerald-600">{summaryData.completed_jobs} งาน</span>
                </Card>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Card className="p-4 bg-muted/30 border border-border space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm">รายได้ศูนย์บริการรวม</span>
                    <Badge variant="outline" className="font-mono text-xs">Total Revenue</Badge>
                  </div>
                  <div className="text-xs space-y-1 text-muted-foreground">
                    <p>รายได้รวมค่าแรงและอะไหล่:</p>
                    <p className="text-lg font-mono font-bold text-amber-600">{formatCurrency(summaryData.total_revenue)}</p>
                  </div>
                </Card>

                <Card className="p-4 bg-muted/30 border border-border space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm">รายได้จากค่าแรงช่างบริการ</span>
                    <Badge variant="outline" className="font-mono text-xs text-emerald-600 border-emerald-500/30">Labor Share</Badge>
                  </div>
                  <div className="text-xs space-y-1 text-muted-foreground">
                    <p>สัดส่วนรายได้ค่าแรงงานซ่อม:</p>
                    <p className="text-lg font-mono font-bold text-emerald-600">{formatCurrency(summaryData.labor_revenue)}</p>
                  </div>
                </Card>
              </div>
            </div>
          ) : (
            <div className="h-60 flex items-center justify-center text-xs text-muted-foreground">
              {loading ? "กำลังโหลดข้อมูลสรุปศูนย์บริการ..." : "ไม่พบข้อมูลสรุปศูนย์บริการ"}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Footer Function Key Toolbar (F1 - F12) */}
      <div className="bg-card border border-border p-2 rounded-lg flex items-center flex-wrap gap-1.5 shrink-0 shadow-sm">
        <Button
          size="sm"
          variant={activeTab === "jobs" ? "default" : "outline"}
          className="h-7 text-xs px-2.5"
          onClick={() => setActiveTab("jobs")}
        >
          ใบสั่งซ่อม (F1)
        </Button>
        <Button
          size="sm"
          variant={activeTab === "create" ? "default" : "outline"}
          className="h-7 text-xs px-2.5"
          onClick={() => setActiveTab("create")}
        >
          เปิดใบสั่งซ่อม (F2)
        </Button>
        <Button
          size="sm"
          variant={activeTab === "parts" ? "default" : "outline"}
          className="h-7 text-xs px-2.5"
          onClick={() => setActiveTab("parts")}
        >
          เบิกอะไหล่ (F3)
        </Button>
        <Button
          size="sm"
          variant={activeTab === "summary" ? "default" : "outline"}
          className="h-7 text-xs px-2.5"
          onClick={() => setActiveTab("summary")}
        >
          สรุปรายได้ (F5)
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="h-7 text-xs px-2.5"
          onClick={() => fetchTabData(activeTab, searchQuery)}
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
