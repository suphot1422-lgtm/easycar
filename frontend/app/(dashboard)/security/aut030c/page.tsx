"use client"

import { useState, useEffect } from "react"
import Link from "next/link"
import { ArrowLeft, Trash2, AlertTriangle, CheckCircle2, RefreshCw, Users, ShieldAlert } from "lucide-react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"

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

export default function AUT030CPage() {
  const [users, setUsers] = useState<UserRecord[]>([])
  const [selectedUser, setSelectedUser] = useState("")
  const [loading, setLoading] = useState(true)
  const [deleting, setDeleting] = useState(false)
  const [message, setMessage] = useState<{ text: string; type: "success" | "error" } | null>(null)

  const apiUrl = process.env.NEXT_PUBLIC_API_URL || "https://opensoft.aimar.cloud"

  const fetchUsers = async () => {
    setLoading(true)
    try {
      const res = await fetch(`${apiUrl}/api/v1/aut/users?limit=200`)
      if (res.ok) {
        const json = await res.json()
        if (json.items) {
          setUsers(json.items)
          if (!selectedUser && json.items.length > 0) {
            // Pick a non-SUPHOT user by default if possible
            const defaultU = json.items.find((u: UserRecord) => u.user_id !== "SUPHOT") || json.items[0]
            setSelectedUser(defaultU.user_id)
          }
        }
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

  const currentUser = users.find((u) => u.user_id === selectedUser)

  const handleDelete = async () => {
    if (!selectedUser) return
    if (selectedUser === "SUPHOT") {
      setMessage({ text: "ไม่อนุญาตให้ลบ System Master User (SUPHOT)", type: "error" })
      return
    }

    if (
      !confirm(
        `ยืนยันการลบผู้ใช้งาน ${selectedUser} (AS/400 DLTUSRPRF)?\nการกระทำนี้จะลบข้อมูลทะเบียน สิทธิ์โปรแกรมทั้งหมด และวงเงินอนุมัติโดยถาวร`
      )
    ) {
      return
    }

    setDeleting(true)
    setMessage(null)

    try {
      const res = await fetch(`${apiUrl}/api/v1/aut/users/${encodeURIComponent(selectedUser)}`, {
        method: "DELETE",
      })
      const json = await res.json()
      if (res.ok && json.success) {
        setMessage({ text: json.message || `ลบผู้ใช้งาน ${selectedUser} เรียบร้อยแล้ว`, type: "success" })
        setSelectedUser("")
        fetchUsers()
      } else {
        setMessage({ text: json.detail || json.error || "เกิดข้อผิดพลาดในการลบผู้ใช้งาน", type: "error" })
      }
    } catch (err) {
      setMessage({ text: "ไม่สามารถเชื่อมต่อกับเซิร์ฟเวอร์ได้", type: "error" })
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="p-6 space-y-6 max-w-4xl mx-auto">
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
              <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-rose-100 text-rose-800 border border-rose-300">
                AUT030C
              </span>
              <h1 className="text-xl font-bold text-slate-900">
                ลบข้อมูลรหัสผู้ใช้งาน (Delete User Profile)
              </h1>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              โครงสร้าง AS/400 DLTUSRPRF • ลบรหัสผู้ใช้และถอนสิทธิ์จาก BIKPAS, BIKSEC, BIKSBN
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
            <AlertTriangle className="h-4 w-4 text-red-600 shrink-0" />
          )}
          <span>{message.text}</span>
        </div>
      )}

      {/* ── User Selection Card ── */}
      <Card className="border-slate-200 shadow-sm">
        <CardHeader className="pb-3 border-b border-slate-100 bg-slate-50/50">
          <CardTitle className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Users className="h-4 w-4 text-rose-600" />
            เลือกรหัสผู้ใช้งานที่ต้องการลบ
          </CardTitle>
          <CardDescription className="text-xs text-slate-500 mt-0.5">
            เลือกผู้ใช้งานที่ต้องการลบออกจากระบบความปลอดภัย AS/400
          </CardDescription>
        </CardHeader>
        <CardContent className="p-4 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              รหัสผู้ใช้งาน (User-Id) *
            </label>
            <select
              value={selectedUser}
              onChange={(e) => setSelectedUser(e.target.value)}
              className="w-full h-9 text-xs rounded-md border border-slate-300 bg-white px-3 font-mono font-bold text-red-700 focus:outline-none focus:ring-1 focus:ring-rose-500"
            >
              <option value="">-- กรุณาเลือกผู้ใช้งาน --</option>
              {users.map((u) => (
                <option key={u.user_id} value={u.user_id} disabled={u.user_id === "SUPHOT"}>
                  {u.user_id} — {u.description} ({u.programs_count} โปรแกรม) {u.user_id === "SUPHOT" ? "[MASTER LOCKED]" : ""}
                </option>
              ))}
            </select>
          </div>

          {/* User Details & Impact Preview */}
          {currentUser && (
            <div className="rounded-lg border border-slate-200 p-4 bg-slate-50 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                <span className="text-xs font-semibold text-slate-600">ข้อมูลผู้ใช้งานที่จะถูกลบ:</span>
                <Badge
                  variant="outline"
                  className={
                    currentUser.level === "1"
                      ? "bg-rose-50 text-rose-700 border-rose-200 text-[10px]"
                      : "bg-slate-100 text-slate-700 border-slate-300 text-[10px]"
                  }
                >
                  {currentUser.level_label}
                </Badge>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <span className="text-slate-500 block">รหัสผู้ใช้:</span>
                  <span className="font-mono font-bold text-red-700 text-sm">{currentUser.user_id}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">ชื่อ/คำอธิบาย:</span>
                  <span className="font-medium text-slate-800">{currentUser.description}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">สังกัด:</span>
                  <span className="font-mono text-slate-700">{currentUser.company_code}/{currentUser.branch_code}/{currentUser.department_code}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">สิทธิ์โปรแกรมในระบบ:</span>
                  <span className="font-mono font-bold text-indigo-700">{currentUser.programs_count} โปรแกรม</span>
                </div>
              </div>

              {/* Warning Notice */}
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-md text-xs text-rose-800 flex items-start gap-2.5">
                <ShieldAlert className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-bold">คำเตือนด้านความปลอดภัย (Security Warning)</p>
                  <p className="text-[11px] leading-relaxed text-rose-700">
                    การดำเนินการนี้เทียบเท่ากับคำสั่ง <code>DLTUSRPRF</code> บน AS/400 โดยระบบจะทำการลบข้อมูลผู้ใช้งานใน <code>BIKPAS</code> และเพิกถอนสิทธิ์โปรแกรมทั้งหมด {currentUser.programs_count} รายการใน <code>BIKSEC</code> อย่างถาวร
                  </p>
                </div>
              </div>

              {/* Confirm Button */}
              <div className="pt-2 flex justify-end">
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={handleDelete}
                  disabled={deleting || currentUser.user_id === "SUPHOT"}
                  className="h-9 px-4 text-xs font-semibold bg-rose-600 hover:bg-rose-700"
                >
                  <Trash2 className="h-4 w-4 mr-1.5" />
                  {deleting ? "กำลังลบข้อมูล..." : "ยืนยันการลบผู้ใช้งาน (F8 Delete User-Id)"}
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
