"use client"

import { useState, useEffect, useCallback } from "react"
import { useRouter } from "next/navigation"
import { Car, Search, RefreshCw, X, AlertTriangle, ArrowLeft } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Car as CarIcon } from "lucide-react"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { cn } from "@/lib/utils"

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"

interface ReservedChassis {
  frame_no: string
  cust_no: string | null
  cust_name_en: string | null
  cust_name_th: string | null
  eng_desc_en: string | null
  eng_desc_th: string | null
  status: string | null
  seq: string | null
  acc: string | null
}

export default function SSM260Page() {
  const router = useRouter()
  const [items, setItems] = useState<ReservedChassis[]>([])
  const [loading, setLoading] = useState(false)
  const [search, setSearch] = useState("")
  const [selected, setSelected] = useState<ReservedChassis | null>(null)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [processing, setProcessing] = useState(false)
  const [error, setError] = useState("")
  const [successMsg, setSuccessMsg] = useState("")

  const fetchData = useCallback(async () => {
    setLoading(true)
    setError("")
    setSuccessMsg("")
    try {
      const params = new URLSearchParams()
      if (search) params.set("search", search)
      const res = await fetch(`${API}/api/v1/setup1/ssm260/search?${params}`)
      if (!res.ok) throw new Error("โหลดข้อมูลจองล้มเหลว")
      const data = await res.json()
      setItems(data.items)
      
      // Reselect item if still in search results
      setSelected(prev => {
        if (!prev) return null
        return data.items.find((i: ReservedChassis) => i.frame_no === prev.frame_no) || null
      })
    } catch (e: any) {
      setError(e.message || "เกิดข้อผิดพลาดในการดึงข้อมูล")
    } finally {
      setLoading(false)
    }
  }, [search])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  const handleWithdraw = async () => {
    if (!selected) return
    setProcessing(true)
    setError("")
    setSuccessMsg("")
    try {
      const res = await fetch(`${API}/api/v1/setup1/ssm260/withdraw/${selected.frame_no}`, {
        method: "POST"
      })
      if (!res.ok) {
        const e = await res.json()
        throw new Error(e.detail || "การถอนจองล้มเหลว")
      }
      setSuccessMsg(`ถอนการจองเลขตัวถัง ${selected.frame_no} สำเร็จแล้ว`)
      setConfirmOpen(false)
      setSelected(null)
      fetchData()
    } catch (e: any) {
      setError(e.message || "เกิดข้อผิดพลาดในการถอนจอง")
    } finally {
      setProcessing(false)
    }
  }

  // Keyboard Shortcuts (F3, F5, F12, Enter)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        router.push("/setup1")
      } else if (e.key === "F5") {
        e.preventDefault()
        fetchData()
      } else if (e.key === "F12" || e.key === "Escape") {
        e.preventDefault()
        setConfirmOpen(false)
      } else if (e.key === "Enter" && !confirmOpen && selected) {
        e.preventDefault()
        setConfirmOpen(true)
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [selected, confirmOpen, router, fetchData])

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden">
      {/* Header — SSM260 */}
      <div className="border-b bg-card px-4 py-2 shrink-0">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="text-xs font-bold text-foreground tracking-wide">SSM260</span>
            <div className="h-4 w-px bg-border" />
            <span className="text-xs font-semibold text-foreground">บันทึก ถอนจองนำออกจากระบบ</span>
            <span className="text-[10px] text-muted-foreground hidden sm:inline">(Withdraw Reservation Setup)</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                placeholder="ค้นหาเลขตัวถัง, รหัสลูกค้า..."
                className="pl-8 h-7 text-xs w-64"
                value={search}
                onChange={e => setSearch(e.target.value)}
                onKeyDown={e => { if (e.key === "Enter") fetchData() }}
              />
            </div>
            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={fetchData}>
              <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
            </Button>
          </div>
        </div>
      </div>

      {/* Main Workspace Layout */}
      <div className="flex-1 flex overflow-hidden min-h-0">
        {/* Left Side: Reserved List Grid */}
        <div className="flex-1 overflow-auto border-r min-w-0">
          {error && (
            <div className="p-3 bg-rose-50 border-b border-rose-200 text-xs text-rose-600 font-medium">
              {error}
            </div>
          )}
          {successMsg && (
            <div className="p-3 bg-emerald-50 border-b border-emerald-200 text-xs text-emerald-600 font-medium">
              {successMsg}
            </div>
          )}

          <Table className="text-xs">
            <TableHeader className="bg-muted sticky top-0 z-10 shadow-sm">
              <TableRow>
                <TableHead className="w-8 text-center"></TableHead>
                <TableHead className="font-semibold w-48">เลขตัวถัง (Frame No.)</TableHead>
                <TableHead className="font-semibold w-24">รหัสลูกค้า</TableHead>
                <TableHead className="font-semibold">ชื่อลูกค้า (ไทย)</TableHead>
                <TableHead className="font-semibold w-20 text-center">บัญชี</TableHead>
                <TableHead className="font-semibold w-32">ทะเบียน/ลำดับ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-20 text-muted-foreground">
                    <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-primary" />
                    กำลังโหลดข้อมูลรถยนต์ที่จอง...
                  </TableCell>
                </TableRow>
              ) : items.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-20 text-muted-foreground font-medium">
                    ไม่พบรายการรถยนต์ที่จองในตารางคัสซี (BIKSTY)
                  </TableCell>
                </TableRow>
              ) : (
                items.map((item, idx) => {
                  const isSelected = selected && selected.frame_no === item.frame_no
                  return (
                    <TableRow
                      key={`${item.frame_no}-${idx}`}
                      onClick={() => setSelected(item)}
                      onDoubleClick={() => { setSelected(item); setConfirmOpen(true) }}
                      className={cn(
                        "cursor-pointer hover:bg-muted/40 transition-colors border-b",
                        isSelected && "bg-primary text-primary-foreground hover:bg-primary/90"
                      )}
                    >
                      <TableCell className="text-center font-mono text-muted-foreground py-1 px-1">
                        {isSelected ? "▶" : ""}
                      </TableCell>
                      <TableCell className="font-mono font-semibold">{item.frame_no}</TableCell>
                      <TableCell className="font-mono">{item.cust_no || "—"}</TableCell>
                      <TableCell className="max-w-[200px] truncate">{item.cust_name_th || "—"}</TableCell>
                      <TableCell className="font-mono text-center">{item.acc || "—"}</TableCell>
                      <TableCell className="font-mono">{item.seq || "—"}</TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>

        {/* Right Side: Detail Panel */}
        <div className="w-80 bg-card p-4 flex flex-col shrink-0">
          <h3 className="text-xs font-bold text-foreground border-b pb-2 mb-3 flex items-center gap-1.5">
            <Car className="h-4 w-4 text-rose-500" />
            รายละเอียดรถที่เลือกจอง
          </h3>

          {selected ? (
            <div className="flex-1 space-y-3.5 text-xs overflow-auto">
              <div className="space-y-0.5">
                <Label className="text-[10px] text-muted-foreground">เลขตัวถัง (Frame No.)</Label>
                <div className="font-mono font-bold text-foreground bg-muted p-1.5 rounded">{selected.frame_no}</div>
              </div>

              <div className="space-y-0.5">
                <Label className="text-[10px] text-muted-foreground">รายละเอียดเครื่องยนต์ (EN)</Label>
                <div className="text-foreground bg-muted/30 p-1.5 rounded min-h-[28px]">{selected.eng_desc_en || "—"}</div>
              </div>

              <div className="space-y-0.5">
                <Label className="text-[10px] text-muted-foreground">รายละเอียดเครื่องยนต์ (TH)</Label>
                <div className="text-foreground bg-muted/30 p-1.5 rounded min-h-[28px]">{selected.eng_desc_th || "—"}</div>
              </div>

              <div className="space-y-0.5">
                <Label className="text-[10px] text-muted-foreground">รหัสลูกค้าที่จอง (Customer Code)</Label>
                <div className="font-mono font-bold text-rose-600 bg-rose-500/5 border border-rose-500/10 p-1.5 rounded">{selected.cust_no || "—"}</div>
              </div>

              <div className="space-y-0.5">
                <Label className="text-[10px] text-muted-foreground">ชื่อลูกค้า (ไทย)</Label>
                <div className="text-foreground bg-muted/30 p-1.5 rounded min-h-[28px] font-medium">{selected.cust_name_th || "—"}</div>
              </div>

              <div className="space-y-0.5">
                <Label className="text-[10px] text-muted-foreground">ชื่อลูกค้า (อังกฤษ)</Label>
                <div className="text-foreground bg-muted/30 p-1.5 rounded min-h-[28px]">{selected.cust_name_en || "—"}</div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-0.5">
                  <Label className="text-[10px] text-muted-foreground">รหัสบัญชี (ACC)</Label>
                  <div className="font-mono text-foreground bg-muted/30 p-1.5 rounded text-center">{selected.acc || "—"}</div>
                </div>
                <div className="space-y-0.5">
                  <Label className="text-[10px] text-muted-foreground">ทะเบียน/ลำดับ</Label>
                  <div className="font-mono text-foreground bg-muted/30 p-1.5 rounded text-center">{selected.seq || "—"}</div>
                </div>
              </div>

              <div className="pt-4 border-t shrink-0">
                <Button
                  className="w-full text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white"
                  onClick={() => setConfirmOpen(true)}
                >
                  ถอนการจองรถยนต์ (Enter)
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-4 text-muted-foreground border border-dashed rounded-lg bg-muted/10">
              <Car className="h-8 w-8 mb-2 opacity-30 text-foreground" />
              <p className="text-[11px] font-medium">กรุณาเลือกรายการคัสซีรถยนต์ในตารางเพื่อทำการถอนการจอง</p>
            </div>
          )}
        </div>
      </div>

      {/* Keyboard Shortcuts Footer */}
      <div className="border-t bg-muted/5 p-3 flex items-center gap-2 shrink-0">
        <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => router.push("/setup1")}>
          ออก (F3)
        </Button>
        <Button variant="outline" size="sm" className="h-7 text-xs" onClick={fetchData}>
          <RefreshCw className="mr-1 h-3 w-3" />รีเฟรช (F5)
        </Button>
      </div>

      {/* Confirmation Dialog */}
      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold text-rose-600 flex items-center gap-1.5">
              <AlertTriangle className="h-4 w-4" />
              ยืนยันการถอนจองรถยนต์
            </DialogTitle>
            <DialogDescription className="text-xs">
              ระบบจะลบข้อมูลลูกค้าที่จองออกจากเลขตัวถังรถยนต์นี้ในตารางคัสซี (BIKSTY) เพื่อให้รถกลับเป็นสถานะว่างพร้อมขาย
            </DialogDescription>
          </DialogHeader>

          {selected && (
            <div className="p-3 bg-muted rounded text-xs space-y-1.5 font-mono">
              <div><strong>เลขตัวถัง:</strong> {selected.frame_no}</div>
              <div><strong>รหัสลูกค้า:</strong> {selected.cust_no}</div>
              <div><strong>ลูกค้า:</strong> {selected.cust_name_th}</div>
            </div>
          )}

          <DialogFooter className="mt-2">
            <Button
              variant="outline"
              size="sm"
              className="h-8 text-xs"
              onClick={() => setConfirmOpen(false)}
              disabled={processing}
            >
              ยกเลิก (F12)
            </Button>
            <Button
              variant="destructive"
              size="sm"
              className="h-8 text-xs"
              onClick={handleWithdraw}
              disabled={processing}
            >
              {processing ? "กำลังประมวลผล..." : "ยืนยันถอนการจอง"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
