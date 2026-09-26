"use client"

import { useState, useEffect } from "react"
import Link from "next/link"
import { ArrowLeft, Save, Plus, Search, Users, RefreshCw, CheckCircle2, AlertCircle, Edit, Trash2 } from "lucide-react"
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

export default function AUT010CPage() {
  const [users, setUsers] = useState<UserRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState("")
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<{ text: string; type: "success" | "error" } | null>(null)

  // Form states
  const [isEditing, setIsEditing] = useState(false)
  const [userId, setUserId] = useState("")
  const [description, setDescription] = useState("")
  const [password, setPassword] = useState("")
  const [level, setLevel] = useState("3")
  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("00")
  const [departmentCode, setDepartmentCode] = useState("01")
  const [approvalAmount, setApprovalAmount] = useState("0.00")

  const apiUrl = process.env.NEXT_PUBLIC_API_URL || "https://opensoft.aimar.cloud"

  const fetchUsers = async () => {
    setLoading(true)
    try {
      const res = await fetch(`${apiUrl}/api/v1/aut/users?limit=200`)
      if (res.ok) {
        const json = await res.json()
        if (json.items) setUsers(json.items)
      }
    } catch (err) {
      console.error("Failed to load users:", err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchUsers()
  }, [])

  const resetForm = () => {
    setIsEditing(false)
    setUserId("")
    setDescription("")
    setPassword("")
    setLevel("3")
    setCompanyCode("99")
    setBranchCode("00")
    setDepartmentCode("01")
    setApprovalAmount("0.00")
    setMessage(null)
  }

  const handleEdit = (u: UserRecord) => {
    setIsEditing(true)
    setUserId(u.user_id)
    setDescription(u.description)
    setPassword("")
    setLevel(u.level)
    setCompanyCode(u.company_code)
    setBranchCode(u.branch_code)
    setDepartmentCode(u.department_code)
    setApprovalAmount(u.max_approval_amount.toFixed(2))
    setMessage(null)
    window.scrollTo({ top: 0, behavior: "smooth" })
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!userId.trim()) {
      setMessage({ text: "กรุณาระบุรหัสผู้ใช้งาน (User-Id)", type: "error" })
      return
    }

    setSaving(true)
    setMessage(null)

    try {
      if (isEditing) {
        // PUT update
        const res = await fetch(`${apiUrl}/api/v1/aut/users/${encodeURIComponent(userId)}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            description: description.trim(),
            level,
            company_code: companyCode.trim(),
            branch_code: branchCode.trim(),
            department_code: departmentCode.trim(),
            approval_amount: parseFloat(approvalAmount) || 0,
          }),
        })
        const json = await res.json()
        if (res.ok && json.success) {
          setMessage({ text: json.message || "บันทึกแก้ไขข้อมูลเรียบร้อยแล้ว", type: "success" })
          fetchUsers()
        } else {
          setMessage({ text: json.detail || json.error || "เกิดข้อผิดพลาดในการบันทึก", type: "error" })
        }
      } else {
        // POST create
        const res = await fetch(`${apiUrl}/api/v1/aut/users`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            user_id: userId.trim().toUpperCase(),
            description: description.trim(),
            password: password.trim() || userId.trim(),
            level,
            company_code: companyCode.trim(),
            branch_code: branchCode.trim(),
            department_code: departmentCode.trim(),
            approval_amount: parseFloat(approvalAmount) || 0,
          }),
        })
        const json = await res.json()
        if (res.ok && json.success) {
          setMessage({ text: json.message || "สร้างผู้ใช้งานใหม่เรียบร้อยแล้ว", type: "success" })
          fetchUsers()
          resetForm()
        } else {
          setMessage({ text: json.detail || json.error || "เกิดข้อผิดพลาดในการสร้างผู้ใช้", type: "error" })
        }
      }
    } catch (err) {
      setMessage({ text: "ไม่สามารถเชื่อมต่อกับเซิร์ฟเวอร์ได้", type: "error" })
    } finally {
      setSaving(false)
    }
  }

  const filteredUsers = users
    .filter(
      (u) =>
        u.user_id.toLowerCase().includes(searchTerm.toLowerCase()) ||
        u.description.toLowerCase().includes(searchTerm.toLowerCase())
    )
    .sort((a, b) => as400SortCompare(a.user_id, b.user_id))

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
              <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-300">
                AUT010C
              </span>
              <h1 className="text-xl font-bold text-slate-900">
                บันทึกข้อมูลรหัสผู้ใช้งาน (Maintain User Profile)
              </h1>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              โครงสร้าง AS/400 CRTUSRPRF • Library ISZLIB/AUTSRC (BIKPAS)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={resetForm}
            className="h-8 text-xs border-slate-300"
          >
            <Plus className="h-3.5 w-3.5 mr-1" />
            เพิ่มผู้ใช้ใหม่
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

      {/* ── Registration / Edit Form ── */}
      <Card className="border-slate-200 shadow-sm bg-gradient-to-br from-white to-slate-50/50">
        <CardHeader className="pb-3 border-b border-slate-100">
          <div className="flex items-center justify-between">
            <CardTitle className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Users className="h-4 w-4 text-emerald-600" />
              {isEditing ? `แก้ไขข้อมูลผู้ใช้งาน: ${userId}` : "ลงทะเบียนรหัสผู้ใช้งานใหม่ (CRTUSRPRF)"}
            </CardTitle>
            <Badge variant="outline" className="text-[11px] font-mono">
              {isEditing ? "โหมดแก้ไข (Edit Mode)" : "โหมดเพิ่ม (Add Mode)"}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="pt-4">
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
              {/* User ID */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  รหัสผู้ใช้งาน (User-Id) *
                </label>
                <Input
                  type="text"
                  maxLength={10}
                  disabled={isEditing}
                  value={userId}
                  onChange={(e) => setUserId(e.target.value.toUpperCase())}
                  className={`h-8 font-mono text-xs uppercase ${
                    isEditing
                      ? "text-red-700 font-bold bg-slate-100 border-slate-300"
                      : "bg-white border-slate-300"
                  }`}
                  required
                />
              </div>

              {/* Reference / Full Name */}
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  ชื่อ / คำอธิบายอ้างอิง (Reference / Description) *
                </label>
                <Input
                  type="text"
                  maxLength={40}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="h-8 text-xs bg-white border-slate-300"
                  required
                />
              </div>

              {/* Password */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {isEditing ? "รหัสผ่านใหม่ (เว้นว่างหากไม่เปลี่ยน)" : "รหัสผ่านเริ่มต้น (Password)"}
                </label>
                <Input
                  type="password"
                  maxLength={10}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="h-8 text-xs bg-white border-slate-300 font-mono"
                  placeholder={isEditing ? "••••••••" : ""}
                />
              </div>

              {/* Authorize Level */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  ระดับสิทธิ์ (Authorize Level)
                </label>
                <select
                  value={level}
                  onChange={(e) => setLevel(e.target.value)}
                  className="w-full h-8 text-xs rounded-md border border-slate-300 bg-white px-2.5 text-slate-700 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                >
                  <option value="1">1 — สิทธิ์พิเศษ (Special / Admin)</option>
                  <option value="2">2 — สิทธิ์ตามประเภทค่าใช้จ่าย (Special/Expense)</option>
                  <option value="3">3 — สิทธิ์ปกติ (Normal User)</option>
                </select>
              </div>

              {/* Company Code */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  รหัสบริษัท (Company Code)
                </label>
                <Input
                  type="text"
                  maxLength={2}
                  value={companyCode}
                  onChange={(e) => setCompanyCode(e.target.value)}
                  className="h-8 text-xs font-mono text-center bg-white border-slate-300"
                />
              </div>

              {/* Branch Code */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  รหัสสาขา (Branch Code)
                </label>
                <Input
                  type="text"
                  maxLength={2}
                  value={branchCode}
                  onChange={(e) => setBranchCode(e.target.value)}
                  className="h-8 text-xs font-mono text-center bg-white border-slate-300"
                />
              </div>

              {/* Department Code */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  รหัสแผนก (Department Code)
                </label>
                <Input
                  type="text"
                  maxLength={2}
                  value={departmentCode}
                  onChange={(e) => setDepartmentCode(e.target.value)}
                  className="h-8 text-xs font-mono text-center bg-white border-slate-300"
                />
              </div>
            </div>

            {/* Submit / Cancel Buttons */}
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              {isEditing && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={resetForm}
                  className="h-8 text-xs border-slate-300"
                >
                  ยกเลิกการแก้ไข
                </Button>
              )}
              <Button
                type="submit"
                size="sm"
                disabled={saving}
                className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-medium"
              >
                <Save className="h-3.5 w-3.5 mr-1.5" />
                {saving ? "กำลังบันทึก..." : isEditing ? "บันทึกการแก้ไข (Update)" : "บันทึกสร้างผู้ใช้งาน (Create)"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* ── User List Table ── */}
      <Card className="border-slate-200 shadow-sm">
        <CardHeader className="pb-3 border-b border-slate-100 bg-slate-50/50">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <CardTitle className="text-sm font-bold text-slate-900">
                รายชื่อผู้ใช้งานทั้งหมดในระบบ ({users.length} รายการ)
              </CardTitle>
              <CardDescription className="text-xs text-slate-500 mt-0.5">
                คลิก "แก้ไข" เพื่ออัปเดตข้อมูล หรือคลิก User-Id เพื่อไปจัดการสิทธิ์
              </CardDescription>
            </div>

            <div className="relative w-64">
              <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <Input
                type="text"
                placeholder="ค้นหารหัสผู้ใช้หรือชื่อ..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="h-8 pl-8 text-xs bg-white border-slate-300"
              />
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
                  <th className="py-1 px-3">ชื่อ / คำอธิบายอ้างอิง</th>
                  <th className="py-1 px-3 text-center">ระดับสิทธิ์</th>
                  <th className="py-1 px-3 text-center">สังกัด (บ./สาขา/แผนก)</th>
                  <th className="py-1 px-3 text-center">สิทธิ์โปรแกรม</th>
                  <th className="py-1 px-3 text-center">สถานะ</th>
                  <th className="py-1 px-3 text-center w-28">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-slate-400">
                      <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-emerald-500" />
                      กำลังโหลดข้อมูล...
                    </td>
                  </tr>
                ) : filteredUsers.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-slate-400">
                      ไม่พบข้อมูลผู้ใช้งาน
                    </td>
                  </tr>
                ) : (
                  filteredUsers.map((u, idx) => (
                    <tr key={u.user_id} className="hover:bg-slate-50/80 transition-colors h-9">
                      <td className="py-1 px-3 text-center text-slate-400 font-mono">{idx + 1}</td>
                      <td className="py-1 px-3 font-mono font-bold text-red-700">{u.user_id}</td>
                      <td className="py-1 px-3 text-slate-800">{u.description}</td>
                      <td className="py-1 px-3 text-center">
                        <Badge
                          variant="outline"
                          className={
                            u.level === "1"
                              ? "bg-rose-50 text-rose-700 border-rose-200 text-[10px]"
                              : "bg-slate-50 text-slate-700 border-slate-200 text-[10px]"
                          }
                        >
                          {u.level_label}
                        </Badge>
                      </td>
                      <td className="py-1 px-3 text-center font-mono text-slate-600">
                        {u.company_code}/{u.branch_code}/{u.department_code}
                      </td>
                      <td className="py-1 px-3 text-center font-mono text-indigo-700 font-bold">
                        {u.programs_count} โปรแกรม
                      </td>
                      <td className="py-1 px-3 text-center">
                        <Badge
                          variant="outline"
                          className="bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px]"
                        >
                          {u.status}
                        </Badge>
                      </td>
                      <td className="py-1 px-3 text-center">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleEdit(u)}
                          className="h-7 px-2 text-[11px] text-emerald-600 hover:text-emerald-800 hover:bg-emerald-50"
                        >
                          <Edit className="h-3 w-3 mr-1" />
                          แก้ไข
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
