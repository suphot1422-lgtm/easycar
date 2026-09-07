"use client"

import { useState, useEffect, useCallback } from "react"
import { Search, RefreshCw, ChevronLeft, ChevronRight } from "lucide-react"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Table, TableBody, TableCell, TableHead,
  TableHeader, TableRow
} from "@/components/ui/table"
import { SubCodeDialog } from "./SubCodeDialog"
import {
  type MainCodeCategory, type SubCode,
  getMainCodeWithSubs, deleteSubCode
} from "@/lib/api"
import { cn, as400SortCompare } from "@/lib/utils"

interface SubCodesPanelProps {
  mainCode: MainCodeCategory
  onRefreshParent: () => void
  onEditMainCode: () => void
  onDeleteMainCode: () => void
  onBack: () => void
}

const PAGE_SIZE = 15

// Format BIKCDE numeric fields for display
function fmtValue1(val: string | null | undefined): string {
  if (!val || val.trim() === "" || val === "0") return ""
  const n = parseInt(val, 10)
  return isNaN(n) ? val : n.toLocaleString()
}

// Format DA (Date lock) field as DD/MM/YY (xx/xx/xx)
function fmtDaDate(val: string | null | undefined): string {
  if (!val || val.trim() === "" || val === "0") return ""
  const str = val.split(".")[0].replace(/,/g, "").trim()
  if (!str || str === "0") return ""
  const padded = str.padStart(6, "0")
  const dd = padded.slice(0, 2)
  const mm = padded.slice(2, 4)
  const yy = padded.slice(4, 6)
  return `${dd}/${mm}/${yy}`
}

// Format Account codes (AV, BK, CA, ET, EV, TR) as x-x-xx-xx
const ACCOUNT_CODE_MAINS = new Set(["AV", "BK", "CA", "ET", "EV", "TR"])

function fmtAccountCode(val: string | null | undefined): string {
  if (!val || val.trim() === "" || val === "0") return ""
  const str = val.split(".")[0].replace(/[^0-9]/g, "")
  if (!str || parseInt(str, 10) === 0) return ""
  const padded = str.length < 6 ? str.padStart(6, "0") : str
  const p1 = padded.slice(0, 1)
  const p2 = padded.slice(1, 2)
  const p3 = padded.slice(2, 4)
  const p4 = padded.slice(4)
  return `${p1}-${p2}-${p3}-${p4}`
}

function fmtAccountCodeValue2(val: string | null | undefined): string {
  if (!val || val.trim() === "" || val === "0" || val === "0.0") return ""
  let digits = ""
  if (val.includes(".")) {
    const [intPart, decPart = ""] = val.split(".")
    const decPadded = decPart.padEnd(4, "0").slice(0, 4)
    digits = (intPart.replace(/[^0-9]/g, "") + decPadded).replace(/^0+/, "")
  } else {
    digits = val.replace(/[^0-9]/g, "").replace(/^0+/, "")
  }
  if (!digits || parseInt(digits, 10) === 0) return ""
  const padded = digits.length < 6 ? digits.padStart(6, "0") : digits
  const p1 = padded.slice(0, 1)
  const p2 = padded.slice(1, 2)
  const p3 = padded.slice(2, 4)
  const p4 = padded.slice(4)
  return `${p1}-${p2}-${p3}-${p4}`
}

function fmtValue2(val: string | null | undefined): string {
  if (!val || val.trim() === "" || val === "0") return ""
  const n = parseFloat(val)
  return isNaN(n) ? val : n.toFixed(4)
}

