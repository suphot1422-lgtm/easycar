"use client"

import { useState, useEffect, useCallback, useMemo, Suspense } from "react"
import { Search, RefreshCw, ChevronLeft, ChevronRight } from "lucide-react"
import { useRouter } from "next/navigation"
import { useSearchParams } from "next/navigation"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { SubCodesPanel } from "./SubCodesPanel"
import { MainCodeDialog } from "./MainCodeDialog"
import { getMainCodes, deleteMainCode, type MainCodeCategory } from "@/lib/api"
import { cn, as400SortCompare } from "@/lib/utils"

export default function CodesPage() {
  return (
    <Suspense fallback={<div className="p-4 text-xs text-muted-foreground">กำลังโหลด...</div>}>
      <CodesPageContent />
    </Suspense>
  )
}

function CodesPageContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const codeParam = searchParams.get("code")
  const [mainCodes, setMainCodes] = useState<MainCodeCategory[]>([])
  const [search, setSearch] = useState("")
  const [selectedCode, setSelectedCode] = useState<MainCodeCategory | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [viewMode, setViewMode] = useState<"main" | "sub">("main")
  const [page, setPage] = useState(1)
  const PAGE_SIZE = 15

  const [mainDialogOpen, setMainDialogOpen] = useState(false)
  const [mainEditTarget, setMainEditTarget] = useState<MainCodeCategory | null>(null)
  const [deleting, setDeleting] = useState(false)

  const loadMainCodes = useCallback(async (targetCode?: string, isNewAdd?: boolean) => {
    setLoading(true)
    setError(null)
    try {
      const data = await getMainCodes()
      const sorted = [...data.items].sort((a, b) => as400SortCompare(a.main_code, b.main_code))
      setMainCodes(sorted)
      setSelectedCode(prev => {
        const codeToFind = targetCode || prev?.main_code
        if (!codeToFind) return null
        return sorted.find(c => c.main_code === codeToFind) || null
      })
      // เฉพาะกรณีเพิ่มรหัสหลักใหม่ ให้กระโดดไปยังหน้าที่รหัสนั้นอยู่
      if (isNewAdd && targetCode) {
        const idx = sorted.findIndex(c => c.main_code === targetCode)
        if (idx !== -1) {
          setPage(Math.floor(idx / PAGE_SIZE) + 1)
        }
      }
    } catch (e: any) {
      setError(e.message || "ไม่สามารถโหลดข้อมูลได้")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { loadMainCodes() }, [loadMainCodes])

  useEffect(() => {
    if (codeParam && mainCodes.length > 0) {
      const found = mainCodes.find(c => c.main_code === codeParam)
      if (found) {
        setSelectedCode(found)
        setViewMode("sub")
      }
    }
  }, [codeParam, mainCodes])

  const filtered = useMemo(() => {
    if (!search.trim()) return mainCodes
    const q = search.toLowerCase()
    return mainCodes.filter(c =>
      c.main_code.toLowerCase().includes(q) ||
      (c.thai_name || "").toLowerCase().includes(q) ||
      (c.eng_name || "").toLowerCase().includes(q)
    )
  }, [search, mainCodes])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))

  // ปรับหน้าไม่ให้เกินจำนวนหน้าทั้งหมดหากรายการลดลง
  useEffect(() => {
    if (page > totalPages) {
      setPage(totalPages)
    }
  }, [page, totalPages])

  // F2 — เพิ่ม/แก้ไข รหัสหลัก (SCRN02)
  const handleAddOrEditMainCode = (editMode: boolean) => {
    setMainEditTarget(editMode ? selectedCode : null)
    setMainDialogOpen(true)
  }

  // F8 — ลบ รหัสหลัก
  const handleDeleteMainCode = async () => {
    if (!selectedCode) return
    if (!confirm(`ยืนยันการลบรหัสหลัก "${selectedCode.main_code}" — ${selectedCode.thai_name || selectedCode.eng_name || ""}?`)) return
    setDeleting(true)
    try {
      await deleteMainCode(selectedCode.main_code)
      setSelectedCode(null)
      loadMainCodes()
    } catch (e: any) {
      alert(e.message || "ลบรหัสหลักไม่สำเร็จ")
    } finally {
      setDeleting(false)
    }
  }

  const paginatedCodes = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  // หน้าจอรหัสย่อย (RTN003)
  if (viewMode === "sub" && selectedCode) {
    return (
      <div className="h-full flex flex-col overflow-hidden">
        <SubCodesPanel
          mainCode={selectedCode}
          onRefreshParent={() => loadMainCodes()}
          onEditMainCode={() => handleAddOrEditMainCode(true)}
          onDeleteMainCode={handleDeleteMainCode}
          onBack={() => setViewMode("main")}
        />
        <MainCodeDialog
          open={mainDialogOpen}
          onOpenChange={setMainDialogOpen}
          editTarget={mainEditTarget}
          onSuccess={() => { setMainDialogOpen(false); loadMainCodes() }}
        />
      </div>
    )
  }

  // หน้าจอหลัก (RTN001) — รายการรหัสหลัก (SCRDA01 Subfile)
  return (
    <div className="h-full flex flex-col overflow-hidden bg-background">
      {/* Header bar — ตาม AS/400 screen header */}
      <div className="flex items-center justify-between px-3 py-2 border-b bg-card shrink-0">
        <div className="flex items-center gap-3">
          <span className="text-xs font-bold text-foreground tracking-wide">SSM110</span>
          <div className="h-4 w-px bg-border" />
          <span className="text-xs font-semibold text-foreground">ปรับปรุงรหัสเริ่มต้นของระบบ</span>
          <span className="text-[10px] text-muted-foreground hidden sm:inline">(Maintain Bicarsa Coding Table)</span>
        </div>
        <div className="flex items-center gap-2">
          {/* ค้นหา — ตาม AS/400 Search field */}
          <span className="text-[11px] text-muted-foreground font-medium hidden sm:inline">ค้นหา:</span>
          <div className="relative w-52">
            <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              id="ssm110-search"
              placeholder="รหัสหลัก / ชื่อ..."
              className="pl-8 h-7 text-xs"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
            />
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 w-7 p-0"
            onClick={() => loadMainCodes()}
            title="รีเฟรช"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
          </Button>
        </div>
      </div>

      {/* Subfile Table (SCRDA01) — รายการรหัสหลัก */}
      <div className="flex-1 overflow-auto">
        {loading ? (
          <div className="flex items-center justify-center h-48 gap-2 text-muted-foreground">
            <RefreshCw className="h-4 w-4 animate-spin" />
            <span className="text-xs">กำลังโหลด...</span>
          </div>
        ) : error ? (
          <div className="flex flex-col items-center justify-center h-48 gap-2">
            <p className="text-xs text-destructive">{error}</p>
            <Button variant="outline" size="sm" onClick={() => loadMainCodes()}>ลองใหม่</Button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex items-center justify-center h-full text-xs text-muted-foreground">
            ไม่พบข้อมูลรหัสหลัก
          </div>
        ) : (
          <Table>
            {/* Subfile Header — ตาม AS/400 column order: CIDCDE | TNMCDE | ENMCDE | STSCDE */}
            <TableHeader className="sticky top-0 bg-muted/90 backdrop-blur-sm z-10">
              <TableRow className="border-b hover:bg-transparent">
                <TableHead className="w-8 font-semibold text-[11px] text-muted-foreground"></TableHead>
                <TableHead className="w-20 font-semibold text-[11px]">รหัสหลัก</TableHead>
                <TableHead className="font-semibold text-[11px]">คำอธิบายภาษาไทย</TableHead>
                <TableHead className="font-semibold text-[11px]">คำอธิบายภาษาอังกฤษ</TableHead>
                <TableHead className="w-20 text-center font-semibold text-[11px]">สถานะ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginatedCodes.map((code, idx) => {
                const isSelected = selectedCode?.main_code === code.main_code
                return (
                  <TableRow
                    key={`${code.main_code}-${idx}`}
                    onClick={() => setSelectedCode(code)}
                    onDoubleClick={() => { setSelectedCode(code); setViewMode("sub") }}
                    className={cn(
                      "cursor-pointer transition-colors border-b text-xs",
                      isSelected
                        ? "bg-primary text-primary-foreground hover:bg-primary/90"
                        : "hover:bg-muted/40"
                    )}
                  >
                    {/* OPT column */}
                    <TableCell className="text-center font-mono text-[11px] py-1 px-2 text-muted-foreground">
                      {isSelected ? "▶" : ""}
                    </TableCell>
                    {/* CIDCDE — รหัสหลัก */}
                    <TableCell className={cn("font-mono font-bold text-xs py-1.5", isSelected ? "text-primary-foreground" : "text-primary")}>
                      {code.main_code}
                    </TableCell>
                    {/* TNMCDE — คำอธิบายภาษาไทย */}
                    <TableCell className={cn("text-xs py-1.5 font-medium", isSelected ? "text-primary-foreground" : "")}>
                      {code.thai_name?.trim() || <span className="text-muted-foreground/40">-</span>}
                    </TableCell>
                    {/* ENMCDE — คำอธิบายภาษาอังกฤษ */}
                    <TableCell className={cn("text-xs py-1.5", isSelected ? "text-primary-foreground/80" : "text-muted-foreground")}>
                      {code.eng_name?.trim() || "-"}
                    </TableCell>
                    {/* STSCDE — สถานะ */}
                    <TableCell className="text-center py-1.5">
                      <Badge
                        variant={code.status === "A" ? (isSelected ? "outline" : "active") : "inactive"}
                        className={isSelected ? "border-primary-foreground/40 text-primary-foreground" : ""}
                      >
                        {code.status === "A" ? "Active" : "Inactive"}
                      </Badge>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        )}
      </div>

      {/* Footer — Function Keys ตาม AS/400 */}
      <div className="border-t bg-muted/5 shrink-0">
        {/* Pagination row */}
        <div className="flex items-center justify-between px-3 py-1.5 border-b border-border/50">
          <span className="text-[10px] text-muted-foreground">
            แสดง {paginatedCodes.length} จาก {filtered.length} รายการ
            {search && ` (ค้นหา: "${search}")`}
          </span>
          {totalPages > 1 && (
            <div className="flex items-center gap-1">
              <Button variant="outline" size="icon" className="h-5 w-5"
                onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}>
                <ChevronLeft className="h-3 w-3" />
              </Button>
              <span className="text-[10px] text-muted-foreground px-1">
                {page} / {totalPages}
              </span>
              <Button variant="outline" size="icon" className="h-5 w-5"
                onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages}>
                <ChevronRight className="h-3 w-3" />
              </Button>
            </div>
          )}
        </div>

        {/* Action buttons — ตาม AS/400 Function Keys (document_text.txt บรรทัด 75-79)
            ลำดับ: เพิ่ม/แก้ไข รหัสย่อย | ปิดโปรแกรม | เพิ่ม/แก้ไข รหัสหลัก | ลบ รหัสหลัก */}
        <div className="flex flex-wrap items-center gap-2 px-3 py-2">
          {/* บรรทัด 75: เพิ่ม/แก้ไข รหัสย่อย */}
          <Button
            id="ssm110-btn-subcodes"
            variant="outline"
            size="sm"
            className="h-7 text-[11px] font-medium text-blue-600 border-blue-300 hover:bg-blue-50 dark:hover:bg-blue-950"
            onClick={() => { if (selectedCode) setViewMode("sub") }}
            disabled={!selectedCode}
          >
            เพิ่ม/แก้ไข รหัสย่อย
          </Button>

          <div className="h-4 w-px bg-border mx-0.5" />

          {/* บรรทัด 78: เพิ่ม/แก้ไข รหัสหลัก */}
          <Button
            id="ssm110-btn-add-main"
            size="sm"
            className="h-7 text-[11px] font-medium"
            onClick={() => handleAddOrEditMainCode(false)}
          >
            เพิ่ม รหัสหลัก
          </Button>
          <Button
            id="ssm110-btn-edit-main"
            variant="outline"
            size="sm"
            className="h-7 text-[11px] font-medium"
            onClick={() => handleAddOrEditMainCode(true)}
            disabled={!selectedCode}
          >
            แก้ไข รหัสหลัก
          </Button>

          <div className="h-4 w-px bg-border mx-0.5" />

          {/* บรรทัด 79: ลบ รหัสหลัก */}
          <Button
            id="ssm110-btn-delete-main"
            variant="outline"
            size="sm"
            className="h-7 text-[11px] font-medium text-destructive border-destructive/30 hover:bg-destructive/10 hover:text-destructive"
            onClick={handleDeleteMainCode}
            disabled={!selectedCode || deleting}
          >
            ลบ รหัสหลัก
          </Button>

          <div className="flex-1" />

          {/* F3=ปิดโปรแกรม */}
          <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => router.push("/setup1")}>
            ออก (F3)
          </Button>
        </div>
      </div>

      <MainCodeDialog
        open={mainDialogOpen}
        onOpenChange={setMainDialogOpen}
        editTarget={mainEditTarget}
        onSuccess={(savedCode) => {
          const wasEdit = !!mainEditTarget
          setMainDialogOpen(false)
          loadMainCodes(savedCode, !wasEdit)
        }}
      />
    </div>
  )
}
