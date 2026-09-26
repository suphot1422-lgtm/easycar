"use client"

import { useState, useEffect, Suspense } from "react"
import { useSearchParams } from "next/navigation"
import Link from "next/link"
import { ArrowLeft, Key, Save, CheckCircle2, AlertCircle, Users, Lock } from "lucide-react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

interface UserOption {
  user_id: string
  description: string
  level: string
}

function AUT040CContent() {
  const searchParams = useSearchParams()
  const initialUser = searchParams.get("user") || ""

  const [users, setUsers] = useState<UserOption[]>([])
  const [selectedUser, setSelectedUser] = useState(initialUser)
  const [newPassword, setNewPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<{ text: string; type: "success" | "error" } | null>(null)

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedUser) {
      setMessage({ text: "กรุณาเลือกรหัสผู้ใช้งาน", type: "error" })
      return
    }
    if (!newPassword.trim()) {
      setMessage({ text: "กรุณาระบุรหัสผ่านใหม่", type: "error" })
      return
    }
    if (newPassword !== confirmPassword) {
      setMessage({ text: "รหัสผ่านใหม่และการยืนยันรหัสผ่านไม่ตรงกัน", type: "error" })
      return
    }

    setSaving(true)
    setMessage(null)

    try {
      const res = await fetch(`${apiUrl}/api/v1/aut/users/${encodeURIComponent(selectedUser)}/password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          new_password: newPassword.trim(),
        }),
      })
      const json = await res.json()
      if (res.ok && json.success) {
        setMessage({ text: json.message || "เปลี่ยนรหัสผ่านเรียบร้อยแล้ว", type: "success" })
        setNewPassword("")
        setConfirmPassword("")
      } else {
        setMessage({ text: json.detail || json.error || "เกิดข้อผิดพลาดในการเปลี่ยนรหัสผ่าน", type: "error" })
      }
    } catch (err) {
      setMessage({ text: "ไม่สามารถเชื่อมต่อกับเซิร์ฟเวอร์ได้", type: "error" })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="p-6 space-y-6 max-w-xl mx-auto">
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
              <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-300">
                AUT040C
              </span>
              <h1 className="text-xl font-bold text-slate-900">
                บันทึกเปลี่ยนแปลง Password (Change Password)
              </h1>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              โครงสร้าง AS/400 CHGUSRPRF • ปรับปรุงรหัสผ่านผู้ใช้งานรายบุคคล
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

      {/* ── Form Card ── */}
      <Card className="border-slate-200 shadow-sm">
        <CardHeader className="pb-3 border-b border-slate-100 bg-slate-50/50">
          <CardTitle className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Lock className="h-4 w-4 text-amber-600" />
            ฟอร์มเปลี่ยนรหัสผ่าน (CHGUSRPRF PASSWORD)
          </CardTitle>
          <CardDescription className="text-xs text-slate-500 mt-0.5">
            ความยาวสูงสุด 10 ตัวอักษรตามมาตรฐาน IBM AS/400
          </CardDescription>
        </CardHeader>
        <CardContent className="p-4">
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* User Dropdown */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                รหัสผู้ใช้งาน (User-Id) *
              </label>
              <select
                value={selectedUser}
                onChange={(e) => setSelectedUser(e.target.value)}
                className="w-full h-9 text-xs rounded-md border border-slate-300 bg-white px-3 font-mono font-bold text-red-700 focus:outline-none focus:ring-1 focus:ring-amber-500"
              >
                {users.map((u) => (
                  <option key={u.user_id} value={u.user_id}>
                    {u.user_id} — {u.description}
                  </option>
                ))}
              </select>
            </div>

            {/* New Password */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                รหัสผ่านใหม่ (New Password) *
              </label>
              <Input
                type="password"
                maxLength={10}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="h-8 text-xs bg-white border-slate-300 font-mono"
                required
              />
              <p className="text-[11px] text-slate-400 mt-1">
                ความยาว 1-10 ตัวอักษร (ตัวอักษร A-Z, ตัวเลข 0-9 หรือสัญลักษณ์ @, $, #, _)
              </p>
            </div>

            {/* Confirm Password */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                ยืนยันรหัสผ่านใหม่ (Confirm Password) *
              </label>
              <Input
                type="password"
                maxLength={10}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="h-8 text-xs bg-white border-slate-300 font-mono"
                required
              />
            </div>

            {/* Submit Button */}
            <div className="pt-2 flex justify-end">
              <Button
                type="submit"
                size="sm"
                disabled={saving || !selectedUser}
                className="h-8 text-xs bg-amber-600 hover:bg-amber-700 text-white font-medium shadow-sm"
              >
                <Save className="h-3.5 w-3.5 mr-1.5" />
                {saving ? "กำลังบันทึก..." : "บันทึกรหัสผ่านใหม่ (Accept To Continue)"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}

export default function AUT040CPage() {
  return (
    <Suspense fallback={<div className="p-6 text-xs text-slate-400">กำลังโหลด...</div>}>
      <AUT040CContent />
    </Suspense>
  )
}

