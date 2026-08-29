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
  FileCheck2,
  FileText,
  Plus,
  CheckCircle2,
  CarFront,
  ShieldCheck,
} from "lucide-react"
import { formatCurrency, cn } from "@/lib/utils"
import {
  getRegistrations,
  createRegistration,
  completeRegistration,
  getRegistrationExpenses,
  getRegistrationSummary,
  RegistrationItem,
  RegistrationExpenseItem,
  RegistrationSummaryResponse,
} from "@/lib/api"

export default function RegistrationPage() {
  return (
    <Suspense fallback={<div className="p-6 text-xs text-muted-foreground">กำลังโหลดระบบงานทะเบียนและภาษีรถยนต์...</div>}>
      <RegistrationContent />
    </Suspense>
  )
}

function RegistrationContent() {
  const router = useRouter()
  const searchParams = useSearchParams()

  // State
  const [activeTab, setActiveTab] = useState<string>("registrations")
  const [searchQuery, setSearchQuery] = useState<string>("")
  const [statusFilter, setStatusFilter] = useState<string>("")

  // Sync tab with URL
  useEffect(() => {
    const t = searchParams.get("tab")
    if (t) setActiveTab(t)
  }, [searchParams])
  const [selectedReg, setSelectedReg] = useState<RegistrationItem | null>(null)

  // Data states
  const [registrations, setRegistrations] = useState<RegistrationItem[]>([])
  const [regTotal, setRegTotal] = useState<number>(0)
  const [regFeeTotal, setRegFeeTotal] = useState<number>(0)
  const [expenses, setExpenses] = useState<RegistrationExpenseItem[]>([])
  const [summaryData, setSummaryData] = useState<RegistrationSummaryResponse | null>(null)
  const [loading, setLoading] = useState<boolean>(false)

  // Form states for new registration
  const [customerNo, setCustomerNo] = useState<string>("1034447")
  const [plateNo, setPlateNo] = useState<string>("2174")
  const [docDate, setDocDate] = useState<string>("260115")
  const [roadTax, setRoadTax] = useState<string>("1800")
  const [compulsoryIns, setCompulsoryIns] = useState<string>("645.21")
  const [regFee, setRegFee] = useState<string>("1200")

  // 1. Fetch Registrations (RGM210)
  const fetchRegistrationsList = useCallback(async (query = "", st = "") => {
    setLoading(true)
    try {
      const res = await getRegistrations(query, st || undefined, 100, 0)
      setRegistrations(res.items)
      setRegTotal(res.total)
      setRegFeeTotal(res.total_fee_value)
      if (res.items.length > 0 && !selectedReg) {
        setSelectedReg(res.items[0])
      }
    } catch (err) {
      console.error("Failed to load registrations:", err)
    } finally {
      setLoading(false)
    }
  }, [selectedReg])

  // 2. Fetch Tab data
  const fetchTabData = useCallback(async (tab: string, query = "") => {
    setLoading(true)
    try {
      if (tab === "registrations") {
        fetchRegistrationsList(query, statusFilter)
      } else if (tab === "expenses") {
        const e = await getRegistrationExpenses()
        setExpenses(e.items)
      } else if (tab === "summary") {
        const s = await getRegistrationSummary()
        setSummaryData(s)
      }
    } catch (err) {
      console.error(`Failed to load data for tab ${tab}:`, err)
    } finally {
      setLoading(false)
    }
  }, [fetchRegistrationsList, statusFilter])

  // Initial load
  useEffect(() => {
    fetchRegistrationsList()
  }, [fetchRegistrationsList])

  // Tab switch
  useEffect(() => {
    fetchTabData(activeTab, searchQuery)
  }, [activeTab, searchQuery, fetchTabData])

  // Keyboard shortcut listener for F1 - F12
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault()
        setActiveTab("registrations")
      } else if (e.key === "F2") {
        e.preventDefault()
        setActiveTab("create")
      } else if (e.key === "F3") {
        e.preventDefault()
        setActiveTab("expenses")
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

  // Create Registration
  const handleCreateRegistration = async () => {
    if (!customerNo || !plateNo || !roadTax) {
      alert("กรุณากรอกรหัสลูกค้า, เลขทะเบียน และยอดภาษี")
      return
    }
    setLoading(true)
    try {
      const res = await createRegistration({
        customer_no: customerNo,
        plate_no: plateNo,
        doc_date: Number(docDate) || 260115,
        road_tax_amount: Number(roadTax) || 0,
        compulsory_ins_amount: Number(compulsoryIns) || 0,
        reg_fee_amount: Number(regFee) || 0,
      })
      alert(`บันทึกงานทะเบียน #${res.doc_no} ทะเบียน ${plateNo} ยอดรวม ${formatCurrency(res.total_fee)} สำเร็จ`)
      setActiveTab("registrations")
      fetchRegistrationsList()
    } catch (err: any) {
      alert(`ผิดพลาด: ${err.message}`)
    } finally {
      setLoading(false)
    }
  }

  // Complete Registration (RGM220)
  const handleCompleteRegistration = async (docNo: number) => {
    if (!confirm(`ต้องการยืนยันการจดทะเบียน/ต่อภาษีเสร็จสมบูรณ์สำหรับเอกสาร #${docNo} หรือไม่?`)) return
    setLoading(true)
    try {
      await completeRegistration(docNo)
      alert(`ดำเนินการจดทะเบียน/ต่อภาษีเอกสาร #${docNo} เสร็จสิ้น`)
      fetchRegistrationsList(searchQuery, statusFilter)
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
          <div className="p-2 bg-teal-500/10 text-teal-600 rounded-lg">
            <FileCheck2 className="h-6 w-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold text-foreground">RGM210 — ระบบงานทะเบียนและภาษีรถยนต์ (Vehicle Registration)</h1>
              <Badge variant="outline" className="font-mono text-xs bg-teal-500/5 text-teal-600 border-teal-500/20">
                Registration & Road Tax
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              จดทะเบียนป้ายขาวใหม่, ชำระภาษีรถยนต์ประจำปี, ต่อประกันภัย พรบ. และโอนกรรมสิทธิ์ (ISZLIB/REGSRC)
            </p>
          </div>
        </div>

        {selectedReg && (
          <div className="hidden md:flex items-center gap-4 bg-muted/40 px-3 py-1.5 rounded-lg border border-border text-xs">
            <div>
              <span className="text-muted-foreground">เลขที่เอกสาร: </span>
              <span className="font-mono font-bold text-foreground">#{selectedReg.doc_no}</span>
            </div>
            <div className="h-4 w-[1px] bg-border" />
            <div>
              <span className="text-muted-foreground">ทะเบียน: </span>
              <span className="font-mono font-bold text-teal-600 bg-teal-500/10 px-1.5 py-0.5 rounded">
                {selectedReg.plate_no || "-"}
              </span>
            </div>
            <div className="h-4 w-[1px] bg-border" />
            <div>
              <span className="text-muted-foreground">รวมค่าธรรมเนียม: </span>
              <span className="font-mono font-bold text-foreground">{formatCurrency(selectedReg.total_fee_amount)}</span>
            </div>
          </div>
        )}
      </div>

      {/* Main Subfile Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col overflow-hidden">
        {/* Tab List */}
        <div className="bg-card border border-border rounded-t-lg p-1">
          <TabsList className="grid grid-cols-4 h-auto p-1 gap-1 bg-muted/50 text-xs">
            <TabsTrigger value="registrations" className="text-xs py-1.5 px-2">
              F1 ทะเบียน & ภาษี (Registrations)
            </TabsTrigger>
            <TabsTrigger value="create" className="text-xs py-1.5 px-2">
              F2 บันทึกงานทะเบียน (Create Job)
            </TabsTrigger>
            <TabsTrigger value="expenses" className="text-xs py-1.5 px-2">
              F3 ตารางค่าธรรมเนียม (Fee Tables)
            </TabsTrigger>
            <TabsTrigger value="summary" className="text-xs py-1.5 px-2">
              F5 สรุปยอดรวม (Summary)
            </TabsTrigger>
          </TabsList>
        </div>

        {/* Tab 1: F1 - Registrations Master (RGM210 - BIKAM7) */}
        <TabsContent value="registrations" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-3 m-0 flex flex-col overflow-hidden">
          <div className="flex items-center justify-between mb-3 text-xs">
            <div className="flex items-center gap-2 flex-1 max-w-md">
              <div className="relative flex-1">
                <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  placeholder="ค้นหาเลขที่เอกสาร, รหัสลูกค้า หรือทะเบียน..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") fetchRegistrationsList(searchQuery, statusFilter)
                  }}
                  className="pl-8 h-8 text-xs"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value)
                  fetchRegistrationsList(searchQuery, e.target.value)
                }}
                className="h-8 px-2.5 bg-muted/50 border border-border rounded-md text-xs outline-none cursor-pointer font-mono"
              >
                <option value="">ทุกสถานะ</option>
                <option value="A">รอดำเนินการ (Pending)</option>
                <option value="C">เสร็จสมบูรณ์ (Completed)</option>
              </select>
            </div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-foreground bg-muted/50 px-2 py-1 rounded border border-border">
                เอกสารทั้งหมด: <strong>{regTotal}</strong> ฉบับ
              </span>
              <span className="font-mono text-teal-600 bg-teal-500/10 px-2 py-1 rounded border border-teal-500/20 font-bold">
                รวมค่าธรรมเนียม: {formatCurrency(regFeeTotal)}
              </span>
            </div>
          </div>

          <div className="flex-1 overflow-auto border border-border rounded-lg">
            <Table>
              <TableHeader className="sticky top-0 bg-muted/90 backdrop-blur z-10">
                <TableRow>
                  <TableHead className="w-[100px] text-xs font-semibold font-mono">เลขที่เอกสาร</TableHead>
                  <TableHead className="w-[95px] text-xs font-semibold font-mono">วันที่</TableHead>
                  <TableHead className="w-[110px] text-xs font-semibold font-mono">รหัสลูกค้า</TableHead>
                  <TableHead className="text-xs font-semibold">ชื่อลูกค้า</TableHead>
                  <TableHead className="w-[110px] text-xs font-semibold font-mono">หมายเลขทะเบียน</TableHead>
                  <TableHead className="w-[110px] text-xs font-semibold text-right font-mono">ภาษีรถยนต์</TableHead>
                  <TableHead className="w-[110px] text-xs font-semibold text-right font-mono">ค่าธรรมเนียม</TableHead>
                  <TableHead className="w-[130px] text-xs font-semibold text-right font-mono text-teal-600">ยอดรวมทั้งสิ้น</TableHead>
                  <TableHead className="w-[90px] text-xs font-semibold text-center">สถานะ</TableHead>
                  <TableHead className="w-[90px] text-xs font-semibold text-center">จัดการ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {registrations.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={10} className="h-40 text-center text-muted-foreground text-xs">
                      {loading ? "กำลังโหลดข้อมูลงานทะเบียน..." : "ไม่พบข้อมูลงามทะเบียน"}
                    </TableCell>
                  </TableRow>
                ) : (
                  registrations.map((r) => {
                    const isSelected = selectedReg && selectedReg.doc_no === r.doc_no
                    return (
                      <TableRow
                        key={r.doc_no}
                        onClick={() => setSelectedReg(r)}
                        className={cn(
                          "cursor-pointer transition-colors text-xs",
                          isSelected ? "bg-teal-500/10 hover:bg-teal-500/15 font-medium" : "hover:bg-muted/50"
                        )}
                      >
                        <TableCell className="font-mono font-bold text-foreground">#{r.doc_no}</TableCell>
                        <TableCell className="font-mono">{r.doc_date_formatted || "-"}</TableCell>
                        <TableCell className="font-mono">{r.customer_no}</TableCell>
                        <TableCell className="truncate max-w-xs">{r.customer_name}</TableCell>
                        <TableCell className="font-mono font-bold text-teal-600">{r.plate_no || "-"}</TableCell>
                        <TableCell className="font-mono text-right">{formatCurrency(r.road_tax_amount)}</TableCell>
                        <TableCell className="font-mono text-right">{formatCurrency(r.reg_fee_amount)}</TableCell>
                        <TableCell className="font-mono text-right font-bold text-teal-600">{formatCurrency(r.total_fee_amount)}</TableCell>
                        <TableCell className="text-center">
                          {r.status === "C" ? (
                            <Badge variant="outline" className="bg-emerald-500/10 text-emerald-600 border-emerald-500/20 text-[10px]">
                              Completed
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="bg-amber-500/10 text-amber-600 border-amber-500/20 text-[10px]">
                              Pending
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-center">
                          {r.status !== "C" && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-6 text-[11px] px-2 text-teal-600 hover:bg-teal-500/10"
                              onClick={(e) => {
                                e.stopPropagation()
                                handleCompleteRegistration(r.doc_no)
                              }}
                            >
                              เสร็จสิ้น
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

        {/* Tab 2: F2 - Create Job */}
        <TabsContent value="create" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-6 m-0 overflow-auto">
          <div className="max-w-xl mx-auto space-y-4">
            <Card className="border border-border">
              <CardHeader className="py-3 px-4 bg-muted/40 border-b border-border">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <Plus className="h-4 w-4 text-teal-600" />
                  <span>บันทึกงานจดทะเบียน / ต่อภาษีรถยนต์ใหม่ (RGM210)</span>
                </CardTitle>
                <CardDescription className="text-xs">
                  บันทึกข้อมูลการยื่นจดทะเบียนรถยนต์ใหม่ หรือต่อภาษีและ พรบ. ประจำปี
                </CardDescription>
              </CardHeader>
              <CardContent className="p-4 space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-muted-foreground font-semibold">รหัสลูกค้า (Customer No):</label>
                    <Input
                      placeholder="เช่น 1034447"
                      value={customerNo}
                      onChange={(e) => setCustomerNo(e.target.value)}
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-muted-foreground font-semibold">หมายเลขทะเบียน (Plate No):</label>
                    <Input
                      placeholder="เช่น 2174 หรือ 1กข-9999"
                      value={plateNo}
                      onChange={(e) => setPlateNo(e.target.value)}
                      className="h-8 text-xs font-mono font-bold text-teal-600"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-muted-foreground font-semibold">วันที่ดำเนินการ (YYMMDD):</label>
                  <Input
                    type="number"
                    placeholder="260115"
                    value={docDate}
                    onChange={(e) => setDocDate(e.target.value)}
                    className="h-8 text-xs font-mono"
                  />
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <label className="text-muted-foreground font-semibold">ภาษีรถยนต์ (Road Tax):</label>
                    <Input
                      type="number"
                      placeholder="1800"
                      value={roadTax}
                      onChange={(e) => setRoadTax(e.target.value)}
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-muted-foreground font-semibold">ประกันภัย พรบ.:</label>
                    <Input
                      type="number"
                      placeholder="645.21"
                      value={compulsoryIns}
                      onChange={(e) => setCompulsoryIns(e.target.value)}
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-muted-foreground font-semibold">ค่าบริการจดทะเบียน:</label>
                    <Input
                      type="number"
                      placeholder="1200"
                      value={regFee}
                      onChange={(e) => setRegFee(e.target.value)}
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                </div>

                <Button
                  className="w-full h-9 text-xs bg-teal-600 hover:bg-teal-700 text-white mt-2"
                  onClick={handleCreateRegistration}
                >
                  <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" /> บันทึกงานทะเบียนและภาษี
                </Button>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Tab 3: F3 - Expenses (BIKEXP) */}
        <TabsContent value="expenses" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-3 m-0 flex flex-col overflow-hidden">
          <div className="flex-1 overflow-auto border border-border rounded-lg">
            <Table>
              <TableHeader className="sticky top-0 bg-muted/90 backdrop-blur z-10">
                <TableRow>
                  <TableHead className="w-[100px] text-xs font-semibold font-mono">รหัสเอกสาร</TableHead>
                  <TableHead className="w-[110px] text-xs font-semibold font-mono">เลขที่สั่ง</TableHead>
                  <TableHead className="w-[120px] text-xs font-semibold font-mono">รหัสค่าธรรมเนียม</TableHead>
                  <TableHead className="text-xs font-semibold">คำอธิบายรายการ</TableHead>
                  <TableHead className="w-[140px] text-xs font-semibold text-right font-mono text-teal-600">จำนวนเงิน</TableHead>
                  <TableHead className="w-[90px] text-xs font-semibold text-center">สถานะ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {expenses.map((ex, idx) => (
                  <TableRow key={idx} className="text-xs hover:bg-muted/50">
                    <TableCell className="font-mono font-bold text-foreground">{ex.doc_code}</TableCell>
                    <TableCell className="font-mono">#{ex.order_no}</TableCell>
                    <TableCell className="font-mono font-semibold">{ex.expense_code}</TableCell>
                    <TableCell className="font-medium">{ex.description || "Official Registration Fee"}</TableCell>
                    <TableCell className="font-mono text-right font-bold text-teal-600">{formatCurrency(ex.expense_amount)}</TableCell>
                    <TableCell className="text-center">
                      <Badge variant="outline" className="bg-emerald-500/10 text-emerald-600 border-emerald-500/20 text-[10px]">
                        Active
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        {/* Tab 4: F5 - Summary (RGR310) */}
        <TabsContent value="summary" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-6 m-0 overflow-auto">
          {summaryData ? (
            <div className="max-w-3xl mx-auto space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <Card className="p-3 bg-muted/30 border border-border">
                  <span className="text-[11px] text-muted-foreground block">งานทะเบียนทั้งหมด</span>
                  <span className="text-base font-mono font-bold text-foreground">{summaryData.total_jobs} ฉบับ</span>
                </Card>
                <Card className="p-3 bg-muted/30 border border-border">
                  <span className="text-[11px] text-muted-foreground block">รอดำเนินการ (Pending)</span>
                  <span className="text-base font-mono font-bold text-amber-600">{summaryData.pending_jobs} ฉบับ</span>
                </Card>
                <Card className="p-3 bg-muted/30 border border-border">
                  <span className="text-[11px] text-muted-foreground block">เสร็จสมบูรณ์ (Completed)</span>
                  <span className="text-base font-mono font-bold text-emerald-600">{summaryData.completed_jobs} ฉบับ</span>
                </Card>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Card className="p-4 bg-muted/30 border border-border space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm">ยอดรวมภาษีรถยนต์ประจำปี</span>
                    <Badge variant="outline" className="font-mono text-xs">Road Tax</Badge>
                  </div>
                  <div className="text-xs space-y-1 text-muted-foreground">
                    <p>ภาษีรถยนต์สะสมทั้งหมด:</p>
                    <p className="text-lg font-mono font-bold text-foreground">{formatCurrency(summaryData.total_road_tax)}</p>
                  </div>
                </Card>

                <Card className="p-4 bg-muted/30 border border-border space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm">ยอดรวมค่าธรรมเนียมและบริการ</span>
                    <Badge variant="outline" className="font-mono text-xs text-teal-600 border-teal-500/30">Total Fees</Badge>
                  </div>
                  <div className="text-xs space-y-1 text-muted-foreground">
                    <p>ค่าธรรมเนียมและค่าบริการรวม:</p>
                    <p className="text-lg font-mono font-bold text-teal-600">{formatCurrency(summaryData.total_fees)}</p>
                  </div>
                </Card>
              </div>
            </div>
          ) : (
            <div className="h-60 flex items-center justify-center text-xs text-muted-foreground">
              {loading ? "กำลังโหลดข้อมูลสรุปงานทะเบียน..." : "ไม่พบข้อมูลสรุปงานทะเบียน"}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Footer Function Key Toolbar (F1 - F12) */}
      <div className="bg-card border border-border p-2 rounded-lg flex items-center flex-wrap gap-1.5 shrink-0 shadow-sm">
        <Button
          size="sm"
          variant={activeTab === "registrations" ? "default" : "outline"}
          className="h-7 text-xs px-2.5"
          onClick={() => setActiveTab("registrations")}
        >
          ทะเบียน & ภาษี (F1)
        </Button>
        <Button
          size="sm"
          variant={activeTab === "create" ? "default" : "outline"}
          className="h-7 text-xs px-2.5"
          onClick={() => setActiveTab("create")}
        >
          บันทึกงานใหม่ (F2)
        </Button>
        <Button
          size="sm"
          variant={activeTab === "expenses" ? "default" : "outline"}
          className="h-7 text-xs px-2.5"
          onClick={() => setActiveTab("expenses")}
        >
          ตารางค่าธรรมเนียม (F3)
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