export function SubCodesPanel({
  mainCode,
  onRefreshParent,
  onEditMainCode,
  onDeleteMainCode,
  onBack,
}: SubCodesPanelProps) {
  const [subCodes, setSubCodes] = useState<SubCode[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState<"" | "A" | "I">("")
  const [loading, setLoading] = useState(true)
  const [selectedSubCode, setSelectedSubCode] = useState<SubCode | null>(null)

  const [dialogOpen, setDialogOpen] = useState(false)
  const [editTarget, setEditTarget] = useState<SubCode | null>(null)
  const [deletingCode, setDeletingCode] = useState<string | null>(null)

  const loadSubCodes = useCallback(async () => {
    setLoading(true)
    try {
      const data = await getMainCodeWithSubs(mainCode.main_code, {
        search: search || undefined,
        status: statusFilter || undefined,
        page,
        page_size: PAGE_SIZE,
      })
      const sortedSubs = [...data.sub_codes].sort((a, b) => as400SortCompare(a.sub_code, b.sub_code))
      setSubCodes(sortedSubs)
      setTotal(data.sub_count)
      setSelectedSubCode(prev => {
        if (!prev) return null
        return sortedSubs.find(s => s.sub_code === prev.sub_code) || null
      })
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }, [mainCode.main_code, search, statusFilter, page])

  useEffect(() => {
    setPage(1); setSearch(""); setStatusFilter(""); setSelectedSubCode(null)
  }, [mainCode.main_code])

  useEffect(() => { loadSubCodes() }, [loadSubCodes])

  // F8 — ลบ รหัสย่อย
  const handleDeleteSubCode = async (subCode: string) => {
    if (!confirm(`ยืนยันการลบรหัสย่อย "${subCode}"?`)) return
    setDeletingCode(subCode)
    try {
      await deleteSubCode(mainCode.main_code, subCode)
      setSelectedSubCode(null)
      await loadSubCodes()
      onRefreshParent()
    } catch (e: any) {
      alert(e.message)
    } finally {
      setDeletingCode(null)
    }
  }

  // เพิ่ม/แก้ไข รหัสย่อย (RTN004)
  const handleOpenDialog = (item: SubCode | null) => {
    setEditTarget(item)
    setDialogOpen(true)
  }

  const totalPages = Math.ceil(total / PAGE_SIZE)

  return (
    <Card className="h-full flex flex-col border-0 rounded-none shadow-none overflow-hidden">

      {/* Header — รหัสหลักที่เลือก (RTN003 screen header) */}
      <div className="px-3 py-2 border-b bg-card shrink-0">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            {/* Back button — F12=ยกเลิก/กลับ */}
            <Button
              id="subcodes-back-btn"
              variant="ghost"
              size="sm"
              className="h-6 w-6 p-0 text-muted-foreground"
              onClick={onBack}
              title="F12 กลับหน้าเดิม"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="text-xs font-bold text-foreground tracking-wide">SSM110</span>
            <div className="h-4 w-px bg-border" />
            <span className="text-xs font-semibold">ปรับปรุงรหัสย่อย</span>
            {/* แสดงรหัสหลักที่เลือก */}
            <div className="flex items-center gap-1.5 ml-1">
              <span className="text-[10px] text-muted-foreground">รหัสหลัก:</span>
              <span className="font-mono font-bold text-primary text-sm bg-primary/8 px-2 py-0.5 rounded border border-primary/20">
                {mainCode.main_code}
              </span>
              {(mainCode.thai_name || mainCode.eng_name) && (
                <span className="text-xs text-muted-foreground">
                  — {mainCode.thai_name?.trim() || mainCode.eng_name}
                </span>
              )}
            </div>
          </div>
          {/* แก้ไข/ลบ รหัสหลัก */}
          <div className="flex items-center gap-1.5">
            <Button
              id="subcodes-edit-main-btn"
              variant="outline"
              size="sm"
              className="h-6 text-[10px]"
              onClick={onEditMainCode}
            >
              แก้ไข รหัสหลัก
            </Button>
            <Button
              id="subcodes-delete-main-btn"
              variant="outline"
              size="sm"
              className="h-6 text-[10px] text-destructive hover:bg-destructive/10 hover:text-destructive border-destructive/30"
              onClick={onDeleteMainCode}
            >
              ลบ รหัสหลัก
            </Button>
          </div>
        </div>
      </div>

      {/* Search / Filter bar */}
      <div className="flex items-center justify-between gap-2 px-3 py-1.5 border-b bg-muted/5 shrink-0">
        <div className="flex items-center gap-2">
          <span className="text-[11px] text-muted-foreground font-medium hidden sm:inline">ค้นหา:</span>
          <div className="relative w-44">
            <Search className="absolute left-2.5 top-1.5 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              id="subcodes-search"
              placeholder="รหัสย่อย / ชื่อ..."
              className="pl-8 h-7 text-xs"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1) }}
            />
          </div>
          <div className="flex items-center gap-0.5">
            {(["", "A", "I"] as const).map((s) => (
              <button
                key={s}
                onClick={() => { setStatusFilter(s); setPage(1) }}
                className={cn(
                  "px-2 py-0.5 rounded text-[10px] font-medium transition-colors",
                  statusFilter === s
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-muted-foreground hover:bg-accent"
                )}
              >
                {s === "" ? "ทั้งหมด" : s === "A" ? "Active" : "Inactive"}
              </button>
            ))}
          </div>
        </div>
        <span className="text-[10px] text-muted-foreground">
          ทั้งหมด {total.toLocaleString()} รายการ
        </span>
      </div>

      {/* Subfile Table (SCRN02) — รายการรหัสย่อย */}
      <div className="flex-1 overflow-auto">
        <Table>
          <TableHeader className="sticky top-0 bg-muted/90 backdrop-blur-sm z-10">
            <TableRow className="border-b hover:bg-transparent">
              <TableHead className="w-8 font-semibold text-[11px] text-muted-foreground"></TableHead>
              <TableHead className="w-20 font-semibold text-[11px]">รหัสย่อย</TableHead>
              <TableHead className="font-semibold text-[11px]">คำอธิบายภาษาไทย</TableHead>
              <TableHead className="font-semibold text-[11px]">คำอธิบายภาษาอังกฤษ</TableHead>
              <TableHead className="w-24 text-right font-semibold text-[11px] pr-3">
                {mainCode.main_code === "DA"
                  ? "วันที่ (วว/ดด/ปป)"
                  : ACCOUNT_CODE_MAINS.has(mainCode.main_code)
                  ? "รหัสบัญชี"
                  : "ไม่มีทศนิยม"}
              </TableHead>
              <TableHead className="w-24 text-right font-semibold text-[11px] pr-3">
                {ACCOUNT_CODE_MAINS.has(mainCode.main_code) ? "รหัสบัญชี" : "ทศนิยม 4 ตำแหน่ง"}
              </TableHead>
              <TableHead className="w-24 font-semibold text-[11px]">รหัสบัญชี</TableHead>
              <TableHead className="w-16 font-semibold text-[11px]">อักษรย่อ</TableHead>
              <TableHead className="w-20 text-center font-semibold text-[11px]">สถานะ</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={9} className="h-32">
                  <div className="flex items-center justify-center gap-2 text-muted-foreground">
                    <RefreshCw className="h-4 w-4 animate-spin" />
                    <span className="text-xs">กำลังโหลด...</span>
                  </div>
                </TableCell>
              </TableRow>
            ) : subCodes.length === 0 ? (
              <TableRow>
                <TableCell colSpan={9} className="h-32 text-center text-xs text-muted-foreground">
                  ไม่พบข้อมูลรหัสย่อย สำหรับรหัสหลัก {mainCode.main_code}
                </TableCell>
              </TableRow>
            ) : (
              subCodes.map((item, idx) => {
                const isSelected = selectedSubCode?.sub_code === item.sub_code
                return (
                  <TableRow
                    key={`${item.sub_code}-${idx}`}
                    onClick={() => setSelectedSubCode(item)}
                    onDoubleClick={() => { setSelectedSubCode(item); handleOpenDialog(item) }}
                    className={cn(
                      "cursor-pointer transition-colors border-b text-xs",
                      isSelected
                        ? "bg-primary text-primary-foreground hover:bg-primary/90"
                        : "hover:bg-muted/40",
                      item.status === "I" && !isSelected && "opacity-60"
                    )}
                  >
                    {/* OPT */}
                    <TableCell className="text-center font-mono text-[11px] py-1 px-2 text-muted-foreground">
                      {isSelected ? "▶" : ""}
                    </TableCell>
                    {/* CNOCDE — รหัสย่อย */}
                    <TableCell className={cn("font-mono font-bold text-xs py-1.5", isSelected ? "text-primary-foreground" : "text-primary")}>
                      {item.sub_code?.trim()}
                    </TableCell>
                    {/* TNMCDE — คำอธิบายภาษาไทย */}
                    <TableCell className={cn("text-xs py-1.5 max-w-[180px] truncate font-medium", isSelected ? "text-primary-foreground" : "")}>
                      {item.thai_name?.trim() || <span className="text-muted-foreground/40">-</span>}
                    </TableCell>
                    {/* ENMCDE — คำอธิบายภาษาอังกฤษ */}
                    <TableCell className={cn("text-xs py-1.5 max-w-[160px] truncate", isSelected ? "text-primary-foreground/80" : "text-muted-foreground")}>
                      {item.eng_name?.trim() || "-"}
                    </TableCell>
                    {/* VA1CDE — ไม่มีทศนิยม */}
                    <TableCell className={cn("text-right font-mono text-xs py-1.5 pr-3", isSelected ? "text-primary-foreground" : "")}>
                      {mainCode.main_code === "DA"
                        ? fmtDaDate(item.value1)
                        : ACCOUNT_CODE_MAINS.has(mainCode.main_code)
                        ? fmtAccountCode(item.value1)
                        : fmtValue1(item.value1)}
                    </TableCell>
                    {/* VA2CDE — ทศนิยม 4 ตำแหน่ง / รหัสบัญชี */}
                    <TableCell className={cn("text-right font-mono text-xs py-1.5 pr-3", isSelected ? "text-primary-foreground" : "")}>
                      {ACCOUNT_CODE_MAINS.has(mainCode.main_code)
                        ? fmtAccountCodeValue2(item.value2)
                        : fmtValue2(item.value2)}
                    </TableCell>
                    {/* account1 — รหัสบัญชี */}
                    <TableCell className={cn("font-mono text-xs py-1.5", isSelected ? "text-primary-foreground/80" : "text-muted-foreground")}>
                      {item.account1 || "-"}
                    </TableCell>
                    {/* ABBCDE — อักษรย่อ */}
                    <TableCell className={cn("font-mono text-xs py-1.5", isSelected ? "text-primary-foreground/80" : "text-muted-foreground")}>
                      {item.abbreviation?.trim() || "-"}
                    </TableCell>
                    {/* STSCDE — สถานะ */}
                    <TableCell className="text-center py-1.5">
                      <Badge
                        variant={item.status === "A" ? (isSelected ? "outline" : "active") : "inactive"}
                        className={isSelected ? "border-primary-foreground/40 text-primary-foreground" : ""}
                      >
                        {item.status === "A" ? "Active" : "Inactive"}
                      </Badge>
                    </TableCell>
                  </TableRow>
                )
              })
            )}
          </TableBody>
        </Table>
      </div>

      {/* Footer — Function Keys ตาม AS/400 */}
      <div className="border-t bg-muted/5 shrink-0">
        {/* Pagination */}
        <div className="flex items-center justify-between px-3 py-1 border-b border-border/50">
          <span className="text-[10px] text-muted-foreground">
            หน้า {page} จาก {totalPages || 1} (แสดง {subCodes.length} จาก {total} รายการ)
          </span>
          {totalPages > 1 && (
            <div className="flex items-center gap-1">
              <Button variant="outline" size="icon" className="h-5 w-5"
                onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}>
                <ChevronLeft className="h-3 w-3" />
              </Button>
              <span className="text-[10px] text-muted-foreground px-1">{page} / {totalPages}</span>
              <Button variant="outline" size="icon" className="h-5 w-5"
                onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages}>
                <ChevronRight className="h-3 w-3" />
              </Button>
            </div>
          )}
        </div>

        {/* Action buttons — ตาม AS/400 Function Keys */}
        <div className="flex flex-wrap items-center gap-2 px-3 py-2">
          {/* เพิ่ม รหัสย่อย */}
          <Button
            id="subcodes-add-btn"
            size="sm"
            className="h-7 text-[11px] font-medium"
            onClick={() => handleOpenDialog(null)}
          >
            เพิ่ม รหัสย่อย
          </Button>

          {/* แก้ไข รหัสย่อย */}
          <Button
            id="subcodes-edit-btn"
            variant="outline"
            size="sm"
            className="h-7 text-[11px] font-medium"
            onClick={() => selectedSubCode && handleOpenDialog(selectedSubCode)}
            disabled={!selectedSubCode}
          >
            แก้ไข รหัสย่อย
          </Button>

          <div className="h-4 w-px bg-border mx-0.5" />

          {/* F8 = ลบ รหัสย่อย */}
          <Button
            id="subcodes-delete-btn"
            variant="outline"
            size="sm"
            className="h-7 text-[11px] font-medium text-destructive border-destructive/30 hover:bg-destructive/10 hover:text-destructive"
            onClick={() => selectedSubCode && handleDeleteSubCode(selectedSubCode.sub_code)}
            disabled={!selectedSubCode || !!deletingCode}
          >
            {deletingCode === selectedSubCode?.sub_code
              ? <RefreshCw className="h-3 w-3 animate-spin mr-1" />
              : null}
            ลบ รหัสย่อย
          </Button>

          <div className="flex-1" />

          {/* F12 — กลับหน้าเดิม */}
          <Button
            id="subcodes-back-footer-btn"
            variant="outline"
            size="sm"
            className="h-7 text-[11px] font-medium"
            onClick={onBack}
          >
            <ChevronLeft className="h-3 w-3 mr-1" />
            กลับ รหัสหลัก
          </Button>
        </div>
      </div>

      {/* Dialog เพิ่ม/แก้ไข รหัสย่อย */}
      <SubCodeDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        mainCode={mainCode.main_code}
        editTarget={editTarget}
        onSuccess={async () => {
          await loadSubCodes()
          onRefreshParent()
          setDialogOpen(false)
        }}
      />
    </Card>
  )
}
