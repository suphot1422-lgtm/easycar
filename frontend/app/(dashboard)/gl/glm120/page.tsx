"use client"

import { useState, useEffect, useMemo, useCallback } from "react"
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
  Search,
  RefreshCw,
  Plus,
  ArrowLeft,
  Building2,
  ChevronLeft,
  ChevronRight,
  CheckCircle,
} from "lucide-react"
import { cn, as400SortCompare } from "@/lib/utils"

const PAGE_SIZE = 10

export default function GLM120Page() {
  const router = useRouter()
  const [data, setData] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [companyCode, setCompanyCode] = useState("99")
  const [page, setPage] = useState(1)
  const [selectedRow, setSelectedRow] = useState<number | null>(null)
  const [showAddModal, setShowAddModal] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  // Form State
  const [formData, setFormData] = useState({
    company_code: "99",
    division_code: "00",
    department_code: "00",
    section_code: "01",
    thai_name: "",
    eng_name: "",
  })

  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(`/api/v1/gl/org-chart?company_code=${companyCode}&limit=500`)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const json = await res.json()
      const items = json.items || []
      setData(items)
      if (items.length > 0) setSelectedRow(0)
    } catch (err) {
      console.error("Error loading GSKORG:", err)
      setData([])
    } finally {
      setLoading(false)
    }
  }, [companyCode])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  const filteredData = useMemo(() => {
    let result = [...data]
    if (search.trim()) {
      const q = search.trim().toLowerCase()
      result = result.filter(
        (r) =>
          (r.thai_name && r.thai_name.toLowerCase().includes(q)) ||
          (r.eng_name && r.eng_name.toLowerCase().includes(q)) ||
          (r.prefix_code && r.prefix_code.toLowerCase().includes(q)) ||
          (r.department_code && r.department_code.toLowerCase().includes(q))
      )
    }
    result.sort((a, b) => as400SortCompare(String(a.prefix_code || ""), String(b.prefix_code || "")))
    return result
  }, [data, search])

  const totalPages = Math.max(1, Math.ceil(filteredData.length / PAGE_SIZE))
  const paginatedData = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredData.slice(start, start + PAGE_SIZE)
  }, [filteredData, page])

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formData.thai_name.trim()) {
      alert("กรุณากรอกชื่อหน่วยงานภาษาไทย")
      return
    }
    setSubmitting(true)
    try {
      const res = await fetch("/api/v1/gl/org-chart", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      })
      if (!res.ok) throw new Error("Failed to save")
      alert("บันทึกข้อมูลผังองค์กรสำเร็จ")
      setShowAddModal(false)
      setFormData({
        company_code: companyCode,
        division_code: "00",
        department_code: "00",
        section_code: "01",
        thai_name: "",
        eng_name: "",
      })
      fetchData()
    } catch (err) {
      alert("เกิดข้อผิดพลาดในการบันทึก")
    } finally {
      setSubmitting(false)
    }
  }

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        router.push("/gl")
      } else if (e.key === "F5") {
        e.preventDefault()
        fetchData()
      } else if (e.key === "F6" || e.key === "F1") {
        e.preventDefault()
        setShowAddModal(true)
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [router, fetchData])

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden text-xs">
      {/* Top Banner */}
      <div className="flex items-center justify-between bg-card border-b border-border px-4 py-2 shrink-0">
        <div className="flex items-center gap-3">
          <div className="p-1.5 bg-emerald-500/10 text-emerald-600 rounded">
            <Building2 className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-sm text-foreground tracking-tight">
                GLM120 — กำหนดแผนผังองค์กรและแผนก (Maintain Organization Chart Master)
              </span>
              <Badge variant="outline" className="font-mono text-[10px] text-emerald-600 bg-emerald-500/10 border-emerald-500/30">
                ISZLIB/GLSRC (GLM120S / GSKORG)
              </Badge>
            </div>
            <p className="text-[11px] text-muted-foreground">
              กำหนดรหัสสาขา ฝ่าย แผนก และหน่วยงานย่อย สำหรับผูกกับรหัสบัญชีแยกประเภท
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 bg-muted/40 px-2 py-0.5 rounded border border-border">
            <span className="text-[11px] text-muted-foreground">บริษัท:</span>
            <select
              value={companyCode}
              onChange={(e) => {
                setCompanyCode(e.target.value)
                setPage(1)
              }}
              className="bg-transparent font-bold font-mono text-xs outline-none cursor-pointer text-foreground"
            >
              <option value="99">99 - บ.ระยองอีซูซุเซลส์ จก.</option>
              <option value="88">88 - บจก. สงวนไทยสเตนเลส</option>
              <option value="77">77 - บจก. อีซูซุระยอง</option>
              <option value="11">11 - บจก. เอ.ที.พร็อพเพอตี้</option>
            </select>
          </div>

          <div className="relative">
            <Search className="absolute left-2.5 top-1.5 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              type="text"
              placeholder="ค้นหารหัสหน่วยงาน / ชื่อแผนก..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
              className="pl-8 h-7 text-xs w-52"
            />
          </div>
        </div>
      </div>

      {/* Main Table */}
      <div className="flex-1 overflow-auto border border-border rounded-md bg-card shadow-inner">
        <Table>
          <TableHeader className="sticky top-0 bg-muted/95 backdrop-blur z-10 border-b border-border">
            <TableRow className="h-7 hover:bg-transparent">
              <TableHead className="w-10 text-center font-mono text-[11px] py-1 px-2">#</TableHead>
              <TableHead className="w-20 text-center text-[11px] font-semibold">บริษัท</TableHead>
              <TableHead className="w-20 text-center text-[11px] font-semibold">สาขา (Div)</TableHead>
              <TableHead className="w-20 text-center text-[11px] font-semibold">ฝ่าย (Dept)</TableHead>
              <TableHead className="w-20 text-center text-[11px] font-semibold">แผนก (Sec)</TableHead>
              <TableHead className="w-24 text-center text-[11px] font-semibold font-mono">Prefix Code</TableHead>
              <TableHead className="text-[11px] font-semibold">ชื่อหน่วยงาน (ภาษาไทย)</TableHead>
              <TableHead className="text-[11px] font-semibold">ชื่อหน่วยงาน (ภาษาอังกฤษ)</TableHead>
              <TableHead className="w-20 text-center text-[11px] font-semibold">สถานะ</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={9} className="h-64 text-center text-xs text-muted-foreground">
                  <div className="flex flex-col items-center justify-center gap-2">
                    <RefreshCw className="h-5 w-5 animate-spin text-emerald-600" />
                    <span>กำลังโหลดข้อมูลผังองค์กร GSKORG...</span>
                  </div>
                </TableCell>
              </TableRow>
            ) : paginatedData.length === 0 ? (
              <TableRow>
                <TableCell colSpan={9} className="h-64 text-center text-xs text-muted-foreground">
                  ไม่พบข้อมูลแผนผังองค์กร
                </TableCell>
              </TableRow>
            ) : (
              paginatedData.map((row, rIdx) => {
                const globalIdx = (page - 1) * PAGE_SIZE + rIdx
                const isSelected = selectedRow === globalIdx
                return (
                  <TableRow
                    key={rIdx}
                    onClick={() => setSelectedRow(globalIdx)}
                    className={cn(
                      "h-8 py-1 px-2.5 cursor-pointer text-xs transition-colors border-b border-border/50",
                      isSelected
                        ? "bg-emerald-500/10 hover:bg-emerald-500/15 font-medium"
                        : "hover:bg-muted/40",
                      rIdx % 2 === 1 && !isSelected && "bg-muted/15"
                    )}
                  >
                    <TableCell className="font-mono text-center text-muted-foreground text-[10px] py-1 px-2">
                      {globalIdx + 1}
                    </TableCell>
                    <TableCell className="text-center font-mono font-bold text-red-700 dark:text-red-400">
                      {row.company_code}
                    </TableCell>
                    <TableCell className="text-center font-mono">{row.division_code || "-"}</TableCell>
                    <TableCell className="text-center font-mono">{row.department_code || "-"}</TableCell>
                    <TableCell className="text-center font-mono">{row.section_code || "-"}</TableCell>
                    <TableCell className="text-center">
                      <Badge variant="outline" className="font-mono text-[10px] text-emerald-600 bg-emerald-500/10 border-emerald-500/30">
                        {row.prefix_code}
                      </Badge>
                    </TableCell>
                    <TableCell className="font-medium truncate max-w-xs">{row.thai_name || "-"}</TableCell>
                    <TableCell className="text-muted-foreground truncate max-w-xs">{row.eng_name || "-"}</TableCell>
                    <TableCell className="text-center">
                      <Badge variant="outline" className="text-[10px] text-emerald-600 bg-emerald-500/10 border-emerald-500/30">
                        Active
                      </Badge>
                    </TableCell>
                  </TableRow>
                )
              })
            )}
          </TableBody>
        </Table>
      </div>

      {/* Footer — Pinned Action Bar & Pagination (SSM111 / AGENTS.md Gold Standard) */}
      <div className="border-t bg-muted/5 shrink-0">
        {/* Pagination & Totals Row */}
        <div className="flex items-center justify-between px-3 py-1.5 border-b border-border/40 text-[11px]">
          <div className="text-muted-foreground">
            ทั้งหมด: <strong className="text-foreground font-mono">{filteredData.length.toLocaleString()}</strong> แผนก/หน่วยงาน
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-muted-foreground font-mono">
              หน้า {page} / {totalPages}
            </span>
            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="h-6 w-6 p-0"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="h-6 w-6 p-0"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </div>

        {/* Function Keys Row */}
        <div className="flex items-center gap-2 px-3 py-2">
          <Button
            size="sm"
            onClick={() => setShowAddModal(true)}
            className="h-7 text-[11px] px-2.5 bg-emerald-600 hover:bg-emerald-700 text-white"
          >
            <Plus className="mr-1 h-3.5 w-3.5" /> เพิ่มหน่วยงาน (F1)
          </Button>

          <Button variant="outline" size="sm" onClick={fetchData} className="h-7 text-[11px] px-2.5">
            <RefreshCw className={cn("mr-1 h-3 w-3", loading && "animate-spin")} /> รีเฟรช (F5)
          </Button>

          <div className="flex-1" />

          <Button
            variant="outline"
            size="sm"
            className="h-7 text-xs"
            onClick={() => router.push("/gl")}
          >
            <ArrowLeft className="mr-1 h-3 w-3" /> ออก (F3)
          </Button>
        </div>
      </div>

      {/* Add Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-card border border-border rounded-lg shadow-2xl max-w-md w-full p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-border pb-2">
              <span className="font-bold text-sm">เพิ่มแผนผังหน่วยงานใหม่ (GLM120)</span>
              <Button variant="ghost" size="sm" onClick={() => setShowAddModal(false)} className="h-6 w-6 p-0">
                ✕
              </Button>
            </div>
            <form onSubmit={handleSave} className="space-y-2.5 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-muted-foreground block mb-0.5">รหัสบริษัท (2 หลัก)</label>
                  <Input
                    maxLength={2}
                    value={formData.company_code}
                    onChange={(e) => setFormData({ ...formData, company_code: e.target.value })}
                    className="h-7 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="text-muted-foreground block mb-0.5">รหัสสาขา (2 หลัก)</label>
                  <Input
                    maxLength={2}
                    value={formData.division_code}
                    onChange={(e) => setFormData({ ...formData, division_code: e.target.value })}
                    className="h-7 text-xs font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-muted-foreground block mb-0.5">รหัสฝ่าย (2 หลัก)</label>
                  <Input
                    maxLength={2}
                    value={formData.department_code}
                    onChange={(e) => setFormData({ ...formData, department_code: e.target.value })}
                    className="h-7 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="text-muted-foreground block mb-0.5">รหัสแผนกย่อย (2 หลัก)</label>
                  <Input
                    maxLength={2}
                    value={formData.section_code}
                    onChange={(e) => setFormData({ ...formData, section_code: e.target.value })}
                    className="h-7 text-xs font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="text-muted-foreground block mb-0.5">ชื่อหน่วยงานภาษาไทย</label>
                <Input
                  maxLength={40}
                  value={formData.thai_name}
                  onChange={(e) => setFormData({ ...formData, thai_name: e.target.value })}
                  className="h-7 text-xs"
                  required
                />
              </div>
              <div>
                <label className="text-muted-foreground block mb-0.5">ชื่อหน่วยงานภาษาอังกฤษ</label>
                <Input
                  maxLength={35}
                  value={formData.eng_name}
                  onChange={(e) => setFormData({ ...formData, eng_name: e.target.value })}
                  className="h-7 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-border">
                <Button type="button" variant="outline" size="sm" onClick={() => setShowAddModal(false)} className="h-7 text-xs">
                  ยกเลิก
                </Button>
                <Button type="submit" size="sm" disabled={submitting} className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white">
                  {submitting ? "กำลังบันทึก..." : "บันทึกข้อมูล"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
