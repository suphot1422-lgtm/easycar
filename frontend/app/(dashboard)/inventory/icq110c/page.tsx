"use client"

import { useState, useEffect, useMemo, useCallback, useRef } from "react"
import { useRouter } from "next/navigation"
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
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import {
  Search,
  RefreshCw,
  FileSpreadsheet,
  Printer,
  LogOut,
  Package,
  Coins,
  Cpu,
  Layers,
  Building2,
  Car,
  Boxes,
  ArrowRightLeft,
  PieChart,
  ChevronLeft,
  ChevronRight,
  Filter,
} from "lucide-react"
import { formatCurrency, cn } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"

const PAGE_SIZE = 14

type InquiryTab =
  | "f1_name"
  | "f2_cost"
  | "f3_engine"
  | "f4_product"
  | "f5_warehouse"
  | "f6_frame"
  | "f7_lot"
  | "f10_movement"
  | "f11_summary"
  | "warehouses"

interface TabConfig {
  key: InquiryTab
  fKey: string
  label: string
  icon: any
  as400Subfile: string
}

const TABS: TabConfig[] = [
  { key: "f1_name", fKey: "F1", label: "ค้นหาตามชื่อสินค้า", icon: Package, as400Subfile: "SFL01" },
  { key: "f2_cost", fKey: "F2", label: "ต้นทุนและราคา", icon: Coins, as400Subfile: "SFL02" },
  { key: "f3_engine", fKey: "F3", label: "เครื่องยนต์และลูกค้า", icon: Cpu, as400Subfile: "SFL03" },
  { key: "f4_product", fKey: "F4", label: "สต็อกตามรหัสสินค้า", icon: Layers, as400Subfile: "SFL04" },
  { key: "f5_warehouse", fKey: "F5", label: "สต็อกตามคลังสินค้า", icon: Building2, as400Subfile: "SFL05" },
  { key: "f6_frame", fKey: "F6", label: "สต็อกตามเลขคัสซี", icon: Car, as400Subfile: "SFL06" },
  { key: "f7_lot", fKey: "F7", label: "สต็อกตาม Lot", icon: Boxes, as400Subfile: "SFL07" },
  { key: "f10_movement", fKey: "F10", label: "การเคลื่อนไหวละเอียด", icon: ArrowRightLeft, as400Subfile: "SFL10" },
  { key: "f11_summary", fKey: "F11", label: "สรุปการเคลื่อนไหว", icon: PieChart, as400Subfile: "SFL11" },
  { key: "warehouses", fKey: "F8", label: "ภาพรวมคลังสินค้า", icon: Building2, as400Subfile: "CTL05" },
]

