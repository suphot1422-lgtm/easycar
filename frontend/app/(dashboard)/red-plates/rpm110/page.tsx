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
  Tag,
  Car,
  Plus,
  CheckCircle2,
  AlertCircle,
  KeyRound,
  RotateCcw,
} from "lucide-react"
import { formatCurrency, cn } from "@/lib/utils"
import {
  getRedPlatesInventory,
  registerRedPlate,
  borrowRedPlate,
  returnRedPlate,
  getRedPlateTransactions,
  getRedPlateSummary,
  RedPlateItem,
  RedPlateSummaryResponse,
} from "@/lib/api"

export default function RedPlatesPage() {
  return (
    <Suspense fallback={<div className="p-6 text-xs text-muted-foreground">กำลังโหลดระบบควบคุมและติดตามทะเบียนป้ายแดง...</div>}>
      <RedPlatesContent />
    </Suspense>
  )
}

function RedPlatesContent() {
  const router = useRouter()
  const searchParams = useSearchParams()

  // State
  const [activeTab, setActiveTab] = useState<string>("plates")
  const [searchQuery, setSearchQuery] = useState<string>("")
  const [availFilter, setAvailFilter] = useState<string>("")

  // Sync tab with URL
  useEffect(() => {
    const t = searchParams.get("tab")
    if (t) setActiveTab(t)
  }, [searchParams])
  const [selectedPlate, setSelectedPlate] = useState<RedPlateItem | null>(null)

  // Data states
  const [plates, setPlates] = useState<RedPlateItem[]>([])
  const [plateTotal, setPlateTotal] = useState<number>(0)
  const [plateDepositTotal, setPlateDepositTotal] = useState<number>(0)
  const [summaryData, setSummaryData] = useState<RedPlateSummaryResponse | null>(null)
  const [loading, setLoading] = useState<boolean>(false)

  // Form states for new plate
  const [platePrefix, setPlatePrefix] = useState<string>("ก")
  const [plateNo, setPlateNo] = useState<string>("")
  const [depositAmount, setDepositAmount] = useState<string>("3000")

  // Form states for borrow
  const [borrowPlateId, setBorrowPlateId] = useState<string>("")
  const [customerNo, setCustomerNo] = useState<string>("")
  const [borrowDeposit, setBorrowDeposit] = useState<string>("3000")

  // 1. Fetch Plates (RPM110)
  const fetchPlatesList = useCallback(async (query = "", filter = "") => {
    setLoading(true)
    try {
      const isAvail = filter === "Y" ? true : filter === "N" ? false : undefined
      const res = await getRedPlatesInventory(query, isAvail, 100, 0)
      setPlates(res.items)
      setPlateTotal(res.total)
      setPlateDepositTotal(res.total_deposit_value)
      if (res.items.length > 0 && !selectedPlate) {
        setSelectedPlate(res.items[0])
      }
    } catch (err) {
      console.error("Failed to load red plates:", err)
    } finally {
      setLoading(false)
    }
  }, [selectedPlate])

  // 2. Fetch Tab data
  const fetchTabData = useCallback(async (tab: string, query = "") => {
    setLoading(true)
    try {
      if (tab === "plates") {
        fetchPlatesList(query, availFilter)
      } else if (tab === "summary") {
        const s = await getRedPlateSummary()
        setSummaryData(s)
      }
    } catch (err) {
      console.error(`Failed to load data for tab ${tab}:`, err)
    } finally {
      setLoading(false)
    }
  }, [fetchPlatesList, availFilter])

  // Initial load
  useEffect(() => {
    fetchPlatesList()
  }, [fetchPlatesList])

  // Tab switch
  useEffect(() => {
    fetchTabData(activeTab, searchQuery)
  }, [activeTab, searchQuery, fetchTabData])

  // Keyboard shortcut listener for F1 - F12
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault()
        setActiveTab("plates")
      } else if (e.key === "F2") {
        e.preventDefault()
        setActiveTab("borrow")
      } else if (e.key === "F3") {
        e.preventDefault()
        setActiveTab("create")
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

  // Register New Plate
  const handleRegisterPlate = async () => {
    if (!platePrefix || !plateNo) {
      alert("กรุณากรอกหมวดอักษรและหมายเลขป้ายแดง")
      return
    }
    setLoading(true)
    try {
      const res = await registerRedPlate({
        plate_prefix: platePrefix,
        plate_no: Number(plateNo),
        deposit_amount: Number(depositAmount) || 3000,
      })
      alert(`ลงทะเบียนป้ายแดง ${res.plate_number} สำเร็จ`)
      setPlateNo("")
      setActiveTab("plates")
      fetchPlatesList()
    } catch (err: any) {
      alert(`ผิดพลาด: ${err.message}`)
    } finally {
      setLoading(false)
    }
  }

  // Issue / Borrow Plate
  const handleBorrowPlate = async () => {
    if (!borrowPlateId || !customerNo) {
      alert("กรุณาเลือกป้ายแดงและระบุรหัสลูกค้า/ผู้ยืม")
      return
    }
    setLoading(true)
    try {
      await borrowRedPlate(borrowPlateId, {
        customer_no: customerNo,
        deposit_amount: Number(borrowDeposit) || 3000,
      })
      alert(`บันทึกการเบิก/ยืมป้ายแดง ${borrowPlateId} ให้ลูกค้า ${customerNo} สำเร็จ`)
      setCustomerNo("")
      setActiveTab("plates")
      fetchPlatesList()
    } catch (err: any) {
      alert(`ผิดพลาด: ${err.message}`)
    } finally {
      setLoading(false)
    }
  }

  // Return Plate (RPM220)
  const handleReturnPlate = async (plateId: string) => {
    if (!confirm(`ต้องการรับคืนป้ายแดง ${plateId} และคืนเงินมัดจำเข้าคลังหรือไม่?`)) return
    setLoading(true)
    try {
      await returnRedPlate(plateId, { refund_deposit: true })
      alert(`รับคืนป้ายแดง ${plateId} และคืนเงินมัดจำสำเร็จ`)
      fetchPlatesList(searchQuery, availFilter)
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
          <div className="p-2 bg-rose-500/10 text-rose-600 rounded-lg">
            <Tag className="h-6 w-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold text-foreground">RPM110 — ระบบควบคุมและติดตามทะเบียนป้ายแดง (Red Plates)</h1>
              <Badge variant="outline" className="font-mono text-xs bg-rose-500/5 text-rose-600 border-rose-500/20">
                Red Plates Management
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              ทะเบียนคลังป้ายแดง, บันทึกการยืม-คืน, ควบคุมเงินมัดจำ และติดตามป้ายแดงค้างส่ง (ISZLIB/REDSRC)
            </p>
          </div>
        </div>

        {selectedPlate && (
          <div className="hidden md:flex items-center gap-4 bg-muted/40 px-3 py-1.5 rounded-lg border border-border text-xs">
            <div>
              <span className="text-muted-foreground">หมายเลขป้าย: </span>
              <span className="font-mono font-bold text-rose-600 bg-rose-500/10 px-1.5 py-0.5 rounded">
                {selectedPlate.full_plate_number}
              </span>
            </div>
            <div className="h-4 w-[1px] bg-border" />
            <div>
              <span className="text-muted-foreground">สถานะ: </span>
              <span className="font-semibold text-foreground">
                {selectedPlate.is_available ? "พร้อมใช้งาน (Available)" : "กำลังถูกยืม (In-Use)"}
              </span>
            </div>
            <div className="h-4 w-[1px] bg-border" />
            <div>
              <span className="text-muted-foreground">เงินมัดจำ: </span>
              <span className="font-mono font-bold text-foreground">{formatCurrency(selectedPlate.deposit_amount)}</span>
            </div>
          </div>
        )}
      </div>

      {/* Main Subfile Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col overflow-hidden">
        {/* Tab List */}
        <div className="bg-card border border-border rounded-t-lg p-1">
          <TabsList className="grid grid-cols-4 h-auto p-1 gap-1 bg-muted/50 text-xs">
            <TabsTrigger value="plates" className="text-xs py-1.5 px-2">
              F1 ทะเบียนคลังป้ายแดง (Red Plates)
            </TabsTrigger>
            <TabsTrigger value="borrow" className="text-xs py-1.5 px-2">
              F2 การเบิก/ยืมป้ายแดง (Issue Plate)
            </TabsTrigger>
            <TabsTrigger value="create" className="text-xs py-1.5 px-2">
              F3 บันทึกป้ายแดงใหม่ (Register)
            </TabsTrigger>
            <TabsTrigger value="summary" className="text-xs py-1.5 px-2">
              F5 สรุปสถานะป้ายแดง (Summary)
            </TabsTrigger>
          </TabsList>
        </div>

        {/* Tab 1: F1 - Red Plates Master (RPM110 - BIKRM1) */}
        <TabsContent value="plates" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-3 m-0 flex flex-col overflow-hidden">
          <div className="flex items-center justify-between mb-3 text-xs">
            <div className="flex items-center gap-2 flex-1 max-w-md">
              <div className="relative flex-1">
                <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  placeholder="ค้นหาหมวดอักษร หรือเลขทะเบียนป้ายแดง..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") fetchPlatesList(searchQuery, availFilter)
                  }}
                  className="pl-8 h-8 text-xs"
                />
              </div>
              <select
                value={availFilter}
                onChange={(e) => {
                  setAvailFilter(e.target.value)
                  fetchPlatesList(searchQuery, e.target.value)
                }}
                className="h-8 px-2.5 bg-muted/50 border border-border rounded-md text-xs outline-none cursor-pointer font-mono"
              >
                <option value="">ทุกสถานะ</option>
                <option value="Y">ว่าง (Available)</option>
                <option value="N">ถูกยืม (In-Use)</option>
              </select>
            </div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-foreground bg-muted/50 px-2 py-1 rounded border border-border">
                ป้ายแดงทั้งหมด: <strong>{plateTotal}</strong> แผ่น
              </span>
              <span className="font-mono text-rose-600 bg-rose-500/10 px-2 py-1 rounded border border-rose-500/20 font-bold">
                มูลค่ามัดจำรวม: {formatCurrency(plateDepositTotal)}
              </span>
            </div>
          </div>

          <div className="flex-1 overflow-auto border border-border rounded-lg">
            <Table>
              <TableHeader className="sticky top-0 bg-muted/90 backdrop-blur z-10">
                <TableRow>
                  <TableHead className="w-[120px] text-xs font-semibold font-mono">ทะเบียนป้ายแดง</TableHead>
                  <TableHead className="w-[90px] text-xs font-semibold text-center font-mono">หมวด</TableHead>
                  <TableHead className="w-[100px] text-xs font-semibold font-mono">เลขทะเบียน</TableHead>
                  <TableHead className="w-[100px] text-xs font-semibold font-mono text-center">สาขา/คลัง</TableHead>
                  <TableHead className="w-[130px] text-xs font-semibold text-right font-mono">เงินมัดจำ</TableHead>
                  <TableHead className="w-[100px] text-xs font-semibold text-center">สถานะการใช้งาน</TableHead>
                  <TableHead className="w-[110px] text-xs font-semibold text-center">จัดการ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {plates.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="h-40 text-center text-muted-foreground text-xs">
                      {loading ? "กำลังโหลดทะเบียนป้ายแดง..." : "ไม่พบข้อมูลป้ายแดง"}
                    </TableCell>
                  </TableRow>
                ) : (
                  plates.map((p) => {
                    const isSelected = selectedPlate && selectedPlate.full_plate_number === p.full_plate_number
                    return (
                      <TableRow
                        key={p.full_plate_number}
                        onClick={() => setSelectedPlate(p)}
                        className={cn(
                          "cursor-pointer transition-colors text-xs",
                          isSelected ? "bg-rose-500/10 hover:bg-rose-500/15 font-medium" : "hover:bg-muted/50"
                        )}
                      >
                        <TableCell className="font-mono font-bold text-rose-600">{p.full_plate_number}</TableCell>
                        <TableCell className="font-mono text-center">{p.plate_prefix}</TableCell>
                        <TableCell className="font-mono">{p.plate_no}</TableCell>
                        <TableCell className="font-mono text-center">{p.branch_code || "00"}</TableCell>
                        <TableCell className="font-mono text-right">{formatCurrency(p.deposit_amount)}</TableCell>
                        <TableCell className="text-center">
                          {p.is_available ? (
                            <Badge variant="outline" className="bg-emerald-500/10 text-emerald-600 border-emerald-500/20 text-[10px]">
                              Available
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="bg-amber-500/10 text-amber-600 border-amber-500/20 text-[10px]">
                              Borrowed
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-center">
                          {p.is_available ? (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-6 text-[11px] px-2 text-rose-600 hover:bg-rose-500/10"
                              onClick={(e) => {
                                e.stopPropagation()
                                setBorrowPlateId(p.full_plate_number)
                                setActiveTab("borrow")
                              }}
                            >
                              เบิก/ยืม
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-6 text-[11px] px-2 text-emerald-600 hover:bg-emerald-500/10"
                              onClick={(e) => {
                                e.stopPropagation()
                                handleReturnPlate(p.full_plate_number)
                              }}
                            >
                              <RotateCcw className="mr-1 h-3 w-3" /> รับคืน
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

        {/* Tab 2: F2 - Borrow / Issue (RPM210) */}
        <TabsContent value="borrow" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-6 m-0 overflow-auto">
          <div className="max-w-xl mx-auto space-y-4">
            <Card className="border border-border">
              <CardHeader className="py-3 px-4 bg-muted/40 border-b border-border">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <KeyRound className="h-4 w-4 text-rose-600" />
                  <span>บันทึกการเบิก/ยืมป้ายแดง (RPM210 - Issue Plate)</span>
                </CardTitle>
                <CardDescription className="text-xs">
                  ส่งมอบป้ายแดงให้ลูกค้าหรือพนักงานขาย พร้อมบันทึกรับเงินมัดจำ
                </CardDescription>
              </CardHeader>
              <CardContent className="p-4 space-y-3 text-xs">
                <div className="space-y-1">
                  <label className="text-muted-foreground font-semibold">เลือกป้ายแดง (Available Plates):</label>
                  <select
                    value={borrowPlateId}
                    onChange={(e) => setBorrowPlateId(e.target.value)}
                    className="w-full h-8 px-2.5 bg-muted/50 border border-border rounded-md text-xs outline-none cursor-pointer font-mono font-bold text-rose-600"
                  >
                    <option value="">-- เลือกหมายเลขป้ายแดง --</option>
                    {plates.filter(p => p.is_available).map(p => (
                      <option key={p.full_plate_number} value={p.full_plate_number}>
                        {p.full_plate_number} (มัดจำ {formatCurrency(p.deposit_amount)})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-muted-foreground font-semibold">รหัสลูกค้า / ผู้ยืม:</label>
                    <Input
                      placeholder="เช่น CUS10023 หรือ SOMCHAI"
                      value={customerNo}
                      onChange={(e) => setCustomerNo(e.target.value)}
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-muted-foreground font-semibold">เงินมัดจำป้ายแดง (Deposit):</label>
                    <Input
                      type="number"
                      placeholder="3000"
                      value={borrowDeposit}
                      onChange={(e) => setBorrowDeposit(e.target.value)}
                      className="h-8 text-xs font-mono font-bold text-rose-600"
                    />
                  </div>
                </div>

                <Button
                  className="w-full h-9 text-xs bg-rose-600 hover:bg-rose-700 text-white mt-2"
                  onClick={handleBorrowPlate}
                >
                  <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" /> ยืนยันการเบิก/ยืมป้ายแดง
                </Button>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Tab 3: F3 - Register */}
        <TabsContent value="create" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-6 m-0 overflow-auto">
          <div className="max-w-xl mx-auto space-y-4">
            <Card className="border border-border">
              <CardHeader className="py-3 px-4 bg-muted/40 border-b border-border">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <Plus className="h-4 w-4 text-rose-600" />
                  <span>ลงทะเบียนป้ายแดงใหม่เข้าคลัง (RPM110)</span>
                </CardTitle>
                <CardDescription className="text-xs">
                  เพิ่มป้ายแดงชุดใหม่เข้าสู่ระบบควบคุมและตั้งค่าอัตราเงินมัดจำ
                </CardDescription>
              </CardHeader>
              <CardContent className="p-4 space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-muted-foreground font-semibold">หมวดอักษรป้ายแดง (Prefix):</label>
                    <Input
                      placeholder="เช่น ก หรือ ข"
                      value={platePrefix}
                      onChange={(e) => setPlatePrefix(e.target.value)}
                      className="h-8 text-xs font-mono font-bold"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-muted-foreground font-semibold">หมายเลขทะเบียน (Plate No):</label>
                    <Input
                      type="number"
                      placeholder="เช่น 1008"
                      value={plateNo}
                      onChange={(e) => setPlateNo(e.target.value)}
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-muted-foreground font-semibold">อัตราเงินมัดจำมาตรฐาน (Deposit Amount):</label>
                  <Input
                    type="number"
                    placeholder="3000"
                    value={depositAmount}
                    onChange={(e) => setDepositAmount(e.target.value)}
                    className="h-8 text-xs font-mono font-bold text-rose-600"
                  />
                </div>

                <Button
                  className="w-full h-9 text-xs bg-rose-600 hover:bg-rose-700 text-white mt-2"
                  onClick={handleRegisterPlate}
                >
                  <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" /> บันทึกทะเบียนป้ายแดง
                </Button>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Tab 4: F5 - Summary (RPR310) */}
        <TabsContent value="summary" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-6 m-0 overflow-auto">
          {summaryData ? (
            <div className="max-w-3xl mx-auto space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <Card className="p-3 bg-muted/30 border border-border">
                  <span className="text-[11px] text-muted-foreground block">ป้ายแดงทั้งหมดในคลัง</span>
                  <span className="text-base font-mono font-bold text-foreground">{summaryData.total_plates} แผ่น</span>
                </Card>
                <Card className="p-3 bg-muted/30 border border-border">
                  <span className="text-[11px] text-muted-foreground block">ป้ายแดงพร้อมใช้งาน</span>
                  <span className="text-base font-mono font-bold text-emerald-600">{summaryData.available_plates} แผ่น</span>
                </Card>
                <Card className="p-3 bg-muted/30 border border-border">
                  <span className="text-[11px] text-muted-foreground block">ป้ายแดงกำลังถูกยืม</span>
                  <span className="text-base font-mono font-bold text-amber-600">{summaryData.borrowed_plates} แผ่น</span>
                </Card>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Card className="p-4 bg-muted/30 border border-border space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm">มูลค่าเงินมัดจำรวมทั้งระบบ</span>
                    <Badge variant="outline" className="font-mono text-xs">Total Deposit</Badge>
                  </div>
                  <div className="text-xs space-y-1 text-muted-foreground">
                    <p>มูลค่ามัดจำป้ายแดงทั้งหมด:</p>
                    <p className="text-lg font-mono font-bold text-foreground">{formatCurrency(summaryData.total_deposit_value)}</p>
                  </div>
                </Card>

                <Card className="p-4 bg-muted/30 border border-border space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm">เงินมัดจำที่ลูกค้ายืมถือครอง</span>
                    <Badge variant="outline" className="font-mono text-xs text-rose-600 border-rose-500/30">Held by Borrowers</Badge>
                  </div>
                  <div className="text-xs space-y-1 text-muted-foreground">
                    <p>ยอดเงินมัดจำที่อยู่ระหว่างการยืม:</p>
                    <p className="text-lg font-mono font-bold text-rose-600">{formatCurrency(summaryData.held_deposit_value)}</p>
                  </div>
                </Card>
              </div>
            </div>
          ) : (
            <div className="h-60 flex items-center justify-center text-xs text-muted-foreground">
              {loading ? "กำลังโหลดข้อมูลสรุปป้ายแดง..." : "ไม่พบข้อมูลสรุปป้ายแดง"}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Footer Function Key Toolbar (F1 - F12) */}
      <div className="bg-card border border-border p-2 rounded-lg flex items-center flex-wrap gap-1.5 shrink-0 shadow-sm">
        <Button
          size="sm"
          variant={activeTab === "plates" ? "default" : "outline"}
          className="h-7 text-xs px-2.5"
          onClick={() => setActiveTab("plates")}
        >
          ทะเบียนป้ายแดง (F1)
        </Button>
        <Button
          size="sm"
          variant={activeTab === "borrow" ? "default" : "outline"}
          className="h-7 text-xs px-2.5"
          onClick={() => setActiveTab("borrow")}
        >
          เบิก/ยืมป้าย (F2)
        </Button>
        <Button
          size="sm"
          variant={activeTab === "create" ? "default" : "outline"}
          className="h-7 text-xs px-2.5"
          onClick={() => setActiveTab("create")}
        >
          ลงทะเบียนใหม่ (F3)
        </Button>
        <Button
          size="sm"
          variant={activeTab === "summary" ? "default" : "outline"}
          className="h-7 text-xs px-2.5"
          onClick={() => setActiveTab("summary")}
        >
          สรุปสถานะ (F5)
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
