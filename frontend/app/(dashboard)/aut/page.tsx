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
  ShieldCheck,
  Key,
  Users,
  Copy,
  Layers,
  CheckCircle2,
  Lock,
} from "lucide-react"
import { formatCurrency, cn } from "@/lib/utils"
import {
  getAutUsers,
  getAutUserPermissions,
  saveAutUserPermissions,
  getAutUserLevels,
  saveAutUserLevel,
  copyAutUser,
  getAutSystems,
  AutUserSummary,
  AutUserPermissionsResponse,
  AutUserLevelItem,
  AutSystemCatalogItem,
} from "@/lib/api"

export default function AutPage() {
  return (
    <Suspense fallback={<div className="p-6 text-xs text-muted-foreground">กำลังโหลดระบบควบคุมสิทธิ์...</div>}>
      <AutContent />
    </Suspense>
  )
}

function AutContent() {
  const router = useRouter()
  const searchParams = useSearchParams()

  // State
  const [activeTab, setActiveTab] = useState<string>("users")
  const [selectedUserId, setSelectedUserId] = useState<string>("")
  const [searchQuery, setSearchQuery] = useState<string>("")

  // Sync tab with URL
  useEffect(() => {
    const t = searchParams.get("tab")
    if (t) setActiveTab(t)
  }, [searchParams])

  // Data states
  const [users, setUsers] = useState<AutUserSummary[]>([])
  const [userTotal, setUserTotal] = useState<number>(0)
  const [permissions, setPermissions] = useState<AutUserPermissionsResponse | null>(null)
  const [selectedPrograms, setSelectedPrograms] = useState<Set<string>>(new Set())
  const [userLevels, setUserLevels] = useState<AutUserLevelItem[]>([])
  const [systemsCatalog, setSystemsCatalog] = useState<AutSystemCatalogItem[]>([])
  const [copyFromUser, setCopyFromUser] = useState<string>("")
  const [copyToUser, setCopyToUser] = useState<string>("")
  const [copyStatus, setCopyStatus] = useState<string>("")
  const [loading, setLoading] = useState<boolean>(false)

  // 1. Fetch Users List
  const fetchUsersList = useCallback(async (query = "") => {
    setLoading(true)
    try {
      const res = await getAutUsers(query, 100, 0)
      setUsers(res.items)
      setUserTotal(res.total)
      if (res.items.length > 0 && !selectedUserId) {
        setSelectedUserId(res.items[0].user_id)
      }
    } catch (err) {
      console.error("Failed to load users:", err)
    } finally {
      setLoading(false)
    }
  }, [selectedUserId])

  // 2. Fetch specific user permissions or levels
  const fetchUserDetails = useCallback(async (uid: string, tab: string) => {
    if (!uid) return
    setLoading(true)
    try {
      if (tab === "permissions") {
        const data = await getAutUserPermissions(uid)
        setPermissions(data)
        const granted = new Set<string>()
        data.systems.forEach((s) => {
          s.programs.forEach((p) => {
            if (p.is_granted) granted.add(p.program_code)
          })
        })
        setSelectedPrograms(granted)
      } else if (tab === "levels") {
        const data = await getAutUserLevels(uid)
        setUserLevels(data.items)
      } else if (tab === "systems") {
        const data = await getAutSystems()
        setSystemsCatalog(data.systems)
      }
    } catch (err) {
      console.error(`Failed to load data for tab ${tab}:`, err)
    } finally {
      setLoading(false)
    }
  }, [])

  // Initial load
  useEffect(() => {
    fetchUsersList()
  }, [fetchUsersList])

  // Trigger data load when user or tab changes
  useEffect(() => {
    if (selectedUserId) {
      fetchUserDetails(selectedUserId, activeTab)
    }
  }, [selectedUserId, activeTab, fetchUserDetails])

  // Keyboard shortcut listener for F1 - F12
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault()
        setActiveTab("users")
      } else if (e.key === "F2") {
        e.preventDefault()
        setActiveTab("permissions")
      } else if (e.key === "F5") {
        e.preventDefault()
        setActiveTab("levels")
      } else if (e.key === "F6") {
        e.preventDefault()
        setActiveTab("copy")
      } else if (e.key === "F8") {
        e.preventDefault()
        setActiveTab("systems")
      } else if (e.key === "F10") {
        e.preventDefault()
        if (selectedUserId) fetchUserDetails(selectedUserId, activeTab)
      } else if (e.key === "F12" || (e.key === "F3" && e.altKey)) {
        e.preventDefault()
        router.back()
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [selectedUserId, activeTab, fetchUserDetails, router])

  // Toggle program selection
  const handleToggleProgram = (pgmCode: string) => {
    setSelectedPrograms((prev) => {
      const next = new Set(prev)
      if (next.has(pgmCode)) {
        next.delete(pgmCode)
      } else {
        next.add(pgmCode)
      }
      return next
    })
  }

  // Save permissions
  const handleSavePermissions = async () => {
    if (!selectedUserId) return
    setLoading(true)
    try {
      await saveAutUserPermissions(selectedUserId, Array.from(selectedPrograms))
      alert(`บันทึกสิทธิ์สำหรับ ${selectedUserId} เรียบร้อยแล้ว`)
      fetchUserDetails(selectedUserId, "permissions")
    } catch (err: any) {
      alert(`เกิดข้อผิดพลาด: ${err.message}`)
    } finally {
      setLoading(false)
    }
  }

  // Handle Copy User
  const handleCopyUser = async () => {
    if (!copyFromUser || !copyToUser) {
      alert("กรุณากรอก User ต้นทาง และ User ปลายทาง")
      return
    }
    setLoading(true)
    try {
      const res = await copyAutUser(copyFromUser, copyToUser)
      setCopyStatus(`สำเร็จ: ${res.message}`)
      fetchUsersList()
    } catch (err: any) {
      setCopyStatus(`ผิดพลาด: ${err.message}`)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex flex-col h-full space-y-3">
      {/* Header Banner */}
      <div className="flex items-center justify-between bg-card p-3 rounded-lg border border-border shadow-sm">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-purple-500/10 text-purple-500 rounded-lg">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold text-foreground">AUTSRC — ระบบกำหนดสิทธิ์และควบคุมระบบ</h1>
              <Badge variant="outline" className="font-mono text-xs bg-purple-500/5 text-purple-600 border-purple-500/20">
                Authorizations & System Security
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              กำหนดสิทธิ์การเข้าใช้งานโปรแกรม, ระดับวงเงินอนุมัติ, และสารบัญระบบ (ISZLIB/AUTSRC)
            </p>
          </div>
        </div>

        {/* Selected User Quick Info */}
        {selectedUserId && (
          <div className="hidden md:flex items-center gap-4 bg-muted/40 px-3 py-1.5 rounded-lg border border-border text-xs">
            <div>
              <span className="text-muted-foreground">ผู้ใช้งาน: </span>
              <span className="font-mono font-bold text-foreground">{selectedUserId}</span>
            </div>
            <div className="h-4 w-[1px] bg-border" />
            <div>
              <span className="text-muted-foreground">สิทธิ์โปรแกรม: </span>
              <span className="font-semibold text-emerald-600">{selectedPrograms.size} โปรแกรม</span>
            </div>
          </div>
        )}
      </div>

      {/* Subfile Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col overflow-hidden">
        {/* Tab Navigation */}
        <div className="bg-card border border-border rounded-t-lg p-1">
          <TabsList className="grid grid-cols-5 h-auto p-1 gap-1 bg-muted/50 text-xs">
            <TabsTrigger value="users" className="text-xs py-1.5 px-2">
              ผู้ใช้งานทั้งหมด (F1)
            </TabsTrigger>
            <TabsTrigger value="permissions" className="text-xs py-1.5 px-2">
              กำหนดสิทธิ์โปรแกรม (F2)
            </TabsTrigger>
            <TabsTrigger value="levels" className="text-xs py-1.5 px-2">
              ระดับสิทธิ์ & วงเงิน (F5)
            </TabsTrigger>
            <TabsTrigger value="copy" className="text-xs py-1.5 px-2">
              คัดลอกสิทธิ์ (F6)
            </TabsTrigger>
            <TabsTrigger value="systems" className="text-xs py-1.5 px-2">
              สารบัญระบบ (F8)
            </TabsTrigger>
          </TabsList>
        </div>

        {/* Tab 1: F1 - Users List (AUT010 & AUT030) */}
        <TabsContent value="users" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-3 m-0 flex flex-col overflow-hidden">
          <div className="flex items-center gap-2 mb-3">
            <div className="relative flex-1">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="ค้นหา User ID..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") fetchUsersList(searchQuery)
                }}
                className="pl-8 h-9 text-xs"
              />
            </div>
            <Button size="sm" className="h-9 text-xs" onClick={() => fetchUsersList(searchQuery)}>
              <Search className="mr-1.5 h-3.5 w-3.5" /> ค้นหา (Enter)
            </Button>
            <Button variant="outline" size="sm" className="h-9 text-xs" onClick={() => { setSearchQuery(""); fetchUsersList("") }}>
              <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> รีเซ็ต
            </Button>
          </div>

          <div className="flex-1 overflow-auto border border-border rounded-lg">
            <Table>
              <TableHeader className="sticky top-0 bg-muted/90 backdrop-blur z-10">
                <TableRow>
                  <TableHead className="w-[180px] text-xs font-semibold">User ID</TableHead>
                  <TableHead className="text-xs font-semibold text-center">จำนวนระบบที่เข้าถึงได้</TableHead>
                  <TableHead className="text-xs font-semibold text-center">จำนวนโปรแกรมที่ได้รับอนุญาต</TableHead>
                  <TableHead className="text-xs font-semibold text-center">Authorize Level</TableHead>
                  <TableHead className="text-xs font-semibold text-right font-mono">วงเงินอนุมัติสูงสุด</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {users.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="h-40 text-center text-muted-foreground text-xs">
                      {loading ? "กำลังโหลดรายชื่อผู้ใช้..." : "ไม่พบรายชื่อผู้ใช้"}
                    </TableCell>
                  </TableRow>
                ) : (
                  users.map((u) => {
                    const isSelected = u.user_id === selectedUserId
                    return (
                      <TableRow
                        key={u.user_id}
                        onClick={() => setSelectedUserId(u.user_id)}
                        onDoubleClick={() => {
                          setSelectedUserId(u.user_id)
                          setActiveTab("permissions")
                        }}
                        className={cn(
                          "cursor-pointer transition-colors text-xs",
                          isSelected ? "bg-purple-500/10 hover:bg-purple-500/15 font-medium" : "hover:bg-muted/50"
                        )}
                      >
                        <TableCell className="font-mono font-bold text-foreground">{u.user_id}</TableCell>
                        <TableCell className="font-mono text-center">{u.systems_count} ระบบ</TableCell>
                        <TableCell className="font-mono text-center font-bold text-emerald-600">{u.programs_count} โปรแกรม</TableCell>
                        <TableCell className="text-center font-medium">{u.auth_level}</TableCell>
                        <TableCell className="font-mono text-right font-semibold">{formatCurrency(u.max_approval_amount)}</TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          </div>
          <div className="flex items-center justify-between pt-2 text-xs text-muted-foreground">
            <span>แสดง {users.length} รายการ</span>
            <span className="text-[11px] italic text-purple-500">💡 ดับเบิ้ลคลิกเพื่อเปิดหน้ากำหนดสิทธิ์โปรแกรม (F2) ทันที</span>
          </div>
        </TabsContent>

        {/* Tab 2: F2 - Program Permissions Matrix (AUT020) */}
        <TabsContent value="permissions" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-3 m-0 flex flex-col overflow-hidden">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-foreground">
              กำหนดสิทธิ์โปรแกรมสำหรับ: <span className="font-mono text-purple-600 font-bold">{selectedUserId}</span> ({selectedPrograms.size} โปรแกรมที่เลือก)
            </span>
            <Button size="sm" className="h-8 text-xs bg-purple-600 hover:bg-purple-700 text-white" onClick={handleSavePermissions}>
              <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" /> บันทึกสิทธิ์ (Save Permissions)
            </Button>
          </div>

          <div className="flex-1 overflow-auto border border-border rounded-lg p-3 space-y-4">
            {permissions?.systems.map((sys) => (
              <Card key={sys.system_code} className="border border-border">
                <CardHeader className="py-2 px-3 bg-muted/40 border-b border-border">
                  <CardTitle className="text-xs font-semibold flex items-center justify-between">
                    <span>{sys.system_code} — {sys.system_name}</span>
                    <Badge variant="outline" className="text-[10px] font-mono">
                      {sys.programs.filter((p) => selectedPrograms.has(p.program_code)).length} / {sys.programs.length} อนุญาต
                    </Badge>
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-3 grid grid-cols-1 md:grid-cols-3 gap-2">
                  {sys.programs.map((pgm) => {
                    const isChecked = selectedPrograms.has(pgm.program_code)
                    return (
                      <label
                        key={pgm.program_code}
                        className={cn(
                          "flex items-center gap-2 p-2 rounded border text-xs cursor-pointer transition-colors",
                          isChecked ? "bg-purple-500/10 border-purple-500/30 text-purple-900 dark:text-purple-200" : "bg-card hover:bg-muted/40 border-border text-muted-foreground"
                        )}
                        onClick={() => handleToggleProgram(pgm.program_code)}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => {}}
                          className="h-3.5 w-3.5 rounded border-border"
                        />
                        <span className="font-mono font-bold">{pgm.program_code}</span>
                        <span className="truncate">{pgm.program_name}</span>
                      </label>
                    )
                  })}
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        {/* Tab 3: F5 - Authorize Levels & Limits (AUT050) */}
        <TabsContent value="levels" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-3 m-0 flex flex-col overflow-hidden">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-foreground">
              ระดับสิทธิ์และวงเงินอนุมัติสำหรับ: <span className="font-mono text-purple-600 font-bold">{selectedUserId}</span>
            </span>
          </div>

          <div className="flex-1 overflow-auto border border-border rounded-lg">
            <Table>
              <TableHeader className="sticky top-0 bg-muted/90 backdrop-blur z-10">
                <TableRow>
                  <TableHead className="w-[100px] text-xs font-semibold">ระดับ (Level)</TableHead>
                  <TableHead className="w-[80px] text-xs font-semibold">บริษัท</TableHead>
                  <TableHead className="w-[80px] text-xs font-semibold">สาขา</TableHead>
                  <TableHead className="w-[100px] text-xs font-semibold">แผนก</TableHead>
                  <TableHead className="w-[120px] text-xs font-semibold">ประเภทค่าใช้จ่าย</TableHead>
                  <TableHead className="text-xs font-semibold text-right font-mono">วงเงินอนุมัติ (Approval Limit)</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {userLevels.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="h-40 text-center text-muted-foreground text-xs">
                      {loading ? "กำลังโหลดข้อมูลระดับสิทธิ์..." : "ไม่พบระดับสิทธิ์พิเศษ (ผู้ใช้งานระดับ Normal)"}
                    </TableCell>
                  </TableRow>
                ) : (
                  userLevels.map((lvl, idx) => (
                    <TableRow key={idx} className="text-xs hover:bg-muted/40">
                      <TableCell className="font-mono font-bold">{lvl.level} ({lvl.level === "1" ? "Special" : lvl.level === "2" ? "Special/Expense" : "Normal"})</TableCell>
                      <TableCell className="font-mono">{lvl.company_code}</TableCell>
                      <TableCell className="font-mono">{lvl.branch_code}</TableCell>
                      <TableCell className="font-mono">{lvl.department_code}</TableCell>
                      <TableCell className="font-mono">{lvl.expense_type || "-"}</TableCell>
                      <TableCell className="font-mono text-right font-bold text-emerald-600">{formatCurrency(lvl.approval_amount)}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        {/* Tab 4: F6 - Copy User Authorizations (AUT060) */}
        <TabsContent value="copy" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-6 m-0 overflow-auto">
          <div className="max-w-xl mx-auto space-y-4">
            <Card className="border border-border">
              <CardHeader className="py-3 px-4 bg-muted/40 border-b border-border">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <Copy className="h-4 w-4 text-purple-600" />
                  <span>AUT060 — คัดลอกสิทธิ์ผู้ใช้งาน (Copy User Authorizations)</span>
                </CardTitle>
                <CardDescription className="text-xs">
                  คัดลอกสิทธิ์การเข้าถึงโปรแกรมและสาขาทั้งหมดจากผู้ใช้ต้นทางไปยังผู้ใช้ปลายทาง
                </CardDescription>
              </CardHeader>
              <CardContent className="p-4 space-y-3 text-xs">
                <div>
                  <span className="text-muted-foreground block mb-1">User ID ต้นทาง (From User-Id):</span>
                  <Input
                    placeholder="เช่น SUPHOT"
                    value={copyFromUser}
                    onChange={(e) => setCopyFromUser(e.target.value.toUpperCase())}
                    className="font-mono uppercase h-9 text-xs"
                  />
                </div>
                <div>
                  <span className="text-muted-foreground block mb-1">User ID ปลายทาง (To User-Id):</span>
                  <Input
                    placeholder="เช่น USERNEW"
                    value={copyToUser}
                    onChange={(e) => setCopyToUser(e.target.value.toUpperCase())}
                    className="font-mono uppercase h-9 text-xs"
                  />
                </div>
                <Button className="w-full h-9 text-xs bg-purple-600 hover:bg-purple-700 text-white" onClick={handleCopyUser}>
                  <Copy className="mr-1.5 h-3.5 w-3.5" /> ดำเนินการคัดลอกสิทธิ์ (Execute Copy)
                </Button>
                {copyStatus && (
                  <p className="p-2 rounded bg-muted/50 text-xs font-mono">{copyStatus}</p>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Tab 5: F8 - Systems & Modules Directory (AUTM01) */}
        <TabsContent value="systems" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-3 m-0 flex flex-col overflow-hidden">
          <div className="flex-1 overflow-auto border border-border rounded-lg">
            <Table>
              <TableHeader className="sticky top-0 bg-muted/90 backdrop-blur z-10">
                <TableRow>
                  <TableHead className="w-[140px] text-xs font-semibold">รหัสระบบ (System Code)</TableHead>
                  <TableHead className="text-xs font-semibold">ชื่อระบบงาน (System Description)</TableHead>
                  <TableHead className="w-[160px] text-xs font-semibold text-center">จำนวนโปรแกรมทั้งหมด</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {systemsCatalog.map((sys) => (
                  <TableRow key={sys.system_code} className="text-xs hover:bg-muted/40">
                    <TableCell className="font-mono font-bold text-foreground">{sys.system_code}</TableCell>
                    <TableCell className="font-medium">{sys.system_name}</TableCell>
                    <TableCell className="font-mono text-center font-bold text-purple-600">{sys.program_count} โปรแกรม</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </TabsContent>
      </Tabs>

      {/* Footer Function Key Toolbar (F1 - F12) */}
      <div className="bg-card border border-border p-2 rounded-lg flex items-center flex-wrap gap-1.5 shrink-0 shadow-sm">
        <Button
          size="sm"
          variant={activeTab === "users" ? "default" : "outline"}
          className="h-7 text-xs px-2.5"
          onClick={() => setActiveTab("users")}
        >
          ผู้ใช้งาน (F1)
        </Button>
        <Button
          size="sm"
          variant={activeTab === "permissions" ? "default" : "outline"}
          className="h-7 text-xs px-2.5"
          onClick={() => setActiveTab("permissions")}
        >
          กำหนดสิทธิ์ (F2)
        </Button>
        <Button
          size="sm"
          variant={activeTab === "levels" ? "default" : "outline"}
          className="h-7 text-xs px-2.5"
          onClick={() => setActiveTab("levels")}
        >
          ระดับสิทธิ์ & วงเงิน (F5)
        </Button>
        <Button
          size="sm"
          variant={activeTab === "copy" ? "default" : "outline"}
          className="h-7 text-xs px-2.5"
          onClick={() => setActiveTab("copy")}
        >
          คัดลอกสิทธิ์ (F6)
        </Button>
        <Button
          size="sm"
          variant={activeTab === "systems" ? "default" : "outline"}
          className="h-7 text-xs px-2.5"
          onClick={() => setActiveTab("systems")}
        >
          สารบัญระบบ (F8)
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="h-7 text-xs px-2.5"
          onClick={() => {
            if (selectedUserId) fetchUserDetails(selectedUserId, activeTab)
          }}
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
