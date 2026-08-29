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
  Users,
  Wallet,
  Play,
  Plus,
  CheckCircle2,
  FileSpreadsheet,
} from "lucide-react"
import { formatCurrency, cn } from "@/lib/utils"
import {
  getEmployees,
  addEmployee,
  getPayTables,
  calculatePayroll,
  getPayrollSummary,
  EmployeeItem,
  PayrollCalculationResponse,
  PayTableItem,
} from "@/lib/api"

export default function PayrollPage() {
  return (
    <Suspense fallback={<div className="p-6 text-xs text-muted-foreground">กำลังโหลดระบบเงินเดือนและค่าตอบแทน...</div>}>
      <PayrollContent />
    </Suspense>
  )
}

function PayrollContent() {
  const router = useRouter()
  const searchParams = useSearchParams()

  // State
  const [activeTab, setActiveTab] = useState<string>("employees")
  const [searchQuery, setSearchQuery] = useState<string>("")
  const [deptFilter, setDeptFilter] = useState<string>("")

  // Sync tab with URL
  useEffect(() => {
    const t = searchParams.get("tab")
    if (t) setActiveTab(t)
  }, [searchParams])
  const [selectedEmp, setSelectedEmp] = useState<EmployeeItem | null>(null)

  // Data states
  const [employees, setEmployees] = useState<EmployeeItem[]>([])
  const [empTotal, setEmpTotal] = useState<number>(0)
  const [empTotalSalary, setEmpTotalSalary] = useState<number>(0)
  const [calcResult, setCalcResult] = useState<PayrollCalculationResponse | null>(null)
  const [payTables, setPayTables] = useState<PayTableItem[]>([])
  const [deptSummary, setDeptSummary] = useState<any[] | null>(null)
  const [loading, setLoading] = useState<boolean>(false)
  const [calculating, setCalculating] = useState<boolean>(false)

  // Form states for new employee
  const [empNo, setEmpNo] = useState<string>("")
  const [prefixCode, setPrefixCode] = useState<string>("1")
  const [firstName, setFirstName] = useState<string>("")
  const [lastName, setLastName] = useState<string>("")
  const [department, setDepartment] = useState<string>("SAL")
  const [positionCode, setPositionCode] = useState<string>("STF")
  const [salary, setSalary] = useState<string>("25000")
  const [bankAcc, setBankAcc] = useState<string>("")

  // 1. Fetch Employees (PRM110)
  const fetchEmployeesList = useCallback(async (query = "", dpt = "") => {
    setLoading(true)
    try {
      const res = await getEmployees(query, dpt || undefined, 100, 0)
      setEmployees(res.items)
      setEmpTotal(res.total)
      setEmpTotalSalary(res.total_basic_salary)
      if (res.items.length > 0 && !selectedEmp) {
        setSelectedEmp(res.items[0])
      }
    } catch (err) {
      console.error("Failed to load employees:", err)
    } finally {
      setLoading(false)
    }
  }, [selectedEmp])

  // 2. Fetch Tab data
  const fetchTabData = useCallback(async (tab: string) => {
    setLoading(true)
    try {
      if (tab === "employees") {
        fetchEmployeesList(searchQuery, deptFilter)
      } else if (tab === "calc") {
        const c = await calculatePayroll(2026, 1)
        setCalcResult(c)
      } else if (tab === "tables") {
        const pt = await getPayTables()
        setPayTables(pt.items)
      } else if (tab === "summary") {
        const ds = await getPayrollSummary()
        setDeptSummary(ds.departments)
      }
    } catch (err) {
      console.error(`Failed to load data for tab ${tab}:`, err)
    } finally {
      setLoading(false)
    }
  }, [fetchEmployeesList, searchQuery, deptFilter])

  // Initial load
  useEffect(() => {
    fetchEmployeesList()
  }, [fetchEmployeesList])

  // Tab switch
  useEffect(() => {
    fetchTabData(activeTab)
  }, [activeTab, fetchTabData])

  // Keyboard shortcut listener for F1 - F12
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault()
        setActiveTab("employees")
      } else if (e.key === "F2") {
        e.preventDefault()
        setActiveTab("calc")
      } else if (e.key === "F3") {
        e.preventDefault()
        setActiveTab("create")
      } else if (e.key === "F5") {
        e.preventDefault()
        setActiveTab("tables")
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

  // Handle Create Employee
  const handleCreateEmployee = async () => {
    if (!empNo || !firstName || !lastName || !salary) {
      alert("กรุณากรอกข้อมูลรหัสพนักงาน, ชื่อ, นามสกุล และเงินเดือน")
      return
    }
    setLoading(true)
    try {
      await addEmployee({
        emp_no: Number(empNo),
        prefix_code: prefixCode,
        first_name: firstName,
        last_name: lastName,
        department: department,
        position_code: positionCode,
        salary: Number(salary) || 0,
        bank_account: bankAcc,
      })
      alert(`บันทึกพนักงาน #${empNo} สำเร็จ`)
      setEmpNo("")
      setFirstName("")
      setLastName("")
      setBankAcc("")
      setActiveTab("employees")
      fetchEmployeesList()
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
          <div className="p-2 bg-blue-500/10 text-blue-500 rounded-lg">
            <Wallet className="h-6 w-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold text-foreground">PRM110 — ระบบเงินเดือนและค่าตอบแทนพนักงาน (Payroll System)</h1>
              <Badge variant="outline" className="font-mono text-xs bg-blue-500/5 text-blue-600 border-blue-500/20">
                Payroll & Employee Master
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              ทะเบียนประวัติพนักงาน, โครงสร้างเงินเดือน, คำนวณภาษีหัก ณ ที่จ่าย และประกันสังคม (ISZLIB/PAYSRC)
            </p>
          </div>
        </div>

        {selectedEmp && (
          <div className="hidden md:flex items-center gap-4 bg-muted/40 px-3 py-1.5 rounded-lg border border-border text-xs">
            <div>
              <span className="text-muted-foreground">รหัสพนักงาน: </span>
              <span className="font-mono font-bold text-foreground">#{selectedEmp.emp_no}</span>
            </div>
            <div className="h-4 w-[1px] bg-border" />
            <div>
              <span className="text-muted-foreground">ชื่อ: </span>
              <span className="font-semibold text-foreground">{selectedEmp.full_name}</span>
            </div>
            <div className="h-4 w-[1px] bg-border" />
            <div>
              <span className="text-muted-foreground">เงินเดือนพื้นฐาน: </span>
              <span className="font-mono font-bold text-blue-600">{formatCurrency(selectedEmp.basic_salary)}</span>
            </div>
          </div>
        )}
      </div>

      {/* Main Subfile Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col overflow-hidden">
        {/* Tab List */}
        <div className="bg-card border border-border rounded-t-lg p-1">
          <TabsList className="grid grid-cols-4 h-auto p-1 gap-1 bg-muted/50 text-xs">
            <TabsTrigger value="employees" className="text-xs py-1.5 px-2">
              F1 ทะเบียนพนักงาน (Employees)
            </TabsTrigger>
            <TabsTrigger value="calc" className="text-xs py-1.5 px-2">
              F2 คำนวณเงินเดือนงวด (Calculation)
            </TabsTrigger>
            <TabsTrigger value="create" className="text-xs py-1.5 px-2">
              F3 บันทึกพนักงานใหม่ (Create)
            </TabsTrigger>
            <TabsTrigger value="tables" className="text-xs py-1.5 px-2">
              F5 ตารางภาษี & ลดหย่อน (Pay Tables)
            </TabsTrigger>
          </TabsList>
        </div>

        {/* Tab 1: F1 - Employees (PRM110 - PAYMAS) */}
        <TabsContent value="employees" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-3 m-0 flex flex-col overflow-hidden">
          <div className="flex items-center justify-between mb-3 text-xs">
            <div className="flex items-center gap-2 flex-1 max-w-md">
              <div className="relative flex-1">
                <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  placeholder="ค้นหารหัส หรือชื่อพนักงาน..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") fetchEmployeesList(searchQuery, deptFilter)
                  }}
                  className="pl-8 h-8 text-xs"
                />
              </div>
              <select
                value={deptFilter}
                onChange={(e) => {
                  setDeptFilter(e.target.value)
                  fetchEmployeesList(searchQuery, e.target.value)
                }}
                className="h-8 px-2.5 bg-muted/50 border border-border rounded-md text-xs outline-none cursor-pointer font-mono"
              >
                <option value="">ทุกแผนก</option>
                <option value="SAL">SAL - ฝ่ายขาย</option>
                <option value="ACC">ACC - ฝ่ายบัญชี</option>
                <option value="IT">IT - ฝ่ายสารสนเทศ</option>
                <option value="SER">SER - ศูนย์บริการ</option>
              </select>
            </div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-foreground bg-muted/50 px-2 py-1 rounded border border-border">
                พนักงานทั้งหมด: <strong>{empTotal}</strong> คน
              </span>
              <span className="font-mono text-blue-600 bg-blue-500/10 px-2 py-1 rounded border border-blue-500/20 font-bold">
                ฐานเงินเดือนรวม: {formatCurrency(empTotalSalary)}
              </span>
            </div>
          </div>

          <div className="flex-1 overflow-auto border border-border rounded-lg">
            <Table>
              <TableHeader className="sticky top-0 bg-muted/90 backdrop-blur z-10">
                <TableRow>
                  <TableHead className="w-[100px] text-xs font-semibold font-mono">รหัสพนักงาน</TableHead>
                  <TableHead className="text-xs font-semibold">ชื่อ-นามสกุล (Full Name)</TableHead>
                  <TableHead className="w-[90px] text-xs font-semibold text-center font-mono">แผนก</TableHead>
                  <TableHead className="w-[100px] text-xs font-semibold text-center font-mono">ตำแหน่ง</TableHead>
                  <TableHead className="w-[130px] text-xs font-semibold font-mono">บัญชีธนาคาร</TableHead>
                  <TableHead className="w-[130px] text-xs font-semibold text-right font-mono text-blue-600">เงินเดือนพื้นฐาน</TableHead>
                  <TableHead className="w-[80px] text-xs font-semibold text-center">สถานะ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {employees.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="h-40 text-center text-muted-foreground text-xs">
                      {loading ? "กำลังโหลดรายชื่อพนักงาน..." : "ไม่พบข้อมูลพนักงาน"}
                    </TableCell>
                  </TableRow>
                ) : (
                  employees.map((e) => {
                    const isSelected = selectedEmp && selectedEmp.emp_no === e.emp_no
                    return (
                      <TableRow
                        key={e.emp_no}
                        onClick={() => setSelectedEmp(e)}
                        className={cn(
                          "cursor-pointer transition-colors text-xs",
                          isSelected ? "bg-blue-500/10 hover:bg-blue-500/15 font-medium" : "hover:bg-muted/50"
                        )}
                      >
                        <TableCell className="font-mono font-bold text-foreground">{e.emp_no}</TableCell>
                        <TableCell className="font-medium">{e.full_name}</TableCell>
                        <TableCell className="font-mono text-center font-semibold">{e.department}</TableCell>
                        <TableCell className="font-mono text-center">{e.position_code}</TableCell>
                        <TableCell className="font-mono text-muted-foreground">{e.bank_account || "-"}</TableCell>
                        <TableCell className="font-mono text-right font-bold text-blue-600">{formatCurrency(e.basic_salary)}</TableCell>
                        <TableCell className="text-center">
                          <Badge variant="outline" className="bg-emerald-500/10 text-emerald-600 border-emerald-500/20 text-[10px]">
                            Active
                          </Badge>
                        </TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        {/* Tab 2: F2 - Calculation (PRC201) */}
        <TabsContent value="calc" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-3 m-0 flex flex-col overflow-hidden">
          {calcResult ? (
            <div className="flex-1 flex flex-col overflow-hidden space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <Card className="p-3 bg-muted/30 border border-border">
                  <span className="text-[11px] text-muted-foreground block">ยอดเงินเดือนรวม (Gross)</span>
                  <span className="text-base font-mono font-bold text-foreground">{formatCurrency(calcResult.total_gross_salary)}</span>
                </Card>
                <Card className="p-3 bg-muted/30 border border-border">
                  <span className="text-[11px] text-muted-foreground block">ประกันสังคม (SSO 5%)</span>
                  <span className="text-base font-mono font-bold text-amber-600">-{formatCurrency(calcResult.total_social_security)}</span>
                </Card>
                <Card className="p-3 bg-muted/30 border border-border">
                  <span className="text-[11px] text-muted-foreground block">ภาษีหัก ณ ที่จ่าย (Tax)</span>
                  <span className="text-base font-mono font-bold text-red-600">-{formatCurrency(calcResult.total_withholding_tax)}</span>
                </Card>
                <Card className="p-3 bg-muted/30 border border-border">
                  <span className="text-[11px] text-muted-foreground block">ยอดจ่ายสุทธิ (Net Payable)</span>
                  <span className="text-base font-mono font-bold text-emerald-600">{formatCurrency(calcResult.total_net_payable)}</span>
                </Card>
              </div>

              <div className="flex-1 overflow-auto border border-border rounded-lg">
                <Table>
                  <TableHeader className="sticky top-0 bg-muted/90 backdrop-blur z-10">
                    <TableRow>
                      <TableHead className="w-[100px] text-xs font-semibold font-mono">รหัส</TableHead>
                      <TableHead className="text-xs font-semibold">ชื่อพนักงาน</TableHead>
                      <TableHead className="w-[90px] text-xs font-semibold text-center font-mono">แผนก</TableHead>
                      <TableHead className="w-[120px] text-xs font-semibold text-right font-mono">เงินเดือน</TableHead>
                      <TableHead className="w-[110px] text-xs font-semibold text-right font-mono text-amber-600">ประกันสังคม</TableHead>
                      <TableHead className="w-[110px] text-xs font-semibold text-right font-mono text-red-600">ภาษีหัก ณ ที่จ่าย</TableHead>
                      <TableHead className="w-[130px] text-xs font-semibold text-right font-mono text-emerald-600">ยอดรับสุทธิ</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {calcResult.lines.map((l) => (
                      <TableRow key={l.emp_no} className="text-xs hover:bg-muted/50">
                        <TableCell className="font-mono font-bold text-foreground">{l.emp_no}</TableCell>
                        <TableCell className="font-medium">{l.emp_name}</TableCell>
                        <TableCell className="font-mono text-center">{l.department}</TableCell>
                        <TableCell className="font-mono text-right">{formatCurrency(l.basic_salary)}</TableCell>
                        <TableCell className="font-mono text-right text-amber-600">-{formatCurrency(l.social_security)}</TableCell>
                        <TableCell className="font-mono text-right text-red-600">-{formatCurrency(l.withholding_tax)}</TableCell>
                        <TableCell className="font-mono text-right font-bold text-emerald-600">{formatCurrency(l.net_payable)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          ) : (
            <div className="h-60 flex items-center justify-center text-xs text-muted-foreground">
              {loading ? "กำลังประมวลผลคำนวณเงินเดือน..." : "ไม่พบข้อมูลคำนวณเงินเดือน"}
            </div>
          )}
        </TabsContent>

        {/* Tab 3: F3 - Create */}
        <TabsContent value="create" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-6 m-0 overflow-auto">
          <div className="max-w-xl mx-auto space-y-4">
            <Card className="border border-border">
              <CardHeader className="py-3 px-4 bg-muted/40 border-b border-border">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <Plus className="h-4 w-4 text-blue-600" />
                  <span>บันทึกข้อมูลพนักงานใหม่ (PRM110)</span>
                </CardTitle>
                <CardDescription className="text-xs">
                  สร้างทะเบียนประวัติพนักงานและกำหนดโครงสร้างอัตราเงินเดือน
                </CardDescription>
              </CardHeader>
              <CardContent className="p-4 space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-muted-foreground font-semibold">รหัสพนักงาน (Employee No):</label>
                    <Input
                      type="number"
                      placeholder="เช่น 1007"
                      value={empNo}
                      onChange={(e) => setEmpNo(e.target.value)}
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-muted-foreground font-semibold">คำนำหน้าชื่อ:</label>
                    <select
                      value={prefixCode}
                      onChange={(e) => setPrefixCode(e.target.value)}
                      className="w-full h-8 px-2.5 bg-muted/50 border border-border rounded-md text-xs outline-none cursor-pointer"
                    >
                      <option value="1">นาย (Mr.)</option>
                      <option value="2">นาง (Mrs.)</option>
                      <option value="3">นางสาว (Miss)</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-muted-foreground font-semibold">ชื่อ (First Name):</label>
                    <Input
                      placeholder="เช่น สมศักดิ์"
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-muted-foreground font-semibold">นามสกุล (Last Name):</label>
                    <Input
                      placeholder="เช่น มีชัย"
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      className="h-8 text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-muted-foreground font-semibold">แผนก (Department):</label>
                    <select
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                      className="w-full h-8 px-2.5 bg-muted/50 border border-border rounded-md text-xs outline-none cursor-pointer font-mono"
                    >
                      <option value="SAL">SAL - ฝ่ายขาย</option>
                      <option value="ACC">ACC - ฝ่ายบัญชี</option>
                      <option value="IT ">IT - ฝ่ายสารสนเทศ</option>
                      <option value="SER">SER - ศูนย์บริการ</option>
                      <option value="WAR">WAR - คลังสินค้า</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-muted-foreground font-semibold">เงินเดือนพื้นฐาน (Basic Salary):</label>
                    <Input
                      type="number"
                      placeholder="25000"
                      value={salary}
                      onChange={(e) => setSalary(e.target.value)}
                      className="h-8 text-xs font-mono font-bold text-blue-600"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-muted-foreground font-semibold">เลขที่บัญชีธนาคาร (Bank Account):</label>
                  <Input
                    placeholder="เช่น 123-4-56789-0"
                    value={bankAcc}
                    onChange={(e) => setBankAcc(e.target.value)}
                    className="h-8 text-xs font-mono"
                  />
                </div>

                <Button
                  className="w-full h-9 text-xs bg-blue-600 hover:bg-blue-700 text-white mt-2"
                  onClick={handleCreateEmployee}
                >
                  <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" /> บันทึกข้อมูลพนักงาน
                </Button>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Tab 4: F5 - Tables (PAYTAB) */}
        <TabsContent value="tables" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-3 m-0 flex flex-col overflow-hidden">
          <div className="flex-1 overflow-auto border border-border rounded-lg">
            <Table>
              <TableHeader className="sticky top-0 bg-muted/90 backdrop-blur z-10">
                <TableRow>
                  <TableHead className="w-[100px] text-xs font-semibold font-mono">Format</TableHead>
                  <TableHead className="w-[100px] text-xs font-semibold font-mono">Code ID</TableHead>
                  <TableHead className="w-[80px] text-xs font-semibold font-mono text-center">ลำดับ</TableHead>
                  <TableHead className="text-xs font-semibold">คำอธิบาย (Description)</TableHead>
                  <TableHead className="w-[140px] text-xs font-semibold text-right font-mono">มูลค่า / อัตรา</TableHead>
                  <TableHead className="w-[100px] text-xs font-semibold text-center font-mono">ร้อยละ (%)</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {payTables.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="h-40 text-center text-muted-foreground text-xs">
                      {loading ? "กำลังโหลดตารางภาษี..." : "ไม่พบข้อมูลตาราง"}
                    </TableCell>
                  </TableRow>
                ) : (
                  payTables.map((t, idx) => (
                    <TableRow key={idx} className="text-xs hover:bg-muted/50">
                      <TableCell className="font-mono font-bold text-foreground">{t.format_code}</TableCell>
                      <TableCell className="font-mono font-semibold text-blue-600">{t.code_id}</TableCell>
                      <TableCell className="font-mono text-center">{t.seq_no}</TableCell>
                      <TableCell className="font-medium">{t.thai_desc || t.eng_desc || "-"}</TableCell>
                      <TableCell className="font-mono text-right">{formatCurrency(t.value_1)}</TableCell>
                      <TableCell className="font-mono text-center">{t.percentage > 0 ? `${t.percentage}%` : "-"}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>
      </Tabs>

      {/* Footer Function Key Toolbar (F1 - F12) */}
      <div className="bg-card border border-border p-2 rounded-lg flex items-center flex-wrap gap-1.5 shrink-0 shadow-sm">
        <Button
          size="sm"
          variant={activeTab === "employees" ? "default" : "outline"}
          className="h-7 text-xs px-2.5"
          onClick={() => setActiveTab("employees")}
        >
          ทะเบียนพนักงาน (F1)
        </Button>
        <Button
          size="sm"
          variant={activeTab === "calc" ? "default" : "outline"}
          className="h-7 text-xs px-2.5"
          onClick={() => setActiveTab("calc")}
        >
          คำนวณเงินเดือน (F2)
        </Button>
        <Button
          size="sm"
          variant={activeTab === "create" ? "default" : "outline"}
          className="h-7 text-xs px-2.5"
          onClick={() => setActiveTab("create")}
        >
          บันทึกพนักงาน (F3)
        </Button>
        <Button
          size="sm"
          variant={activeTab === "tables" ? "default" : "outline"}
          className="h-7 text-xs px-2.5"
          onClick={() => setActiveTab("tables")}
        >
          ตารางภาษี (F5)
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
