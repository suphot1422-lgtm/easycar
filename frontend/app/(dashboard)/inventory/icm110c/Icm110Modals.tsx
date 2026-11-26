"use client"

import React, { useEffect, useMemo, useState } from "react"
import { AlertCircle, AlertTriangle, Search } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { cn, formatCurrency, formatDocNo } from "@/lib/utils"
import {
  Icm110VoucherSummary,
  LookupOption,
  ProductLookupItem,
  SerialLookupItem,
} from "./types"

export type Icm110LookupKind = "PRODUCT" | "SERIAL" | "COLOR" | null

interface Icm110LookupModalProps {
  kind: Icm110LookupKind
  companyCode: string
  whsCode: string
  colors: LookupOption[]
  inStockOnlyDefault?: boolean
  onClose: () => void
  onSelectProduct: (item: ProductLookupItem) => void
  onSelectSerial: (item: SerialLookupItem) => void
  onSelectColor: (item: LookupOption) => void
}

export function Icm110LookupModal(p: Icm110LookupModalProps) {
  const [search, setSearch] = useState("")
  const [loading, setLoading] = useState(false)
  const [products, setProducts] = useState<ProductLookupItem[]>([])
  const [serials, setSerials] = useState<SerialLookupItem[]>([])
  const [inStockOnly, setInStockOnly] = useState(Boolean(p.inStockOnlyDefault))

  useEffect(() => {
    if (!p.kind) return
    setSearch("")
    setInStockOnly(Boolean(p.inStockOnlyDefault))
  }, [p.kind, p.inStockOnlyDefault])

  useEffect(() => {
    if (p.kind !== "PRODUCT" && p.kind !== "SERIAL") return
    let active = true
    const timer = setTimeout(async () => {
      setLoading(true)
      try {
        const qs = new URLSearchParams()
        if (search.trim()) qs.set("search", search.trim())
        if (p.whsCode) qs.set("whs", p.whsCode)
        if (p.companyCode) qs.set("company_code", p.companyCode)
        if (p.kind === "SERIAL" && inStockOnly) qs.set("in_stock_only", "true")
        const endpoint =
          p.kind === "PRODUCT"
            ? `/api/v1/inv/icm110/lookups/products?${qs.toString()}`
            : `/api/v1/inv/icm110/lookups/serials?${qs.toString()}`
        const res = await fetch(endpoint)
        if (res.ok && active) {
          const data = await res.json()
          if (p.kind === "PRODUCT") setProducts(Array.isArray(data) ? data : [])
          else setSerials(Array.isArray(data) ? data : [])
        }
      } catch {
        // คงข้อมูลล่าสุดไว้
      } finally {
        if (active) setLoading(false)
      }
    }, 150)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [p.kind, p.whsCode, p.companyCode, search, inStockOnly])

  const filteredColors = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return p.colors
    return p.colors.filter((c) => c.code.toLowerCase().includes(q) || c.name.toLowerCase().includes(q))
  }, [p.colors, search])

  const title =
    p.kind === "PRODUCT"
      ? "ค้นหารหัสสินค้าและยอดคงเหลือ"
      : p.kind === "SERIAL"
      ? "ค้นหาเลขคัสซี / เลขตัวถัง"
      : "ค้นหารหัสสี"

  return (
    <Dialog open={Boolean(p.kind)} onOpenChange={(o) => !o && p.onClose()}>
      <DialogContent showClose={false} className="sm:max-w-4xl max-h-[85vh] flex flex-col p-0 overflow-hidden">
        <DialogHeader className="px-4 py-2.5 border-b bg-blue-950 text-white shrink-0">
          <div className="flex items-center justify-between gap-2">
            <DialogTitle className="text-sm font-bold">{title}</DialogTitle>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={p.onClose}
              className="h-7 px-3 text-xs bg-white/10 border-white/30 text-white hover:bg-white/20"
            >
              ปิด (F12)
            </Button>
          </div>
        </DialogHeader>

        <div className="p-3 border-b bg-card flex flex-wrap items-center gap-3 shrink-0">
          <div className="relative flex-1 min-w-[240px]">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="พิมพ์รหัสหรือชื่อเพื่อกรองรายการทันที"
              className="h-7 pl-8 text-xs"
            />
          </div>
          {p.kind === "SERIAL" && (
            <label className="flex items-center gap-1.5 text-xs cursor-pointer select-none">
              <input
                type="checkbox"
                checked={inStockOnly}
                onChange={(e) => setInStockOnly(e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>เฉพาะรายการที่มีสต็อกคงเหลือ</span>
            </label>
          )}
          {p.whsCode && (p.kind === "PRODUCT" || p.kind === "SERIAL") && (
            <span className="text-[11px] text-muted-foreground">
              คลังอ้างอิง: <strong className="font-mono text-foreground">{p.whsCode}</strong>
            </span>
          )}
        </div>

        <div className="flex-1 min-h-0 overflow-auto">
          {p.kind === "PRODUCT" && (
            <Table className="text-xs">
              <TableHeader className="sticky top-0 bg-slate-100 dark:bg-slate-800 z-10">
                <TableRow>
                  <TableHead className="w-36 font-bold">รหัสสินค้า</TableHead>
                  <TableHead className="font-bold">ชื่อสินค้า</TableHead>
                  <TableHead className="w-20 font-bold">หน่วย</TableHead>
                  <TableHead className="w-24 text-right font-bold">คงเหลือ</TableHead>
                  <TableHead className="w-28 text-right font-bold">ต้นทุนมาตรฐาน</TableHead>
                  <TableHead className="w-20 text-center font-bold">เลือก</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={6} className="h-28 text-center text-muted-foreground">
                      กำลังค้นหาข้อมูลสินค้า...
                    </TableCell>
                  </TableRow>
                ) : products.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="h-28 text-center text-muted-foreground">
                      ไม่พบข้อมูลสินค้าที่ตรงกับคำค้นหา
                    </TableCell>
                  </TableRow>
                ) : (
                  products.map((it) => (
                    <TableRow
                      key={it.item_code}
                      onDoubleClick={() => p.onSelectProduct(it)}
                      className="cursor-pointer hover:bg-blue-50/70 dark:hover:bg-blue-950/30"
                    >
                      <TableCell className="font-mono font-bold text-blue-700 dark:text-blue-400">
                        {it.item_code}
                      </TableCell>
                      <TableCell>{it.item_name}</TableCell>
                      <TableCell>{it.unit}</TableCell>
                      <TableCell
                        className={cn(
                          "text-right font-mono font-semibold",
                          it.on_hand_qty > 0 ? "text-emerald-700 dark:text-emerald-400" : "text-muted-foreground"
                        )}
                      >
                        {it.on_hand_qty.toLocaleString("th-TH")}
                      </TableCell>
                      <TableCell className="text-right font-mono">{formatCurrency(it.standard_cost)}</TableCell>
                      <TableCell className="text-center">
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => p.onSelectProduct(it)}
                          className="h-6 px-2.5 text-[11px] bg-emerald-600 hover:bg-emerald-700 text-white"
                        >
                          เลือก
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          )}
          {p.kind === "SERIAL" && (
            <Table className="text-xs">
              <TableHeader className="sticky top-0 bg-slate-100 dark:bg-slate-800 z-10">
                <TableRow>
                  <TableHead className="w-40 font-bold">เลขคัสซี / ตัวถัง</TableHead>
                  <TableHead className="w-36 font-bold">เลขเครื่อง</TableHead>
                  <TableHead className="font-bold">รุ่น / สินค้า</TableHead>
                  <TableHead className="w-24 font-bold">สี</TableHead>
                  <TableHead className="w-20 font-bold">คลัง</TableHead>
                  <TableHead className="w-20 text-right font-bold">คงเหลือ</TableHead>
                  <TableHead className="w-20 text-center font-bold">เลือก</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={7} className="h-28 text-center text-muted-foreground">
                      กำลังค้นหาเลขคัสซี...
                    </TableCell>
                  </TableRow>
                ) : serials.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="h-28 text-center text-muted-foreground">
                      ไม่พบเลขคัสซีที่ตรงกับคำค้นหา
                    </TableCell>
                  </TableRow>
                ) : (
                  serials.map((s) => (
                    <TableRow
                      key={`${s.serial_no}-${s.current_whs}`}
                      onDoubleClick={() => p.onSelectSerial(s)}
                      className="cursor-pointer hover:bg-blue-50/70 dark:hover:bg-blue-950/30"
                    >
                      <TableCell className="font-mono font-bold text-blue-700 dark:text-blue-400">
                        {s.serial_no}
                      </TableCell>
                      <TableCell className="font-mono">{s.engine_no || "-"}</TableCell>
                      <TableCell>
                        <div className="font-medium">{s.item_name || s.model_name || "-"}</div>
                        {s.item_code && <div className="text-[10px] font-mono text-muted-foreground">{s.item_code}</div>}
                      </TableCell>
                      <TableCell>{s.color_code ? `${s.color_code} ${s.color_name}` : "-"}</TableCell>
                      <TableCell className="font-mono">{s.current_whs || "-"}</TableCell>
                      <TableCell
                        className={cn(
                          "text-right font-mono font-semibold",
                          s.on_hand_qty > 0 ? "text-emerald-700 dark:text-emerald-400" : "text-muted-foreground"
                        )}
                      >
                        {s.on_hand_qty.toLocaleString("th-TH")}
                      </TableCell>
                      <TableCell className="text-center">
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => p.onSelectSerial(s)}
                          className="h-6 px-2.5 text-[11px] bg-emerald-600 hover:bg-emerald-700 text-white"
                        >
                          เลือก
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          )}

          {p.kind === "COLOR" && (
            <Table className="text-xs">
              <TableHeader className="sticky top-0 bg-slate-100 dark:bg-slate-800 z-10">
                <TableRow>
                  <TableHead className="w-28 font-bold">รหัสสี</TableHead>
                  <TableHead className="font-bold">ชื่อสี</TableHead>
                  <TableHead className="w-20 text-center font-bold">เลือก</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredColors.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={3} className="h-24 text-center text-muted-foreground">
                      ไม่พบรหัสสีที่ตรงกับคำค้นหา
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredColors.map((c) => (
                    <TableRow
                      key={c.code}
                      onDoubleClick={() => p.onSelectColor(c)}
                      className="cursor-pointer hover:bg-blue-50/70 dark:hover:bg-blue-950/30"
                    >
                      <TableCell className="font-mono font-bold text-blue-700 dark:text-blue-400">
                        {c.code}
                      </TableCell>
                      <TableCell>{c.name}</TableCell>
                      <TableCell className="text-center">
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => p.onSelectColor(c)}
                          className="h-6 px-2.5 text-[11px] bg-emerald-600 hover:bg-emerald-700 text-white"
                        >
                          เลือก
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}

interface Icm110CancelModalProps {
  target: Icm110VoucherSummary | null
  cancelling: boolean
  error: string
  onClose: () => void
  onConfirm: () => void
}

export function Icm110CancelModal(p: Icm110CancelModalProps) {
  return (
    <Dialog open={Boolean(p.target)} onOpenChange={(o) => !o && !p.cancelling && p.onClose()}>
      <DialogContent showClose={false} className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-sm font-bold flex items-center gap-2 text-rose-700 dark:text-rose-400">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            ยืนยันการยกเลิกเอกสาร
          </DialogTitle>
        </DialogHeader>

        {p.target && (
          <div className="space-y-3 text-xs">
            <div className="rounded border border-rose-200 dark:border-rose-900/50 bg-rose-50/60 dark:bg-rose-950/30 p-3 space-y-1">
              <div>
                ต้องการยกเลิก <strong>{p.target.doc_code_name}</strong> เลขที่{" "}
                <strong className="font-mono text-rose-700 dark:text-rose-400">
                  {formatDocNo(p.target.doc_no)}
                </strong>{" "}
                ใช่หรือไม่?
              </div>
              <div className="text-muted-foreground">
                วันที่เอกสาร: <span className="font-mono">{p.target.doc_date_formatted}</span> · มูลค่ารวม:{" "}
                <span className="font-mono font-bold text-foreground">{formatCurrency(p.target.total_amount)}</span> บาท
              </div>
              <div className="text-[11px] text-rose-700 dark:text-rose-400 pt-1">
                ระบบจะทำการคืนยอดสินค้าคงเหลือกลับเข้าคลังที่เกี่ยวข้องทั้งหมดโดยอัตโนมัติ
              </div>
            </div>

            {p.error && (
              <div className="rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs text-rose-700 font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{p.error}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={p.cancelling}
                onClick={p.onClose}
                className="h-7 px-3 text-xs"
              >
                ปิด
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={p.cancelling}
                onClick={p.onConfirm}
                className="h-7 px-3.5 text-xs bg-rose-600 hover:bg-rose-700 text-white font-semibold"
              >
                {p.cancelling ? "กำลังยกเลิก..." : "ยืนยันการยกเลิก"}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
