"use client"

import { useState, useEffect, Suspense } from "react"
import { useSearchParams } from "next/navigation"
import Link from "next/link"
import { ArrowLeft, Copy, ArrowRight, CheckCircle2, AlertCircle, Users, ShieldCheck } from "lucide-react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"

interface UserOption {
  user_id: string
  description: string
  level: string
  programs_count: number
}

function AUT060CContent() {
  const searchParams = useSearchParams()
  const initialFrom = searchParams.get("from") || ""

  const [users, setUsers] = useState<UserOption[]>([])
  const [fromUser, setFromUser] = useState(initialFrom)
  const [toUser, setToUser] = useState("")
  const [copying, setCopying] = useState(false)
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
            if (!initialFrom && json.items.length > 0) {
              setFromUser(json.items[0].user_id)
            }
            if (json.items.length > 1) {
              const defaultTo = json.items.find((u: UserOption) => u.user_id !== (initialFrom || json.items[0].user_id))
              if (defaultTo) setToUser(defaultTo.user_id)
            }
          }
        }
      } catch (err) {
        console.error("Failed to load users:", err)
      }
    }
    loadUsers()
  }, [])

  const sourceUser = users.find((u) => u.user_id === fromUser)
  const targetUser = users.find((u) => u.user_id === toUser)

  const handleCopy = async () => {
    if (!fromUser || !toUser) {
      setMessage({ text: "กรุณาระบุรหัสผู้ใช้ต้นทางและปลายทาง", type: "error" })
      return
    }
    if (fromUser === toUser) {
      setMessage({ text: "รหัสผู้ใช้ต้นทางและปลายทางต้องไม่เป็นรหัสเดียวกัน", type: "error" })
      return
    }

    if (
      !confirm(
        `ยืนยันการคัดลอกสิทธิ์จาก ${fromUser} ไปยัง ${toUser}?\nสิทธิ์เดิมของผู้ใช้ ${toUser} จะถูกแทนที่ด้วยชุดสิทธิ์ของผู้ใช้ ${fromUser}`
      )
    ) {
      return
    }

    setCopying(true)
    setMessage(null)

    try {
      const res = await fetch(`${apiUrl}/api/v1/aut/copy-user`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          from_user: fromUser,
          to_user: toUser,
        }),
      })
      const json = await res.json()
      if (res.ok && json.success) {
        setMessage({ text: json.message || "คัดลอกสิทธิ์เรียบร้อยแล้ว", type: "success" })
      } else {
        setMessage({ text: json.detail || json.error || "เกิดข้อผิดพลาดในการคัดลอกสิทธิ์", type: "error" })
      }
    } catch (err) {
      setMessage({ text: "ไม่สามารถเชื่อมต่อกับเซิร์ฟเวอร์ได้", type: "error" })
    } finally {
      setCopying(false)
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
              <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-violet-100 text-violet-800 border border-violet-300">
                AUT060C
              </span>
              <h1 className="text-xl font-bold text-slate-900">
                คัดลอกสิทธิการใช้ระบบงาน (Copy User Authority)
              </h1>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              คัดลอกชุดสิทธิ์โปรแกรม (BIKSEC) และสาขา (BIKSBN) จากผู้ใช้ต้นทางไปยังผู้ใช้ปลายทาง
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

      {/* ── Source & Target User Selection Card ── */}
      <Card className="border-slate-200 shadow-sm">
        <CardHeader className="pb-3 border-b border-slate-100 bg-slate-50/50">
          <CardTitle className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Copy className="h-4 w-4 text-violet-600" />
            ระบุผู้ใช้งานต้นทางและปลายทาง (From User-Id / To User-Id)
          </CardTitle>
          <CardDescription className="text-xs text-slate-500 mt-0.5">
            สิทธิ์โปรแกรมทั้งหมดของต้นทางจะถูกทำสำเนาให้กับผู้ใช้ปลายทาง
          </CardDescription>
        </CardHeader>
        <CardContent className="p-6">
          <div className="grid grid-cols-1 md:grid-cols-7 gap-4 items-center">
            {/* From User */}
            <div className="md:col-span-3 space-y-2">
              <label className="block text-xs font-semibold text-slate-700">
                ผู้ใช้ต้นทาง (From User-Id) *
              </label>
              <select
                value={fromUser}
                onChange={(e) => setFromUser(e.target.value)}
                className="w-full h-10 text-xs rounded-md border border-slate-300 bg-white px-3 font-mono font-bold text-red-700 focus:outline-none focus:ring-1 focus:ring-violet-500"
              >
                {users.map((u) => (
                  <option key={u.user_id} value={u.user_id}>
                    {u.user_id} — {u.description} ({u.programs_count} โปรแกรม)
                  </option>
                ))}
              </select>

              {sourceUser && (
                <div className="p-3 bg-violet-50/50 border border-violet-100 rounded-lg text-xs space-y-1">
                  <div className="flex justify-between">
                    <span className="text-slate-500">ระดับสิทธิ์:</span>
                    <span className="font-semibold text-violet-900">{sourceUser.level === "1" ? "Admin" : "User"}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">จำนวนสิทธิ์ที่มี:</span>
                    <span className="font-mono font-bold text-violet-700">{sourceUser.programs_count} โปรแกรม</span>
                  </div>
                </div>
              )}
            </div>

            {/* Middle Indicator */}
            <div className="md:col-span-1 flex justify-center py-2">
              <div className="w-10 h-10 rounded-full bg-violet-100 text-violet-700 flex items-center justify-center border border-violet-200">
                <ArrowRight className="h-5 w-5" />
              </div>
            </div>

            {/* To User */}
            <div className="md:col-span-3 space-y-2">
              <label className="block text-xs font-semibold text-slate-700">
                ผู้ใช้ปลายทาง (To User-Id) *
              </label>
              <select
                value={toUser}
                onChange={(e) => setToUser(e.target.value)}
                className="w-full h-10 text-xs rounded-md border border-slate-300 bg-white px-3 font-mono font-bold text-red-700 focus:outline-none focus:ring-1 focus:ring-violet-500"
              >
                {users.map((u) => (
                  <option key={u.user_id} value={u.user_id}>
                    {u.user_id} — {u.description} ({u.programs_count} โปรแกรมเดิม)
                  </option>
                ))}
              </select>

              {targetUser && (
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs space-y-1">
                  <div className="flex justify-between">
                    <span className="text-slate-500">ระดับสิทธิ์:</span>
                    <span className="font-semibold text-slate-800">{targetUser.level === "1" ? "Admin" : "User"}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">สิทธิ์เดิมก่อนคัดลอก:</span>
                    <span className="font-mono text-slate-600">{targetUser.programs_count} โปรแกรม</span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Action Button */}
          <div className="pt-6 mt-6 border-t border-slate-100 flex justify-end">
            <Button
              type="button"
              size="sm"
              onClick={handleCopy}
              disabled={copying || !fromUser || !toUser || fromUser === toUser}
              className="h-9 px-4 text-xs bg-violet-600 hover:bg-violet-700 text-white font-medium shadow-sm"
            >
              <Copy className="h-4 w-4 mr-1.5" />
              {copying ? "กำลังคัดลอกสิทธิ์..." : "ยืนยันการคัดลอกสิทธิ์ (Copy Authority)"}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

export default function AUT060CPage() {
  return (
    <Suspense fallback={<div className="p-6 text-xs text-slate-400">กำลังโหลด...</div>}>
      <AUT060CContent />
    </Suspense>
  )
}

