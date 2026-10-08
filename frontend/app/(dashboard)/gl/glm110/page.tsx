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
  ChevronLeft,
  ChevronRight,
  BookOpen,
  Filter,
} from "lucide-react"
import { cn, as400SortCompare } from "@/lib/utils"

const PAGE_SIZE = 10

const COMMON_CODE_IDS = [
  { id: "", label: "ทั้งหมด (All Categories)" },
  { id: "DC", label: "DC — รหัสประเภทเอกสาร (Document Types)" },
  { id: "DP", label: "DP — รหัสแผนก (Departments)" },
  { id: "BN", label: "BN — รหัสสาขา (Branches)" },
  { id: "CM", label: "CM — รหัสบริษัท (Companies)" },
  { id: "TC", label: "TC — รหัสภาษี (Tax Codes)" },
  { id: "PT", label: "PT — ประเภทภาษีหัก ณ ที่จ่าย (Withholding Tax)" },
  { id: "BC", label: "BC — รหัสธนาคาร (Bank Codes)" },
]

export default function GLM110Page() {
  const router = useRouter()
  const [data, setData] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [codeIdFilter, setCodeIdFilter] = useState("")
  const [page, setPage] = useState(1)
  const [selectedRow, setSelectedRow] = useState<number | null>(null)
  const [showAddModal, setShowAddModal] = useState(false)
  const [isEditMode, setIsEditMode] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  // Form state for Add/Edit
  const [formData, setFormData] = useState({
    code_id: "DC",
    code_no: "",
    thai_name: "",
    eng_name: "",
    short_name: "",
    status: "A",
    val1: "",
    val2: "",
  })

  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      let url = "/api/v1/gl/codes?limit=2000"
      if (codeIdFilter) url += `&code_id=${encodeURIComponent(codeIdFilter)}`
      const res = await fetch(url)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const json = await res.json()
      const items = json.items || []
      setData(items)
      if (items.length > 0) setSelectedRow(0)
    } catch (err) {
      console.error("Error loading GLM110:", err)
      setData([])
    } finally {
      setLoading(false)
    }
  }, [codeIdFilter])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  const filteredData = useMemo(() => {
    let result = [...data]
    if (search.trim()) {
      const q = search.trim().toLowerCase()
      result = result.filter(
        (r) =>
          (r.code_id && r.code_id.toLowerCase().includes(q)) ||
          (r.code_no && r.code_no.toLowerCase().includes(q)) ||
          (r.thai_name && r.thai_name.toLowerCase().includes(q)) ||
          (r.eng_name && r.eng_name.toLowerCase().includes(q)) ||
          (r.val1 && String(r.val1).toLowerCase().includes(q)) ||
          (r.val2 && String(r.val2).toLowerCase().includes(q))
      )
    }
    result.sort((a, b) => {
      const cmpId = as400SortCompare(String(a.code_id || ""), String(b.code_id || ""))
      if (cmpId !== 0) return cmpId
      return as400SortCompare(String(a.code_no || ""), String(b.code_no || ""))
    })
    return result
  }, [data, search])

  const totalPages = Math.max(1, Math.ceil(filteredData.length / PAGE_SIZE))
  const paginatedData = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredData.slice(start, start + PAGE_SIZE)
  }, [filteredData, page])

  const handleOpenAdd = () => {
    setIsEditMode(false)
    setFormData({
      code_id: codeIdFilter || "DC",
      code_no: "",
      thai_name: "",
      eng_name: "",
      short_name: "",
      status: "A",
      val1: "",
      val2: "",
    })
    setShowAddModal(true)
  }

  const handleOpenEdit = (row: any) => {
    setIsEditMode(true)
    setFormData({
      code_id: row.code_id || "",
      code_no: row.code_no || "",
      thai_name: row.thai_name || "",
      eng_name: row.eng_name || "",
      short_name: row.short_name || "",
      status: row.status || "A",
      val1: row.val1 || "",
      val2: row.val2 || "",
    })
    setShowAddModal(true)
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formData.code_id || !formData.code_no) {
      alert("กรุณากรอกประเภทข้อมูลและรหัส")
      return
    }
    setSubmitting(true)
    try {
      const endpoint = isEditMode
        ? `/api/v1/gl/codes/${encodeURIComponent(formData.code_id)}/${encodeURIComponent(formData.code_no)}`
        : "/api/v1/gl/codes"
      const method = isEditMode ? "PUT" : "POST"

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      })
      if (!res.ok) {
        const err = await res.json()
        throw new Error(err.detail || "Failed to save code")
      }
      alert(isEditMode ? "แก้ไขรหัสข้อมูล BIKCDE เรียบร้อยแล้ว" : "เพิ่มรหัสข้อมูล BIKCDE เรียบร้อยแล้ว")
      setShowAddModal(false)
      fetchData()
    } catch (err: any) {
      alert(`เกิดข้อผิดพลาด: ${err.message}`)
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
      } else if (e.key === "F1") {
        e.preventDefault()
        handleOpenAdd()
      } else if (e.key === "F2") {
        e.preventDefault()
        if (selectedRow !== null && filteredData[selectedRow]) {
          handleOpenEdit(filteredData[selectedRow])
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [router, fetchData, selectedRow, filteredData, codeIdFilter])

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden text-xs">
      {/* Top Banner */}
      <div className="flex items-center justify-between bg-card border-b border-border px-4 py-2 shrink-0">
        <div className="flex items-center gap-3">
          <div className="p-1.5 bg-emerald-500/10 text-emerald-600 rounded">
            <BookOpen className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-sm text-foreground tracking-tight">
                GLM110 — ปรับปรุงแฟ้มรหัสข้อมูลระบบบัญชี (Maintain Coding Table File)
              </span>
              <Badge variant="outline" className="font-mono text-[10px] text-emerald-600 bg-emerald-500/10 border-emerald-500/30">
                ISZLIB/GLSRC (GLM110S / BIKCDE)
              </Badge>
            </div>
            <p className="text-[11px] text-muted-foreground">
              กำหนดรหัสระบบบัญชี: ประเภทเอกสาร (DC), แผนก (DP), สาขา (BN), รหัสภาษี (TC), ภ.ง.ด. (PT)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Category Filter */}
          <div className="flex items-center gap-1 bg-muted/40 px-2 py-0.5 rounded border border-border">
            <Filter className="h-3.5 w-3.5 text-muted-foreground" />
            <select
              value={codeIdFilter}
              onChange={(e) => {
                setCodeIdFilter(e.target.value)
                setPage(1)
              }}
              className="bg-transparent font-medium text-xs outline-none cursor-pointer text-foreground"
            >
              {COMMON_CODE_IDS.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <div className="relative">
            <Search className="absolute left-2.5 top-1.5 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              type="text"
              placeholder="ค้นหารหัส / ชื่อภาษาไทย / อังกฤษ..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
              className="pl-8 h-7 text-xs w-60"
            />
          </div>
        </div>
      </div>

      {/* Main Table */}
      <div className="flex-1 overflow-auto border-b border-border bg-card shadow-inner">
        <Table>
          <TableHeader className="sticky top-0 bg-muted/95 backdrop-blur z-10 border-b border-border">
            <TableRow className="h-7 hover:bg-transparent">
              <TableHead className="w-10 text-center font-mono text-[11px] py-1 px-2">#</TableHead>
              <TableHead className="w-20 text-center font-semibold text-[11px] font-mono">ประเภท (ID)</TableHead>
              <TableHead className="w-24 text-center font-semibold text-[11px] font-mono">รหัส (Code)</TableHead>
              <TableHead className="font-semibold text-[11px]">ชื่อภาษาไทย (Thai Name)</TableHead>
              <TableHead className="font-semibold text-[11px]">English Name</TableHead>
              <TableHead className="w-28 text-center font-semibold text-[11px] font-mono">ค่าเสริม 1 (Val-1)</TableHead>
              <TableHead className="w-28 text-center font-semibold text-[11px] font-mono">ค่าเสริม 2 (Val-2)</TableHead>
              <TableHead className="w-20 text-center font-semibold text-[11px]">สถานะ</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={8} className="h-64 text-center text-xs text-muted-foreground">
                  <div className="flex flex-col items-center justify-center gap-2">
                    <RefreshCw className="h-5 w-5 animate-spin text-emerald-600" />
                    <span>กำลังโหลดตารางรหัส BIKCDE...</span>
                  </div>
                </TableCell>
              </TableRow>
            ) : paginatedData.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="h-64 text-center text-xs text-muted-foreground">
                  ไม่พบข้อมูลรหัสตามเงื่อนไขที่เลือก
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
                    onDoubleClick={() => handleOpenEdit(row)}
                    className={cn(
                      "h-8 py-1 px-2.5 cursor-pointer text-xs transition-colors border-b border-border/50",
                      isSelected
                        ? "bg-emerald-500/10 hover:bg-emerald-500/15 font-medium"
                        : "hover:bg-muted/40",
                      rIdx % 2 === 1 && !isSelected && "bg-muted/15"
                    )}
                    title="ดับเบิลคลิกเพื่อแก้ไขข้อมูล (F2)"
                  >
                    <TableCell className="font-mono text-center text-muted-foreground text-[10px] py-1 px-2">
                      {globalIdx + 1}
                    </TableCell>
                    <TableCell className="text-center font-mono">
                      <Badge variant="outline" className="font-mono text-[10px] bg-slate-50 dark:bg-slate-900">
                        {row.code_id}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-center font-mono font-bold text-red-700 dark:text-red-400">
                      {row.code_no}
                    </TableCell>
                    <TableCell className="font-medium text-foreground">{row.thai_name || "-"}</TableCell>
                    <TableCell className="text-muted-foreground">{row.eng_name || "-"}</TableCell>
                    <TableCell className="text-center font-mono text-[11px]">{row.val1 || "-"}</TableCell>
                    <TableCell className="text-center font-mono text-[11px]">{row.val2 || "-"}</TableCell>
                    <TableCell className="text-center">
                      <Badge
                        variant="outline"
                        className={cn(
                          "text-[10px]",
                          row.status === "A"
                            ? "text-emerald-600 bg-emerald-500/10 border-emerald-500/30"
                            : "text-amber-600 bg-amber-500/10 border-amber-500/30"
                        )}
                      >
                        {row.status === "A" ? "ใช้งาน" : "ระงับ"}
                      </Badge>
                    </TableCell>
                  </TableRow>
                )
              })
            )}
          </TableBody>
        </Table>
      </div>

      {/* Footer — Pinned Action Bar & Pagination */}
      <div className="border-t bg-muted/5 shrink-0">
        <div className="flex items-center justify-between px-3 py-1.5 border-b border-border/40 text-[11px]">
          <div className="flex items-center gap-4">
            <span className="text-muted-foreground">
              ทั้งหมด: <strong className="text-foreground font-mono">{filteredData.length.toLocaleString()}</strong> รายการ (แสดงหน้าละ {PAGE_SIZE} แถว)
            </span>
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
            onClick={handleOpenAdd}
            className="h-7 text-[11px] px-2.5 bg-emerald-600 hover:bg-emerald-700 text-white"
          >
            <Plus className="mr-1 h-3.5 w-3.5" /> เพิ่มรหัสใหม่ (F1)
          </Button>

          <Button
            variant="outline"
            size="sm"
            disabled={selectedRow === null || !filteredData[selectedRow]}
            onClick={() => selectedRow !== null && filteredData[selectedRow] && handleOpenEdit(filteredData[selectedRow])}
            className="h-7 text-[11px] px-2.5"
          >
            แก้ไข (F2)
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

      {/* Add / Edit Code Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-card border border-border rounded-lg shadow-2xl max-w-lg w-full p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-border pb-2">
              <div>
                <span className="font-bold text-sm">
                  {isEditMode ? "แก้ไขรหัสข้อมูลตารางระบบบัญชี (GLM110)" : "เพิ่มรหัสข้อมูลตารางระบบบัญชี (GLM110)"}
                </span>
                <p className="text-[11px] text-muted-foreground">บันทึกข้อมูลเข้าแฟ้ม BIKCDE</p>
              </div>
              <Button variant="ghost" size="sm" onClick={() => setShowAddModal(false)} className="h-6 w-6 p-0">
                ✕
              </Button>
            </div>

            <form onSubmit={handleSave} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-muted-foreground block mb-0.5">ประเภทข้อมูล (Coding ID)</label>
                  <Input
                    value={formData.code_id}
                    onChange={(e) => setFormData({ ...formData, code_id: e.target.value.toUpperCase() })}
                    maxLength={3}
                    disabled={isEditMode}
                    className={cn(
                      "h-7 text-xs font-mono font-bold",
                      isEditMode && "text-red-700 dark:text-red-400 font-bold bg-slate-50 dark:bg-slate-900 border-slate-200"
                    )}
                    required
                  />
                </div>
                <div>
                  <label className="text-muted-foreground block mb-0.5">รหัส (Code No.)</label>
                  <Input
                    value={formData.code_no}
                    onChange={(e) => setFormData({ ...formData, code_no: e.target.value.toUpperCase() })}
                    maxLength={10}
                    disabled={isEditMode}
                    className={cn(
                      "h-7 text-xs font-mono font-bold",
                      isEditMode && "text-red-700 dark:text-red-400 font-bold bg-slate-50 dark:bg-slate-900 border-slate-200"
                    )}
                    required
                  />
                </div>
              </div>

              <div>
                <label className="text-muted-foreground block mb-0.5">ชื่อภาษาไทย</label>
                <Input
                  value={formData.thai_name}
                  onChange={(e) => setFormData({ ...formData, thai_name: e.target.value })}
                  maxLength={40}
                  className="h-7 text-xs"
                />
              </div>

              <div>
                <label className="text-muted-foreground block mb-0.5">ชื่อภาษาอังกฤษ</label>
                <Input
                  value={formData.eng_name}
                  onChange={(e) => setFormData({ ...formData, eng_name: e.target.value })}
                  maxLength={40}
                  className="h-7 text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-muted-foreground block mb-0.5">ค่าเสริม 1 (Value-1)</label>
                  <Input
                    value={formData.val1}
                    onChange={(e) => setFormData({ ...formData, val1: e.target.value })}
                    maxLength={20}
                    className="h-7 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="text-muted-foreground block mb-0.5">ค่าเสริม 2 (Value-2 / อัตรา)</label>
                  <Input
                    value={formData.val2}
                    onChange={(e) => setFormData({ ...formData, val2: e.target.value })}
                    maxLength={20}
                    className="h-7 text-xs font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="text-muted-foreground block mb-0.5">สถานะ</label>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant={formData.status === "A" ? "default" : "outline"}
                    onClick={() => setFormData({ ...formData, status: "A" })}
                    className={cn("h-7 text-xs flex-1", formData.status === "A" && "bg-emerald-600 hover:bg-emerald-700 text-white")}
                  >
                    Active (ใช้งาน)
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={formData.status === "I" ? "default" : "outline"}
                    onClick={() => setFormData({ ...formData, status: "I" })}
                    className={cn("h-7 text-xs flex-1", formData.status === "I" && "bg-amber-600 hover:bg-amber-700 text-white")}
                  >
                    Inactive (ระงับ)
                  </Button>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-border">
                <Button type="button" variant="outline" size="sm" onClick={() => setShowAddModal(false)} className="h-7 text-xs">
                  ยกเลิก
                </Button>
                <Button type="submit" size="sm" disabled={submitting} className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white">
                  {submitting ? "กำลังบันทึก..." : isEditMode ? "บันทึกการแก้ไข" : "บันทึกข้อมูล (Enter)"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
