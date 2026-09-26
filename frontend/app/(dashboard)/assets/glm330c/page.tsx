"use client"

import { useState, useEffect } from "react"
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
  Send,
  TrendingUp,
  TrendingDown,
} from "lucide-react"
import { formatCurrency, cn } from "@/lib/utils"

export default function GLM330CPage() {
  const router = useRouter()
  const [companyCode, setCompanyCode] = useState("77")
  const [docNo, setDocNo] = useState("SL2609-001")
  const [docDate, setDocDate] = useState("26/09/26")
  const [customerCode, setCustomerCode] = useState("CUS-0089 (บจก. ยูไนเต็ด รีไซเคิล)")
  const [invoiceNo, setInvoiceNo] = useState("INV2609-441")
  const [salePrice, setSalePrice] = useState<number>(50000)

  const [assetList, setAssetList] = useState<any[]>([])
  const [selectedAssetCode, setSelectedAssetCode] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [toastMsg, setToastMsg] = useState<string | null>(null)

  const [recentSales, setRecentSales] = useState([
    {
      doc_no: "SL2609-001",
      date: "10/09/26",
      asset_code: "25-RYAL-0486",
      asset_name: "รถยนต์บริการตรวจเช็คนอกสถานที่",
      cost: 52336.45,
      acc_dep: 7336.45,
      book_value: 45000.00,
      sale_price: 50000.00,
      gain_loss: 5000.00,
      type: "กำไรจากการขาย",
    }
  ])

  useEffect(() => {
    async function loadAssets() {
      try {
        const res = await fetch(`/api/v1/assets/items?company_code=${companyCode}&limit=100`)
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const json = await res.json()
        setAssetList(json.items || [])
        if (json.items?.length > 0) {
          setSelectedAssetCode(json.items[0].asset_code)
          setSalePrice(Math.round(json.items[0].net_book_value * 1.1))
        }
      } catch (err) {
        console.error("Error loading assets:", err)
      }
    }
    loadAssets()
  }, [companyCode])

  const selectedAsset = assetList.find((a) => a.asset_code === selectedAssetCode)
  const netBookValue = selectedAsset ? selectedAsset.net_book_value : 0
  const gainLoss = salePrice - netBookValue
  const isGain = gainLoss >= 0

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
      const resJson = await res.json()

      setRecentSales((prev) => [
        {
          doc_no: docNo,
          date: docDate,
          asset_code: selectedAsset.asset_code,
          asset_name: selectedAsset.asset_name,
          cost: selectedAsset.cost,
          acc_dep: selectedAsset.accumulated_depreciation,
          book_value: netBookValue,
          sale_price: salePrice,
          gain_loss: gainLoss,
          type: isGain ? "กำไรจากการขาย" : "ขาดทุนจากการขาย",
        },
        ...prev,
      ])

      setToastMsg(resJson.message || "บันทึกการขายทรัพย์สินเรียบร้อยแล้ว")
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
              GLM330C
            </span>
            <h1 className="text-sm font-semibold tracking-wide text-slate-100">
              บันทึก/แก้ไข การขายทรัพย์สิน (Process Issue Sale Asset Voucher)
            </h1>
          </div>
        </div>
        <Badge variant="outline" className="border-slate-700 text-slate-300 font-mono text-[11px] bg-slate-800/50">
          ISZLIB/GLSRC (GLM330)
        </Badge>
      </header>

      {toastMsg && (
        <div className="bg-emerald-600 text-white px-4 py-1.5 text-xs flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4" />
            <span>{toastMsg}</span>
          </div>
          <button onClick={() => setToastMsg(null)} className="hover:underline">ปิด</button>
        </div>
      )}

      <div className="p-6 max-w-5xl mx-auto w-full space-y-6">
        <Card className="border-slate-200 dark:border-slate-800 shadow-xs">
          <CardHeader className="bg-slate-100/60 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 pb-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CircleDollarSign className="h-4 w-4 text-emerald-600" />
                <CardTitle className="text-sm font-bold text-slate-800 dark:text-slate-200">
                  แบบฟอร์มใบขายทรัพย์สิน (Issue Sale Asset Voucher)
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
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">รหัสบริษัท</label>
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
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">เลขที่เอกสาร</label>
                <Input value={docNo} onChange={(e) => setDocNo(e.target.value)} className="h-8 text-xs font-mono font-bold" />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">วันที่ขาย</label>
                <Input value={docDate} onChange={(e) => setDocDate(e.target.value)} className="h-8 text-xs font-mono" />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">รหัสเอกสาร</label>
                <Input value="SL - ขายทรัพย์สิน" disabled className="h-8 text-xs bg-slate-100 text-red-700 font-bold" />
              </div>
            </div>

            <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                เลือกทรัพย์สินที่จำหน่าย (Select Asset to Sell)
              </label>
              <select
                value={selectedAssetCode}
                onChange={(e) => {
                  setSelectedAssetCode(e.target.value)
                  const item = assetList.find((a) => a.asset_code === e.target.value)
                  if (item) setSalePrice(Math.round(item.net_book_value * 1.1))
                }}
                className="w-full h-8 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 font-mono font-bold text-red-700 dark:text-red-400 mt-1"
              >
                {assetList.map((a) => (
                  <option key={a.asset_code} value={a.asset_code}>
                    {a.asset_code} — {a.asset_name} (ทุน ฿{formatCurrency(a.cost)}, มูลค่าสุทธิ ฿{formatCurrency(a.net_book_value)})
                  </option>
                ))}
              </select>
            </div>

            {selectedAsset && (
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4 p-4 rounded-lg border bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-xs">
                <div>
                  <span className="text-slate-500">ราคาทุนเดิม:</span>
                  <p className="font-mono font-bold text-slate-800 dark:text-slate-200">฿{formatCurrency(selectedAsset.cost)}</p>
                </div>
                <div>
                  <span className="text-slate-500">ค่าเสื่อมสะสมยกมา:</span>
                  <p className="font-mono font-bold text-rose-600">฿{formatCurrency(selectedAsset.accumulated_depreciation)}</p>
                </div>
                <div>
                  <span className="text-slate-500">มูลค่าสุทธิตามบัญชี (NBV):</span>
                  <p className="font-mono font-bold text-slate-900 dark:text-white">฿{formatCurrency(netBookValue)}</p>
                </div>
                <div className="border-l border-slate-200 dark:border-slate-700 pl-4">
                  <span className="text-slate-500">ผลกำไร / (ขาดทุน):</span>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    {isGain ? (
                      <TrendingUp className="h-4 w-4 text-emerald-600" />
                    ) : (
                      <TrendingDown className="h-4 w-4 text-rose-600" />
                    )}
                    <span className={cn("font-mono font-bold text-sm", isGain ? "text-emerald-600" : "text-rose-600")}>
                      ฿{formatCurrency(gainLoss)}
                    </span>
                  </div>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  ราคาที่ขายได้จริง (Sale Price Baht)
                </label>
                <Input
                  type="number"
                  step="0.01"
                  value={salePrice}
                  onChange={(e) => setSalePrice(parseFloat(e.target.value) || 0)}
                  onFocus={(e) => e.target.select()}
                  className="h-8 text-xs font-mono font-bold text-emerald-700 dark:text-emerald-400"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  ลูกค้า / ผู้รับซื้อ (Buyer / Customer)
                </label>
                <Input value={customerCode} onChange={(e) => setCustomerCode(e.target.value)} className="h-8 text-xs" />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  เลขที่ใบกำกับภาษีขาย (Invoice No)
                </label>
                <Input value={invoiceNo} onChange={(e) => setInvoiceNo(e.target.value)} className="h-8 text-xs font-mono font-semibold" />
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <Button
                size="sm"
                onClick={handleSubmit}
                disabled={submitting || !selectedAsset}
                className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-medium"
              >
                <Send className={cn("h-3.5 w-3.5 mr-1.5", submitting && "animate-spin")} />
                {submitting ? "กำลังบันทึก..." : "บันทึกการขายทรัพย์สิน (F10=Confirm)"}
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* History */}
        <Card className="border-slate-200 dark:border-slate-800 shadow-xs">
          <CardHeader className="py-3 px-4 border-b border-slate-200 dark:border-slate-800">
            <CardTitle className="text-xs font-bold text-slate-800 dark:text-slate-200">
              ประวัติรายการขายทรัพย์สิน (Recent Asset Sales)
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
                  <TableHead className="w-24 text-[11px] font-bold text-right">มูลค่าสุทธิ</TableHead>
                  <TableHead className="w-24 text-[11px] font-bold text-right">ราคาขาย</TableHead>
                  <TableHead className="w-28 text-[11px] font-bold text-right">กำไร/(ขาดทุน)</TableHead>
                  <TableHead className="w-28 text-[11px] font-bold text-center">ผลการขาย</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {recentSales.map((t, idx) => (
                  <TableRow key={idx} className="h-8 text-xs border-b border-slate-100 dark:border-slate-800">
                    <TableCell className="font-mono font-bold py-1">{t.doc_no}</TableCell>
                    <TableCell className="text-center font-mono py-1">{t.date}</TableCell>
                    <TableCell className="font-mono font-bold text-red-700 py-1">{t.asset_code}</TableCell>
                    <TableCell className="py-1 truncate max-w-[200px]">{t.asset_name}</TableCell>
                    <TableCell className="py-1 text-right font-mono">฿{formatCurrency(t.book_value)}</TableCell>
                    <TableCell className="py-1 text-right font-mono font-bold text-slate-900 dark:text-white">฿{formatCurrency(t.sale_price)}</TableCell>
                    <TableCell className={cn("py-1 text-right font-mono font-bold", t.gain_loss >= 0 ? "text-emerald-600" : "text-rose-600")}>
                      ฿{formatCurrency(t.gain_loss)}
                    </TableCell>
                    <TableCell className="py-1 text-center">
                      <Badge variant="outline" className={cn("text-[10px]", t.gain_loss >= 0 ? "bg-emerald-50 text-emerald-700 border-emerald-300" : "bg-rose-50 text-rose-700 border-rose-300")}>
                        {t.type}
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
