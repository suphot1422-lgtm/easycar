"use client"

import { useState, useEffect, useCallback } from "react"
import {
  Search, Plus, RefreshCw, ChevronLeft, ChevronRight, Trash2, Tag, Edit
} from "lucide-react"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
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
import { cn, formatDate, formatNumber } from "@/lib/utils"

interface SubCodesPanelProps {
  mainCode: MainCodeCategory
  onRefreshParent: () => void
  onEditMainCode: () => void
  onDeleteMainCode: () => void
  onBack: () => void
}

const PAGE_SIZE = 25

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
      setSubCodes(data.sub_codes)
      setTotal(data.sub_count)
      
      // Update or reset selected sub code
      setSelectedSubCode(prev => {
        if (!prev) return null
        const updated = data.sub_codes.find(s => s.sub_code === prev.sub_code)
        return updated || null
      })
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }, [mainCode.main_code, search, statusFilter, page])

  useEffect(() => {
    setPage(1)
    setSearch("")
    setStatusFilter("")
    setSelectedSubCode(null)
  }, [mainCode.main_code])

  useEffect(() => {
    loadSubCodes()
  }, [loadSubCodes])

  const handleDelete = async (subCode: string) => {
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

  const handleEdit = (item: SubCode) => {
    setEditTarget(item)
    setDialogOpen(true)
  }

  const handleAdd = () => {
    setEditTarget(null)
    setDialogOpen(true)
  }

  const totalPages = Math.ceil(total / PAGE_SIZE)

  return (
    <Card className="h-full flex flex-col border shadow-sm overflow-hidden">
      {/* Read-only Parent Main Code info Card */}
      <div className="p-3 border-b bg-muted/10 shrink-0 space-y-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-semibold text-foreground">กำหนดรหัสเริ่มต้นระบบ (รหัสย่อย)</span>
            <Badge variant="outline" className="text-[9px] font-mono h-4">CT_ERPCDE</Badge>
          </div>
          <div className="flex items-center gap-1.5">
            <Button variant="outline" size="sm" className="h-7 text-[10px]" onClick={onEditMainCode}>
              แก้ไขรหัสหลัก
            </Button>
            <Button variant="outline" size="sm" className="h-7 text-[10px] text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={onDeleteMainCode}>
              ลบรหัสหลัก
            </Button>
          </div>
        </div>

        {/* Read-only fields */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="space-y-1">
            <span className="text-[10px] font-semibold text-muted-foreground uppercase">รหัสหลัก</span>
            <div className="h-7 px-2.5 py-1 bg-muted/40 border rounded text-xs font-mono font-bold text-primary flex items-center">
              {mainCode.main_code}
            </div>
          </div>
          <div className="space-y-1">
            <span className="text-[10px] font-semibold text-muted-foreground uppercase">คำอธิบายภาษาไทย (รหัสหลัก)</span>
            <div className="h-7 px-2.5 py-1 bg-muted/40 border rounded text-xs flex items-center overflow-hidden truncate font-medium">
              {mainCode.thai_name || "-"}
            </div>
          </div>
          <div className="space-y-1">
            <span className="text-[10px] font-semibold text-muted-foreground uppercase">คำอธิบายภาษาอังกฤษ (รหัสหลัก)</span>
            <div className="h-7 px-2.5 py-1 bg-muted/40 border rounded text-xs text-muted-foreground flex items-center overflow-hidden truncate">
              {mainCode.eng_name || "-"}
            </div>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-2.5 px-3 py-2 border-b bg-muted/5 shrink-0">
        <div className="relative w-full sm:max-w-xs">
          <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            placeholder="ค้นหารหัสย่อย..."
            className="pl-8 h-7 text-xs"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1) }}
          />
        </div>
        <div className="flex items-center gap-1.5 w-full sm:w-auto justify-between sm:justify-end">
          <div className="flex items-center gap-1">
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
          <span className="text-[10px] text-muted-foreground">
            ทั้งหมด {total.toLocaleString()} รายการ
          </span>
        </div>
      </div>

      {/* Table */}
      <div className="flex-1 overflow-auto">
        <div className="min-w-full inline-block align-middle">
          <Table>
            <TableHeader className="sticky top-0 bg-muted/80 backdrop-blur-sm z-10">
              <TableRow className="border-b">
                <TableHead className="w-24 font-semibold">รหัสย่อย</TableHead>
                <TableHead className="font-semibold">คำอธิบายภาษาไทย</TableHead>
                <TableHead className="font-semibold">คำอธิบายภาษาอังกฤษ</TableHead>
                <TableHead className="w-24 text-right font-semibold">มูลค่า-1</TableHead>
                <TableHead className="w-24 text-right font-semibold">มูลค่า-2</TableHead>
                <TableHead className="w-28 font-semibold">วันที่ 1</TableHead>
                <TableHead className="w-28 font-semibold">วันที่ 2</TableHead>
                <TableHead className="w-28 font-semibold">เลขบัญชี 1</TableHead>
                <TableHead className="w-28 font-semibold">เลขบัญชี 2</TableHead>
                <TableHead className="w-32 font-semibold">หมายเหตุ</TableHead>
                <TableHead className="w-20 font-semibold">อักษรย่อ</TableHead>
                <TableHead className="w-20 text-center font-semibold">สถานะ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={12} className="h-32 text-center">
                    <div className="flex items-center justify-center gap-2 text-muted-foreground">
                      <RefreshCw className="h-4 w-4 animate-spin text-primary" />
                      <span className="text-xs">กำลังโหลดรหัสย่อย...</span>
                    </div>
                  </TableCell>
                </TableRow>
              ) : subCodes.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={12} className="h-32 text-center text-xs text-muted-foreground">
                    ไม่พบข้อมูลรหัสย่อย
                  </TableCell>
                </TableRow>
              ) : (
                subCodes.map((item) => {
                  const isSelected = selectedSubCode?.sub_code === item.sub_code
                  return (
                    <TableRow
                      key={item.sub_code}
                      onClick={() => setSelectedSubCode(item)}
                      onDoubleClick={() => {
                        setSelectedSubCode(item)
                        handleEdit(item)
                      }}
                      className={cn(
                        "cursor-pointer hover:bg-muted/40 transition-colors border-b",
                        isSelected ? "bg-primary/10 hover:bg-primary/15" : "",
                        item.status === "I" && "opacity-60"
                      )}
                    >
                      <TableCell className="font-mono font-bold text-primary text-xs">
                        {item.sub_code}
                      </TableCell>
                      <TableCell className="text-xs font-medium text-foreground max-w-[150px] truncate">
                        {item.thai_name || <span className="text-muted-foreground/30">-</span>}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground max-w-[150px] truncate">
                        {item.eng_name || "-"}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs pr-2 font-semibold">
                        {formatNumber(item.value1)}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs pr-2 font-semibold">
                        {formatNumber(item.value2)}
                      </TableCell>
                      <TableCell className="text-xs font-mono">
                        {formatDate(item.date1)}
                      </TableCell>
                      <TableCell className="text-xs font-mono">
                        {formatDate(item.date2)}
                      </TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {item.account1 || "-"}
                      </TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {item.account2 || "-"}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground max-w-[150px] truncate">
                        {item.description || "-"}
                      </TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {item.abbreviation || "-"}
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge variant={item.status === "A" ? "active" : "inactive"}>
                          {item.status === "A" ? "A" : "I"}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* Footer bar with กลับหน้าเดิม on bottom-left, CRUD on bottom-right, and Pagination */}
      <div className="flex flex-col sm:flex-row items-center justify-between border-t p-2.5 bg-muted/10 shrink-0 gap-3">
        <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-start">
          <Button variant="outline" size="sm" className="h-7 text-xs gap-1.5" onClick={onBack}>
            <ChevronLeft className="h-3 w-3" />
            กลับหน้าเดิม
          </Button>
          <span className="text-[10px] text-muted-foreground">
            หน้า {page} จาก {totalPages || 1}
          </span>
          {totalPages > 1 && (
            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="icon"
                className="h-6 w-6"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1}
              >
                <ChevronLeft className="h-3 w-3" />
              </Button>
              <Button
                variant="outline"
                size="icon"
                className="h-6 w-6"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page === totalPages}
              >
                <ChevronRight className="h-3 w-3" />
              </Button>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-end">
          <Button
            variant="outline"
            size="sm"
            className="h-7 text-xs font-medium gap-1.5"
            onClick={() => selectedSubCode && handleEdit(selectedSubCode)}
            disabled={!selectedSubCode}
          >
            ดูข้อมูล
          </Button>
          <Button
            size="sm"
            className="h-7 text-xs font-medium gap-1.5"
            onClick={handleAdd}
          >
            <Plus className="h-3 w-3" />
            เพิ่มรหัสย่อย
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="h-7 text-xs font-medium gap-1.5"
            onClick={() => selectedSubCode && handleEdit(selectedSubCode)}
            disabled={!selectedSubCode}
          >
            แก้ไขรหัสย่อย
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="h-7 text-xs font-medium gap-1.5 text-destructive hover:bg-destructive/10 hover:text-destructive"
            onClick={() => selectedSubCode && handleDelete(selectedSubCode.sub_code)}
            disabled={!selectedSubCode || deletingCode === selectedSubCode.sub_code}
          >
            {deletingCode === selectedSubCode?.sub_code ? (
              <RefreshCw className="h-3 w-3 animate-spin mr-1" />
            ) : (
              <Trash2 className="h-3 w-3" />
            )}
            ลบรหัสย่อย
          </Button>
        </div>
      </div>

      {/* Dialog */}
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

