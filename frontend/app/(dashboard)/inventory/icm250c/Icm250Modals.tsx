"use client"

import React, { useEffect, useMemo, useState } from "react"
import { AlertCircle, Search, XCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { formatCurrency, formatDocNo } from "@/lib/utils"
import { Icm250DocumentRecord, LookupOption, StockVehicleLookupItem } from "./types"

export type Icm250LookupKind = "STOCK_VEHICLE" | "DEST_WHS" | "COLOR" | null

interface Icm250LookupModalProps {
  kind: Icm250LookupKind
  onClose: () => void
  fromWhs: string
  stockVehicles: StockVehicleLookupItem[]
  warehouses: LookupOption[]
  colors: LookupOption[]
  loading?: boolean
  onSelectVehicle: (v: StockVehicleLookupItem) => void
  onSelectCode: (kind: "DEST_WHS" | "COLOR", code: string, name: string) => void
}

const MODAL_TITLE: Record<Exclude<Icm250LookupKind, null>, string> = {
  STOCK_VEHICLE: "ค้นหารายการรถยนต์ / สินค้าคงเหลือในคลังต้นทาง",
  DEST_WHS: "ค้นหาคลัง / สาขาปลายทาง",
  COLOR: "ค้นหารหัสสีรถยนต์",
}

export function Icm250LookupModal(p: Icm250LookupModalProps) {
  const [search, setSearch] = useState("")
  const q = search.trim().toLowerCase()

  useEffect(() => {
    if (p.kind) setSearch("")
  }, [p.kind])

  const filteredVehicles = useMemo(() => {
    if (p.kind !== "STOCK_VEHICLE") return []
    return p.stockVehicles
      .filter(
        (v) =>
          !q ||
          `${v.frame_no} ${v.engine_no} ${v.item_code} ${v.item_name} ${v.color_code} ${v.color_name}`
            .toLowerCase()
            .includes(q)
      )
      .slice(0, 120)
  }, [p.kind, p.stockVehicles, q])

  const filteredCodes = useMemo(() => {
    if (p.kind === "DEST_WHS") {
      return p.warehouses
        .filter((w) => w.code !== p.fromWhs)
        .filter((w) => !q || `${w.code} ${w.name}`.toLowerCase().includes(q))
        .slice(0, 120)
    }
    if (p.kind === "COLOR") {
      return p.colors
        .filter((c) => !q || `${c.code} ${c.name}`.toLowerCase().includes(q))
        .slice(0, 120)
    }
    return []
  }, [p.kind, p.warehouses, p.colors, p.fromWhs, q])

  if (!p.kind) return null

  return (
    <Dialog
      open={Boolean(p.kind)}
      onOpenChange={(o) => {
        if (!o) {
          setSearch("")
          p.onClose()
        }
      }}
    >
      <DialogContent showClose={false} className="sm:max-w-4xl max-h-[86vh] flex flex-col p-0 overflow-hidden">
        <DialogHeader className="px-4 py-2.5 border-b bg-slate-50 dark:bg-slate-900 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <DialogTitle className="text-sm font-bold text-slate-800 dark:text-slate-100">
              {MODAL_TITLE[p.kind]}
            </DialogTitle>
            {p.kind === "STOCK_VEHICLE" && (
              <span className="text-[11px] font-semibold text-blue-700 dark:text-blue-400">
                คลังต้นทาง: {p.fromWhs}
              </span>
            )}
          </div>
        </DialogHeader>

        <div className="px-4 py-2 border-b bg-card shrink-0">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                autoFocus
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-7 pl-8 text-xs"
              />
            </div>
            <span className="text-xs font-medium text-muted-foreground shrink-0 tabular-nums">
              {p.kind === "STOCK_VEHICLE" ? filteredVehicles.length : filteredCodes.length} รายการ
            </span>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-2">
          {p.kind === "STOCK_VEHICLE" ? (
            <Table className="text-xs">
              <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800">
                <TableRow className="h-8 border-b">
                  <TableHead className="font-bold">เลขคัสซี / ตัวถัง</TableHead>
                  <TableHead className="font-bold">เลขเครื่องยนต์</TableHead>
                  <TableHead className="font-bold">รหัสสินค้า</TableHead>
                  <TableHead className="font-bold">ชื่อสินค้า / รุ่นรถ</TableHead>
                  <TableHead className="font-bold">สี</TableHead>
                  <TableHead className="text-right font-bold">มูลค่าสินค้า</TableHead>
                  <TableHead className="text-center font-bold">สถานะ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {p.loading ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                      กำลังโหลดข้อมูลสต็อก...
                    </TableCell>
                  </TableRow>
                ) : filteredVehicles.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                      ไม่พบรายการสินค้าคงเหลือในคลังต้นทางที่ค้นหา
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredVehicles.map((v, i) => {
                    const blocked = v.is_approved_order || v.in_transit_gd2
                    return (
                      <TableRow
                        key={`${v.frame_no}-${v.item_code}-${i}`}
                        onClick={() => {
                          p.onSelectVehicle(v)
                          setSearch("")
                          p.onClose()
                        }}
                        className="cursor-pointer hover:bg-blue-50 dark:hover:bg-blue-950/30 border-b"
                      >
                        <TableCell className="font-mono font-bold text-blue-700 dark:text-blue-400">
                          {v.frame_no}
                        </TableCell>
                        <TableCell className="font-mono">{v.engine_no || "-"}</TableCell>
                        <TableCell className="font-mono font-semibold">{v.item_code}</TableCell>
                        <TableCell className="max-w-[200px] truncate">{v.item_name}</TableCell>
                        <TableCell>
                          <span className="font-mono font-semibold">{v.color_code}</span>{" "}
                          <span className="text-muted-foreground">{v.color_name}</span>
                        </TableCell>
                        <TableCell className="text-right font-mono font-semibold">
                          {formatCurrency(v.unit_cost)}
                        </TableCell>
                        <TableCell className="text-center">
                          {!blocked ? (
                            <span className="px-2 py-0.5 rounded-full border bg-emerald-50 text-emerald-700 border-emerald-300 text-[10px] font-medium">
                              พร้อมโอน
                            </span>
                          ) : v.is_approved_order ? (
                            <span className="px-2 py-0.5 rounded-full border bg-rose-50 text-rose-700 border-rose-300 text-[10px] font-medium">
                              อนุมัติขายแล้ว
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full border bg-amber-50 text-amber-700 border-amber-300 text-[10px] font-medium">
                              อยู่ระหว่างโอน
                            </span>
                          )}
                        </TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          ) : (
            <Table className="text-xs">
              <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800">
                <TableRow className="h-8 border-b">
                  <TableHead className="w-28 font-bold">รหัส</TableHead>
                  <TableHead className="font-bold">คำอธิบายรายการ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredCodes.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={2} className="text-center py-8 text-muted-foreground">
                      ไม่พบข้อมูลที่ค้นหา
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredCodes.map((x) => (
                    <TableRow
                      key={x.code}
                      onClick={() => {
                        p.onSelectCode(p.kind as "DEST_WHS" | "COLOR", x.code, x.name)
                        setSearch("")
                        p.onClose()
                      }}
                      className="cursor-pointer hover:bg-blue-50 dark:hover:bg-blue-950/30 border-b"
                    >
                      <TableCell className="font-mono font-bold text-blue-700 dark:text-blue-400">
                        {x.code}
                      </TableCell>
                      <TableCell>{x.name}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          )}
        </div>

        <div className="px-4 py-2 border-t bg-card flex items-center justify-end shrink-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setSearch("")
              p.onClose()
            }}
            className="h-7 px-3 text-xs"
          >
            ปิดหน้าต่าง (ย้อนกลับ)
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}


interface Icm250CancelDialogProps {
  target: Icm250DocumentRecord | null
  cancelling: boolean
  errorMsg: string
  onClose: () => void
  onConfirm: () => void
}

export function Icm250CancelDialog(p: Icm250CancelDialogProps) {
  if (!p.target) return null
  return (
    <Dialog open={Boolean(p.target)} onOpenChange={(o) => !o && p.onClose()}>
      <DialogContent showClose={false} className="sm:max-w-md p-0 overflow-hidden">
        <DialogHeader className="px-4 py-3 border-b bg-rose-50 dark:bg-rose-950/40">
          <DialogTitle className="text-sm font-bold text-rose-800 dark:text-rose-200 flex items-center gap-2">
            <XCircle className="w-4 h-4 text-rose-600" />
            ยืนยันการยกเลิกใบโอนออกสินค้าระหว่างสาขา
          </DialogTitle>
        </DialogHeader>
        <div className="p-4 space-y-2.5 text-xs">
          <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
            ท่านต้องการยกเลิกใบโอนออกเลขที่{" "}
            <span className="font-mono font-bold text-rose-700 dark:text-rose-400">
              {formatDocNo(p.target.doc_no)}
            </span>{" "}
            ลงวันที่ <span className="font-mono font-semibold">{p.target.doc_date_formatted}</span> หรือไม่?
          </p>
          <div className="rounded border bg-slate-50 dark:bg-slate-900 p-2.5 space-y-1 text-[11px]">
            <div>
              <span className="text-muted-foreground">ต้นทาง / ปลายทาง:</span>{" "}
              <span className="font-semibold">
                {p.target.from_whs} — {p.target.from_whs_name} → {p.target.dest_branch} — {p.target.dest_branch_name}
              </span>
            </div>
            <div>
              <span className="text-muted-foreground">เลขคัสซี:</span>{" "}
              <span className="font-mono font-semibold">{p.target.frame_no}</span>
            </div>
            <div>
              <span className="text-muted-foreground">ผลกระทบ:</span>{" "}
              <span>คืนยอดสินค้าคงเหลือกลับคลังต้นทาง และปรับสถานะเอกสารเป็นยกเลิก</span>
            </div>
          </div>
          {p.errorMsg && (
            <div className="rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-rose-700 font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{p.errorMsg}</span>
            </div>
          )}
        </div>
        <div className="px-4 py-2.5 border-t bg-card flex items-center justify-end gap-2">
          <Button type="button" variant="outline" size="sm" onClick={p.onClose} disabled={p.cancelling} className="h-7 px-3 text-xs">
            ปิดหน้าต่าง
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={p.cancelling}
            onClick={p.onConfirm}
            className="h-7 px-3.5 text-xs bg-rose-600 hover:bg-rose-700 text-white font-semibold"
          >
            {p.cancelling ? "กำลังยกเลิก..." : "ยืนยันยกเลิกเอกสาร"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
