"use client"

import { useState, useEffect } from "react"
import Link from "next/link"
import { 
  ShieldCheck, 
  Users, 
  Layers, 
  Key, 
  Copy, 
  Trash2, 
  UserCheck, 
  Search, 
  Plus, 
  ArrowRight, 
  Sliders, 
  ExternalLink,
  RefreshCw,
  CheckCircle2,
  Lock,
  Building2,
  DollarSign,
  Eye,
  EyeOff
} from "lucide-react"
import { useVisibleSystems, setKickbackVisibility } from "@/lib/system-visibility"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { as400SortCompare } from "@/lib/utils"

interface UserRecord {
  user_id: string
  description: string
  level: string
  level_label: string
  company_code: string
  branch_code: string
  department_code: string
  max_approval_amount: number
  programs_count: number
  systems_count: number
  status: string
}

interface SecurityKPIs {
  total_users: number
  admin_users: number
  total_systems: number
  total_programs: number
  total_assignments: number
}

const PROGRAM_LIST = [
  {
    code: "AUTM01C",
    name: "บันทึกแฟ้มข้อมูลชุดรหัสโปรแกรมภายใต้ระบบงาน",
    desc: "กำหนดรหัสระบบงานหลัก 26 ระบบ และรายการโปรแกรม AS/400 ทั้งหมด (BIKAUT)",
    href: "/security/autm01c",
    icon: Layers,
    color: "text-blue-600 bg-blue-50 border-blue-200",
  },
  {
    code: "AUT010C",
    name: "บันทึกข้อมูลรหัสผู้ใช้งาน",
    desc: "ลงทะเบียนผู้ใช้ใหม่ กำหนดระดับสิทธิ์ ระบุสังกัดบริษัท/สาขา/แผนก (BIKPAS)",
    href: "/security/aut010c",
    icon: Users,
    color: "text-emerald-600 bg-emerald-50 border-emerald-200",
  },
  {
    code: "AUT020C",
    name: "บันทึกสิทธิการใช้ระบบงาน ภายใต้รหัสผู้ใช้",
    desc: "กำหนดและเปิด-ปิดสิทธิ์การเข้าถึงรายระบบงานและโปรแกรมสำหรับผู้ใช้ (BIKSEC)",
    href: "/security/aut020c",
    icon: UserCheck,
    color: "text-indigo-600 bg-indigo-50 border-indigo-200",
  },
  {
    code: "AUT030C",
    name: "ลบข้อมูลรหัสผู้ใช้งาน",
    desc: "ลบรหัสผู้ใช้ออกจากระบบ พร้อมถอนสิทธิ์การใช้งานทั้งหมด (DLTUSRPRF)",
    href: "/security/aut030c",
    icon: Trash2,
    color: "text-rose-600 bg-rose-50 border-rose-200",
  },
  {
    code: "AUT040C",
    name: "บันทึกเปลี่ยนแปลง Password ของรหัสผู้ใช้งาน",
    desc: "เปลี่ยนรหัสผ่านสำหรับผู้ใช้งานรายบุคคลตามมาตรฐานความปลอดภัย (CHGUSRPRF)",
    href: "/security/aut040c",
    icon: Key,
    color: "text-amber-600 bg-amber-50 border-amber-200",
  },
  {
    code: "AUT050C",
    name: "บันทึกสิทธิวงเงินการอนุมัติจ่าย ในระบบจ่ายเงิน",
    desc: "กำหนดวงเงินอนุมัติเอกสารจ่ายเงินตามระดับสิทธิ์และประเภทค่าใช้จ่าย (BIKPAS)",
    href: "/security/aut050c",
    icon: DollarSign,
    color: "text-teal-600 bg-teal-50 border-teal-200",
  },
  {
    code: "AUT060C",
    name: "คัดลอกสิทธิการใช้ระบบงานของรหัสผู้ใช้",
    desc: "คัดลอกชุดสิทธิ์โปรแกรมและสาขาทั้งหมดจากผู้ใช้ต้นทางไปยังผู้ใช้ปลายทาง",
    href: "/security/aut060c",
    icon: Copy,
    color: "text-violet-600 bg-violet-50 border-violet-200",
  },
]

