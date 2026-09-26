"use client"

import { useState, useEffect, Suspense } from "react"
import { useSearchParams } from "next/navigation"
import Link from "next/link"
import { ArrowLeft, DollarSign, Save, Plus, RefreshCw, CheckCircle2, AlertCircle, Users, Building2 } from "lucide-react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

interface UserOption {
  user_id: string
  description: string
  level: string
}

interface LimitItem {
  status: string
  user_id: string
  level: string
  level_label: string
  company_code: string
  branch_code: string
  department_code: string
  expense_type: string
  approval_amount: number
  start_date: number
}

function AUT050CContent() {
  const searchParams = useSearchParams()
  const initialUser = searchParams.get("user") || ""

  const [users, setUsers] = useState<UserOption[]>([])
  const [selectedUser, setSelectedUser] = useState(initialUser)
  const [limits, setLimits] = useState<LimitItem[]>([])
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<{ text: string; type: "success" | "error" } | null>(null)

  // Form states
  const [level, setLevel] = useState("3")
  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("00")
  const [departmentCode, setDepartmentCode] = useState("01")
  const [expenseType, setExpenseType] = useState("")
  const [approvalAmount, setApprovalAmount] = useState("100000.00")

  const apiUrl = process.env.NEXT_PUBLIC_API_URL || "https://opensoft.aimar.cloud"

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

  const fetchLimits = async (uid: string) => {
    if (!uid) return
    setLoading(true)
    setMessage(null)
    try {
      const res = await fetch(`${apiUrl}/api/v1/aut/users/${encodeURIComponent(uid)}/levels`)
      if (res.ok) {
        const json = await res.json()
        if (json.items) setLimits(json.items)
      }
    } catch (err) {
      console.error("Failed to fetch limits:", err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (selectedUser) {
      fetchLimits(selectedUser)
    }
  }, [selectedUser])

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedUser) return

    setSaving(true)
    setMessage(null)

    try {
      const res = await fetch(`${apiUrl}/api/v1/aut/users/${encodeURIComponent(selectedUser)}/levels`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          level,
          company_code: companyCode.trim(),
          branch_code: branchCode.trim(),
          department_code: departmentCode.trim(),
          expense_type: expenseType.trim(),
          approval_amount: parseFloat(approvalAmount) || 0,
        }),
      })
      const json = await res.json()
      if (res.ok && json.success) {
        setMessage({ text: json.message || "บันทึกวงเงินอนุมัติเรียบร้อยแล้ว", type: "success" })
        fetchLimits(selectedUser)
      } else {
        setMessage({ text: json.detail || json.error || "เกิดข้อผิดพลาดในการบันทึก", type: "error" })
      }
    } catch (err) {
      setMessage({ text: "ไม่สามารถเชื่อมต่อกับเซิร์ฟเวอร์ได้", type: "error" })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="p-6 space-y-6 max-w-5xl mx-auto">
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
              <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-teal-100 text-teal-800 border border-teal-300">
                AUT050C
              </span>
              <h1 className="text-xl font-bold text-slate-900">
                บันทึกสิทธิวงเงินการอนุมัติจ่าย (Maintain Approval Limits)
              </h1>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              กำหนดวงเงินอนุมัติเอกสารจ่ายเงินตามระดับสิทธิ์และประเภทค่าใช้จ่าย • Library ISZLIB/AUTSRC (BIKPAS)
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

      {/* ── User Selector ── */}
      <Card className="border-slate-200 shadow-sm bg-gradient-to-br from-white to-slate-50/50">
        <CardContent className="p-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="w-full sm:w-80">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                เลือกรหัสผู้ใช้งาน (Select User) *
              </label>
              <select
                value={selectedUser}
                onChange={(e) => setSelectedUser(e.target.value)}
                className="w-full h-9 text-xs rounded-md border border-slate-300 bg-white px-3 font-mono font-bold text-red-700 focus:outline-none focus:ring-1 focus:ring-teal-500"
              >
                {users.map((u) => (
                  <option key={u.user_id} value={u.user_id}>
                    {u.user_id} — {u.description}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              <Badge variant="outline" className="bg-teal-50 text-teal-800 border-teal-200 text-xs px-2.5 py-1">
                {limits.length} รายการกำหนดวงเงิน
              </Badge>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* ── Add New Approval Limit Form ── */}
      <Card className="border-slate-200 shadow-sm">
        <CardHeader className="pb-3 border-b border-slate-100 bg-slate-50/50">
          <CardTitle className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Plus className="h-4 w-4 text-teal-600" />
            เพิ่มสิทธิวงเงินอนุมัติใหม่สำหรับ {selectedUser}
          </CardTitle>
          <CardDescription className="text-xs text-slate-500 mt-0.5">
            ระบุระดับสิทธิ์ สังกัดบริษัท/สาขา/แผนก และวงเงินอนุมัติสูงสุด (บาท)
          </CardDescription>
        </CardHeader>
        <CardContent className="p-4">
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
              {/* Level */}
              <div className="lg:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  ระดับสิทธิ์ (Level)
                </label>
                <select
                  value={level}
                  onChange={(e) => setLevel(e.target.value)}
                  className="w-full h-8 text-xs rounded-md border border-slate-300 bg-white px-2.5 text-slate-700 focus:outline-none focus:ring-1 focus:ring-teal-500"
                >
                  <option value="1">1 — สิทธิ์พิเศษ (Special)</option>
                  <option value="2">2 — สิทธิ์ตามประเภทค่าใช้จ่าย (Special/Expense)</option>
                  <option value="3">3 — สิทธิ์ปกติ (Normal)</option>
                </select>
              </div>

              {/* Company */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  บริษัท (Company)
                </label>
                <Input
                  type="text"
                  maxLength={2}
                  value={companyCode}
                  onChange={(e) => setCompanyCode(e.target.value)}
                  className="h-8 text-xs font-mono text-center bg-white border-slate-300"
                />
              </div>

              {/* Branch */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  สาขา (Branch)
                </label>
                <Input
                  type="text"
                  maxLength={2}
                  value={branchCode}
                  onChange={(e) => setBranchCode(e.target.value)}
                  className="h-8 text-xs font-mono text-center bg-white border-slate-300"
                />
              </div>

              {/* Department */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  แผนก (Dept)
                </label>
                <Input
                  type="text"
                  maxLength={2}
                  value={departmentCode}
                  onChange={(e) => setDepartmentCode(e.target.value)}
                  className="h-8 text-xs font-mono text-center bg-white border-slate-300"
                />
              </div>

              {/* Approval Amount */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  วงเงินอนุมัติ (บาท) *
                </label>
                <Input
                  type="number"
                  step="0.01"
                  value={approvalAmount}
                  onChange={(e) => setApprovalAmount(e.target.value)}
                  onFocus={(e) => e.target.select()}
                  className="h-8 text-xs font-mono text-right bg-white border-slate-300 font-bold"
                  required
                />
              </div>
            </div>

            {/* Expense Type */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                ประเภทค่าใช้จ่าย (Expense Type — เว้นว่างหากอนุมัติได้ทุกประเภท)
              </label>
              <Input
                type="text"
                maxLength={20}
                value={expenseType}
                onChange={(e) => setExpenseType(e.target.value)}
                className="h-8 text-xs bg-white border-slate-300"
              />
            </div>

            <div className="pt-2 flex justify-end">
              <Button
                type="submit"
                size="sm"
                disabled={saving || !selectedUser}
                className="h-8 text-xs bg-teal-600 hover:bg-teal-700 text-white font-medium shadow-sm"
              >
                <Save className="h-3.5 w-3.5 mr-1.5" />
                {saving ? "กำลังบันทึก..." : "บันทึกวงเงินอนุมัติ (Add Limit)"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* ── Current Limits Table ── */}
      <Card className="border-slate-200 shadow-sm">
        <CardHeader className="pb-3 border-b border-slate-100 bg-slate-50/50">
          <CardTitle className="text-sm font-bold text-slate-900">
            รายการวงเงินอนุมัติที่กำหนดไว้ ({limits.length} รายการ)
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="bg-slate-100/75 border-b border-slate-200 text-slate-700 font-semibold h-8">
                  <th className="py-1 px-3 w-12 text-center">ลำดับ</th>
                  <th className="py-1 px-3 text-center">ระดับสิทธิ์ (Level)</th>
                  <th className="py-1 px-3 text-center">สังกัด (บ./สาขา/แผนก)</th>
                  <th className="py-1 px-3">ประเภทค่าใช้จ่าย</th>
                  <th className="py-1 px-3 text-right">วงเงินอนุมัติสูงสุด</th>
                  <th className="py-1 px-3 text-center">สถานะ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400">
                      <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-teal-500" />
                      กำลังโหลดข้อมูล...
                    </td>
                  </tr>
                ) : limits.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400">
                      ยังไม่มีรายการกำหนดวงเงินอนุมัติสำหรับผู้ใช้นี้
                    </td>
                  </tr>
                ) : (
                  limits.map((l, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/80 transition-colors h-9">
                      <td className="py-1 px-3 text-center text-slate-400 font-mono">{idx + 1}</td>
                      <td className="py-1 px-3 text-center">
                        <Badge
                          variant="outline"
                          className={
                            l.level === "1"
                              ? "bg-rose-50 text-rose-700 border-rose-200 text-[10px]"
                              : l.level === "2"
                              ? "bg-amber-50 text-amber-700 border-amber-200 text-[10px]"
                              : "bg-slate-50 text-slate-700 border-slate-200 text-[10px]"
                          }
                        >
                          {l.level_label}
                        </Badge>
                      </td>
                      <td className="py-1 px-3 text-center font-mono text-slate-700">
                        {l.company_code}/{l.branch_code}/{l.department_code}
                      </td>
                      <td className="py-1 px-3 text-slate-800">{l.expense_type}</td>
                      <td className="py-1 px-3 text-right font-mono font-bold text-teal-700">
                        ฿{l.approval_amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </td>
                      <td className="py-1 px-3 text-center">
                        <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px]">
                          {l.status}
                        </Badge>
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

export default function AUT050CPage() {
  return (
    <Suspense fallback={<div className="p-6 text-xs text-slate-400">กำลังโหลดข้อมูล...</div>}>
      <AUT050CContent />
    </Suspense>
  )
}

