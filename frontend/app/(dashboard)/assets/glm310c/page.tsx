"use client"

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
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
  ArrowLeft,
  ArrowRightLeft,
  CheckCircle2,
  RefreshCw,
  Plus,
  Send,
  Building2,
} from "lucide-react"
import { formatCurrency, cn } from "@/lib/utils"

export default function GLM310CPage() {
  const router = useRouter()
  const [companyCode, setCompanyCode] = useState("77")
  const [docNo, setDocNo] = useState("TR2609-001")
  const [docDate, setDocDate] = useState("26/09/26")
  const [fromBranch, setFromBranch] = useState("00")
  const [fromDept, setFromDept] = useState("03")
  const [toBranch, setToBranch] = useState("01")
  const [toDept, setToDept] = useState("01")
  const [description, setDescription] = useState("โอนย้ายเครื่องมือศูนย์บริการข้ามสาขา")

  const [assetList, setAssetList] = useState<any[]>([])
  const [selectedAssetCode, setSelectedAssetCode] = useState("")
  const [loading, setLoading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [toastMsg, setToastMsg] = useState<string | null>(null)

  // Recent transfers history
  const [recentTransfers, setRecentTransfers] = useState([
    {
      doc_no: "TR2609-001",
      date: "26/09/26",
      asset_code: "23-RBAA-0001",
      asset_name: "เครื่องมือและเครื่องจักรศูนย์บริการ",
      from_branch: "00-สำนักงานใหญ่",
      to_branch: "01-สาขาชลบุรี",
      cost: 1962617.00,
      status: "สำเร็จ",
    },
    {
      doc_no: "TR2608-012",
      date: "14/08/26",
      asset_code: "25-RYAL-0486",
      asset_name: "รถยนต์บริการตรวจเช็คนอกสถานที่",
      from_branch: "00-สำนักงานใหญ่",
      to_branch: "02-สาขาระยอง",
      cost: 52336.45,
      status: "สำเร็จ",
    }
  ])

  useEffect(() => {
    async function loadAssets() {
      setLoading(true)
      try {
        const res = await fetch(`/api/v1/assets/items?company_code=${companyCode}&limit=100`)
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const json = await res.json()
        setAssetList(json.items || [])
        if (json.items?.length > 0) {
          setSelectedAssetCode(json.items[0].asset_code)
        }
      } catch (err) {
        console.error("Error loading assets:", err)
      } finally {
        setLoading(false)
      }
    }
    loadAssets()
  }, [companyCode])

  const selectedAsset = assetList.find((a) => a.asset_code === selectedAssetCode)

  const handleSubmit = async () => {
    if (!selectedAsset) return
    setSubmitting(true)
    try {
      const payload = {
        company_code: companyCode,
        asset_code: selectedAsset.asset_code,
        from_branch: fromBranch,
        to_branch: toBranch,
        from_dept: fromDept,
        to_dept: toDept,
        transfer_date: docDate,
        remark: description,
      }

      const res = await fetch("/api/v1/assets/transfer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const resJson = await res.json()

      setRecentTransfers((prev) => [
        {
          doc_no: docNo,
          date: docDate,
          asset_code: selectedAsset.asset_code,
          asset_name: selectedAsset.asset_name,
          from_branch: `${fromBranch}-สำนักงานใหญ่`,
          to_branch: `${toBranch}-สาขาปลายทาง`,
          cost: selectedAsset.cost,
          status: "สำเร็จ",
        },
        ...prev,
      ])

      setToastMsg(resJson.message || "บันทึกการโอนย้ายทรัพย์สินเรียบร้อยแล้ว")
      setTimeout(() => setToastMsg(null), 4000)
    } catch (err) {
      console.error("Transfer error:", err)
      alert("เกิดข้อผิดพลาดในการโอนย้ายทรัพย์สิน")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex flex-col min-h-[calc(100vh-3.5rem)] bg-slate-50 dark:bg-slate-950 font-sans">
      {/* ── Header Bar ── */}
      <header className="bg-slate-900 text-white px-4 py-2 flex items-center justify-between border-b border-slate-800 shrink-0">
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.push("/assets")}
            className="h-7 px-2 text-slate-300 hover:text-white hover:bg-slate-800 text-xs"
          >
            <ArrowLeft className="h-3.5 w-3.5 mr-1" />
            กลับไปหน้าหลัก
          </Button>
          <div className="h-4 w-px bg-slate-700" />
          <div className="flex items-center gap-2">
            <span className="font-mono font-bold text-rose-400 bg-rose-950/60 border border-rose-800/80 px-2 py-0.5 rounded text-xs">
              GLM310C
            </span>
            <h1 className="text-sm font-semibold tracking-wide text-slate-100">
              บันทึก/แก้ไข การโอน ทรัพย์สินระหว่างสาขา (Process Internal Transfer Asset Voucher)
            </h1>
          </div>
        </div>
        <Badge
          variant="outline"
          className="border-slate-700 text-slate-300 font-mono text-[11px] bg-slate-800/50"
        >
          ISZLIB/GLSRC (GLM310)
        </Badge>
      </header>

      {/* ── Toast ── */}
      {toastMsg && (
        <div className="bg-emerald-600 text-white px-4 py-1.5 text-xs flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4" />
            <span>{toastMsg}</span>
          </div>
          <button onClick={() => setToastMsg(null)} className="hover:underline">ปิด</button>
        </div>
      )}

      <div className="p-6 max-w-6xl mx-auto w-full space-y-6">
        {/* Transfer Entry Card */}
        <Card className="border-slate-200 dark:border-slate-800 shadow-xs">
          <CardHeader className="bg-slate-100/60 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 pb-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ArrowRightLeft className="h-4 w-4 text-rose-500" />
                <CardTitle className="text-sm font-bold text-slate-800 dark:text-slate-200">
                  แบบฟอร์มใบโอนย้ายทรัพย์สินภายใน (Internal Transfer Asset Voucher)
                </CardTitle>
              </div>
              <Badge variant="outline" className="font-mono text-xs">
                VOUCHER #{docNo}
              </Badge>
            </div>
          </CardHeader>

          <CardContent className="p-6 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  รหัสบริษัท (Company)
                </label>
                <select
                  value={companyCode}
                  onChange={(e) => setCompanyCode(e.target.value)}
                  className="w-full h-8 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 font-medium"
                >
                  <option value="77">77 - บจก. สยามนิสสันเซลส์</option>
                  <option value="99">99 - บจก. พรีเมียร์มอเตอร์ส</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  เลขที่เอกสาร (Doc No)
                </label>
                <Input
                  value={docNo}
                  onChange={(e) => setDocNo(e.target.value)}
                  className="h-8 text-xs font-mono font-bold"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  วันที่เอกสาร (Doc Date)
                </label>
                <Input
                  value={docDate}
                  onChange={(e) => setDocDate(e.target.value)}
                  className="h-8 text-xs font-mono"
                  placeholder="DD/MM/YY"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  รหัสเอกสาร (Doc Code)
                </label>
                <Input
                  value="TR - ใบโอนย้ายทรัพย์สิน"
                  disabled
                  className="h-8 text-xs bg-slate-100 dark:bg-slate-800 text-red-700 dark:text-red-400 font-bold"
                />
              </div>
            </div>

            {/* Asset Selection */}
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  เลือกทรัพย์สินที่ต้องการโอนย้าย (Select Asset)
                </label>
                <select
                  value={selectedAssetCode}
                  onChange={(e) => setSelectedAssetCode(e.target.value)}
                  className="w-full h-8 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 font-mono font-bold text-red-700 dark:text-red-400"
                >
                  {assetList.map((a) => (
                    <option key={a.asset_code} value={a.asset_code}>
                      {a.asset_code} — {a.asset_name} (ทุน ฿{formatCurrency(a.cost)})
                    </option>
                  ))}
                </select>
              </div>

              {selectedAsset && (
                <div className="bg-slate-50 dark:bg-slate-800/60 p-2.5 rounded border border-slate-200 dark:border-slate-700 text-xs flex justify-between items-center">
                  <div>
                    <span className="text-slate-500">ราคาทุนเดิม: </span>
                    <span className="font-mono font-bold">฿{formatCurrency(selectedAsset.cost)}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">ค่าเสื่อมสะสม: </span>
                    <span className="font-mono font-bold text-rose-600">฿{formatCurrency(selectedAsset.accumulated_depreciation)}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">มูลค่าสุทธิ (NBV): </span>
                    <span className="font-mono font-bold text-emerald-600">฿{formatCurrency(selectedAsset.net_book_value)}</span>
                  </div>
                </div>
              )}
            </div>

            {/* Transfer Routing */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 bg-rose-50/40 dark:bg-rose-950/20 p-3 rounded-lg border border-rose-200/60 dark:border-rose-900/40">
              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  จากสาขา (From Branch)
                </label>
                <select
                  value={fromBranch}
                  onChange={(e) => setFromBranch(e.target.value)}
                  className="w-full h-8 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 font-medium"
                >
                  <option value="00">00 - สำนักงานใหญ่</option>
                  <option value="01">01 - สาขาชลบุรี</option>
                  <option value="02">02 - สาขาระยอง</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  จากแผนก (From Dept)
                </label>
                <Input
                  value={fromDept}
                  onChange={(e) => setFromDept(e.target.value)}
                  className="h-8 text-xs font-mono"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  ไปยังสาขา (To Branch)
                </label>
                <select
                  value={toBranch}
                  onChange={(e) => setToBranch(e.target.value)}
                  className="w-full h-8 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 font-medium text-rose-700 dark:text-rose-400 font-bold"
                >
                  <option value="01">01 - สาขาชลบุรี</option>
                  <option value="02">02 - สาขาระยอง</option>
                  <option value="03">03 - สาขาเชียงใหม่</option>
                  <option value="00">00 - สำนักงานใหญ่</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  ไปยังแผนก (To Dept)
                </label>
                <Input
                  value={toDept}
                  onChange={(e) => setToDept(e.target.value)}
                  className="h-8 text-xs font-mono font-bold"
                />
              </div>
            </div>

            {/* Description */}
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                คำอธิบาย / วัตถุประสงค์การโอนย้าย
              </label>
              <Input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="ระบุคำอธิบายการโอนย้าย..."
                className="h-8 text-xs"
              />
            </div>

            {/* Submit Button */}
            <div className="pt-2 flex justify-end">
              <Button
                size="sm"
                onClick={handleSubmit}
                disabled={submitting || !selectedAsset}
                className="h-8 text-xs bg-rose-600 hover:bg-rose-700 text-white font-medium"
              >
                <Send className={cn("h-3.5 w-3.5 mr-1.5", submitting && "animate-spin")} />
                {submitting ? "กำลังบันทึก..." : "บันทึกใบโอนย้าย (Enter)"}
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* History Table */}
        <Card className="border-slate-200 dark:border-slate-800 shadow-xs">
          <CardHeader className="py-3 px-4 border-b border-slate-200 dark:border-slate-800">
            <CardTitle className="text-xs font-bold text-slate-800 dark:text-slate-200">
              ประวัติรายการโอนย้ายทรัพย์สินล่าสุด (Recent Transfers)
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader className="bg-slate-50 dark:bg-slate-800/60">
                <TableRow className="h-8 border-b border-slate-200 dark:border-slate-700">
                  <TableHead className="w-28 text-[11px] font-bold">เลขที่เอกสาร</TableHead>
                  <TableHead className="w-24 text-[11px] font-bold text-center">วันที่</TableHead>
                  <TableHead className="w-32 text-[11px] font-bold">รหัสทรัพย์สิน</TableHead>
                  <TableHead className="text-[11px] font-bold">ชื่อทรัพย์สิน</TableHead>
                  <TableHead className="w-32 text-[11px] font-bold">จากสาขา</TableHead>
                  <TableHead className="w-32 text-[11px] font-bold">ไปยังสาขา</TableHead>
                  <TableHead className="w-28 text-[11px] font-bold text-right">ราคาทุน</TableHead>
                  <TableHead className="w-20 text-[11px] font-bold text-center">สถานะ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {recentTransfers.map((t, idx) => (
                  <TableRow key={idx} className="h-8 text-xs border-b border-slate-100 dark:border-slate-800">
                    <TableCell className="font-mono font-bold text-slate-800 dark:text-slate-200 py-1">
                      {t.doc_no}
                    </TableCell>
                    <TableCell className="text-center font-mono py-1">{t.date}</TableCell>
                    <TableCell className="font-mono font-bold text-red-700 dark:text-red-400 py-1">
                      {t.asset_code}
                    </TableCell>
                    <TableCell className="py-1 truncate max-w-[200px]">{t.asset_name}</TableCell>
                    <TableCell className="py-1 text-slate-600 dark:text-slate-400">{t.from_branch}</TableCell>
                    <TableCell className="py-1 text-rose-700 dark:text-rose-400 font-semibold">{t.to_branch}</TableCell>
                    <TableCell className="py-1 text-right font-mono">฿{formatCurrency(t.cost)}</TableCell>
                    <TableCell className="py-1 text-center">
                      <Badge variant="outline" className="text-[10px] bg-emerald-50 text-emerald-700 border-emerald-300">
                        {t.status}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
