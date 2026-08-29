"use client"

import { useEffect, useState, useCallback, useTransition, Suspense } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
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
  BookOpen,
  Receipt,
  FileSpreadsheet,
  Layers,
} from "lucide-react"
import { formatCurrency, cn } from "@/lib/utils"
import {
  getGLAccounts,
  getGLJournals,
  getGLJournalDetails,
  getGLTrialBalance,
  GLAccountItem,
  GLJournalItem,
  GLTrialBalanceItem,
} from "@/lib/api"

export default function GLPage() {
  return (
    <Suspense fallback={<div className="p-6 text-xs text-muted-foreground">กำลังโหลดระบบบัญชีแยกประเภท...</div>}>
      <GLContent />
    </Suspense>
  )
}

function GLContent() {
  const router = useRouter()
  const searchParams = useSearchParams()

  // State
  const [activeTab, setActiveTab] = useState<string>("accounts")
  const [selectedDocNo, setSelectedDocNo] = useState<number | null>(null)
  const [journalDetails, setJournalDetails] = useState<any | null>(null)
  const [searchQuery, setSearchQuery] = useState<string>("")
  const [selectedPeriod, setSelectedPeriod] = useState<number>(1)

  // Sync tab with URL
  useEffect(() => {
    const t = searchParams.get("tab")
    if (t) setActiveTab(t)
  }, [searchParams])

  // Data states
  const [accounts, setAccounts] = useState<GLAccountItem[]>([])
  const [accountTotal, setAccountTotal] = useState<number>(0)
  const [journals, setJournals] = useState<GLJournalItem[]>([])
  const [journalTotal, setJournalTotal] = useState<number>(0)
  const [journalTotalDr, setJournalTotalDr] = useState<number>(0)
  const [journalTotalCr, setJournalTotalCr] = useState<number>(0)
  const [trialBal, setTrialBal] = useState<GLTrialBalanceItem[]>([])
  const [trialBalTotal, setTrialBalTotal] = useState<number>(0)
  const [trialTotalDr, setTrialTotalDr] = useState<number>(0)
  const [trialTotalCr, setTrialTotalCr] = useState<number>(0)
  const [loading, setLoading] = useState<boolean>(false)

  // 1. Fetch Accounts (GLM110)
  const fetchAccountsList = useCallback(async (query = "") => {
    setLoading(true)
    try {
      const res = await getGLAccounts(query, undefined, 100, 0)
      setAccounts(res.items)
      setAccountTotal(res.total)
    } catch (err) {
      console.error("Failed to load chart of accounts:", err)
    } finally {
      setLoading(false)
    }
  }, [])

  // 2. Fetch Tab data
  const fetchTabData = useCallback(async (tab: string, docNo: number | null, period: number) => {
    setLoading(true)
    try {
      if (tab === "accounts") {
        fetchAccountsList(searchQuery)
      } else if (tab === "journals") {
        const data = await getGLJournals(searchQuery)
        setJournals(data.items)
        setJournalTotal(data.total)
        setJournalTotalDr(data.total_debit)
        setJournalTotalCr(data.total_credit)
        if (data.items.length > 0 && !docNo) {
          setSelectedDocNo(data.items[0].doc_no)
        }
      } else if (tab === "details" && docNo) {
        const data = await getGLJournalDetails(docNo)
        setJournalDetails(data)
      } else if (tab === "trial") {
        const data = await getGLTrialBalance(period, searchQuery)
        setTrialBal(data.items)
        setTrialBalTotal(data.total)
        setTrialTotalDr(data.total_debit_balance)
        setTrialTotalCr(data.total_credit_balance)
      }
    } catch (err) {
      console.error(`Failed to load data for tab ${tab}:`, err)
    } finally {
      setLoading(false)
    }
  }, [fetchAccountsList, searchQuery])

  // Initial load
  useEffect(() => {
    fetchAccountsList()
  }, [fetchAccountsList])

  // Tab change effect
  useEffect(() => {
    fetchTabData(activeTab, selectedDocNo, selectedPeriod)
  }, [activeTab, selectedDocNo, selectedPeriod, fetchTabData])

  // Keyboard shortcut listener for F1 - F12
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault()
        setActiveTab("accounts")
      } else if (e.key === "F2") {
        e.preventDefault()
        setActiveTab("journals")
      } else if (e.key === "F3") {
        e.preventDefault()
        setActiveTab("details")
      } else if (e.key === "F5") {
        e.preventDefault()
        setActiveTab("trial")
      } else if (e.key === "F10") {
        e.preventDefault()
        fetchTabData(activeTab, selectedDocNo, selectedPeriod)
      } else if (e.key === "F12" || (e.key === "F3" && e.altKey)) {
        e.preventDefault()
        router.back()
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [activeTab, selectedDocNo, selectedPeriod, fetchTabData, router])

  return (
    <div className="flex flex-col h-full space-y-3">
      {/* Header Banner */}
      <div className="flex items-center justify-between bg-card p-3 rounded-lg border border-border shadow-sm">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-emerald-500/10 text-emerald-500 rounded-lg">
            <BookOpen className="h-6 w-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold text-foreground">GLM110 — ระบบบัญชีแยกประเภททั่วไป (General Ledger)</h1>
              <Badge variant="outline" className="font-mono text-xs bg-emerald-500/5 text-emerald-600 border-emerald-500/20">
                General Ledger & Trial Balance
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              ผังบัญชี, บันทึกสมุดรายวันทั่วไป (JV/RV/PV), สอบถามยอดบัญชี และงบทดลอง (ISZLIB/GLSRC)
            </p>
          </div>
        </div>
      </div>

      {/* Main Subfile Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col overflow-hidden">
        {/* Tab List */}
        <div className="bg-card border border-border rounded-t-lg p-1">
          <TabsList className="grid grid-cols-4 h-auto p-1 gap-1 bg-muted/50 text-xs">
            <TabsTrigger value="accounts" className="text-xs py-1.5 px-2">
              F1 ผังบัญชี (Chart of Accounts)
            </TabsTrigger>
            <TabsTrigger value="journals" className="text-xs py-1.5 px-2">
              F2 สมุดรายวันทั่วไป (Journals)
            </TabsTrigger>
            <TabsTrigger value="details" className="text-xs py-1.5 px-2">
              F3 รายละเอียดใบสำคัญ
            </TabsTrigger>
            <TabsTrigger value="trial" className="text-xs py-1.5 px-2">
              F5 งบทดลอง (Trial Balance)
            </TabsTrigger>
          </TabsList>
        </div>

        {/* Tab 1: F1 - Chart of Accounts (GLM110 - GSKAC1) */}
        <TabsContent value="accounts" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-3 m-0 flex flex-col overflow-hidden">
          <div className="flex items-center gap-2 mb-3">
            <div className="relative flex-1">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="ค้นหารหัสบัญชี หรือชื่อบัญชี..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") fetchAccountsList(searchQuery)
                }}
                className="pl-8 h-9 text-xs"
              />
            </div>
            <Button size="sm" className="h-9 text-xs" onClick={() => fetchAccountsList(searchQuery)}>
              <Search className="mr-1.5 h-3.5 w-3.5" /> ค้นหา (Enter)
            </Button>
            <Button variant="outline" size="sm" className="h-9 text-xs" onClick={() => { setSearchQuery(""); fetchAccountsList("") }}>
              <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> รีเซ็ต
            </Button>
          </div>

          <div className="flex-1 overflow-auto border border-border rounded-lg">
            <Table>
              <TableHeader className="sticky top-0 bg-muted/90 backdrop-blur z-10">
                <TableRow>
                  <TableHead className="w-[160px] text-xs font-semibold font-mono">รหัสบัญชี (Account Code)</TableHead>
                  <TableHead className="text-xs font-semibold">ชื่อบัญชี (Account Name)</TableHead>
                  <TableHead className="w-[120px] text-xs font-semibold text-center">ประเภทบัญชี</TableHead>
                  <TableHead className="w-[100px] text-xs font-semibold text-center">บริษัท</TableHead>
                  <TableHead className="w-[80px] text-xs font-semibold text-center">สถานะ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {accounts.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="h-40 text-center text-muted-foreground text-xs">
                      {loading ? "กำลังโหลดผังบัญชี..." : "ไม่พบข้อมูลผังบัญชี"}
                    </TableCell>
                  </TableRow>
                ) : (
                  accounts.map((acc, idx) => (
                    <TableRow key={idx} className="text-xs hover:bg-muted/50 cursor-pointer">
                      <TableCell className="font-mono font-bold text-foreground">{acc.full_account_code}</TableCell>
                      <TableCell className="font-medium">
                        <span>{acc.display_name}</span>
                        {acc.eng_name && <span className="text-[11px] text-muted-foreground block">{acc.eng_name}</span>}
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge variant="outline" className="font-mono text-[10px]">
                          {acc.account_type === "A" ? "Asset (สินทรัพย์)" :
                           acc.account_type === "L" ? "Liability (หนี้สิน)" :
                           acc.account_type === "Q" ? "Equity (ทุน)" :
                           acc.account_type === "R" ? "Revenue (รายได้)" :
                           acc.account_type === "E" ? "Expense (ค่าใช้จ่าย)" : acc.account_type || "-"}
                        </Badge>
                      </TableCell>
                      <TableCell className="font-mono text-center">{acc.company_code}</TableCell>
                      <TableCell className="text-center">
                        <Badge variant="outline" className="bg-emerald-500/10 text-emerald-600 border-emerald-500/20 text-[10px]">
                          Active
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        {/* Tab 2: F2 - Journal Entries (GLM130 - GSKGMM) */}
        <TabsContent value="journals" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-3 m-0 flex flex-col overflow-hidden">
          <div className="flex items-center justify-between mb-3 text-xs">
            <span className="font-semibold text-foreground">รายการสมุดรายวันทั่วไป (GSKGMM)</span>
            <div className="flex items-center gap-2">
              <span className="font-mono text-emerald-600 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                Dr: {formatCurrency(journalTotalDr)}
              </span>
              <span className="font-mono text-indigo-600 bg-indigo-500/10 px-2 py-0.5 rounded border border-indigo-500/20">
                Cr: {formatCurrency(journalTotalCr)}
              </span>
            </div>
          </div>

          <div className="flex-1 overflow-auto border border-border rounded-lg">
            <Table>
              <TableHeader className="sticky top-0 bg-muted/90 backdrop-blur z-10">
                <TableRow>
                  <TableHead className="w-[80px] text-xs font-semibold">ประเภท</TableHead>
                  <TableHead className="w-[100px] text-xs font-semibold">เลขที่ใบสำคัญ</TableHead>
                  <TableHead className="w-[95px] text-xs font-semibold">วันที่เอกสาร</TableHead>
                  <TableHead className="w-[140px] text-xs font-semibold font-mono">รหัสบัญชี</TableHead>
                  <TableHead className="text-xs font-semibold">คำอธิบายรายการ (Narration)</TableHead>
                  <TableHead className="w-[70px] text-xs font-semibold text-center">Dr/Cr</TableHead>
                  <TableHead className="w-[120px] text-xs font-semibold text-right font-mono text-foreground">จำนวนเงิน</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {journals.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="h-40 text-center text-muted-foreground text-xs">
                      {loading ? "กำลังโหลดรายการรายวัน..." : "ไม่พบรายการรายวัน"}
                    </TableCell>
                  </TableRow>
                ) : (
                  journals.map((j, idx) => {
                    const isSelected = j.doc_no === selectedDocNo
                    return (
                      <TableRow
                        key={idx}
                        onClick={() => {
                          setSelectedDocNo(j.doc_no)
                        }}
                        onDoubleClick={() => {
                          setSelectedDocNo(j.doc_no)
                          setActiveTab("details")
                        }}
                        className={cn(
                          "cursor-pointer transition-colors text-xs",
                          isSelected ? "bg-emerald-500/10 hover:bg-emerald-500/15 font-medium" : "hover:bg-muted/50"
                        )}
                      >
                        <TableCell className="font-mono font-bold">{j.doc_code}</TableCell>
                        <TableCell className="font-mono font-bold text-foreground">{j.doc_no}</TableCell>
                        <TableCell className="font-mono">{j.doc_date_formatted || "-"}</TableCell>
                        <TableCell className="font-mono text-emerald-600 font-semibold">{j.account_code}</TableCell>
                        <TableCell className="truncate max-w-xs">{j.narration || "-"}</TableCell>
                        <TableCell className="text-center font-mono font-bold">
                          <Badge variant="outline" className={j.debit_credit === "D" ? "text-emerald-600 border-emerald-500/30" : "text-indigo-600 border-indigo-500/30"}>
                            {j.debit_credit}
                          </Badge>
                        </TableCell>
                        <TableCell className="font-mono text-right font-bold text-foreground">{formatCurrency(j.amount)}</TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        {/* Tab 3: F3 - Single Journal Details (GLM130 Details) */}
        <TabsContent value="details" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-4 m-0 overflow-auto">
          {journalDetails ? (
            <div className="max-w-4xl space-y-4">
              <div className="flex items-center justify-between bg-muted/40 p-3 rounded-lg border border-border">
                <div className="flex items-center gap-3">
                  <span className="font-bold text-sm">ใบสำคัญ: {journalDetails.doc_code} #{journalDetails.doc_no}</span>
                  <Badge variant="outline" className="font-mono text-xs">
                    วันที่: {journalDetails.doc_date_formatted}
                  </Badge>
                </div>
                <div className="flex items-center gap-3 text-xs">
                  <span className="text-muted-foreground">ยอดรวม Dr: <strong className="text-emerald-600 font-mono">{formatCurrency(journalDetails.total_debit)}</strong></span>
                  <span className="text-muted-foreground">ยอดรวม Cr: <strong className="text-indigo-600 font-mono">{formatCurrency(journalDetails.total_credit)}</strong></span>
                  {journalDetails.is_balanced ? (
                    <Badge variant="outline" className="bg-emerald-500/10 text-emerald-600 border-emerald-500/20 text-[10px]">Balanced</Badge>
                  ) : (
                    <Badge variant="destructive" className="text-[10px]">Unbalanced</Badge>
                  )}
                </div>
              </div>

              <Card className="border border-border">
                <CardHeader className="py-3 px-4 bg-muted/30 border-b border-border">
                  <CardTitle className="text-xs font-semibold">รายการเดบิต / เครดิต (Debit / Credit Lines)</CardTitle>
                </CardHeader>
                <CardContent className="p-0">
                  <Table>
                    <TableHeader className="bg-muted/50">
                      <TableRow>
                        <TableHead className="w-[60px] text-xs font-semibold text-center">ลำดับ</TableHead>
                        <TableHead className="w-[160px] text-xs font-semibold font-mono">รหัสบัญชี</TableHead>
                        <TableHead className="text-xs font-semibold">ชื่อบัญชี / คำอธิบาย</TableHead>
                        <TableHead className="w-[120px] text-xs font-semibold text-right font-mono text-emerald-600">เดบิต (Dr.)</TableHead>
                        <TableHead className="w-[120px] text-xs font-semibold text-right font-mono text-indigo-600">เครดิต (Cr.)</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {journalDetails.lines.map((l: any, idx: number) => (
                        <TableRow key={idx} className="text-xs hover:bg-muted/40">
                          <TableCell className="font-mono text-center">{l.SEQGMM || idx + 1}</TableCell>
                          <TableCell className="font-mono font-bold text-foreground">{l.account_code}</TableCell>
                          <TableCell>
                            <span className="font-medium block">{l.account_name || "-"}</span>
                            <span className="text-muted-foreground text-[11px]">{l.NARGMM || "-"}</span>
                          </TableCell>
                          <TableCell className="font-mono text-right font-bold text-emerald-600">
                            {l.DCRGMM === "D" ? formatCurrency(l.amount) : "-"}
                          </TableCell>
                          <TableCell className="font-mono text-right font-bold text-indigo-600">
                            {l.DCRGMM === "C" ? formatCurrency(l.amount) : "-"}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            </div>
          ) : (
            <div className="h-60 flex items-center justify-center text-xs text-muted-foreground">
              {loading ? "กำลังโหลดรายละเอียด..." : "กรุณาเลือกใบสำคัญจากหน้า F2"}
            </div>
          )}
        </TabsContent>

        {/* Tab 4: F5 - Trial Balance (GLQ110 / GLR110) */}
        <TabsContent value="trial" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-3 m-0 flex flex-col overflow-hidden">
          <div className="flex items-center justify-between mb-3 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-foreground">งบทดลองตามงวดบัญชี (Trial Balance)</span>
              <div className="flex items-center gap-1 bg-muted/40 px-2 py-1 rounded border border-border">
                <span className="text-muted-foreground text-[11px]">งวดที่ (Period):</span>
                <select
                  value={selectedPeriod}
                  onChange={(e) => setSelectedPeriod(Number(e.target.value))}
                  className="bg-transparent font-bold font-mono text-xs outline-none cursor-pointer"
                >
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((p) => (
                    <option key={p} value={p}>
                      งวดที่ {p} (เดือน {p})
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="flex items-center gap-2 font-mono text-xs">
              <span className="bg-emerald-500/10 text-emerald-600 px-2 py-1 rounded border border-emerald-500/20">
                Dr Balance: {formatCurrency(trialTotalDr)}
              </span>
              <span className="bg-indigo-500/10 text-indigo-600 px-2 py-1 rounded border border-indigo-500/20">
                Cr Balance: {formatCurrency(trialTotalCr)}
              </span>
            </div>
          </div>

          <div className="flex-1 overflow-auto border border-border rounded-lg">
            <Table>
              <TableHeader className="sticky top-0 bg-muted/90 backdrop-blur z-10">
                <TableRow>
                  <TableHead className="w-[160px] text-xs font-semibold font-mono">รหัสบัญชี</TableHead>
                  <TableHead className="text-xs font-semibold">ชื่อบัญชี</TableHead>
                  <TableHead className="w-[100px] text-xs font-semibold text-center">ประเภท</TableHead>
                  <TableHead className="w-[120px] text-xs font-semibold text-right font-mono">ยอดยกมา (B/F)</TableHead>
                  <TableHead className="w-[120px] text-xs font-semibold text-right font-mono">เคลื่อนไหวในงวด</TableHead>
                  <TableHead className="w-[130px] text-xs font-semibold text-right font-mono text-foreground">ยอดคงเหลือสุทธิ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {trialBal.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="h-40 text-center text-muted-foreground text-xs">
                      {loading ? "กำลังโหลดงบทดลอง..." : "ไม่พบข้อมูลงบทดลอง"}
                    </TableCell>
                  </TableRow>
                ) : (
                  trialBal.map((t, idx) => (
                    <TableRow key={idx} className="text-xs hover:bg-muted/40">
                      <TableCell className="font-mono font-bold text-foreground">{t.account_code}</TableCell>
                      <TableCell className="font-medium truncate max-w-xs">{t.account_name || "-"}</TableCell>
                      <TableCell className="font-mono text-center">{t.account_type || "-"}</TableCell>
                      <TableCell className="font-mono text-right">{formatCurrency(t.brought_forward)}</TableCell>
                      <TableCell className="font-mono text-right">{formatCurrency(t.period_movement)}</TableCell>
                      <TableCell className="font-mono text-right font-bold text-foreground">{formatCurrency(t.balance_amount)}</TableCell>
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
          variant={activeTab === "accounts" ? "default" : "outline"}
          className="h-7 text-xs px-2.5"
          onClick={() => setActiveTab("accounts")}
        >
          ผังบัญชี (F1)
        </Button>
        <Button
          size="sm"
          variant={activeTab === "journals" ? "default" : "outline"}
          className="h-7 text-xs px-2.5"
          onClick={() => setActiveTab("journals")}
        >
          สมุดรายวัน (F2)
        </Button>
        <Button
          size="sm"
          variant={activeTab === "details" ? "default" : "outline"}
          className="h-7 text-xs px-2.5"
          onClick={() => setActiveTab("details")}
        >
          รายละเอียด (F3)
        </Button>
        <Button
          size="sm"
          variant={activeTab === "trial" ? "default" : "outline"}
          className="h-7 text-xs px-2.5"
          onClick={() => setActiveTab("trial")}
        >
          งบทดลอง (F5)
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="h-7 text-xs px-2.5"
          onClick={() => fetchTabData(activeTab, selectedDocNo, selectedPeriod)}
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
