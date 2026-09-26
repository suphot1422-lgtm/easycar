"use client"

import { useState, useEffect, Suspense } from "react"
import { useSearchParams } from "next/navigation"
import Link from "next/link"
import { ArrowLeft, Save, UserCheck, Search, RefreshCw, CheckCircle2, AlertCircle, ChevronDown, ChevronRight, CheckSquare, Square, Shield } from "lucide-react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

interface ProgramItem {
  program_code: string
  program_name: string
  is_granted: boolean
}

interface SystemGroup {
  system_code: string
  system_name: string
  programs: ProgramItem[]
  granted_count: number
}

interface UserOption {
  user_id: string
  description: string
  level: string
}

function AUT020CContent() {
  const searchParams = useSearchParams()
  const initialUser = searchParams.get("user") || ""

  const [users, setUsers] = useState<UserOption[]>([])
  const [selectedUser, setSelectedUser] = useState(initialUser)
  const [systems, setSystems] = useState<SystemGroup[]>([])
  const [selectedPrograms, setSelectedPrograms] = useState<Set<string>>(new Set())
  const [selectedBranches, setSelectedBranches] = useState<string[]>(["00"])
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [searchTerm, setSearchTerm] = useState("")
  const [expandedSystems, setExpandedSystems] = useState<Set<string>>(new Set())
  const [message, setMessage] = useState<{ text: string; type: "success" | "error" } | null>(null)

  const apiUrl = process.env.NEXT_PUBLIC_API_URL || "https://opensoft.aimar.cloud"

  // 1. Fetch user list
  useEffect(() => {
    async function loadUsers() {
      try {
        const res = await fetch(`${apiUrl}/api/v1/aut/users?limit=200`)
        if (res.ok) {
          const json = await res.json()
          if (json.items) {
            setUsers(json.items)
            if (!initialUser && json.items.length > 0) {
              setSelectedUser(json.items[0].user_id)
            }
          }
        }
      } catch (err) {
        console.error("Failed to load users:", err)
      }
    }
    loadUsers()
  }, [])

  // 2. Fetch permissions for selected user
  const fetchPermissions = async (uid: string) => {
    if (!uid) return
    setLoading(true)
    setMessage(null)
    try {
      const res = await fetch(`${apiUrl}/api/v1/aut/users/${encodeURIComponent(uid)}/permissions`)
      if (res.ok) {
        const json = await res.json()
        if (json.systems) {
          setSystems(json.systems)

          // Gather granted programs
          const granted = new Set<string>()
          json.systems.forEach((sys: SystemGroup) => {
            sys.programs.forEach((p: ProgramItem) => {
              if (p.is_granted) granted.add(p.program_code)
            })
          })
          setSelectedPrograms(granted)

          // Expand systems that have granted programs by default
          const exp = new Set<string>()
          json.systems.forEach((sys: SystemGroup) => {
            if (sys.programs.some((p: ProgramItem) => p.is_granted)) {
              exp.add(sys.system_code)
            }
          })
          setExpandedSystems(exp)
        }
        if (json.branches && json.branches.length > 0) {
          setSelectedBranches(json.branches)
        } else {
          setSelectedBranches(["00"])
        }
      }
    } catch (err) {
      console.error("Failed to fetch permissions:", err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (selectedUser) {
      fetchPermissions(selectedUser)
    }
  }, [selectedUser])

  // Toggle program selection
  const toggleProgram = (code: string) => {
    setSelectedPrograms((prev) => {
      const next = new Set(prev)
      if (next.has(code)) {
        next.delete(code)
      } else {
        next.add(code)
      }
      return next
    })
  }

  // Toggle system collapse
  const toggleSystemExpand = (sysCode: string) => {
    setExpandedSystems((prev) => {
      const next = new Set(prev)
      if (next.has(sysCode)) {
        next.delete(sysCode)
      } else {
        next.add(sysCode)
      }
      return next
    })
  }

  // Toggle all programs in a system
  const toggleSystemAll = (sys: SystemGroup) => {
    const allSelected = sys.programs.every((p) => selectedPrograms.has(p.program_code))
    setSelectedPrograms((prev) => {
      const next = new Set(prev)
      sys.programs.forEach((p) => {
        if (allSelected) {
          next.delete(p.program_code)
        } else {
          next.add(p.program_code)
        }
      })
      return next
    })
  }

  // Select / Deselect All
  const handleSelectAll = () => {
    const all = new Set<string>()
    systems.forEach((s) => s.programs.forEach((p) => all.add(p.program_code)))
    setSelectedPrograms(all)
  }

  const handleDeselectAll = () => {
    setSelectedPrograms(new Set())
  }

  // Save permissions
  const handleSave = async () => {
    if (!selectedUser) return
    setSaving(true)
    setMessage(null)

    try {
      const res = await fetch(`${apiUrl}/api/v1/aut/users/${encodeURIComponent(selectedUser)}/permissions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          programs: Array.from(selectedPrograms),
          branches: selectedBranches,
        }),
      })
      const json = await res.json()
      if (res.ok && json.success) {
        setMessage({ text: json.message || "บันทึกกำหนดสิทธิ์เรียบร้อยแล้ว", type: "success" })
        fetchPermissions(selectedUser)
      } else {
        setMessage({ text: json.detail || json.error || "เกิดข้อผิดพลาดในการบันทึก", type: "error" })
      }
    } catch (err) {
      setMessage({ text: "ไม่สามารถเชื่อมต่อกับเซิร์ฟเวอร์ได้", type: "error" })
    } finally {
      setSaving(false)
    }
  }

  // Filtered systems based on search
  const filteredSystems = systems
    .map((sys) => {
      const matchingPrograms = sys.programs.filter(
        (p) =>
          p.program_code.toLowerCase().includes(searchTerm.toLowerCase()) ||
          p.program_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
          sys.system_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
          sys.system_code.toLowerCase().includes(searchTerm.toLowerCase())
      )
      return {
        ...sys,
        programs: matchingPrograms,
      }
    })
    .filter((sys) => sys.programs.length > 0)

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto pb-24">
      {/* ── Top Header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div className="flex items-center gap-3">
          <Link href="/security">
            <Button variant="ghost" size="sm" className="h-8 w-8 p-0 text-slate-500 hover:text-slate-900">
              <ArrowLeft className="h-4 w-4" />
            </Button>
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 border border-indigo-300">
                AUT020C
              </span>
              <h1 className="text-xl font-bold text-slate-900">
                บันทึกสิทธิการใช้ระบบงาน ภายใต้รหัสผู้ใช้ (Maintain Security in System)
              </h1>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              กำหนดสิทธิ์เข้าถึงรายระบบงานและโปรแกรม AS/400 • Library ISZLIB/AUTSRC (BIKSEC + BIKAUT)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            onClick={handleSave}
            disabled={saving || !selectedUser}
            className="h-8 text-xs bg-indigo-600 hover:bg-indigo-700 text-white font-medium shadow-sm"
          >
            <Save className="h-3.5 w-3.5 mr-1.5" />
            {saving ? "กำลังบันทึก..." : "บันทึกสิทธิ์ (Save Permissions)"}
          </Button>
        </div>
      </div>

      {/* ── Alert Messages ── */}
      {message && (
        <div
          className={`p-3 rounded-lg border text-xs flex items-center gap-2 ${
            message.type === "success"
              ? "bg-emerald-50 text-emerald-800 border-emerald-200"
              : "bg-red-50 text-red-800 border-red-200"
          }`}
        >
          {message.type === "success" ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 text-red-600 shrink-0" />
          )}
          <span>{message.text}</span>
        </div>
      )}

      {/* ── User & Branch Selector Controls ── */}
      <Card className="border-slate-200 shadow-sm bg-gradient-to-br from-white to-slate-50/50">
        <CardContent className="p-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 items-end">
            {/* User Dropdown */}
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                เลือกรหัสผู้ใช้งาน (Select User) *
              </label>
              <select
                value={selectedUser}
                onChange={(e) => setSelectedUser(e.target.value)}
                className="w-full h-9 text-xs rounded-md border border-slate-300 bg-white px-3 font-mono font-bold text-red-700 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              >
                {users.map((u) => (
                  <option key={u.user_id} value={u.user_id}>
                    {u.user_id} — {u.description} ({u.level === "1" ? "Admin" : "User"})
                  </option>
                ))}
              </select>
            </div>

            {/* Authorized Branches */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                สาขาที่อนุญาต (Branches)
              </label>
              <div className="flex items-center gap-2 h-9">
                {["00", "01", "02"].map((brn) => {
                  const isChecked = selectedBranches.includes(brn)
                  return (
                    <button
                      key={brn}
                      type="button"
                      onClick={() => {
                        setSelectedBranches((prev) =>
                          prev.includes(brn) ? prev.filter((b) => b !== brn) : [...prev, brn]
                        )
                      }}
                      className={`px-2.5 py-1 rounded text-xs font-mono font-semibold border transition-all ${
                        isChecked
                          ? "bg-indigo-100 text-indigo-800 border-indigo-300"
                          : "bg-white text-slate-500 border-slate-300 hover:bg-slate-50"
                      }`}
                    >
                      สาขา {brn}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Quick Summary Badge */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                สถานะสิทธิ์ปัจจุบัน
              </label>
              <div className="h-9 flex items-center">
                <Badge variant="outline" className="bg-indigo-50 text-indigo-700 border-indigo-200 text-xs px-2.5 py-1 font-mono font-bold">
                  {selectedPrograms.size} โปรแกรมที่เปิดสิทธิ์
                </Badge>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* ── Search & Bulk Actions Bar ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <Input
            type="text"
            placeholder="ค้นหารหัสโปรแกรมหรือชื่อระบบ..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="h-8 pl-8 text-xs bg-white border-slate-300"
          />
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleSelectAll}
            className="h-8 text-xs border-slate-300 hover:bg-slate-50 text-slate-700"
          >
            <CheckSquare className="h-3.5 w-3.5 mr-1 text-emerald-600" />
            เลือกทั้งหมด ({systems.reduce((acc, s) => acc + s.programs.length, 0)})
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleDeselectAll}
            className="h-8 text-xs border-slate-300 hover:bg-slate-50 text-slate-700"
          >
            <Square className="h-3.5 w-3.5 mr-1 text-slate-400" />
            ยกเลิกทั้งหมด
          </Button>
        </div>
      </div>

      {/* ── Systems & Programs Accordion List ── */}
      <div className="space-y-3">
        {loading ? (
          <Card className="border-slate-200 p-12 text-center text-slate-400">
            <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2 text-indigo-500" />
            กำลังโหลดชุดรหัสโปรแกรมทั้งหมดจาก AS/400 BIKAUT...
          </Card>
        ) : filteredSystems.length === 0 ? (
          <Card className="border-slate-200 p-8 text-center text-slate-400">
            ไม่พบระบบหรือโปรแกรมที่ตรงกับการค้นหา
          </Card>
        ) : (
          filteredSystems.map((sys) => {
            const isExpanded = expandedSystems.has(sys.system_code)
            const allSelected = sys.programs.every((p) => selectedPrograms.has(p.program_code))
            const someSelected =
              !allSelected && sys.programs.some((p) => selectedPrograms.has(p.program_code))
            const selectedInSys = sys.programs.filter((p) => selectedPrograms.has(p.program_code)).length

            return (
              <Card key={sys.system_code} className="border-slate-200 shadow-xs overflow-hidden">
                {/* System Header */}
                <div
                  className={`p-3 flex items-center justify-between cursor-pointer transition-colors border-b ${
                    isExpanded ? "bg-slate-100/80 border-slate-200" : "bg-white border-transparent hover:bg-slate-50"
                  }`}
                  onClick={() => toggleSystemExpand(sys.system_code)}
                >
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      className="text-slate-400 hover:text-slate-600"
                    >
                      {isExpanded ? (
                        <ChevronDown className="h-4 w-4" />
                      ) : (
                        <ChevronRight className="h-4 w-4" />
                      )}
                    </button>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-slate-200 text-slate-800">
                          {sys.system_code}
                        </span>
                        <h3 className="text-xs font-bold text-slate-900">
                          {sys.system_name}
                        </h3>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3" onClick={(e) => e.stopPropagation()}>
                    <Badge
                      variant="outline"
                      className={`text-[10px] font-mono ${
                        selectedInSys > 0
                          ? "bg-indigo-50 text-indigo-700 border-indigo-200"
                          : "bg-slate-50 text-slate-500 border-slate-200"
                      }`}
                    >
                      {selectedInSys}/{sys.programs.length} โปรแกรม
                    </Badge>

                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => toggleSystemAll(sys)}
                      className="h-6 px-2 text-[11px] text-slate-600 hover:text-indigo-600"
                    >
                      {allSelected ? "ยกเลิกทั้งระบบ" : "เลือกทั้งระบบ"}
                    </Button>
                  </div>
                </div>

                {/* Programs Checklist */}
                {isExpanded && (
                  <CardContent className="p-3 bg-slate-50/40 divide-y divide-slate-100">
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                      {sys.programs.map((prog) => {
                        const isChecked = selectedPrograms.has(prog.program_code)
                        return (
                          <div
                            key={prog.program_code}
                            onClick={() => toggleProgram(prog.program_code)}
                            className={`p-2 rounded-md border text-xs cursor-pointer flex items-center justify-between transition-all ${
                              isChecked
                                ? "bg-indigo-50/70 border-indigo-200 text-indigo-900"
                                : "bg-white border-slate-200 text-slate-700 hover:border-slate-300"
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0 pr-1">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => {}} // handled by parent div
                                className="rounded text-indigo-600 focus:ring-indigo-500 h-3.5 w-3.5"
                              />
                              <div className="truncate">
                                <span className="font-mono font-bold text-[11px] mr-1.5 text-slate-900">
                                  {prog.program_code}
                                </span>
                                <span className="text-[11px] text-slate-600 truncate">
                                  {prog.program_name}
                                </span>
                              </div>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </CardContent>
                )}
              </Card>
            )
          })
        )}
      </div>

      {/* ── Sticky Bottom Action Bar ── */}
      <div className="fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-sm border-t border-slate-200 px-6 py-3 shadow-lg">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs text-slate-700">
            <span>ผู้ใช้งาน: <strong className="font-mono text-red-700">{selectedUser}</strong></span>
            <span>•</span>
            <span>เปิดสิทธิ์ทั้งหมด: <strong className="font-mono text-indigo-700 font-bold">{selectedPrograms.size}</strong> โปรแกรม</span>
          </div>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              onClick={handleSave}
              disabled={saving || !selectedUser}
              className="h-8 text-xs bg-indigo-600 hover:bg-indigo-700 text-white font-medium shadow-sm"
            >
              <Save className="h-3.5 w-3.5 mr-1.5" />
              {saving ? "กำลังบันทึก..." : "บันทึกสิทธิ์ (Save Permissions)"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}

export default function AUT020CPage() {
  return (
    <Suspense fallback={<div className="p-6 text-xs text-slate-400">กำลังโหลดข้อมูลสิทธิ์...</div>}>
      <AUT020CContent />
    </Suspense>
  )
}