export default function ICQ110CPage() {
  const router = useRouter()
  const printIframeRef = useRef<HTMLIFrameElement>(null)

  // Parameters matching SCRN01 / SCRN02
  const [activeTab, setActiveTab] = useState<InquiryTab>("f1_name")
  const [selectedWarehouse, setSelectedWarehouse] = useState<string>("ALL")
  const [itemCodeInput, setItemCodeInput] = useState<string>("")
  const [frameNoInput, setFrameNoInput] = useState<string>("")
  const [searchQuery, setSearchQuery] = useState<string>("")

  // Data state
  const [items, setItems] = useState<any[]>([])
  const [loading, setLoading] = useState<boolean>(true)
  const [page, setPage] = useState<number>(1)
  const [selectedRowIndex, setSelectedRowIndex] = useState<number | null>(null)
  const [printModalOpen, setPrintModalOpen] = useState<boolean>(false)

  // Warehouses list
  const [warehouses, setWarehouses] = useState<{ code: string; name: string }[]>([])

  useEffect(() => {
    // Fetch warehouse list
    fetch("/api/v1/inv/warehouses")
      .then((res) => res.json())
      .then((data) => {
        if (data.items) {
          setWarehouses(data.items.map((w: any) => ({ code: w.code, name: w.name })))
        }
      })
      .catch(() => {})
  }, [])

  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const url = new URL("/api/v1/inv/icq110", window.location.origin)
      url.searchParams.set("inquiry_type", activeTab)
      url.searchParams.set("limit", "1000")

      if (selectedWarehouse && selectedWarehouse !== "ALL") {
        url.searchParams.set("warehouse", selectedWarehouse)
      }
      if (itemCodeInput.trim()) {
        url.searchParams.set("item_code", itemCodeInput.trim())
      }
      if (frameNoInput.trim()) {
        url.searchParams.set("frame_no", frameNoInput.trim())
      }
      if (searchQuery.trim()) {
        url.searchParams.set("search", searchQuery.trim())
      }

      const res = await fetch(url.toString())
      if (!res.ok) throw new Error("Failed to fetch")
      const data = await res.json()
      setItems(data.items || [])
    } catch (err) {
      console.error(err)
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [activeTab, selectedWarehouse, itemCodeInput, frameNoInput, searchQuery])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  const handleTabChange = (tab: InquiryTab) => {
    setActiveTab(tab)
    setPage(1)
    setSelectedRowIndex(null)
  }

  // Client-side quick filter on already fetched data
  const filteredItems = useMemo(() => {
    if (!searchQuery.trim()) return items
    const q = searchQuery.toLowerCase().trim()
    return items.filter((i) => {
      return (
        (i.item_code && i.item_code.toLowerCase().includes(q)) ||
        (i.thai_name && i.thai_name.toLowerCase().includes(q)) ||
        (i.item_name && i.item_name.toLowerCase().includes(q)) ||
        (i.chassis_no && i.chassis_no.toLowerCase().includes(q)) ||
        (i.frame_no && i.frame_no.toLowerCase().includes(q)) ||
        (i.engine_no && i.engine_no.toLowerCase().includes(q)) ||
        (i.customer_name && i.customer_name.toLowerCase().includes(q)) ||
        (i.warehouse && i.warehouse.toLowerCase().includes(q)) ||
        (i.mov_name && i.mov_name.toLowerCase().includes(q)) ||
        (i.doc_code && i.doc_code.toLowerCase().includes(q))
      )
    })
  }, [items, searchQuery])

  const totalPages = Math.ceil(filteredItems.length / PAGE_SIZE) || 1
  const currentPageItems = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredItems.slice(start, start + PAGE_SIZE)
  }, [filteredItems, page])

  const totalAmount = useMemo(() => {
    return filteredItems.reduce((acc, cur) => {
      return (
        acc +
        (Number(cur.total_cost) ||
          Number(cur.total_amount) ||
          (Number(cur.qty1) || Number(cur.on_hand_qty) || 0) * (Number(cur.unit_cost) || 0) ||
          0)
      )
    }, 0)
  }, [filteredItems])

  const totalUnits = useMemo(() => {
    return filteredItems.reduce((acc, cur) => {
      return (
        acc +
        (Number(cur.on_hand_qty) ||
          Number(cur.qty1) ||
          Number(cur.total_qty) ||
          Number(cur.total_qty1) ||
          0)
      )
    }, 0)
  }, [filteredItems])

  // Keyboard Shortcuts matching AS/400
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault()
        handleTabChange("f1_name")
      } else if (e.key === "F2") {
        e.preventDefault()
        handleTabChange("f2_cost")
      } else if (e.key === "F3" && !e.altKey) {
        e.preventDefault()
        handleTabChange("f3_engine")
      } else if (e.key === "F4") {
        e.preventDefault()
        handleTabChange("f4_product")
      } else if (e.key === "F5") {
        e.preventDefault()
        fetchData()
      } else if (e.key === "F6" && !e.ctrlKey) {
        e.preventDefault()
        handleTabChange("f6_frame")
      } else if (e.key === "F7") {
        e.preventDefault()
        handleTabChange("f7_lot")
      } else if (e.key === "F10") {
        e.preventDefault()
        handleTabChange("f10_movement")
      } else if (e.key === "F11") {
        e.preventDefault()
        handleTabChange("f11_summary")
      } else if (e.key === "F12" || (e.key === "F3" && e.altKey)) {
        e.preventDefault()
        router.push("/inventory")
      } else if (e.key === "Enter") {
        fetchData()
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [router, fetchData])

  // Excel Export
  const handleExportExcel = () => {
    const curTab = TABS.find((t) => t.key === activeTab)
    const tabTitle = curTab ? `${curTab.fKey} - ${curTab.label}` : activeTab

    let headers: string[] = []
    let rows: (string | number | null | undefined)[][] = []

    if (activeTab === "f1_name") {
      headers = ["ลำดับ", "รหัสสินค้า", "ชื่อสินค้า (ไทย)", "ชื่อสินค้า (อังกฤษ)", "หน่วย", "ราคาทุนมาตรฐาน", "ราคาขายปลีก", "จำนวนคงเหลือ", "มูลค่าคงเหลือ (บาท)"]
      rows = filteredItems.map((r, idx) => [
        idx + 1,
        r.item_code,
        r.thai_name || "-",
        r.eng_name || "-",
        r.unit_thai || "-",
        r.standard_cost,
        r.retail_price,
        r.on_hand_qty,
        r.total_cost,
      ])
    } else if (activeTab === "f2_cost") {
      headers = ["ลำดับ", "รหัสสินค้า", "ชื่อสินค้า (ไทย)", "หน่วย", "ราคาทุน #1", "ราคาทุน #2", "ราคาขาย #1", "ราคาขาย #2"]
      rows = filteredItems.map((r, idx) => [
        idx + 1,
        r.item_code,
        r.thai_name || "-",
        r.unit_thai || "-",
        r.unit_cost_1,
        r.unit_cost_2,
        r.unit_price_1,
        r.unit_price_2,
      ])
    } else if (activeTab === "f3_engine") {
      headers = ["ลำดับ", "เลขคัสซี/ตัวถัง", "เลขเครื่องยนต์", "รหัสลูกค้า", "ชื่อลูกค้า", "รายละเอียดรุ่น"]
      rows = filteredItems.map((r, idx) => [
        idx + 1,
        r.frame_no,
        r.engine_no || "-",
        r.customer_code || "-",
        r.customer_name || "-",
        r.model_desc || "-",
      ])
    } else if (activeTab === "f4_product" || activeTab === "f5_warehouse") {
      headers = ["ลำดับ", "รหัสสินค้า", "ชื่อสินค้า", "คลัง", "สี", "เลขคัสซี", "เลขเครื่อง", "จำนวน", "ต้นทุน/หน่วย", "มูลค่ารวม", "วันที่รับ"]
      rows = filteredItems.map((r, idx) => [
        idx + 1,
        r.item_code,
        r.item_name || "-",
        `${r.warehouse} - ${r.warehouse_name || ""}`,
        r.color_code || "-",
        r.chassis_no || "-",
        r.engine_no || "-",
        r.qty1,
        r.unit_cost,
        r.total_cost,
        r.receive_date || "-",
      ])
    } else if (activeTab === "f6_frame") {
      headers = ["ลำดับ", "เลขคัสซี/ตัวถัง", "รหัสสินค้า", "ชื่อสินค้า", "สี", "คลัง", "จำนวน", "ต้นทุน/หน่วย", "มูลค่ารวม"]
      rows = filteredItems.map((r, idx) => [
        idx + 1,
        r.frame_no,
        r.item_code,
        r.item_name || "-",
        r.color_code || "-",
        `${r.warehouse} - ${r.warehouse_name || ""}`,
        r.qty1 || r.on_hand_qty,
        r.unit_cost,
        r.total_cost || r.total_amount,
      ])
    } else if (activeTab === "f7_lot") {
      headers = ["ลำดับ", "คลัง", "รหัสสินค้า", "สี", "เลขคัสซี", "Lot No.", "จำนวน", "ต้นทุน/หน่วย", "มูลค่ารวม"]
      rows = filteredItems.map((r, idx) => [
        idx + 1,
        `${r.warehouse} - ${r.warehouse_name || ""}`,
        r.item_code,
        r.color_code || "-",
        r.chassis_no || "-",
        r.lot_no,
        r.qty1,
        r.unit_cost,
        r.total_cost,
      ])
    } else if (activeTab === "f10_movement") {
      headers = ["ลำดับ", "วันที่เอกสาร", "รหัสเอกสาร", "เลขที่เอกสาร", "รหัสการเคลื่อนไหว", "ประเภทการเคลื่อนไหว", "รหัสสินค้า", "จากคลัง", "ไปคลัง", "จำนวน", "ต้นทุน/หน่วย", "มูลค่ารวม"]
      rows = filteredItems.map((r, idx) => [
        idx + 1,
        r.doc_date,
        r.doc_code,
        r.doc_no,
        r.mov_code,
        r.mov_name,
        r.item_code,
        r.from_wh,
        r.to_wh,
        r.qty1,
        r.unit_cost,
        r.total_cost,
      ])
    } else if (activeTab === "f11_summary") {
      headers = ["ลำดับ", "รหัสการเคลื่อนไหว", "ประเภทการเคลื่อนไหว", "จำนวนรวม", "มูลค่ารวม (บาท)"]
      rows = filteredItems.map((r, idx) => [
        idx + 1,
        r.mov_code,
        r.mov_name,
        r.total_qty1,
        r.total_cost,
      ])
    } else {
      headers = ["ลำดับ", "คลังสินค้า", "ชื่อคลังสินค้า", "จำนวนชนิดสินค้า", "จำนวนคงเหลือรวม", "มูลค่าสต็อกรวม (บาท)"]
      rows = filteredItems.map((r, idx) => [
        idx + 1,
        r.warehouse,
        r.warehouse_name || "-",
        r.distinct_items,
        r.total_qty,
        r.total_amount,
      ])
    }

    exportReportToExcel({
      reportCode: "ICQ110C",
      reportTitle: `สอบถามข้อมูลระบบสินค้าคงคลัง - ${tabTitle}`,
      params: {
        "บริษัท": "99 — บ.ระยองอีซูซุเซลส์ จก.",
        "สาขา": "00 — สำนักงานใหญ่",
        "คลังสินค้า": selectedWarehouse === "ALL" ? "ทุกคลังสินค้า" : selectedWarehouse,
        "รหัสสินค้า": itemCodeInput || "ทั้งหมด",
        "เลขคัสซี": frameNoInput || "ทั้งหมด",
      },
      headers,
      rows,
      summary: {
        "จำนวนรายการ": `${filteredItems.length} รายการ`,
        "รวมจำนวนทั้งสิ้น": totalUnits,
        "มูลค่ารวมทั้งสิ้น": totalAmount,
      },
    })
  }

  // Print Handling
  const handlePrint = () => {
    if (!printIframeRef.current) return
    const iframe = printIframeRef.current
    const doc = iframe.contentWindow?.document
    if (!doc) return

    const curTab = TABS.find((t) => t.key === activeTab)
    const tabTitle = curTab ? `${curTab.fKey} - ${curTab.label}` : activeTab

    doc.open()
    doc.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>ICQ110 - Inquiry Stock Information Hub</title>
        <style>
          @page { size: A4 landscape; margin: 8mm; }
          body { font-family: 'Courier New', monospace; font-size: 10px; margin: 0; color: #111; }
          .header { border-bottom: 2px solid #000; padding-bottom: 4px; margin-bottom: 6px; }
          .title { font-size: 13px; font-weight: bold; text-align: center; }
          .subtitle { font-size: 10px; display: flex; justify-content: space-between; margin-top: 4px; }
          table { width: 100%; border-collapse: collapse; margin-top: 6px; }
          th { border-top: 1px solid #000; border-bottom: 1px solid #000; padding: 4px 2px; text-align: left; font-size: 9px; font-weight: bold; }
          td { padding: 3px 2px; border-bottom: 1px dotted #ccc; font-size: 9px; }
          .text-right { text-align: right; }
          .text-center { text-align: center; }
          .font-bold { font-weight: bold; }
          .total-row { border-top: 2px solid #000; border-bottom: 2px solid #000; font-weight: bold; }
        </style>
      </head>
      <body>
        <div class="header">
          <div class="title">บริษัท ระยองอีซูซุเซลส์ จำกัด (สำนักงานใหญ่)</div>
          <div class="title">ICQ110: สอบถามข้อมูลระบบสินค้าคงคลัง (${tabTitle})</div>
          <div class="subtitle">
            <span>คลัง: ${selectedWarehouse === "ALL" ? "ทุกคลัง" : selectedWarehouse} | สินค้า: ${itemCodeInput || "ทั้งหมด"} | คัสซี: ${frameNoInput || "ทั้งหมด"}</span>
            <span>วันที่พิมพ์: ${new Date().toLocaleDateString("th-TH")} ${new Date().toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" })}</span>
          </div>
        </div>
        <table>
          <thead>
            <tr>
              <th class="text-center" style="width: 30px;">#</th>
              <th>รหัส / คัสซี</th>
              <th>รายละเอียด</th>
              <th class="text-center">คลัง</th>
              <th class="text-right">จำนวน</th>
              <th class="text-right">ต้นทุน/หน่วย</th>
              <th class="text-right">มูลค่ารวม</th>
            </tr>
          </thead>
          <tbody>
            ${filteredItems
              .slice(0, 500)
              .map(
                (r, idx) => `
              <tr>
                <td class="text-center">${idx + 1}</td>
                <td class="font-bold">${r.chassis_no || r.frame_no || r.item_code || r.warehouse || r.mov_code || "-"}</td>
                <td>${r.thai_name || r.item_name || r.customer_name || r.mov_name || "-"}</td>
                <td class="text-center">${r.warehouse || r.from_wh || "-"}</td>
                <td class="text-right font-bold">${(r.qty1 || r.on_hand_qty || r.total_qty || r.total_qty1 || 0).toLocaleString()}</td>
                <td class="text-right">${formatCurrency(r.unit_cost || r.standard_cost || 0)}</td>
                <td class="text-right font-bold">${formatCurrency(r.total_cost || r.total_amount || 0)}</td>
              </tr>
            `
              )
              .join("")}
            <tr class="total-row">
              <td colspan="4" class="text-center font-bold">รวมทั้งสิ้น (${filteredItems.length} รายการ)</td>
              <td class="text-right font-bold">${totalUnits.toLocaleString()}</td>
              <td></td>
              <td class="text-right font-bold">${formatCurrency(totalAmount)}</td>
            </tr>
          </tbody>
        </table>
      </body>
      </html>
    `)
    doc.close()
    iframe.contentWindow?.focus()
    iframe.contentWindow?.print()
  }

  return (
    <div className="flex flex-col min-h-[calc(100vh-3.5rem)] bg-slate-50/50">
      {/* Hidden Iframe for Direct A4 Printing */}
      <iframe ref={printIframeRef} className="hidden" title="ICQ110PrintFrame" />

      {/* Top Header Bar */}
      <div className="p-3 bg-white border-b border-slate-200 shadow-sm sticky top-0 z-10 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
              ICQ110
            </span>
            <span className="text-sm font-bold text-slate-800">
              สอบถามข้อมูลระบบสินค้าคงคลัง (Inquiry Stock Information Hub)
            </span>
            <Badge variant="outline" className="text-[10px] text-emerald-700 bg-emerald-50 border-emerald-200 font-mono">
              INQUIRY (Q)
            </Badge>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={fetchData}
              className="h-7 px-2.5 text-xs text-slate-700 border-slate-300 hover:bg-slate-100"
              title="รีเฟรชข้อมูล (F5)"
            >
              <RefreshCw className={cn("h-3.5 w-3.5 mr-1", loading && "animate-spin")} />
              รีเฟรช (F5)
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPrintModalOpen(true)}
              className="h-7 px-2.5 text-xs text-blue-700 border-blue-200 hover:bg-blue-50"
            >
              <Printer className="h-3.5 w-3.5 mr-1" />
              พิมพ์รายงาน
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleExportExcel}
              className="h-7 px-2.5 text-xs text-emerald-700 border-emerald-300 hover:bg-emerald-50"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 mr-1 text-emerald-600" />
              Excel (F6)
            </Button>
          </div>
        </div>

        {/* AS/400 Parameter Bar (SCRN01 / SCRN02) */}
        <div className="bg-slate-50 border border-slate-200 rounded p-2 text-xs flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5">
            <span className="text-slate-600 font-medium">บริษัท:</span>
            <span className="font-mono font-bold text-red-700 dark:text-red-400 bg-red-50 px-2 py-0.5 rounded border border-red-200">
              99 — บ.ระยองอีซูซุเซลส์ จก.
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-slate-600 font-medium">สาขา:</span>
            <span className="font-mono font-bold text-red-700 dark:text-red-400 bg-red-50 px-2 py-0.5 rounded border border-red-200">
              00 — สำนักงานใหญ่
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-slate-600 font-medium">คลังสินค้า:</span>
            <select
              value={selectedWarehouse}
              onChange={(e) => {
                setSelectedWarehouse(e.target.value)
                setPage(1)
              }}
              className="h-7 px-2 text-xs font-mono bg-white text-slate-800 border border-slate-300 rounded shadow-sm focus:ring-1 focus:ring-blue-500"
            >
              <option value="ALL">-- ทุกคลังสินค้า (ALL) --</option>
              {warehouses.map((w) => (
                <option key={w.code} value={w.code}>
                  {w.code} : {w.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-slate-600 font-medium">รหัสสินค้า:</span>
            <Input
              value={itemCodeInput}
              onChange={(e) => setItemCodeInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && fetchData()}
              placeholder="ทั้งหมด..."
              className="h-7 w-28 text-xs font-mono bg-white border-slate-300 uppercase"
              maxLength={20}
            />
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-slate-600 font-medium">เลขคัสซี:</span>
            <Input
              value={frameNoInput}
              onChange={(e) => setFrameNoInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && fetchData()}
              placeholder="ทั้งหมด..."
              className="h-7 w-36 text-xs font-mono bg-white border-slate-300 uppercase"
              maxLength={20}
            />
          </div>

          <div className="flex items-center gap-1.5 ml-auto">
            <Search className="h-3.5 w-3.5 text-slate-400" />
            <Input
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value)
                setPage(1)
              }}
              placeholder="ค้นหาด่วนในผลลัพธ์..."
              className="h-7 w-44 text-xs bg-white border-slate-300"
            />
          </div>
        </div>

        {/* AS/400 Inquiry Subfile Tabs (F1 - F11) */}
        <div className="flex items-center gap-1 overflow-x-auto pb-1 pt-0.5 border-t border-slate-100 scrollbar-thin">
          {TABS.map((tab) => {
            const Icon = tab.icon
            const isActive = activeTab === tab.key
            return (
              <button
                key={tab.key}
                onClick={() => handleTabChange(tab.key)}
                className={cn(
                  "flex items-center gap-1 px-2.5 py-1 text-xs rounded transition-all whitespace-nowrap font-medium",
                  isActive
                    ? "bg-blue-700 text-white shadow-sm font-semibold"
                    : "bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200"
                )}
                title={`${tab.fKey} - ${tab.label} (${tab.as400Subfile})`}
              >
                <span className={cn("font-mono text-[10px] font-bold px-1 rounded", isActive ? "bg-blue-900 text-blue-100" : "bg-white text-slate-600 border border-slate-200")}>
                  {tab.fKey}
                </span>
                <Icon className="h-3 w-3" />
                <span>{tab.label}</span>
              </button>
            )
          })}
        </div>
      </div>

      {/* Main Table */}
      <div className="flex-1 p-3 overflow-auto">
        <div className="bg-white rounded border border-slate-200 shadow-sm overflow-hidden">
          <Table>
            <TableHeader className="bg-slate-100/90 text-slate-700 sticky top-0 z-10 text-[11px]">
              {/* F1: Search Name */}
              {activeTab === "f1_name" && (
                <TableRow className="h-8">
                  <TableHead className="w-12 text-center font-bold">ลำดับ</TableHead>
                  <TableHead className="w-32 font-bold">รหัสสินค้า</TableHead>
                  <TableHead className="min-w-[240px] font-bold">ชื่อสินค้า (ไทย)</TableHead>
                  <TableHead className="min-w-[200px] font-bold">ชื่อภาษาอังกฤษ</TableHead>
                  <TableHead className="w-20 text-center font-bold">หน่วยนับ</TableHead>
                  <TableHead className="w-28 text-right font-bold">ราคาทุน</TableHead>
                  <TableHead className="w-28 text-right font-bold text-emerald-700">ราคาขายปลีก</TableHead>
                  <TableHead className="w-24 text-right font-bold">คงเหลือ</TableHead>
                  <TableHead className="w-36 text-right font-bold">มูลค่าคงเหลือ (บาท)</TableHead>
                </TableRow>
              )}

              {/* F2: Cost & Price */}
              {activeTab === "f2_cost" && (
                <TableRow className="h-8">
                  <TableHead className="w-12 text-center font-bold">ลำดับ</TableHead>
                  <TableHead className="w-32 font-bold">รหัสสินค้า</TableHead>
                  <TableHead className="min-w-[260px] font-bold">ชื่อสินค้า (ไทย)</TableHead>
                  <TableHead className="w-20 text-center font-bold">หน่วยนับ</TableHead>
                  <TableHead className="w-32 text-right font-bold">ราคาทุน #1</TableHead>
                  <TableHead className="w-32 text-right font-bold">ราคาทุน #2</TableHead>
                  <TableHead className="w-32 text-right font-bold text-emerald-700">ราคาขาย #1</TableHead>
                  <TableHead className="w-32 text-right font-bold text-emerald-700">ราคาขาย #2</TableHead>
                </TableRow>
              )}

              {/* F3: Engine & Customer */}
              {activeTab === "f3_engine" && (
                <TableRow className="h-8">
                  <TableHead className="w-12 text-center font-bold">ลำดับ</TableHead>
                  <TableHead className="w-48 font-bold">เลขคัสซี/ตัวถัง</TableHead>
                  <TableHead className="w-32 font-bold">เลขเครื่องยนต์</TableHead>
                  <TableHead className="w-28 font-bold">รหัสลูกค้า</TableHead>
                  <TableHead className="min-w-[260px] font-bold">ชื่อลูกค้า</TableHead>
                  <TableHead className="min-w-[180px] font-bold">รายละเอียดรุ่น</TableHead>
                </TableRow>
              )}

              {/* F4: Stock by Product */}
              {activeTab === "f4_product" && (
                <TableRow className="h-8">
                  <TableHead className="w-12 text-center font-bold">ลำดับ</TableHead>
                  <TableHead className="w-28 font-bold">รหัสสินค้า</TableHead>
                  <TableHead className="min-w-[180px] font-bold">ชื่อสินค้า</TableHead>
                  <TableHead className="w-36 font-bold">คลังสินค้า</TableHead>
                  <TableHead className="w-16 text-center font-bold">สี</TableHead>
                  <TableHead className="w-44 font-bold">เลขคัสซี</TableHead>
                  <TableHead className="w-28 font-bold">เลขเครื่อง</TableHead>
                  <TableHead className="w-20 text-right font-bold">จำนวน</TableHead>
                  <TableHead className="w-28 text-right font-bold">ต้นทุน/หน่วย</TableHead>
                  <TableHead className="w-32 text-right font-bold">มูลค่ารวม (บาท)</TableHead>
                  <TableHead className="w-24 text-center font-bold">วันที่รับ</TableHead>
                </TableRow>
              )}

              {/* F5: Stock by Warehouse */}
              {activeTab === "f5_warehouse" && (
                <TableRow className="h-8">
                  <TableHead className="w-12 text-center font-bold">ลำดับ</TableHead>
                  <TableHead className="w-36 font-bold">คลังสินค้า</TableHead>
                  <TableHead className="w-28 font-bold">รหัสสินค้า</TableHead>
                  <TableHead className="min-w-[180px] font-bold">ชื่อสินค้า</TableHead>
                  <TableHead className="w-16 text-center font-bold">สี</TableHead>
                  <TableHead className="w-44 font-bold">เลขคัสซี</TableHead>
                  <TableHead className="w-28 font-bold">เลขเครื่อง</TableHead>
                  <TableHead className="w-20 text-right font-bold">จำนวน</TableHead>
                  <TableHead className="w-28 text-right font-bold">ต้นทุน/หน่วย</TableHead>
                  <TableHead className="w-32 text-right font-bold">มูลค่ารวม (บาท)</TableHead>
                </TableRow>
              )}

              {/* F6: Stock by Frame */}
              {activeTab === "f6_frame" && (
                <TableRow className="h-8">
                  <TableHead className="w-12 text-center font-bold">ลำดับ</TableHead>
                  <TableHead className="w-44 font-bold">เลขคัสซี/ตัวถัง</TableHead>
                  <TableHead className="w-28 font-bold">รหัสสินค้า</TableHead>
                  <TableHead className="min-w-[200px] font-bold">รายละเอียดสินค้า</TableHead>
                  <TableHead className="w-16 text-center font-bold">สี</TableHead>
                  <TableHead className="w-36 font-bold">คลัง</TableHead>
                  <TableHead className="w-20 text-right font-bold">จำนวน</TableHead>
                  <TableHead className="w-28 text-right font-bold">ต้นทุน/หน่วย</TableHead>
                  <TableHead className="w-36 text-right font-bold">มูลค่ารวม (บาท)</TableHead>
                </TableRow>
              )}

              {/* F7: Stock by Lot */}
              {activeTab === "f7_lot" && (
                <TableRow className="h-8">
                  <TableHead className="w-12 text-center font-bold">ลำดับ</TableHead>
                  <TableHead className="w-36 font-bold">คลังสินค้า</TableHead>
                  <TableHead className="w-28 font-bold">รหัสสินค้า</TableHead>
                  <TableHead className="w-16 text-center font-bold">สี</TableHead>
                  <TableHead className="w-44 font-bold">เลขคัสซี</TableHead>
                  <TableHead className="w-24 text-center font-bold">Lot No.</TableHead>
                  <TableHead className="w-20 text-right font-bold">จำนวน</TableHead>
                  <TableHead className="w-28 text-right font-bold">ต้นทุน/หน่วย</TableHead>
                  <TableHead className="w-36 text-right font-bold">มูลค่ารวม (บาท)</TableHead>
                </TableRow>
              )}

              {/* F10: Movement Detail */}
              {activeTab === "f10_movement" && (
                <TableRow className="h-8">
                  <TableHead className="w-12 text-center font-bold">ลำดับ</TableHead>
                  <TableHead className="w-24 text-center font-bold">วันที่เอกสาร</TableHead>
                  <TableHead className="w-20 text-center font-bold">รหัสเอกสาร</TableHead>
                  <TableHead className="w-24 text-center font-bold">เลขที่เอกสาร</TableHead>
                  <TableHead className="w-48 font-bold">การเคลื่อนไหว</TableHead>
                  <TableHead className="w-28 font-bold">รหัสสินค้า</TableHead>
                  <TableHead className="w-24 text-center font-bold">จากคลัง</TableHead>
                  <TableHead className="w-24 text-center font-bold">ไปคลัง</TableHead>
                  <TableHead className="w-20 text-right font-bold">จำนวน</TableHead>
                  <TableHead className="w-28 text-right font-bold">ต้นทุน/หน่วย</TableHead>
                  <TableHead className="w-32 text-right font-bold">มูลค่ารวม (บาท)</TableHead>
                </TableRow>
              )}

              {/* F11: Movement Summary */}
              {activeTab === "f11_summary" && (
                <TableRow className="h-8">
                  <TableHead className="w-12 text-center font-bold">ลำดับ</TableHead>
                  <TableHead className="w-28 font-bold text-center">รหัสเคลื่อนไหว</TableHead>
                  <TableHead className="min-w-[240px] font-bold">ประเภทการเคลื่อนไหว</TableHead>
                  <TableHead className="w-32 text-right font-bold">จำนวนรวม</TableHead>
                  <TableHead className="w-40 text-right font-bold">มูลค่ารวม (บาท)</TableHead>
                </TableRow>
              )}

              {/* Warehouses Overview */}
              {activeTab === "warehouses" && (
                <TableRow className="h-8">
                  <TableHead className="w-12 text-center font-bold">ลำดับ</TableHead>
                  <TableHead className="w-32 font-bold">รหัสคลัง</TableHead>
                  <TableHead className="min-w-[200px] font-bold">ชื่อคลังสินค้า</TableHead>
                  <TableHead className="w-40 text-center font-bold">จำนวนชนิดสินค้า</TableHead>
                  <TableHead className="w-40 text-right font-bold">จำนวนคงเหลือรวม</TableHead>
                  <TableHead className="min-w-[200px] text-right font-bold">มูลค่าสต็อกรวม (บาท)</TableHead>
                </TableRow>
              )}
            </TableHeader>

            <TableBody className="text-[12px] divide-y divide-slate-100">
              {loading ? (
                <TableRow>
                  <TableCell colSpan={11} className="h-40 text-center text-slate-400">
                    <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2 text-slate-400" />
                    กำลังดึงข้อมูลการสืบค้นสินค้าคงคลังจาก AS/400 (iszdta)...
                  </TableCell>
                </TableRow>
              ) : currentPageItems.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={11} className="h-40 text-center text-slate-400">
                    ไม่พบข้อมูลการสืบค้นตามเงื่อนไขที่ระบุ
                  </TableCell>
                </TableRow>
              ) : (
                currentPageItems.map((r, idx) => {
                  const actualIdx = (page - 1) * PAGE_SIZE + idx
                  const isSelected = selectedRowIndex === actualIdx
                  return (
                    <TableRow
                      key={`row-${actualIdx}`}
                      onClick={() => setSelectedRowIndex(actualIdx)}
                      className={cn(
                        "h-8 py-1 px-2.5 cursor-pointer transition-colors",
                        isSelected
                          ? "bg-blue-50 text-blue-900 border-l-2 border-l-blue-600 font-medium"
                          : "hover:bg-slate-50 text-slate-700"
                      )}
                    >
                      <TableCell className="text-center font-mono text-[11px] text-slate-500 py-1">
                        {actualIdx + 1}
                      </TableCell>

                      {/* F1: Search Name */}
                      {activeTab === "f1_name" && (
                        <>
                          <TableCell className="font-mono text-[11px] font-bold text-blue-700 py-1">
                            {r.item_code}
                          </TableCell>
                          <TableCell className="py-1 font-medium text-slate-900 truncate max-w-[240px]">
                            {r.thai_name || r.display_name}
                          </TableCell>
                          <TableCell className="py-1 text-slate-600 truncate max-w-[200px]">
                            {r.eng_name || "-"}
                          </TableCell>
                          <TableCell className="text-center text-slate-600 py-1 text-[11px]">
                            {r.unit_thai || r.unit_eng || "-"}
                          </TableCell>
                          <TableCell className="text-right font-mono text-[11px] text-slate-700 py-1">
                            {formatCurrency(r.standard_cost)}
                          </TableCell>
                          <TableCell className="text-right font-mono text-[11px] font-semibold text-emerald-700 py-1">
                            {formatCurrency(r.retail_price)}
                          </TableCell>
                          <TableCell className="text-right font-mono text-[11px] font-bold text-slate-900 py-1">
                            {Number(r.on_hand_qty).toLocaleString()}
                          </TableCell>
                          <TableCell className="text-right font-mono text-[11px] font-bold text-rose-700 py-1">
                            {formatCurrency(r.total_cost)}
                          </TableCell>
                        </>
                      )}

                      {/* F2: Cost & Price */}
                      {activeTab === "f2_cost" && (
                        <>
                          <TableCell className="font-mono text-[11px] font-bold text-blue-700 py-1">
                            {r.item_code}
                          </TableCell>
                          <TableCell className="py-1 font-medium text-slate-900 truncate max-w-[260px]">
                            {r.thai_name || "-"}
                          </TableCell>
                          <TableCell className="text-center text-slate-600 py-1 text-[11px]">
                            {r.unit_thai || "-"}
                          </TableCell>
                          <TableCell className="text-right font-mono text-[11px] text-slate-700 py-1">
                            {formatCurrency(r.unit_cost_1)}
                          </TableCell>
                          <TableCell className="text-right font-mono text-[11px] text-slate-500 py-1">
                            {formatCurrency(r.unit_cost_2)}
                          </TableCell>
                          <TableCell className="text-right font-mono text-[11px] font-bold text-emerald-700 py-1">
                            {formatCurrency(r.unit_price_1)}
                          </TableCell>
                          <TableCell className="text-right font-mono text-[11px] text-emerald-600 py-1">
                            {formatCurrency(r.unit_price_2)}
                          </TableCell>
                        </>
                      )}

                      {/* F3: Engine & Customer */}
                      {activeTab === "f3_engine" && (
                        <>
                          <TableCell className="font-mono text-[11px] font-bold text-blue-700 py-1">
                            {r.frame_no}
                          </TableCell>
                          <TableCell className="font-mono text-[11px] font-bold text-emerald-700 py-1">
                            {r.engine_no || "-"}
                          </TableCell>
                          <TableCell className="font-mono text-[11px] text-slate-600 py-1">
                            {r.customer_code || "-"}
                          </TableCell>
                          <TableCell className="py-1 text-slate-900 font-medium truncate max-w-[260px]">
                            {r.customer_name || "-"}
                          </TableCell>
                          <TableCell className="py-1 text-slate-600 truncate max-w-[180px]">
                            {r.model_desc || "-"}
                          </TableCell>
                        </>
                      )}

                      {/* F4: Stock by Product */}
                      {activeTab === "f4_product" && (
                        <>
                          <TableCell className="font-mono text-[11px] font-bold text-blue-700 py-1">
                            {r.item_code}
                          </TableCell>
                          <TableCell className="py-1 text-slate-900 truncate max-w-[180px]">
                            {r.item_name || "-"}
                          </TableCell>
                          <TableCell className="py-1 text-[11px] font-mono text-slate-800">
                            {r.warehouse} <span className="text-slate-500 font-sans">({r.warehouse_name})</span>
                          </TableCell>
                          <TableCell className="text-center font-mono text-[11px] text-slate-600 py-1">
                            {r.color_code || "-"}
                          </TableCell>
                          <TableCell className="font-mono text-[11px] font-bold text-slate-900 py-1">
                            {r.chassis_no || "-"}
                          </TableCell>
                          <TableCell className="font-mono text-[11px] text-emerald-700 py-1">
                            {r.engine_no || "-"}
                          </TableCell>
                          <TableCell className="text-right font-mono text-[11px] font-bold text-slate-900 py-1">
                            {r.qty1.toLocaleString()}
                          </TableCell>
                          <TableCell className="text-right font-mono text-[11px] text-slate-700 py-1">
                            {formatCurrency(r.unit_cost)}
                          </TableCell>
                          <TableCell className="text-right font-mono text-[11px] font-bold text-rose-700 py-1">
                            {formatCurrency(r.total_cost)}
                          </TableCell>
                          <TableCell className="text-center font-mono text-[11px] text-slate-600 py-1">
                            {r.receive_date}
                          </TableCell>
                        </>
                      )}

                      {/* F5: Stock by Warehouse */}
                      {activeTab === "f5_warehouse" && (
                        <>
                          <TableCell className="py-1 text-[11px] font-mono font-bold text-blue-700">
                            {r.warehouse} <span className="text-slate-500 font-sans font-normal">({r.warehouse_name})</span>
                          </TableCell>
                          <TableCell className="font-mono text-[11px] font-bold text-slate-900 py-1">
                            {r.item_code}
                          </TableCell>
                          <TableCell className="py-1 text-slate-800 truncate max-w-[180px]">
                            {r.item_name || "-"}
                          </TableCell>
                          <TableCell className="text-center font-mono text-[11px] text-slate-600 py-1">
                            {r.color_code || "-"}
                          </TableCell>
                          <TableCell className="font-mono text-[11px] font-bold text-slate-900 py-1">
                            {r.chassis_no || "-"}
                          </TableCell>
                          <TableCell className="font-mono text-[11px] text-emerald-700 py-1">
                            {r.engine_no || "-"}
                          </TableCell>
                          <TableCell className="text-right font-mono text-[11px] font-bold text-slate-900 py-1">
                            {r.qty1.toLocaleString()}
                          </TableCell>
                          <TableCell className="text-right font-mono text-[11px] text-slate-700 py-1">
                            {formatCurrency(r.unit_cost)}
                          </TableCell>
                          <TableCell className="text-right font-mono text-[11px] font-bold text-rose-700 py-1">
                            {formatCurrency(r.total_cost)}
                          </TableCell>
                        </>
                      )}

                      {/* F6: Stock by Frame */}
                      {activeTab === "f6_frame" && (
                        <>
                          <TableCell className="font-mono text-[11px] font-bold text-blue-700 py-1">
                            {r.frame_no}
                          </TableCell>
                          <TableCell className="font-mono text-[11px] font-medium text-slate-800 py-1">
                            {r.item_code}
                          </TableCell>
                          <TableCell className="py-1 text-slate-900 truncate max-w-[200px]" title={r.item_name || r.item_code}>
                            {r.item_name || r.item_code}
                          </TableCell>
                          <TableCell className="text-center font-mono text-[11px] text-slate-600 py-1">
                            {r.color_code || "-"}
                          </TableCell>
                          <TableCell className="font-mono text-[11px] text-slate-800 py-1">
                            {r.warehouse} <span className="text-slate-500 font-sans">({r.warehouse_name})</span>
                          </TableCell>
                          <TableCell className="text-right font-mono text-[11px] font-bold text-slate-900 py-1">
                            {(r.qty1 || r.on_hand_qty || 0).toLocaleString()}
                          </TableCell>
                          <TableCell className="text-right font-mono text-[11px] text-slate-700 py-1">
                            {formatCurrency(r.unit_cost)}
                          </TableCell>
                          <TableCell className="text-right font-mono text-[11px] font-bold text-rose-700 py-1">
                            {formatCurrency(r.total_cost || r.total_amount)}
                          </TableCell>
                        </>
                      )}

                      {/* F7: Stock by Lot */}
                      {activeTab === "f7_lot" && (
                        <>
                          <TableCell className="font-mono text-[11px] text-slate-800 py-1">
                            {r.warehouse} <span className="text-slate-500 font-sans">({r.warehouse_name})</span>
                          </TableCell>
                          <TableCell className="font-mono text-[11px] font-bold text-blue-700 py-1">
                            {r.item_code}
                          </TableCell>
                          <TableCell className="text-center font-mono text-[11px] text-slate-600 py-1">
                            {r.color_code || "-"}
                          </TableCell>
                          <TableCell className="font-mono text-[11px] font-bold text-slate-900 py-1">
                            {r.chassis_no || "-"}
                          </TableCell>
                          <TableCell className="text-center font-mono text-[11px] font-bold text-amber-700 py-1">
                            {r.lot_no}
                          </TableCell>
                          <TableCell className="text-right font-mono text-[11px] font-bold text-slate-900 py-1">
                            {r.qty1.toLocaleString()}
                          </TableCell>
                          <TableCell className="text-right font-mono text-[11px] text-slate-700 py-1">
                            {formatCurrency(r.unit_cost)}
                          </TableCell>
                          <TableCell className="text-right font-mono text-[11px] font-bold text-rose-700 py-1">
                            {formatCurrency(r.total_cost)}
                          </TableCell>
                        </>
                      )}

                      {/* F10: Movement Detail */}
                      {activeTab === "f10_movement" && (
                        <>
                          <TableCell className="text-center font-mono text-[11px] text-slate-800 py-1">
                            {r.doc_date}
                          </TableCell>
                          <TableCell className="text-center font-mono text-[11px] text-blue-700 font-bold py-1">
                            {r.doc_code}
                          </TableCell>
                          <TableCell className="text-center font-mono text-[11px] text-slate-900 py-1">
                            {r.doc_no}
                          </TableCell>
                          <TableCell className="py-1">
                            <span className="font-mono font-bold text-slate-900">{r.mov_code}</span>{" "}
                            <span className="text-slate-600">({r.mov_name})</span>
                          </TableCell>
                          <TableCell className="font-mono text-[11px] font-bold text-blue-700 py-1">
                            {r.item_code}
                          </TableCell>
                          <TableCell className="text-center font-mono text-[11px] text-slate-700 py-1">
                            {r.from_wh || "-"}
                          </TableCell>
                          <TableCell className="text-center font-mono text-[11px] text-slate-700 py-1">
                            {r.to_wh || "-"}
                          </TableCell>
                          <TableCell className="text-right font-mono text-[11px] font-bold text-slate-900 py-1">
                            {r.qty1.toLocaleString()}
                          </TableCell>
                          <TableCell className="text-right font-mono text-[11px] text-slate-700 py-1">
                            {formatCurrency(r.unit_cost)}
                          </TableCell>
                          <TableCell className="text-right font-mono text-[11px] font-bold text-rose-700 py-1">
                            {formatCurrency(r.total_cost)}
                          </TableCell>
                        </>
                      )}

                      {/* F11: Movement Summary */}
                      {activeTab === "f11_summary" && (
                        <>
                          <TableCell className="text-center font-mono text-[11px] font-bold text-blue-700 py-1">
                            {r.mov_code}
                          </TableCell>
                          <TableCell className="py-1 font-medium text-slate-900">
                            {r.mov_name}
                          </TableCell>
                          <TableCell className="text-right font-mono text-[11px] font-bold text-slate-900 py-1">
                            {r.total_qty1.toLocaleString()} หน่วย
                          </TableCell>
                          <TableCell className="text-right font-mono text-[11px] font-bold text-rose-700 py-1">
                            {formatCurrency(r.total_cost)}
                          </TableCell>
                        </>
                      )}

                      {/* Warehouses Overview */}
                      {activeTab === "warehouses" && (
                        <>
                          <TableCell className="font-mono text-[11px] font-bold text-blue-700 py-1">
                            {r.warehouse}
                          </TableCell>
                          <TableCell className="py-1 font-medium text-slate-900">
                            {r.warehouse_name || "-"}
                          </TableCell>
                          <TableCell className="text-center font-mono text-[11px] text-slate-700 py-1">
                            {r.distinct_items.toLocaleString()} ชนิด
                          </TableCell>
                          <TableCell className="text-right font-mono text-[11px] font-bold text-slate-900 py-1">
                            {r.total_qty.toLocaleString()} หน่วย
                          </TableCell>
                          <TableCell className="text-right font-mono text-[11px] font-bold text-rose-700 py-1">
                            {formatCurrency(r.total_amount)}
                          </TableCell>
                        </>
                      )}
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* Sticky Footer */}
      <div className="sticky bottom-0 z-20 bg-white border-t border-slate-200 px-4 py-2 shadow-md flex items-center justify-between gap-4 text-xs">
        <div className="flex items-center gap-4 text-slate-600">
          <span>
            จำนวนข้อมูล: <strong className="text-slate-900 font-mono">{filteredItems.length}</strong> รายการ
          </span>
          <span>
            รวมจำนวน: <strong className="text-blue-700 font-mono">{totalUnits.toLocaleString()}</strong> หน่วย
          </span>
          <span>
            มูลค่ารวม: <strong className="text-rose-700 font-mono">{formatCurrency(totalAmount)}</strong> บาท
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1}
            className="h-7 w-7 p-0 text-slate-600"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="text-xs font-mono text-slate-600 px-2">
            {page} / {totalPages}
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page >= totalPages}
            className="h-7 w-7 p-0 text-slate-600"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportExcel}
            className="h-7 px-3 text-xs text-emerald-700 border-emerald-300 hover:bg-emerald-50"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 mr-1 text-emerald-600" />
            ส่งออก Excel (F6)
          </Button>
          <Button
            size="sm"
            onClick={() => router.push("/inventory")}
            className="h-7 px-3 text-xs bg-slate-800 hover:bg-slate-900 text-white"
          >
            <LogOut className="h-3.5 w-3.5 mr-1" />
            ออก (F12 / F3)
          </Button>
        </div>
      </div>

      {/* Print Preview Modal */}
      <Dialog open={printModalOpen} onOpenChange={setPrintModalOpen}>
        <DialogContent className="max-w-4xl max-h-[85vh] flex flex-col bg-white">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold flex items-center gap-2">
              <Printer className="h-4 w-4 text-blue-600" />
              ตัวอย่างรายงานสอบถามสินค้าคงคลัง (ICQ110 Print Preview)
            </DialogTitle>
          </DialogHeader>

          <div className="flex-1 overflow-auto border border-slate-200 rounded p-4 font-mono text-[11px] bg-slate-50 space-y-3">
            <div className="border-b border-slate-300 pb-2 text-center space-y-1">
              <div className="font-bold text-sm text-slate-900">บริษัท ระยองอีซูซุเซลส์ จำกัด (สำนักงานใหญ่)</div>
              <div className="font-bold text-slate-800">
                รายงานสอบถามข้อมูลระบบสินค้าคงคลัง ({TABS.find((t) => t.key === activeTab)?.label})
              </div>
              <div className="text-[10px] text-slate-500 flex justify-between pt-1">
                <span>คลัง: {selectedWarehouse === "ALL" ? "ทุกคลังสินค้า" : selectedWarehouse}</span>
                <span>จำนวนข้อมูล: {filteredItems.length} รายการ</span>
                <span>วันที่พิมพ์: {new Date().toLocaleDateString("th-TH")}</span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-400 text-slate-700 text-[10px]">
                    <th className="py-1 text-center w-8">#</th>
                    <th className="py-1">รหัส / คัสซี</th>
                    <th className="py-1">รายละเอียด</th>
                    <th className="py-1 text-center">คลัง</th>
                    <th className="py-1 text-right">จำนวน</th>
                    <th className="py-1 text-right">ต้นทุน/หน่วย</th>
                    <th className="py-1 text-right">มูลค่ารวม</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-[10px]">
                  {filteredItems.slice(0, 50).map((r, idx) => (
                    <tr key={idx} className="hover:bg-white">
                      <td className="py-1 text-center text-slate-500">{idx + 1}</td>
                      <td className="py-1 font-bold text-blue-700">
                        {r.chassis_no || r.frame_no || r.item_code || r.warehouse || r.mov_code || "-"}
                      </td>
                      <td className="py-1 text-slate-800 truncate max-w-[220px]">
                        {r.thai_name || r.item_name || r.customer_name || r.mov_name || "-"}
                      </td>
                      <td className="py-1 text-center text-slate-600">
                        {r.warehouse || r.from_wh || "-"}
                      </td>
                      <td className="py-1 text-right font-bold text-slate-900">
                        {(r.qty1 || r.on_hand_qty || r.total_qty || r.total_qty1 || 0).toLocaleString()}
                      </td>
                      <td className="py-1 text-right text-slate-600">
                        {formatCurrency(r.unit_cost || r.standard_cost || 0)}
                      </td>
                      <td className="py-1 text-right font-bold text-rose-700">
                        {formatCurrency(r.total_cost || r.total_amount || 0)}
                      </td>
                    </tr>
                  ))}
                  {filteredItems.length > 50 && (
                    <tr>
                      <td colSpan={7} className="text-center py-2 text-slate-400 italic">
                        ... แสดงตัวอย่าง 50 รายการแรกจากทั้งหมด {filteredItems.length} รายการ (พิมพ์จริงจะพิมพ์ครบทั้งหมด) ...
                      </td>
                    </tr>
                  )}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-slate-800 font-bold text-slate-900 text-[11px]">
                    <td colSpan={4} className="py-2 text-center">
                      รวมทั้งสิ้น ({filteredItems.length} รายการ)
                    </td>
                    <td className="py-2 text-right text-blue-700">{totalUnits.toLocaleString()}</td>
                    <td className="py-2"></td>
                    <td className="py-2 text-right text-rose-700">{formatCurrency(totalAmount)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button variant="outline" size="sm" onClick={() => setPrintModalOpen(false)}>
              ปิด
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setPrintModalOpen(false)
                handlePrint()
              }}
              className="bg-blue-700 hover:bg-blue-800 text-white"
            >
              <Printer className="h-4 w-4 mr-1" />
              พิมพ์เอกสาร (A4 แนวนอน)
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
