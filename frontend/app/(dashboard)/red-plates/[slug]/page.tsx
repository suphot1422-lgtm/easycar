"use client"

import Link from "next/link"
import { ArrowLeft, AlertCircle } from "lucide-react"
import { Button } from "@/components/ui/button"

export default function RedPlatesFallbackPage() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-white rounded-xl border border-slate-200 shadow-sm p-6 text-center space-y-4">
        <div className="mx-auto w-12 h-12 rounded-full bg-rose-50 text-rose-700 flex items-center justify-center">
          <AlertCircle className="w-6 h-6" />
        </div>
        <div className="space-y-1.5">
          <h1 className="text-base font-bold text-slate-900">ไม่พบหน้าที่ต้องการ</h1>
          <p className="text-xs text-slate-500">
            เมนูหรือหน้าจอดังกล่าวไม่พร้อมใช้งานในระบบป้ายแดง กรุณากลับไปยังหน้าหลักระบบป้ายแดงเพื่อเลือกเมนูที่ต้องการ
          </p>
        </div>
        <div className="pt-2">
          <Link href="/red-plates">
            <Button size="sm" className="h-8 text-xs bg-rose-700 hover:bg-rose-800 text-white gap-1.5">
              <ArrowLeft className="w-3.5 h-3.5" />
              กลับหน้าหลักระบบป้ายแดง
            </Button>
          </Link>
        </div>
      </div>
    </div>
  )
}
