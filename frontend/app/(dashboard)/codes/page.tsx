"use client"

import { useState, useEffect, useCallback } from "react"
import { Search, Plus, RefreshCw, Tag, ChevronRight, ChevronLeft, Trash2 } from "lucide-react"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { SubCodesPanel } from "./SubCodesPanel"
import { MainCodeDialog } from "./MainCodeDialog"
import { getMainCodes, deleteMainCode, type MainCodeCategory } from "@/lib/api"
import { cn } from "@/lib/utils"

export default function CodesPage() {
  const [mainCodes, setMainCodes] = useState<MainCodeCategory[]>([])
  const [filtered, setFiltered] = useState<MainCodeCategory[]>([])
  const [search, setSearch] = useState("")
  const [selectedCode, setSelectedCode] = useState<MainCodeCategory | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [viewMode, setViewMode] = useState<"main" | "sub">("main")
  const [page, setPage] = useState(1)
  const PAGE_SIZE = 25

  const [mainDialogOpen, setMainDialogOpen] = useState(false)
  const [mainEditTarget, setMainEditTarget] = useState<MainCodeCategory | null>(null)

  const loadMainCodes = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await getMainCodes()
      setMainCodes(data.items)
      setFiltered(data.items)
      
      // Update selected code data if it's currently selected
      setSelectedCode(prev => {
        if (!prev) return null;
        const updatedSelected = data.items.find(c => c.main_code === prev.main_code)
        return updatedSelected || null;
      })
    } catch (e: any) {
      setError(e.message || "ไม่สามารถโหลดข้อมูลได้")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadMainCodes()
  }, [loadMainCodes])

  useEffect(() => {
    if (!search.trim()) {
      setFiltered(mainCodes)
    } else {
      const q = search.toLowerCase()
      setFiltered(
        mainCodes.filter(
          (c) =>
            c.main_code.toLowerCase().includes(q) ||
            (c.thai_name || "").toLowerCase().includes(q) ||
            (c.eng_name || "").toLowerCase().includes(q)
        )
      )
    }
    setPage(1)
  }, [search, mainCodes])

  const handleAddMainCode = () => {
    setMainEditTarget(null)
    setMainDialogOpen(true)
  }

  const handleEditMainCode = () => {
    if (!selectedCode) return
    setMainEditTarget(selectedCode)
    setMainDialogOpen(true)
  }

  const handleDeleteMainCode = async () => {
    if (!selectedCode) return
    if (!confirm(`ยืนยันการลบรหัสหลัก "${selectedCode.main_code}" และข้อมูลรหัสย่อยทั้งหมดที่เกี่ยวข้อง?`)) return
    
    try {
      await deleteMainCode(selectedCode.main_code)
      setSelectedCode(null)
      loadMainCodes()
    } catch (e: any) {
      alert(e.message || "ลบรหัสหลักไม่สำเร็จ")
    }
  }

  const totalPages = Math.ceil(filtered.length / PAGE_SIZE)
  const paginatedCodes = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  if (viewMode === "sub" && selectedCode) {
    return (
      <div className="animate-fade-in h-[calc(100vh-52px-48px)]">
        <SubCodesPanel
          mainCode={selectedCode}
          onRefreshParent={loadMainCodes}
          onEditMainCode={handleEditMainCode}
          onDeleteMainCode={handleDeleteMainCode}
          onBack={() => setViewMode("main")}
        />
        <MainCodeDialog
          open={mainDialogOpen}
          onOpenChange={setMainDialogOpen}
          editTarget={mainEditTarget}
          onSuccess={() => {
            setMainDialogOpen(false)
            loadMainCodes()
          }}
        />
      </div>
    )
  }

  return (
    <div className="animate-fade-in h-[calc(100vh-52px-48px)] flex flex-col gap-3">
      {/* Header section */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
        <div>
          <h2 className="text-sm font-semibold text-foreground">ค้นหา - กำหนดรหัสเริ่มต้นระบบ</h2>
          <p className="text-[10px] text-muted-foreground mt-0.5">ค้นหาและจัดการรหัสหลักกลุ่มบัญชีและการผลิต (CT_ERPCDE)</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative w-64">
            <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              placeholder="ค้นหารหัสหลัก (ชื่อ/รหัส)..."
              className="pl-8 h-8 text-xs"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Button variant="outline" size="sm" className="h-8 text-xs gap-1.5" onClick={loadMainCodes}>
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
            รีเฟรช
          </Button>
        </div>
      </div>

      {/* Main Table Card */}
      <Card className="flex-1 flex flex-col overflow-hidden border shadow-sm">
        <div className="flex-1 overflow-auto">
          {loading ? (
            <div className="flex flex-col items-center justify-center h-full gap-2 text-xs text-muted-foreground">
              <RefreshCw className="h-5 w-5 animate-spin text-primary" />
              <span>กำลังโหลดข้อมูลรหัสหลัก...</span>
            </div>
          ) : error ? (
            <div className="flex flex-col items-center justify-center h-full gap-3">
              <p className="text-xs text-destructive">{error}</p>
              <Button variant="outline" size="sm" onClick={loadMainCodes}>ลองใหม่</Button>
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex items-center justify-center h-full text-xs text-muted-foreground">
              ไม่พบข้อมูลรหัสหลักที่ค้นหา
            </div>
          ) : (
            <div className="min-w-full inline-block align-middle">
              <Table>
                <TableHeader className="sticky top-0 bg-muted/80 backdrop-blur-sm z-10">
                  <TableRow className="border-b">
                    <TableHead className="w-32 font-semibold">รหัสหลัก</TableHead>
                    <TableHead className="font-semibold">คำอธิบายภาษาไทย</TableHead>
                    <TableHead className="font-semibold">คำอธิบายภาษาอังกฤษ</TableHead>
                    <TableHead className="w-32 text-right font-semibold">จำนวนรหัสย่อย</TableHead>
                    <TableHead className="w-24 text-center font-semibold">สถานะ</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paginatedCodes.map((code) => {
                    const isSelected = selectedCode?.main_code === code.main_code
                    return (
                      <TableRow
                        key={code.main_code}
                        onClick={() => setSelectedCode(code)}
                        onDoubleClick={() => {
                          setSelectedCode(code)
                          setViewMode("sub")
                        }}
                        className={cn(
                          "cursor-pointer hover:bg-muted/40 transition-colors border-b",
                          isSelected ? "bg-primary/10 hover:bg-primary/15" : ""
                        )}
                      >
                        <TableCell className="font-mono font-bold text-primary text-xs">
                          {code.main_code}
                        </TableCell>
                        <TableCell className="text-xs font-medium text-foreground">
                          {code.thai_name || <span className="text-muted-foreground/40">-</span>}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {code.eng_name || "-"}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs font-semibold pr-4">
                          {code.sub_count.toLocaleString()}
                        </TableCell>
                        <TableCell className="text-center">
                          <Badge variant="active">A</Badge>
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex flex-col sm:flex-row items-center justify-between border-t p-2.5 bg-muted/10 shrink-0 gap-3">
          <div className="flex items-center gap-4 text-xs text-muted-foreground w-full sm:w-auto justify-between sm:justify-start">
            <span>
              หน้า {page} จาก {totalPages || 1} (แสดง {paginatedCodes.length} จาก {filtered.length} รายการ)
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
              onClick={() => setViewMode("sub")}
              disabled={!selectedCode}
            >
              <Tag className="h-3 w-3 text-primary" />
              เพิ่ม/แก้ไขรหัสย่อย
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-7 text-xs font-medium gap-1.5"
              onClick={handleEditMainCode}
              disabled={!selectedCode}
            >
              ดูข้อมูล
            </Button>
            <Button
              size="sm"
              className="h-7 text-xs font-medium gap-1.5"
              onClick={handleAddMainCode}
            >
              <Plus className="h-3 w-3" />
              เพิ่มรหัสหลัก
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-7 text-xs font-medium gap-1.5"
              onClick={handleEditMainCode}
              disabled={!selectedCode}
            >
              แก้ไขรหัสหลัก
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-7 text-xs font-medium gap-1.5 text-destructive hover:bg-destructive/10 hover:text-destructive"
              onClick={handleDeleteMainCode}
              disabled={!selectedCode}
            >
              <Trash2 className="h-3 w-3" />
              ลบรหัสหลัก
            </Button>
          </div>
        </div>
      </Card>

      <MainCodeDialog
        open={mainDialogOpen}
        onOpenChange={setMainDialogOpen}
        editTarget={mainEditTarget}
        onSuccess={() => {
          setMainDialogOpen(false)
          loadMainCodes()
        }}
      />
    </div>
  )
}

