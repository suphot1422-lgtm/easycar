"use client"

import { useState, useEffect, useCallback, useMemo } from "react"
import { useRouter } from "next/navigation"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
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
  CircleDollarSign,
  CheckCircle2,
  RefreshCw,
  TrendingUp,
  TrendingDown,
} from "lucide-react"
import { formatCurrency, cn } from "@/lib/utils"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { AssetCardModal } from "../components/AssetCardModal"

export default function GLM330CPage() {
  const router = useRouter()
  const [companyCode, setCompanyCode] = useState("99")
  const [docDate, setDocDate] = useState("26/09/26")
  const [customerCode, setCustomerCode] = useState("")
  const [invoiceNo, setInvoiceNo] = useState("")
  const [salePriceInput, setSalePriceInput] = useState<string>("0.00")

  const [assetList, setAssetList] = useState<any[]>([])
  const [selectedAssetCode, setSelectedAssetCode] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [toastMsg, setToastMsg] = useState<string | null>(null)

  // Recent sales (live from BIKAS2)
  const [recentSales, setRecentSales] = useState<any[]>([])
  const [loadingSales, setLoadingSales] = useState(false)

  // Asset Card Preview Modal
  const [isPreviewOpen, setIsPreviewOpen] = useState(false)
  const [previewItem, setPreviewItem] = useState<any | null>(null)

  const loadAssets = useCallback(async () => {
    try {
      const res = await fetch(`/api/v1/assets/items?company_code=${companyCode}&limit=1000`)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const json = await res.json()
      const items = (json.items || []).filter((a: any) => a.status === "A")
      setAssetList(items)
      if (items.length > 0 && !selectedAssetCode) {
        setSelectedAssetCode(items[0].asset_code)
      }
    } catch (err) {
      console.error("Error loading assets:", err)
    }
  }, [companyCode, selectedAssetCode])

  const loadRecentSales = useCallback(async () => {
    setLoadingSales(true)
    try {
      const res = await fetch(`/api/v1/assets/transactions?company_code=${companyCode}&rcd_type=603&limit=20`)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const json = await res.json()
      setRecentSales(json.items || [])
    } catch (err) {
      console.error("Error loading recent sales:", err)
      setRecentSales([])
    } finally {
      setLoadingSales(false)
    }
  }, [companyCode])

  useEffect(() => {
    loadAssets()
    loadRecentSales()
  }, [loadAssets, loadRecentSales])

  // Keyboard shortcut listener for F3
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        router.push("/assets")
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [router])

  const selectedAsset = assetList.find((a) => a.asset_code === selectedAssetCode)

  const salePrice = parseFloat(salePriceInput) || 0
  const nbv = selectedAsset ? selectedAsset.net_book_value : 0
  const gainLoss = salePrice - nbv

  const handleSubmit = async () => {
    if (!selectedAsset) return
    setSubmitting(true)
    try {
      const payload = {
        company_code: companyCode,
        asset_code: selectedAsset.asset_code,
        sale_date: docDate,
        sale_price: salePrice,
        customer_code: customerCode,
        invoice_no: invoiceNo,
      }

      const res = await fetch("/api/v1/assets/sale", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const json = await res.json()

      setToastMsg(json.message || "บันทึกการขายทรัพย์สินเรียบร้อยแล้ว")
      setSalePriceInput("0.00")
      setCustomerCode("")
      setInvoiceNo("")
      loadRecentSales()
      loadAssets()
      setTimeout(() => setToastMsg(null), 4000)
    } catch (err) {
      console.error("Sale error:", err)
      alert("เกิดข้อผิดพลาดในการบันทึกการขายทรัพย์สิน")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex flex-col min-h-[calc(100vh-3.5rem)] bg-slate-50 dark:bg-slate-950 font-sans">
      {/* ── Screen Header ── */}
      <header className="bg-slate-900 text-white px-4 py-2 flex items-center justify-between border-b border-slate-800 shrink-0">
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.push("/assets")}
            className="h-7 px-2 text-slate-300 hover:text-white hover:bg-slate-800 text-xs"
          >
            <ArrowLeft className="h-3.5 w-3.5 mr-1" />
            กลับ
          </Button>
          <div className="h-4 w-px bg-slate-700" />
          <div className="flex items-center gap-2">
            <span className="font-mono font-bold text-rose-400 bg-rose-950/60 border border-rose-800/80 px-2 py-0.5 rounded text-xs">
              GLM330C
            </span>
            <h1 className="text-sm font-semibold tracking-wide text-slate-100">
              บันทึก/แก้ไข การขายทรัพย์สิน (Fixed Asset Sale / Disposal)
            </h1>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <Badge
            variant="outline"
            className="border-slate-700 text-slate-300 font-mono text-[11px] bg-slate-800/50"
          >
            ISZLIB/GLSRC (GLM330)
          </Badge>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.push("/assets")}
            className="h-7 px-2 text-rose-400 hover:text-rose-300 hover:bg-rose-950/30 text-xs font-mono"
          >
            ออก (F3)
          </Button>
        </div>
      </header>

      {/* ── Success Toast ── */}
      {toastMsg && (
        <div className="bg-emerald-600 text-white px-4 py-1.5 text-xs flex items-center justify-between transition-all shrink-0">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4" />
            <span>{toastMsg}</span>
          </div>
          <button onClick={() => setToastMsg(null)} className="text-white hover:underline text-xs">
            ปิด
          </button>
        </div>
      )}

      {/* ── Main Content Grid ── */}
      <div className="flex-1 overflow-auto p-4 max-w-6xl mx-auto w-full space-y-4">
        {/* Form Card */}
        <Card className="border-slate-200 dark:border-slate-800 shadow-xs">
          <CardHeader className="bg-slate-100/60 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 py-2.5 px-4 flex flex-row items-center justify-between">
            <div className="flex items-center gap-2">
              <CircleDollarSign className="h-4 w-4 text-emerald-600" />
              <CardTitle className="text-xs font-bold text-slate-800 dark:text-slate-200">
                แบบฟอร์มบันทึกการขายทรัพย์สิน (GLM330)
              </CardTitle>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500">บริษัท:</span>
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                99 — บ.ระยองอีซูซุเซลส์ จก.
              </span>
            </div>
          </CardHeader>

          <CardContent className="p-4 space-y-4">
            {/* Header Dates and Customer */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  วันที่ขาย (Sale Date)
                </label>
                <AS400DatePicker value={docDate} onChange={setDocDate} />
              </div>

              <div>
                <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  เลขที่ใบกำกับภาษีขาย (Tax Invoice No)
                </label>
                <Input
                  value={invoiceNo}
                  onChange={(e) => setInvoiceNo(e.target.value)}
                  className="h-8 text-xs font-mono font-bold"
                />
              </div>

              <div>
                <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  ผู้ซื้อ / ลูกค้า (Customer)
                </label>
                <Input
                  value={customerCode}
                  onChange={(e) => setCustomerCode(e.target.value)}
                  className="h-8 text-xs"
                />
              </div>
            </div>

            {/* Asset Driver Key Auto-lookup */}
            <div className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-3">
              <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block">
                เลือกรหัสทรัพย์สินที่จะขาย (Driver Key Asset Lookup)
              </label>
              <select
                value={selectedAssetCode}
                onChange={(e) => setSelectedAssetCode(e.target.value)}
                className="w-full h-8 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 font-mono"
              >
                {assetList.map((a) => (
                  <option key={a.asset_code} value={a.asset_code}>
                    {a.asset_code} — {a.asset_name} (ทุน: ฿{formatCurrency(a.cost)} / มูลค่าสุทธิ: ฿{formatCurrency(a.net_book_value)})
                  </option>
                ))}
              </select>

              {/* Locked Asset Attributes (Red Read-only) */}
              {selectedAsset && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 bg-slate-50 dark:bg-slate-800/60 p-3 rounded border border-slate-200 dark:border-slate-700 text-xs">
                  <div>
                    <span className="text-[10px] text-slate-500 block">รหัสทรัพย์สิน:</span>
                    <span className="font-mono font-bold text-red-700 dark:text-red-400">
                      {selectedAsset.asset_code}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 block">ชื่อทรัพย์สิน:</span>
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      {selectedAsset.asset_name}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 block">ราคาทุนตามบัญชี:</span>
                    <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                      ฿{formatCurrency(selectedAsset.cost)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 block">มูลค่าตามบัญชี (NBV):</span>
                    <span className="font-mono font-bold text-red-700 dark:text-red-400">
                      ฿{formatCurrency(selectedAsset.net_book_value)}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Sale Price & Live Gain/Loss Calculation */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 border-t border-slate-200 dark:border-slate-800 pt-3">
              <div>
                <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  ราคาที่ตกลงขาย (Sale Price - Baht)
                </label>
                <Input
                  type="number"
                  step="0.01"
                  value={salePriceInput}
                  onChange={(e) => setSalePriceInput(e.target.value)}
                  onFocus={(e) => e.target.select()}
                  className="h-9 text-sm font-mono font-bold text-slate-900 dark:text-white"
                />
              </div>

              {/* Real-time Gain/Loss Display */}
              <div className="bg-slate-50 dark:bg-slate-800/60 p-3 rounded border border-slate-200 dark:border-slate-700 flex items-center justify-between">
                <div>
                  <span className="text-[10px] text-slate-500 block">ผลการขาย (Gain / Loss):</span>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    {gainLoss > 0 ? (
                      <>
                        <TrendingUp className="h-4 w-4 text-emerald-600" />
                        <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400">กำไรจากการขาย</span>
                      </>
                    ) : gainLoss < 0 ? (
                      <>
                        <TrendingDown className="h-4 w-4 text-rose-600" />
                        <span className="text-xs font-bold text-rose-700 dark:text-rose-400">ขาดทุนจากการขาย</span>
                      </>
                    ) : (
                      <span className="text-xs font-bold text-slate-600">เท่าทุน</span>
                    )}
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-[10px] text-slate-400 block">ส่วนต่างกำไร/ขาดทุน</span>
                  <span className={cn(
                    "text-base font-mono font-bold",
                    gainLoss > 0 ? "text-emerald-600 dark:text-emerald-400" : gainLoss < 0 ? "text-rose-600 dark:text-rose-400" : "text-slate-600"
                  )}>
                    {gainLoss >= 0 ? "+" : ""}{formatCurrency(gainLoss)} ฿
                  </span>
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <Button
                onClick={handleSubmit}
                disabled={submitting || !selectedAsset}
                className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-medium"
              >
                {submitting ? "กำลังบันทึก..." : "ยืนยันการขายทรัพย์สิน (Enter)"}
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Recent Sales Live Table */}
        <Card className="border-slate-200 dark:border-slate-800 shadow-xs">
          <CardHeader className="bg-slate-100/60 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 py-2.5 px-4 flex flex-row items-center justify-between">
            <CardTitle className="text-xs font-bold text-slate-800 dark:text-slate-200">
              ประวัติการขายทรัพย์สินล่าสุด (Live BIKAS2 Sold)
            </CardTitle>
            <span className="text-[11px] text-slate-400">
              * ดับเบิลคลิกเพื่อดูตัวอย่างใบสำคัญการขาย
            </span>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader className="bg-slate-50 dark:bg-slate-800/80">
                <TableRow className="h-7 text-[11px]">
                  <TableHead className="w-10 text-center">#</TableHead>
                  <TableHead className="w-28">เลขที่เอกสาร</TableHead>
                  <TableHead className="w-20 text-center">วันที่</TableHead>
                  <TableHead className="w-28">รหัสทรัพย์สิน</TableHead>
                  <TableHead>ชื่อทรัพย์สิน</TableHead>
                  <TableHead className="w-24 text-right">ราคาทุน</TableHead>
                  <TableHead className="w-24 text-right">ราคาที่ขายได้</TableHead>
                  <TableHead className="w-28 text-right">กำไร/(ขาดทุน)</TableHead>
                  <TableHead className="w-24 text-center">ผลการขาย</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loadingSales ? (
                  <TableRow>
                    <TableCell colSpan={9} className="h-20 text-center text-xs text-slate-500">
                      กำลังโหลดประวัติ...
                    </TableCell>
                  </TableRow>
                ) : recentSales.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={9} className="h-20 text-center text-xs text-slate-400">
                      ยังไม่มีรายการขายทรัพย์สินในระบบสำหรับบริษัท 99
                    </TableCell>
                  </TableRow>
                ) : (
                  recentSales.map((r, idx) => (
                    <TableRow
                      key={r.doc_no || idx}
                      onDoubleClick={() => {
                        setPreviewItem({
                          asset_code: r.asset_code,
                          asset_name: r.asset_name,
                          cost: r.cost,
                          accumulated_depreciation: r.acc_dep,
                          net_book_value: r.book_value,
                          status: "S",
                          start_date: r.date,
                        })
                        setIsPreviewOpen(true)
                      }}
                      title="ดับเบิลคลิกเพื่อดูตัวอย่างใบสำคัญการขาย"
                      className="h-8 text-xs cursor-pointer hover:bg-rose-50/40 dark:hover:bg-rose-950/20"
                    >
                      <TableCell className="text-center font-mono text-[10px] text-slate-400">
                        {idx + 1}
                      </TableCell>
                      <TableCell className="font-mono font-bold text-slate-800 dark:text-slate-200">
                        {r.doc_no}
                      </TableCell>
                      <TableCell className="text-center font-mono">{r.date}</TableCell>
                      <TableCell className="font-mono font-bold text-red-700 dark:text-red-400">
                        {r.asset_code}
                      </TableCell>
                      <TableCell className="font-medium">{r.asset_name}</TableCell>
                      <TableCell className="text-right font-mono font-bold">
                        {formatCurrency(r.cost)}
                      </TableCell>
                      <TableCell className="text-right font-mono font-bold text-emerald-600 dark:text-emerald-400">
                        {formatCurrency(r.sale_price)}
                      </TableCell>
                      <TableCell className={cn(
                        "text-right font-mono font-bold",
                        r.gain_loss > 0 ? "text-emerald-600 dark:text-emerald-400" : r.gain_loss < 0 ? "text-rose-600 dark:text-rose-400" : "text-slate-600"
                      )}>
                        {r.gain_loss >= 0 ? "+" : ""}{formatCurrency(r.gain_loss)}
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge
                          variant="outline"
                          className={cn(
                            "text-[10px] px-1.5 py-0",
                            r.gain_loss > 0 && "bg-emerald-50 text-emerald-700 border-emerald-300",
                            r.gain_loss < 0 && "bg-rose-50 text-rose-700 border-rose-300",
                            r.gain_loss === 0 && "bg-slate-100 text-slate-600 border-slate-300"
                          )}
                        >
                          {r.gain_loss_type || "ขายแล้ว"}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      {/* ── Single-line Sticky Footer ── */}
      <footer className="sticky bottom-0 z-20 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 px-4 py-2 flex items-center justify-between text-xs shrink-0 shadow-lg">
        <div className="flex items-center gap-3 text-slate-600 dark:text-slate-400">
          <span>บริษัท: <strong className="text-slate-900 dark:text-white">99 — บ.ระยองอีซูซุเซลส์ จก.</strong></span>
          <span>พร้อมขาย: <strong className="font-mono text-slate-900 dark:text-white">{assetList.length}</strong> รายการ</span>
        </div>
        <Button
          variant="default"
          size="sm"
          onClick={() => router.push("/assets")}
          className="h-7 px-3 bg-slate-900 hover:bg-slate-800 text-white dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white text-xs font-mono font-medium"
        >
          ออก (F3)
        </Button>
      </footer>

      {/* ── Asset Card Modal ── */}
      <AssetCardModal
        open={isPreviewOpen}
        onOpenChange={setIsPreviewOpen}
        asset={previewItem}
      />
    </div>
  )
}
