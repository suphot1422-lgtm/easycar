"use client"

import { useState, useEffect } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { MENU_SYSTEMS } from "@/lib/menu-data"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  Folder,
  FileText,
  ArrowRight,
  Building,
  Wrench,
  Armchair,
  Car,
  HardHat,
  Coins,
  TrendingDown,
  Layers,
  RefreshCw,
  Search,
  ExternalLink,
  LogOut,
} from "lucide-react"
import { formatCurrency, cn, as400SortCompare } from "@/lib/utils"
import { AssetCardModal } from "./components/AssetCardModal"

export default function System16AssetsHubPage() {
  const router = useRouter()
  const system = MENU_SYSTEMS.find((s) => s.number === 16)
  const [companyCode, setCompanyCode] = useState("99")
  const [kpiData, setKpiData] = useState<any | null>(null)
  const [recentAssets, setRecentAssets] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [selectedAssetForCard, setSelectedAssetForCard] = useState<any | null>(null)
  const [cardModalOpen, setCardModalOpen] = useState(false)

  // Keyboard shortcut listener for F3
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        router.push("/dashboard")
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [router])

  const loadData = async () => {
    setLoading(true)
    try {
      const [kpiRes, assetsRes] = await Promise.all([
        fetch(`/api/v1/assets/kpis?company_code=${companyCode}`),
        fetch(`/api/v1/assets/items?company_code=${companyCode}&limit=10`),
      ])

      if (kpiRes.ok) {
        const kpiJson = await kpiRes.json()
        setKpiData(kpiJson)
      }
      if (assetsRes.ok) {
        const assetsJson = await assetsRes.json()
        setRecentAssets(assetsJson.items || [])
      }
    } catch (err) {
      console.error("Error loading assets hub data:", err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [companyCode])

  const getGroupIcon = (grp: string) => {
    switch (grp) {
      case "21":
        return <Building className="h-4 w-4 text-amber-500" />
      case "23":
        return <Wrench className="h-4 w-4 text-blue-500" />
      case "24":
        return <Armchair className="h-4 w-4 text-purple-500" />
      case "25":
        return <Car className="h-4 w-4 text-emerald-500" />
      case "32":
        return <HardHat className="h-4 w-4 text-orange-500" />
      default:
        return <Layers className="h-4 w-4 text-rose-500" />
    }
  }

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto pb-24">
      {/* ── Page Header ── */}
      <div className="border-b border-slate-200 dark:border-slate-800 pb-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="w-9 h-9 rounded-lg bg-slate-900 text-rose-400 font-mono font-bold flex items-center justify-center text-sm shadow-xs border border-rose-900/40">
            16
          </span>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100 leading-tight">
                {system?.name || "ระบบทรัพย์สิน (Fixed Assets)"}
              </h1>
              <Badge variant="outline" className="border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 text-[10px]">
                AS/400 GLSRC
              </Badge>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              ศูนย์รวมการควบคุมทะเบียนทรัพย์สิน คำนวณค่าเสื่อมราคา และประมวลผลผ่านรายการสิ้นเดือน
            </p>
          </div>
        </div>

        {/* Company Switcher */}
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">บริษัท:</span>
          <select
            value={companyCode}
            onChange={(e) => setCompanyCode(e.target.value)}
            className="h-8 px-2.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold text-slate-800 dark:text-slate-200 shadow-xs focus:ring-1 focus:ring-rose-500"
          >
            <option value="99">99 - บ.ระยองอีซูซุเซลส์ จก. (935 รายการ)</option>
            <option value="77">77 - บริษัท สยามนิสสันเซลส์ จำกัด (353 รายการ)</option>
          </select>
          <Button
            variant="outline"
            size="sm"
            onClick={loadData}
            disabled={loading}
            className="h-8 px-2.5 text-xs border-slate-300 dark:border-slate-700"
          >
            <RefreshCw className={cn("h-3.5 w-3.5 mr-1 text-slate-500", loading && "animate-spin")} />
            รีเฟรช
          </Button>
        </div>
      </div>

      {/* ── KPI Cards ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Total Assets */}
        <Card className="border-slate-200 dark:border-slate-800 shadow-xs hover:border-rose-300 transition-colors">
          <CardHeader className="p-4 pb-2">
            <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
              <span>จำนวนทรัพย์สินทั้งหมด</span>
              <Layers className="h-4 w-4 text-rose-500" />
            </div>
          </CardHeader>
          <CardContent className="p-4 pt-0">
            <div className="text-2xl font-bold font-mono text-slate-900 dark:text-white">
              {kpiData ? kpiData.total_assets.toLocaleString() : "..."}
              <span className="text-xs font-normal text-slate-500 ml-1.5">รายการ</span>
            </div>
            <p className="text-[11px] text-slate-400 mt-1">
              ข้อมูลแฟ้มหลัก BIKAS1 ของบริษัท {companyCode}
            </p>
          </CardContent>
        </Card>

        {/* Card 2: Total Cost */}
        <Card className="border-slate-200 dark:border-slate-800 shadow-xs hover:border-rose-300 transition-colors">
          <CardHeader className="p-4 pb-2">
            <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
              <span>ราคาทุนรวมทั้งหมด</span>
              <Coins className="h-4 w-4 text-amber-500" />
            </div>
          </CardHeader>
          <CardContent className="p-4 pt-0">
            <div className="text-2xl font-bold font-mono text-slate-900 dark:text-white">
              ฿{kpiData ? formatCurrency(kpiData.total_cost) : "..."}
            </div>
            <p className="text-[11px] text-slate-400 mt-1">
              ราคาทุนทรัพย์สินถาวร (Original Cost)
            </p>
          </CardContent>
        </Card>

        {/* Card 3: Acc Depreciation */}
        <Card className="border-slate-200 dark:border-slate-800 shadow-xs hover:border-rose-300 transition-colors">
          <CardHeader className="p-4 pb-2">
            <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
              <span>ค่าเสื่อมสะสมรวม</span>
              <TrendingDown className="h-4 w-4 text-rose-500" />
            </div>
          </CardHeader>
          <CardContent className="p-4 pt-0">
            <div className="text-2xl font-bold font-mono text-rose-600 dark:text-rose-400">
              ฿{kpiData ? formatCurrency(kpiData.total_accumulated_depreciation) : "..."}
            </div>
            <p className="text-[11px] text-slate-400 mt-1">
              ยอดสะสมจนถึงงวดปัจจุบัน (Acc. Depreciation)
            </p>
          </CardContent>
        </Card>

        {/* Card 4: Net Book Value */}
        <Card className="border-slate-200 dark:border-slate-800 shadow-xs hover:border-emerald-300 transition-colors bg-gradient-to-br from-white to-emerald-50/20 dark:from-slate-900 dark:to-emerald-950/10">
          <CardHeader className="p-4 pb-2">
            <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
              <span>มูลค่าสุทธิตามบัญชี (NBV)</span>
              <Building className="h-4 w-4 text-emerald-600" />
            </div>
          </CardHeader>
          <CardContent className="p-4 pt-0">
            <div className="text-2xl font-bold font-mono text-emerald-600 dark:text-emerald-400">
              ฿{kpiData ? formatCurrency(kpiData.total_net_book_value) : "..."}
            </div>
            <p className="text-[11px] text-slate-400 mt-1">
              ราคาทุนหักค่าเสื่อมสะสมคงเหลือจริง
            </p>
          </CardContent>
        </Card>
      </div>

      {/* ── Asset Group Breakdown ── */}
      {kpiData?.groups && kpiData.groups.length > 0 && (
        <Card className="border-slate-200 dark:border-slate-800 shadow-xs">
          <CardHeader className="py-3 px-4 border-b border-slate-100 dark:border-slate-800">
            <CardTitle className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
              <Layers className="h-4 w-4 text-rose-500" />
              สรุปมูลค่าทรัพย์สินตามหมวดบัญชี (Asset Category Breakdown)
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
              {kpiData.groups.map((g: any) => (
                <div
                  key={g.group_code}
                  className="p-3 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/60 space-y-1.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-xs text-rose-700 dark:text-rose-400">
                      หมวด {g.group_code}
                    </span>
                    {getGroupIcon(g.group_code)}
                  </div>
                  <p className="text-[11px] font-medium text-slate-700 dark:text-slate-300 truncate">
                    {g.group_name.split("(")[0]}
                  </p>
                  <div className="pt-1 flex items-baseline justify-between">
                    <span className="text-[10px] text-slate-500">{g.count} รายการ</span>
                    <span className="font-mono font-bold text-xs text-slate-900 dark:text-slate-100">
                      ฿{formatCurrency(g.cost)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* ── Program Navigation Cards (2 Categories) ── */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {system?.categories.map((cat) => (
          <Card key={cat.id} className="border-slate-200 dark:border-slate-800 shadow-xs hover:shadow-md transition-shadow">
            <CardHeader className="pb-3 bg-slate-50/70 dark:bg-slate-900/70 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                  <Folder className="h-4 w-4 text-rose-500" />
                  {cat.name}
                </CardTitle>
                <Badge variant="outline" className="text-[10px]">
                  {cat.items.length} รายการ
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="pt-2 divide-y divide-slate-100 dark:divide-slate-800">
              {cat.items.map((item) => (
                <Link
                  key={item.id}
                  href={item.href}
                  className="py-2.5 flex items-center justify-between text-xs text-slate-700 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400 group transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0 pr-2">
                    <FileText className="h-3.5 w-3.5 text-slate-400 group-hover:text-rose-500 shrink-0" />
                    <span className="truncate font-medium">{item.label}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {item.code && (
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 group-hover:border-rose-300 group-hover:bg-rose-50 dark:group-hover:bg-rose-950/50 group-hover:text-rose-700 dark:group-hover:text-rose-300 font-bold">
                        {item.code}
                      </span>
                    )}
                    <ArrowRight className="h-3.5 w-3.5 text-slate-300 group-hover:text-rose-500 opacity-0 group-hover:opacity-100 transition-opacity" />
                  </div>
                </Link>
              ))}
            </CardContent>
          </Card>
        ))}
      </div>

      {/* ── Recent Assets Preview Table ── */}
      <Card className="border-slate-200 dark:border-slate-800 shadow-xs">
        <CardHeader className="py-3 px-4 border-b border-slate-100 dark:border-slate-800 flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-xs font-bold text-slate-800 dark:text-slate-200">
              รายการทะเบียนทรัพย์สินตัวอย่างในระบบ (Fixed Assets Preview - BIKAS1)
            </CardTitle>
            <CardDescription className="text-[11px] text-slate-500">
              แสดง 10 รายการแรกจากฐานข้อมูลจริง
            </CardDescription>
          </div>
          <Link href="/assets/glr530c">
            <Button variant="ghost" size="sm" className="h-7 text-xs text-rose-600 hover:text-rose-700 dark:text-rose-400">
              ดูทะเบียนทรัพย์สินทั้งหมด
              <ExternalLink className="h-3 w-3 ml-1" />
            </Button>
          </Link>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader className="bg-slate-50 dark:bg-slate-800/60">
              <TableRow className="h-8 border-b border-slate-200 dark:border-slate-700">
                <TableHead className="w-28 text-[11px] font-bold">รหัสทรัพย์สิน</TableHead>
                <TableHead className="text-[11px] font-bold">ชื่อทรัพย์สิน</TableHead>
                <TableHead className="w-40 text-[11px] font-bold">หมวดทรัพย์สิน</TableHead>
                <TableHead className="w-36 text-[11px] font-bold font-mono">บาร์โค้ด</TableHead>
                <TableHead className="w-28 text-[11px] font-bold text-right">ราคาทุน</TableHead>
                <TableHead className="w-28 text-[11px] font-bold text-right">ค่าเสื่อมสะสม</TableHead>
                <TableHead className="w-28 text-[11px] font-bold text-right">มูลค่าคงเหลือ</TableHead>
                <TableHead className="w-24 text-[11px] font-bold text-center">สถานะ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={8} className="h-28 text-center text-xs text-slate-500">
                    กำลังโหลดข้อมูลทะเบียนทรัพย์สิน...
                  </TableCell>
                </TableRow>
              ) : recentAssets.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="h-28 text-center text-xs text-slate-500">
                    ไม่พบข้อมูลทรัพย์สิน
                  </TableCell>
                </TableRow>
              ) : (
                recentAssets.map((a, idx) => (
                  <TableRow
                    key={idx}
                    className="h-8 text-xs border-b border-slate-100 dark:border-slate-800 hover:bg-rose-50/40 dark:hover:bg-rose-950/20 cursor-pointer transition-colors"
                    onDoubleClick={() => {
                      setSelectedAssetForCard(a)
                      setCardModalOpen(true)
                    }}
                    title="ดับเบิลคลิกเพื่อดูบัตรทะเบียนทรัพย์สินถาวร"
                  >
                    <TableCell className="font-mono font-bold text-red-700 dark:text-red-400 py-1">
                      {a.asset_code}
                    </TableCell>
                    <TableCell className="py-1 truncate max-w-[220px]">
                      {a.asset_name}
                    </TableCell>
                    <TableCell className="py-1 text-slate-600 dark:text-slate-400">
                      {a.group_name}
                    </TableCell>
                    <TableCell className="py-1 font-mono text-[10px] text-slate-500">
                      {a.barcode || "-"}
                    </TableCell>
                    <TableCell className="py-1 text-right font-mono">
                      ฿{formatCurrency(a.cost)}
                    </TableCell>
                    <TableCell className="py-1 text-right font-mono text-rose-600">
                      ฿{formatCurrency(a.accumulated_depreciation)}
                    </TableCell>
                    <TableCell className="py-1 text-right font-mono font-bold text-slate-900 dark:text-white">
                      ฿{formatCurrency(a.net_book_value)}
                    </TableCell>
                    <TableCell className="py-1 text-center">
                      <Badge
                        variant="outline"
                        className={cn(
                          "text-[10px] px-1.5 py-0 font-mono",
                          a.status === "A" && "bg-emerald-50 text-emerald-700 border-emerald-300"
                        )}
                      >
                        {a.status === "A" ? "ใช้งานปกติ" : a.status}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* ── Fixed AS/400 Style Footer Navigation ── */}
      <footer className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs border-t border-slate-200 dark:border-slate-800 shadow-lg px-4 py-2 flex items-center justify-between">
        <div className="flex items-center gap-3 text-xs text-slate-500">
          <div className="flex items-center gap-1.5 font-medium text-emerald-600 dark:text-emerald-400">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>เชื่อมต่อ AS/400 (ISZDTA1.BIKAS1) พร้อมใช้งาน</span>
          </div>
          <span className="text-slate-300 dark:text-slate-700">|</span>
          <span className="hidden sm:inline text-slate-500 text-[11px]">
            💡 ดับเบิลคลิกที่รายการทรัพย์สินเพื่อดูหรือพิมพ์บัตรทะเบียนทรัพย์สิน (Fixed Asset Register Card)
          </span>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => router.push("/dashboard")}
            className="h-8 px-3 text-xs font-medium border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <LogOut className="h-3.5 w-3.5 mr-1.5 text-slate-500" />
            ออก (F3)
          </Button>
        </div>
      </footer>

      {/* ── Asset Card Modal for Double-Click Preview ── */}
      <AssetCardModal
        open={cardModalOpen}
        onOpenChange={setCardModalOpen}
        asset={selectedAssetForCard}
      />
    </div>
  )
}
