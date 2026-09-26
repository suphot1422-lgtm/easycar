"use client"

import { useState, useEffect } from "react"
import Link from "next/link"
import { ArrowLeft, Layers, Plus, Search, RefreshCw, CheckCircle2, AlertCircle, Save, Folder } from "lucide-react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { as400SortCompare } from "@/lib/utils"

interface ProgramItem {
  program_code: string
  program_name: string
  format_type: string
}

interface SystemMaster {
  system_code: string
  system_name: string
  programs: ProgramItem[]
}

export default function AUTM01CPage() {
  const [systems, setSystems] = useState<SystemMaster[]>([])
  const [loading, setLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState("")
  const [selectedSystem, setSelectedSystem] = useState<string>("ALL")
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<{ text: string; type: "success" | "error" } | null>(null)

  // Form states for adding new program
  const [sysCode, setSysCode] = useState("AUT")
  const [sysName, setSysName] = useState("Automatic Security")
  const [pgmCode, setPgmCode] = useState("")
  const [pgmName, setPgmName] = useState("")

  const apiUrl = process.env.NEXT_PUBLIC_API_URL || "https://opensoft.aimar.cloud"

  const fetchSystems = async () => {
    setLoading(true)
    try {
      const res = await fetch(`${apiUrl}/api/v1/aut/systems`)
      if (res.ok) {
        const json = await res.json()
        if (json.systems) setSystems(json.systems)
      }
    } catch (err) {
      console.error("Failed to load systems:", err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchSystems()
  }, [])

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!sysCode.trim() || !pgmCode.trim()) {
      setMessage({ text: "กรุณาระบุรหัสระบบงานและรหัสโปรแกรม", type: "error" })
      return
    }

    setSaving(true)
    setMessage(null)

    try {
      const res = await fetch(`${apiUrl}/api/v1/aut/systems`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          system_code: sysCode.trim().toUpperCase(),
          system_name: sysName.trim(),
          program_code: pgmCode.trim().toUpperCase(),
          program_name: pgmName.trim(),
        }),
      })
      const json = await res.json()
      if (res.ok && json.success) {
        setMessage({ text: json.message || "เพิ่มโปรแกรมเรียบร้อยแล้ว", type: "success" })
        setPgmCode("")
        setPgmName("")
        fetchSystems()
      } else {
        setMessage({ text: json.detail || json.error || "เกิดข้อผิดพลาดในการเพิ่มโปรแกรม", type: "error" })
      }
    } catch (err) {
      setMessage({ text: "ไม่สามารถเชื่อมต่อกับเซิร์ฟเวอร์ได้", type: "error" })
    } finally {
      setSaving(false)
    }
  }

  // Filtered systems & programs
  const filteredSystems = systems
    .filter((s) => selectedSystem === "ALL" || s.system_code === selectedSystem)
    .map((s) => {
      const progs = s.programs.filter(
        (p) =>
          p.program_code.toLowerCase().includes(searchTerm.toLowerCase()) ||
          p.program_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
          s.system_name.toLowerCase().includes(searchTerm.toLowerCase())
      )
      return { ...s, programs: progs }
    })
    .filter((s) => s.programs.length > 0)
    .sort((a, b) => as400SortCompare(a.system_code, b.system_code))

  const totalProgramsCount = systems.reduce((acc, s) => acc + s.programs.length, 0)

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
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
              <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-blue-100 text-blue-800 border border-blue-300">
                AUTM01C
              </span>
              <h1 className="text-xl font-bold text-slate-900">
                บันทึกแฟ้มข้อมูลชุดรหัสโปรแกรมภายใต้ระบบงาน (Maintain Systems & Programs Master)
              </h1>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              สารบบรหัสระบบงาน 26 ระบบ และรายการโปรแกรม AS/400 ทั้งหมด • Library ISZLIB/AUTSRC (BIKAUT)
            </p>
          </div>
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

      {/* ── Add Program Form Card ── */}
      <Card className="border-slate-200 shadow-sm bg-gradient-to-br from-white to-slate-50/50">
        <CardHeader className="pb-3 border-b border-slate-100">
          <CardTitle className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Plus className="h-4 w-4 text-blue-600" />
            เพิ่มรหัสโปรแกรมใหม่ในสารบบ (Add Program to BIKAUT)
          </CardTitle>
          <CardDescription className="text-xs text-slate-500 mt-0.5">
            ระบุรหัสระบบงาน รหัสโปรแกรม และชื่อโปรแกรมภาษาไทย
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-4">
          <form onSubmit={handleCreate} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  รหัสระบบงาน (System Code) *
                </label>
                <Input
                  type="text"
                  maxLength={3}
                  value={sysCode}
                  onChange={(e) => setSysCode(e.target.value.toUpperCase())}
                  className="h-8 font-mono text-xs uppercase bg-white border-slate-300"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  ชื่อระบบงาน (System Name) *
                </label>
                <Input
                  type="text"
                  maxLength={50}
                  value={sysName}
                  onChange={(e) => setSysName(e.target.value)}
                  className="h-8 text-xs bg-white border-slate-300"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  รหัสโปรแกรม (Program Code) *
                </label>
                <Input
                  type="text"
                  maxLength={10}
                  value={pgmCode}
                  onChange={(e) => setPgmCode(e.target.value.toUpperCase())}
                  className="h-8 font-mono text-xs uppercase bg-white border-slate-300"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  ชื่อโปรแกรมภาษาไทย (Program Name) *
                </label>
                <Input
                  type="text"
                  maxLength={50}
                  value={pgmName}
                  onChange={(e) => setPgmName(e.target.value)}
                  className="h-8 text-xs bg-white border-slate-300"
                  required
                />
              </div>
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-100">
              <Button
                type="submit"
                size="sm"
                disabled={saving}
                className="h-8 text-xs bg-blue-600 hover:bg-blue-700 text-white font-medium shadow-sm"
              >
                <Save className="h-3.5 w-3.5 mr-1.5" />
                {saving ? "กำลังบันทึก..." : "เพิ่มโปรแกรมในสารบบ"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* ── Search & Filter Controls ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <select
            value={selectedSystem}
            onChange={(e) => setSelectedSystem(e.target.value)}
            className="h-8 text-xs rounded-md border border-slate-300 bg-white px-2.5 text-slate-700 focus:outline-none focus:ring-1 focus:ring-blue-500 font-mono"
          >
            <option value="ALL">ทุกระบบงาน ({systems.length} ระบบ)</option>
            {systems.map((s) => (
              <option key={s.system_code} value={s.system_code}>
                {s.system_code} — {s.system_name} ({s.programs.length})
              </option>
            ))}
          </select>

          <Badge variant="outline" className="text-xs bg-white text-slate-700 font-mono">
            {totalProgramsCount} รายการโปรแกรม
          </Badge>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <Input
            type="text"
            placeholder="ค้นหารหัสโปรแกรมหรือชื่อ..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="h-8 pl-8 text-xs bg-white border-slate-300"
          />
        </div>
      </div>

      {/* ── Master List Grid ── */}
      <div className="space-y-4">
        {loading ? (
          <Card className="border-slate-200 p-12 text-center text-slate-400">
            <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2 text-blue-500" />
            กำลังโหลดสารบบโปรแกรมจาก AS/400 BIKAUT...
          </Card>
        ) : filteredSystems.length === 0 ? (
          <Card className="border-slate-200 p-8 text-center text-slate-400">
            ไม่พบข้อมูลโปรแกรมที่ตรงกับการค้นหา
          </Card>
        ) : (
          filteredSystems.map((sys) => (
            <Card key={sys.system_code} className="border-slate-200 shadow-xs overflow-hidden">
              <CardHeader className="py-2.5 px-4 bg-slate-100/75 border-b border-slate-200">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-blue-100 text-blue-800 border border-blue-200">
                      {sys.system_code}
                    </span>
                    <h3 className="text-xs font-bold text-slate-900">
                      {sys.system_name}
                    </h3>
                  </div>
                  <Badge variant="outline" className="text-[11px] font-mono bg-white text-slate-600">
                    {sys.programs.length} โปรแกรม
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="p-0">
                <table className="w-full text-xs text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold h-7">
                      <th className="py-1 px-3 w-12 text-center">ลำดับ</th>
                      <th className="py-1 px-3 w-40">รหัสโปรแกรม (PGMAUT)</th>
                      <th className="py-1 px-3">ชื่อโปรแกรม (PNMAUT)</th>
                      <th className="py-1 px-3 w-28 text-center">Format</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {sys.programs.map((prog, idx) => (
                      <tr key={prog.program_code} className="hover:bg-slate-50/70 transition-colors h-8">
                        <td className="py-1 px-3 text-center text-slate-400 font-mono">{idx + 1}</td>
                        <td className="py-1 px-3 font-mono font-bold text-red-700">{prog.program_code}</td>
                        <td className="py-1 px-3 text-slate-800">{prog.program_name}</td>
                        <td className="py-1 px-3 text-center font-mono text-slate-500">{prog.format_type}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  )
}
