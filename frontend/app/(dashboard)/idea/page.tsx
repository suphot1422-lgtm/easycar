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
  Layers,
  Plus,
  Trash2,
  CheckCircle2,
  Users,
} from "lucide-react"
import { cn } from "@/lib/utils"
import {
  getSubcontractors,
  addSubcontractor,
  deleteSubcontractor,
  getIdeaJobs,
  SubcontractorLinkItem,
  IdeaJobsResponse,
} from "@/lib/api"

export default function IdeaPage() {
  return (
    <Suspense fallback={<div className="p-6 text-xs text-muted-foreground">กำลังโหลดระบบงานศูนย์บริการ...</div>}>
      <IdeaContent />
    </Suspense>
  )
}

function IdeaContent() {
  const router = useRouter()
  const searchParams = useSearchParams()

  // State
  const [activeTab, setActiveTab] = useState<string>("subcontractors")
  const [searchQuery, setSearchQuery] = useState<string>("")
  const [serviceTypeFilter, setServiceTypeFilter] = useState<string>("")

  // Sync tab with URL
  useEffect(() => {
    const t = searchParams.get("tab")
    if (t) setActiveTab(t)
  }, [searchParams])
  const [subcontractors, setSubcontractors] = useState<SubcontractorLinkItem[]>([])
  const [totalLinks, setTotalLinks] = useState<number>(0)
  const [jobsData, setJobsData] = useState<IdeaJobsResponse | null>(null)
  const [loading, setLoading] = useState<boolean>(false)

  // Form states for adding subcontractor link
  const [primaryVen, setPrimaryVen] = useState<string>("")
  const [subVen, setSubVen] = useState<string>("")
  const [servType, setServType] = useState<string>("P")

  // 1. Fetch Subcontractor List (IDM110)
  const fetchSubcontractorsList = useCallback(async (query = "", st = "") => {
    setLoading(true)
    try {
      const res = await getSubcontractors(query, st || undefined, 100, 0)
      setSubcontractors(res.items)
      setTotalLinks(res.total)
    } catch (err) {
      console.error("Failed to load subcontractors:", err)
    } finally {
      setLoading(false)
    }
  }, [])

  // 2. Fetch Jobs Summary
  const fetchJobsSummary = useCallback(async () => {
    setLoading(true)
    try {
      const data = await getIdeaJobs()
      setJobsData(data)
    } catch (err) {
      console.error("Failed to load jobs summary:", err)
    } finally {
      setLoading(false)
    }
  }, [])

  // Initial load
  useEffect(() => {
    fetchSubcontractorsList()
  }, [fetchSubcontractorsList])

  // Tab switch
  useEffect(() => {
    if (activeTab === "subcontractors") {
      fetchSubcontractorsList(searchQuery, serviceTypeFilter)
    } else if (activeTab === "dispatch" || activeTab === "reports") {
      fetchJobsSummary()
    }
  }, [activeTab, searchQuery, serviceTypeFilter, fetchSubcontractorsList, fetchJobsSummary])

  // Keyboard shortcut listener for F1 - F12
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault()
        setActiveTab("subcontractors")
      } else if (e.key === "F2") {
        e.preventDefault()
        setActiveTab("dispatch")
      } else if (e.key === "F3") {
        e.preventDefault()
        setActiveTab("reports")
      } else if (e.key === "F10") {
        e.preventDefault()
        fetchSubcontractorsList(searchQuery, serviceTypeFilter)
      } else if (e.key === "F12" || (e.key === "F3" && e.altKey)) {
        e.preventDefault()
        router.back()
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [searchQuery, serviceTypeFilter, fetchSubcontractorsList, router])

  // Add Link
  const handleAddLink = async () => {
    if (!primaryVen || !subVen) {
      alert("กรุณากรอกรหัสผู้จำหน่ายหลักและผู้รับเหมาช่วง")
      return
    }
    setLoading(true)
    try {
      await addSubcontractor(primaryVen, subVen, servType)
      alert("บันทึกการเชื่อมโยงผู้รับเหมาช่วงสำเร็จ")
      setPrimaryVen("")
      setSubVen("")
      fetchSubcontractorsList(searchQuery, serviceTypeFilter)
    } catch (err: any) {
      alert(`ผิดพลาด: ${err.message}`)
    } finally {
      setLoading(false)
    }
  }

  // Delete Link
  const handleDeleteLink = async (pv: string, sv: string) => {
    if (!confirm(`ต้องการลบความเชื่อมโยงระหว่าง ${pv} และ ${sv} หรือไม่?`)) return
    setLoading(true)
    try {
      await deleteSubcontractor(pv, sv)
      fetchSubcontractorsList(searchQuery, serviceTypeFilter)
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
          <div className="p-2 bg-pink-500/10 text-pink-500 rounded-lg">
            <Wrench className="h-6 w-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold text-foreground">IDM110 — ระบบงานศูนย์บริการและผู้รับเหมาช่วง (IDEASRC)</h1>
              <Badge variant="outline" className="font-mono text-xs bg-pink-500/5 text-pink-600 border-pink-500/20">
                Service & Subcontractors
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              กำหนดความเชื่อมโยงผู้จำหน่ายหลัก-ผู้รับเหมาช่วง, ส่งงานบริการ และรายงานสรุป (ISZLIB/IDEASRC)
            </p>
          </div>
        </div>
      </div>

      {/* Main Subfile Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col overflow-hidden">
        {/* Tab List */}
        <div className="bg-card border border-border rounded-t-lg p-1">
          <TabsList className="grid grid-cols-3 h-auto p-1 gap-1 bg-muted/50 text-xs">
            <TabsTrigger value="subcontractors" className="text-xs py-1.5 px-2">
              F1 ผู้รับเหมาช่วง (Subcontractors)
            </TabsTrigger>
            <TabsTrigger value="dispatch" className="text-xs py-1.5 px-2">
              F2 กระจายงานบริการ (Service Dispatch)
            </TabsTrigger>
            <TabsTrigger value="reports" className="text-xs py-1.5 px-2">
              F3 รายงานสรุปศูนย์บริการ
            </TabsTrigger>
          </TabsList>
        </div>

        {/* Tab 1: F1 - Subcontractors (IDM110 - BIKVM4) */}
        <TabsContent value="subcontractors" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-3 m-0 flex flex-col overflow-hidden">
          <div className="flex items-center gap-2 mb-3">
            <div className="relative flex-1">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="ค้นหารหัสผู้จำหน่ายหลัก หรือผู้รับเหมาช่วง..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") fetchSubcontractorsList(searchQuery, serviceTypeFilter)
                }}
                className="pl-8 h-9 text-xs"
              />
            </div>
            <select
              value={serviceTypeFilter}
              onChange={(e) => {
                setServiceTypeFilter(e.target.value)
                fetchSubcontractorsList(searchQuery, e.target.value)
              }}
              className="h-9 px-2.5 bg-muted/50 border border-border rounded-md text-xs outline-none cursor-pointer"
            >
              <option value="">ทุกประเภทบริการ</option>
              <option value="P">Parts (อะไหล่)</option>
              <option value="S">Service (บริการ/ซ่อม)</option>
            </select>
            <Button size="sm" className="h-9 text-xs" onClick={() => fetchSubcontractorsList(searchQuery, serviceTypeFilter)}>
              <Search className="mr-1.5 h-3.5 w-3.5" /> ค้นหา (Enter)
            </Button>
          </div>

          <div className="flex-1 overflow-auto border border-border rounded-lg">
            <Table>
              <TableHeader className="sticky top-0 bg-muted/90 backdrop-blur z-10">
                <TableRow>
                  <TableHead className="w-[140px] text-xs font-semibold font-mono">ผู้จำหน่ายหลัก</TableHead>
                  <TableHead className="text-xs font-semibold">ชื่อผู้จำหน่ายหลัก</TableHead>
                  <TableHead className="w-[140px] text-xs font-semibold font-mono">ผู้รับเหมาช่วง</TableHead>
                  <TableHead className="text-xs font-semibold">ชื่อผู้รับเหมาช่วง</TableHead>
                  <TableHead className="w-[150px] text-xs font-semibold text-center">ประเภทบริการ</TableHead>
                  <TableHead className="w-[80px] text-xs font-semibold text-center">จัดการ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {subcontractors.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="h-40 text-center text-muted-foreground text-xs">
                      {loading ? "กำลังโหลดรายชื่อผู้รับเหมา..." : "ไม่พบข้อมูลความเชื่อมโยง"}
                    </TableCell>
                  </TableRow>
                ) : (
                  subcontractors.map((s, idx) => (
                    <TableRow key={idx} className="text-xs hover:bg-muted/40">
                      <TableCell className="font-mono font-bold text-foreground">{s.primary_vendor}</TableCell>
                      <TableCell className="font-medium truncate max-w-xs">{s.primary_vendor_name}</TableCell>
                      <TableCell className="font-mono font-bold text-pink-600">{s.sub_vendor}</TableCell>
                      <TableCell className="font-medium truncate max-w-xs">{s.sub_vendor_name}</TableCell>
                      <TableCell className="text-center">
                        <Badge variant="outline" className={s.service_type === "P" ? "text-blue-600 border-blue-500/30" : "text-amber-600 border-amber-500/30"}>
                          {s.service_type_desc}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-center">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-destructive hover:bg-destructive/10"
                          onClick={() => handleDeleteLink(s.primary_vendor, s.sub_vendor)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        {/* Tab 2: F2 - Dispatch & Add (IDP110) */}
        <TabsContent value="dispatch" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-6 m-0 overflow-auto">
          <div className="max-w-xl mx-auto space-y-4">
            <Card className="border border-border">
              <CardHeader className="py-3 px-4 bg-muted/40 border-b border-border">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <Plus className="h-4 w-4 text-pink-600" />
                  <span>เพิ่มความเชื่อมโยงผู้รับเหมาช่วงใหม่ (IDM110)</span>
                </CardTitle>
                <CardDescription className="text-xs">
                  เชื่อมโยงผู้จำหน่ายหลักเข้ากับผู้รับเหมาช่วงเพื่อการกระจายงานซ่อมและเบิกจ่ายอะไหล่
                </CardDescription>
              </CardHeader>
              <CardContent className="p-4 space-y-3 text-xs">
                <div className="space-y-1">
                  <label className="text-muted-foreground font-semibold">รหัสผู้จำหน่ายหลัก (Primary Vendor Code):</label>
                  <Input
                    placeholder="เช่น 70045"
                    value={primaryVen}
                    onChange={(e) => setPrimaryVen(e.target.value)}
                    className="h-8 text-xs font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-muted-foreground font-semibold">รหัสผู้รับเหมาช่วง (Subcontractor Vendor Code):</label>
                  <Input
                    placeholder="เช่น 30002"
                    value={subVen}
                    onChange={(e) => setSubVen(e.target.value)}
                    className="h-8 text-xs font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-muted-foreground font-semibold">ประเภทบริการ (Service Type):</label>
                  <select
                    value={servType}
                    onChange={(e) => setServType(e.target.value)}
                    className="w-full h-8 px-2.5 bg-muted/50 border border-border rounded-md text-xs outline-none cursor-pointer"
                  >
                    <option value="P">Parts (อะไหล่/ชิ้นส่วน)</option>
                    <option value="S">Service (งานบริการ/ซ่อม)</option>
                  </select>
                </div>
                <Button
                  className="w-full h-9 text-xs bg-pink-600 hover:bg-pink-700 text-white mt-2"
                  onClick={handleAddLink}
                >
                  <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" /> บันทึกการเชื่อมโยง
                </Button>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Tab 3: F3 - Summary & Reports (IDR110) */}
        <TabsContent value="reports" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-6 m-0 overflow-auto">
          {jobsData ? (
            <div className="max-w-3xl mx-auto space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {jobsData.service_dispatch_summary.map((sum, idx) => (
                  <Card key={idx} className="p-4 bg-muted/30 border border-border space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-sm">
                        {sum.service_type === "P" ? "งานอะไหล่ (Parts Dispatch)" : "งานบริการ (Service Dispatch)"}
                      </span>
                      <Badge variant="outline" className="font-mono text-xs">Type: {sum.service_type}</Badge>
                    </div>
                    <div className="text-xs space-y-1 text-muted-foreground">
                      <p>จำนวนความเชื่อมโยงทั้งหมด: <strong className="text-foreground">{sum.total_links} คู่</strong></p>
                      <p>จำนวนผู้จำหน่ายหลัก: <strong className="text-foreground">{sum.total_primary_vendors} ราย</strong></p>
                      <p>จำนวนผู้รับเหมาช่วง: <strong className="text-foreground">{sum.total_subcontractors} ราย</strong></p>
                    </div>
                  </Card>
                ))}
              </div>
            </div>
          ) : (
            <div className="h-60 flex items-center justify-center text-xs text-muted-foreground">
              {loading ? "กำลังโหลดข้อมูลสรุป..." : "ไม่พบข้อมูลรายงาน"}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Footer Function Key Toolbar (F1 - F12) */}
      <div className="bg-card border border-border p-2 rounded-lg flex items-center flex-wrap gap-1.5 shrink-0 shadow-sm">
        <Button
          size="sm"
          variant={activeTab === "subcontractors" ? "default" : "outline"}
          className="h-7 text-xs px-2.5"
          onClick={() => setActiveTab("subcontractors")}
        >
          ผู้รับเหมาช่วง (F1)
        </Button>
        <Button
          size="sm"
          variant={activeTab === "dispatch" ? "default" : "outline"}
          className="h-7 text-xs px-2.5"
          onClick={() => setActiveTab("dispatch")}
        >
          กระจายงาน (F2)
        </Button>
        <Button
          size="sm"
          variant={activeTab === "reports" ? "default" : "outline"}
          className="h-7 text-xs px-2.5"
          onClick={() => setActiveTab("reports")}
        >
          รายงานสรุป (F3)
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="h-7 text-xs px-2.5"
          onClick={() => fetchSubcontractorsList(searchQuery, serviceTypeFilter)}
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