export default function SecurityHubPage() {
  const [kpis, setKpis] = useState<SecurityKPIs>({
    total_users: 5,
    admin_users: 4,
    total_systems: 26,
    total_programs: 475,
    total_assignments: 560,
  })
  const [users, setUsers] = useState<UserRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState("")
  const [levelFilter, setLevelFilter] = useState("ALL")
  const { visibleSystems, kickbackVisible } = useVisibleSystems()
  const [togglingKb, setTogglingKb] = useState(false)

  const handleToggleKickback = async () => {
    setTogglingKb(true)
    try {
      await setKickbackVisibility(!kickbackVisible)
    } catch (e) {
      console.error(e)
    } finally {
      setTogglingKb(false)
    }
  }

  const apiUrl = process.env.NEXT_PUBLIC_API_URL || "https://opensoft.aimar.cloud"

  const fetchData = async () => {
    setLoading(true)
    try {
      // 1. Fetch KPIs
      const kpiRes = await fetch(`${apiUrl}/api/v1/aut/summary`)
      if (kpiRes.ok) {
        const kpiJson = await kpiRes.json()
        if (kpiJson.kpis) setKpis(kpiJson.kpis)
      }

      // 2. Fetch Users
      const usersRes = await fetch(`${apiUrl}/api/v1/aut/users?limit=100`)
      if (usersRes.ok) {
        const usersJson = await usersRes.json()
        if (usersJson.items) setUsers(usersJson.items)
      }
    } catch (err) {
      console.error("Failed to load security data:", err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchData()
  }, [])

  // Filter and sort users
  const filteredUsers = users
    .filter((u) => {
      const matchSearch =
        u.user_id.toLowerCase().includes(searchTerm.toLowerCase()) ||
        u.description.toLowerCase().includes(searchTerm.toLowerCase())
      const matchLevel = levelFilter === "ALL" || u.level === levelFilter
      return matchSearch && matchLevel
    })
    .sort((a, b) => as400SortCompare(a.user_id, b.user_id))

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* ── Header ── */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-slate-900 text-rose-400 flex items-center justify-center shadow-md">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold text-slate-900 tracking-tight">
                ระบบกำหนดสิทธิผู้ใช้และความปลอดภัย (Security & Authorization)
              </h1>
              <Badge variant="outline" className="bg-rose-50 text-rose-700 border-rose-200 text-[11px] font-mono">
                System 18 • AUTSRC
              </Badge>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              ศูนย์กลางควบคุมทะเบียนผู้ใช้, สิทธิ์รายระบบงาน (26 ระบบ), วงเงินอนุมัติจ่าย และความปลอดภัยตามมาตรฐาน IBM AS/400
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={fetchData}
            disabled={loading}
            className="h-8 text-xs border-slate-300 hover:bg-slate-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${loading ? "animate-spin" : ""}`} />
            รีเฟรช
          </Button>
          <Link href="/security/aut010c">
            <Button size="sm" className="h-8 text-xs bg-rose-600 hover:bg-rose-700 text-white font-medium shadow-sm">
              <Plus className="h-3.5 w-3.5 mr-1.5" />
              เพิ่มผู้ใช้งานใหม่ (AUT010C)
            </Button>
          </Link>
        </div>
      </div>

      {/* ── KPI Cards ── */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="border-slate-200 shadow-sm bg-gradient-to-br from-white to-slate-50">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">ผู้ใช้งานในระบบ (Total Users)</p>
              <h3 className="text-2xl font-bold text-slate-900 mt-1 font-mono">{kpis.total_users}</h3>
              <p className="text-[11px] text-emerald-600 mt-0.5 font-medium flex items-center gap-1">
                <CheckCircle2 className="h-3 w-3" /> ใช้งานอยู่ทั้งหมด
              </p>
            </div>
            <div className="p-3 bg-blue-50 text-blue-600 rounded-xl border border-blue-100">
              <Users className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200 shadow-sm bg-gradient-to-br from-white to-slate-50">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">ระบบงานหลัก (Active Systems)</p>
              <h3 className="text-2xl font-bold text-slate-900 mt-1 font-mono">{kpis.total_systems}</h3>
              <p className="text-[11px] text-slate-500 mt-0.5">ครอบคลุม {visibleSystems.length} ระบบหลัก</p>
            </div>
            <div className="p-3 bg-emerald-50 text-emerald-600 rounded-xl border border-emerald-100">
              <Layers className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200 shadow-sm bg-gradient-to-br from-white to-slate-50">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">โปรแกรมในสารบบ (Total Programs)</p>
              <h3 className="text-2xl font-bold text-indigo-700 mt-1 font-mono">{kpis.total_programs}</h3>
              <p className="text-[11px] text-indigo-600 mt-0.5 font-medium">{kpis.total_assignments} สิทธิ์ที่เปิดใช้</p>
            </div>
            <div className="p-3 bg-indigo-50 text-indigo-600 rounded-xl border border-indigo-100">
              <UserCheck className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200 shadow-sm bg-gradient-to-br from-white to-slate-50">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">สิทธิ์ระดับ 1 (Special / Admin)</p>
              <h3 className="text-2xl font-bold text-rose-600 mt-1 font-mono">{kpis.admin_users}</h3>
              <p className="text-[11px] text-rose-600 mt-0.5 font-medium">ผู้ดูแลระบบสูงสุด</p>
            </div>
            <div className="p-3 bg-rose-50 text-rose-600 rounded-xl border border-rose-100">
              <Lock className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* ── Per-Company Optional System Visibility ── */}
      <Card className="border-slate-200 shadow-sm">
        <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-lg bg-amber-50 text-amber-600 border border-amber-200">
              {kickbackVisible ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
            </div>
            <div>
              <h4 className="text-xs font-bold text-slate-900">การแสดงผลระบบเสริมตามบริษัท — ระบบเงินจ่ายคืน</h4>
              <p className="text-[11px] text-slate-500 mt-0.5">
                บริษัทที่ใช้งานระบบเงินจ่ายคืนสามารถเปิดแสดงไว้ที่ท้ายเมนู ส่วนบริษัทที่ไม่ได้ใช้งานสามารถกดซ่อนไว้ได้
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <Badge className={kickbackVisible ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-slate-100 text-slate-600 border-slate-200"} variant="outline">
              {kickbackVisible ? "กำลังแสดงในเมนู" : "ซ่อนไว้"}
            </Badge>
            <Button
              size="sm"
              variant={kickbackVisible ? "outline" : "default"}
              disabled={togglingKb}
              onClick={handleToggleKickback}
              className="h-7 text-xs font-semibold"
            >
              {togglingKb ? "กำลังบันทึก..." : kickbackVisible ? "ซ่อนระบบเงินจ่ายคืน" : "เปิดแสดงระบบเงินจ่ายคืน"}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* ── Category & Program List ── */}
      <Card className="border-slate-200 shadow-sm">
        <CardHeader className="pb-3 border-b border-slate-100 bg-slate-50/50">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Sliders className="h-4 w-4 text-rose-600" />
                หมวดที่ 1: บันทึกข้อมูลและกำหนดสิทธิ์ผู้ใช้งาน (User & Security Administration — 7 รายการ)
              </CardTitle>
              <CardDescription className="text-xs text-slate-500 mt-0.5">
                โปรแกรมระบบความปลอดภัยตามโครงสร้าง IBM AS/400 (AUT010C - AUT060C, AUTM01C)
              </CardDescription>
            </div>
            <Badge variant="outline" className="text-xs bg-white text-slate-700 font-mono">
              7 Programs
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="p-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {PROGRAM_LIST.map((prog) => {
              const Icon = prog.icon
              return (
                <Link
                  key={prog.code}
                  href={prog.href}
                  className="p-3 rounded-lg border border-slate-200 hover:border-rose-300 hover:bg-rose-50/30 transition-all group flex flex-col justify-between bg-white shadow-xs"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 group-hover:border-rose-300 group-hover:bg-rose-100 group-hover:text-rose-800">
                        {prog.code}
                      </span>
                      <div className={`p-1.5 rounded-md border ${prog.color}`}>
                        <Icon className="h-3.5 w-3.5" />
                      </div>
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-slate-900 group-hover:text-rose-600 transition-colors line-clamp-1">
                        {prog.name}
                      </h4>
                      <p className="text-[11px] text-slate-500 mt-1 line-clamp-2 leading-relaxed">
                        {prog.desc}
                      </p>
                    </div>
                  </div>
                  <div className="pt-3 mt-2 border-t border-slate-100 flex items-center justify-between text-[11px] font-medium text-slate-600 group-hover:text-rose-600">
                    <span>เปิดโปรแกรม</span>
                    <ArrowRight className="h-3 w-3 group-hover:translate-x-0.5 transition-transform" />
                  </div>
                </Link>
              )
            })}
          </div>
        </CardContent>
      </Card>

      {/* ── Live User Accounts Table (BIKPAS + BIKSEC) ── */}
      <Card className="border-slate-200 shadow-sm">
        <CardHeader className="pb-3 border-b border-slate-100 bg-slate-50/50">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <CardTitle className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Users className="h-4 w-4 text-blue-600" />
                ทะเบียนบัญชีผู้ใช้งานในระบบ (Live User Directory — BIKPAS)
              </CardTitle>
              <CardDescription className="text-xs text-slate-500 mt-0.5">
                รายชื่อผู้ใช้งาน ระดับสิทธิ์ และจำนวนโปรแกรมที่ได้รับอนุญาตจริงในฐานข้อมูล PostgreSQL
              </CardDescription>
            </div>

            <div className="flex items-center gap-2">
              <div className="relative w-48 sm:w-64">
                <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <Input
                  type="text"
                  placeholder="ค้นหารหัสผู้ใช้หรือชื่อ..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="h-8 pl-8 text-xs bg-white border-slate-300"
                />
              </div>

              <select
                value={levelFilter}
                onChange={(e) => setLevelFilter(e.target.value)}
                className="h-8 text-xs rounded-md border border-slate-300 bg-white px-2.5 text-slate-700 focus:outline-none focus:ring-1 focus:ring-rose-500"
              >
                <option value="ALL">ระดับสิทธิ์ทั้งหมด</option>
                <option value="1">1 — Special (Admin)</option>
                <option value="2">2 — Special/Expense</option>
                <option value="3">3 — Normal User</option>
              </select>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="bg-slate-100/75 border-b border-slate-200 text-slate-700 font-semibold h-8">
                  <th className="py-1 px-3 w-12 text-center">ลำดับ</th>
                  <th className="py-1 px-3">รหัสผู้ใช้ (User-Id)</th>
                  <th className="py-1 px-3">ชื่อ / คำอธิบายอ้างอิง (Reference)</th>
                  <th className="py-1 px-3 text-center">ระดับสิทธิ์ (Level)</th>
                  <th className="py-1 px-3 text-center">บริษัท / สาขา / แผนก</th>
                  <th className="py-1 px-3 text-right">วงเงินอนุมัติสูงสุด (฿)</th>
                  <th className="py-1 px-3 text-center">สิทธิ์โปรแกรม (BIKSEC)</th>
                  <th className="py-1 px-3 text-center">สถานะ</th>
                  <th className="py-1 px-3 text-center w-48">การจัดการ (Actions)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={9} className="py-8 text-center text-slate-400">
                      <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-rose-500" />
                      กำลังโหลดข้อมูลผู้ใช้งาน AS/400...
                    </td>
                  </tr>
                ) : filteredUsers.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-8 text-center text-slate-400">
                      ไม่พบข้อมูลผู้ใช้งานที่ตรงกับเงื่อนไขการค้นหา
                    </td>
                  </tr>
                ) : (
                  filteredUsers.map((user, idx) => (
                    <tr
                      key={user.user_id}
                      className="hover:bg-slate-50/80 transition-colors h-9"
                    >
                      <td className="py-1 px-3 text-center text-slate-400 font-mono">
                        {idx + 1}
                      </td>
                      <td className="py-1 px-3 font-mono font-bold text-red-700">
                        {user.user_id}
                      </td>
                      <td className="py-1 px-3 text-slate-800 font-medium">
                        {user.description}
                      </td>
                      <td className="py-1 px-3 text-center">
                        <Badge
                          variant="outline"
                          className={
                            user.level === "1"
                              ? "bg-rose-50 text-rose-700 border-rose-200 text-[10px]"
                              : user.level === "2"
                              ? "bg-amber-50 text-amber-700 border-amber-200 text-[10px]"
                              : "bg-slate-50 text-slate-700 border-slate-200 text-[10px]"
                          }
                        >
                          {user.level_label}
                        </Badge>
                      </td>
                      <td className="py-1 px-3 text-center font-mono text-slate-600">
                        {user.company_code}/{user.branch_code}/{user.department_code}
                      </td>
                      <td className="py-1 px-3 text-right font-mono font-medium text-slate-900">
                        {user.max_approval_amount > 0 ? (
                          `฿${user.max_approval_amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}`
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                      <td className="py-1 px-3 text-center">
                        <span className="inline-flex items-center gap-1 font-mono font-bold text-indigo-700 bg-indigo-50 border border-indigo-100 px-2 py-0.5 rounded text-[11px]">
                          {user.programs_count} โปรแกรม
                        </span>
                      </td>
                      <td className="py-1 px-3 text-center">
                        <Badge
                          variant="outline"
                          className={
                            user.status === "ACTIVE"
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px]"
                              : "bg-red-50 text-red-700 border-red-200 text-[10px]"
                          }
                        >
                          {user.status}
                        </Badge>
                      </td>
                      <td className="py-1 px-3 text-center">
                        <div className="flex items-center justify-center gap-1">
                          <Link href={`/security/aut020c?user=${encodeURIComponent(user.user_id)}`}>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 px-2 text-[11px] text-indigo-600 hover:text-indigo-800 hover:bg-indigo-50"
                              title="กำหนดสิทธิ์ (AUT020C)"
                            >
                              <UserCheck className="h-3.5 w-3.5 mr-1" />
                              สิทธิ์
                            </Button>
                          </Link>
                          <Link href={`/security/aut050c?user=${encodeURIComponent(user.user_id)}`}>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 px-2 text-[11px] text-teal-600 hover:text-teal-800 hover:bg-teal-50"
                              title="วงเงินอนุมัติ (AUT050C)"
                            >
                              <DollarSign className="h-3.5 w-3.5 mr-1" />
                              วงเงิน
                            </Button>
                          </Link>
                          <Link href={`/security/aut040c?user=${encodeURIComponent(user.user_id)}`}>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 px-2 text-[11px] text-amber-600 hover:text-amber-800 hover:bg-amber-50"
                              title="เปลี่ยนรหัสผ่าน (AUT040C)"
                            >
                              <Key className="h-3.5 w-3.5" />
                            </Button>
                          </Link>
                          <Link href={`/security/aut060c?from=${encodeURIComponent(user.user_id)}`}>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 px-2 text-[11px] text-violet-600 hover:text-violet-800 hover:bg-violet-50"
                              title="คัดลอกสิทธิ์ (AUT060C)"
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </Button>
                          </Link>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Sticky footer summary */}
          <div className="p-3 bg-slate-50 border-t border-slate-200 text-xs text-slate-600 flex flex-col sm:flex-row items-center justify-between gap-2">
            <span>
              แสดง <strong>{filteredUsers.length}</strong> จากทั้งหมด <strong>{users.length}</strong> ผู้ใช้งาน
            </span>
            <div className="flex items-center gap-4 text-xs font-mono">
              <span>Admin: <strong className="text-rose-600">{users.filter((u) => u.level === "1").length}</strong></span>
              <span>Normal: <strong className="text-slate-700">{users.filter((u) => u.level === "3").length}</strong></span>
              <span>Active: <strong className="text-emerald-600">{users.filter((u) => u.status === "ACTIVE").length}</strong></span>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
