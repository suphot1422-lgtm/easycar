"use client"

import React from "react"
import { Search } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { formatCurrency } from "@/lib/utils"
import { CustomerLookupItem, ProductLookupItem, SerialLookupItem } from "./types"

interface Saq110ModalsProps {
  isCustModalOpen: boolean
  setIsCustModalOpen: (v: boolean) => void
  custQuery: string
  setCustQuery: (v: string) => void
  custList: CustomerLookupItem[]
  loadingCust: boolean
  onSearchCust: (q?: string) => void
  onSelectCust: (c: CustomerLookupItem) => void

  isProdModalOpen: boolean
  setIsProdModalOpen: (v: boolean) => void
  prodQuery: string
  setProdQuery: (v: string) => void
  prodList: ProductLookupItem[]
  loadingProd: boolean
  onSearchProd: (q?: string) => void
  onSelectProd: (p: ProductLookupItem) => void

  isSerialModalOpen: boolean
  setIsSerialModalOpen: (v: boolean) => void
  serialQuery: string
  setSerialQuery: (v: string) => void
  serialList: SerialLookupItem[]
  loadingSerial: boolean
  onSearchSerial: (q?: string) => void
  onSelectSerial: (s: SerialLookupItem) => void

  selectedDetailDoc: any | null
  isDetailModalOpen: boolean
  setIsDetailModalOpen: (v: boolean) => void
  onDrillCustomer: (code: string, name?: string, target?: "F5" | "F7") => void
  onDrillSerial: (serial: string, target: "F4" | "F8") => void
}

export function Saq110Modals({
  isCustModalOpen,
  setIsCustModalOpen,
  custQuery,
  setCustQuery,
  custList,
  loadingCust,
  onSearchCust,
  onSelectCust,
  isProdModalOpen,
  setIsProdModalOpen,
  prodQuery,
  setProdQuery,
  prodList,
  loadingProd,
  onSearchProd,
  onSelectProd,
  isSerialModalOpen,
  setIsSerialModalOpen,
  serialQuery,
  setSerialQuery,
  serialList,
  loadingSerial,
  onSearchSerial,
  onSelectSerial,
  selectedDetailDoc,
  isDetailModalOpen,
  setIsDetailModalOpen,
  onDrillCustomer,
  onDrillSerial,
}: Saq110ModalsProps) {
  return (
    <>
      {/* ── Modal: F1 ค้นหาลูกค้า ── */}
      <Dialog open={isCustModalOpen} onOpenChange={setIsCustModalOpen}>
        <DialogContent className="max-w-4xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 text-slate-900 dark:text-slate-100">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold flex items-center gap-2">
              <Search className="w-4 h-4 text-emerald-600" />
              ค้นหาข้อมูลลูกค้า (F1)
            </DialogTitle>
          </DialogHeader>
          <div className="flex items-center gap-2">
            <Input
              value={custQuery}
              onChange={(e) => setCustQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && onSearchCust(custQuery)}
              placeholder="พิมพ์รหัสลูกค้า หรือชื่อลูกค้า (ไทย/อังกฤษ)..."
              className="h-8 text-xs flex-1"
              autoFocus
            />
            <Button size="sm" onClick={() => onSearchCust(custQuery)} className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white">
              ค้นหา
            </Button>
          </div>
          <div className="max-h-[380px] overflow-auto border rounded-md">
            <Table>
              <TableHeader className="bg-slate-100 dark:bg-slate-800 sticky top-0 text-[11px]">
                <TableRow>
                  <TableHead className="py-1.5 px-2 w-24">รหัสลูกค้า</TableHead>
                  <TableHead className="py-1.5 px-2">ชื่อลูกค้า (ไทย)</TableHead>
                  <TableHead className="py-1.5 px-2">ชื่อภาษาอังกฤษ</TableHead>
                  <TableHead className="py-1.5 px-2 w-28">ประเภท</TableHead>
                  <TableHead className="py-1.5 px-2 text-right w-28">ยอดขายสะสม</TableHead>
                  <TableHead className="py-1.5 px-2 text-center w-20">เลือก</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="divide-y text-xs">
                {loadingCust ? (
                  <TableRow><TableCell colSpan={6} className="text-center py-6 text-slate-400">กำลังค้นหา...</TableCell></TableRow>
                ) : custList.length === 0 ? (
                  <TableRow><TableCell colSpan={6} className="text-center py-6 text-slate-400">ไม่พบข้อมูลลูกค้า</TableCell></TableRow>
                ) : (
                  custList.map((c) => (
                    <TableRow
                      key={c.customer_code}
                      onDoubleClick={() => onSelectCust(c)}
                      className="hover:bg-emerald-50/70 cursor-pointer"
                    >
                      <TableCell className="py-1.5 px-2 font-mono font-bold text-blue-700">{c.customer_code}</TableCell>
                      <TableCell className="py-1.5 px-2 font-medium">{c.customer_name}</TableCell>
                      <TableCell className="py-1.5 px-2 text-slate-500">{c.eng_name || "-"}</TableCell>
                      <TableCell className="py-1.5 px-2">{c.customer_group_label || c.cps || "-"}</TableCell>
                      <TableCell className="py-1.5 px-2 text-right font-mono">{formatCurrency(c.total_sales || 0)}</TableCell>
                      <TableCell className="py-1.5 px-2 text-center">
                        <Button size="sm" onClick={() => onSelectCust(c)} className="h-6 px-2 text-[11px] bg-emerald-600 hover:bg-emerald-700 text-white">
                          เลือก
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setIsCustModalOpen(false)} className="h-7 text-xs">
              ปิด
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Modal: F2 ค้นหาสินค้า ── */}
      <Dialog open={isProdModalOpen} onOpenChange={setIsProdModalOpen}>
        <DialogContent className="max-w-4xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 text-slate-900 dark:text-slate-100">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold flex items-center gap-2">
              <Search className="w-4 h-4 text-emerald-600" />
              ค้นหาข้อมูลสินค้า (F2)
            </DialogTitle>
          </DialogHeader>
          <div className="flex items-center gap-2">
            <Input
              value={prodQuery}
              onChange={(e) => setProdQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && onSearchProd(prodQuery)}
              placeholder="พิมพ์รหัสสินค้า หรือชื่อสินค้า..."
              className="h-8 text-xs flex-1"
              autoFocus
            />
            <Button size="sm" onClick={() => onSearchProd(prodQuery)} className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white">
              ค้นหา
            </Button>
          </div>
          <div className="max-h-[380px] overflow-auto border rounded-md">
            <Table>
              <TableHeader className="bg-slate-100 dark:bg-slate-800 sticky top-0 text-[11px]">
                <TableRow>
                  <TableHead className="py-1.5 px-2 w-28">รหัสสินค้า</TableHead>
                  <TableHead className="py-1.5 px-2">ชื่อสินค้า</TableHead>
                  <TableHead className="py-1.5 px-2 w-20 text-center">หมวด</TableHead>
                  <TableHead className="py-1.5 px-2 w-20 text-right">อัตราแปลง</TableHead>
                  <TableHead className="py-1.5 px-2 w-28">หน่วย #1 / #2</TableHead>
                  <TableHead className="py-1.5 px-2 text-center w-20">เลือก</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="divide-y text-xs">
                {loadingProd ? (
                  <TableRow><TableCell colSpan={6} className="text-center py-6 text-slate-400">กำลังค้นหา...</TableCell></TableRow>
                ) : prodList.length === 0 ? (
                  <TableRow><TableCell colSpan={6} className="text-center py-6 text-slate-400">ไม่พบข้อมูลสินค้า</TableCell></TableRow>
                ) : (
                  prodList.map((p) => (
                    <TableRow
                      key={p.product_code}
                      onDoubleClick={() => onSelectProd(p)}
                      className="hover:bg-emerald-50/70 cursor-pointer"
                    >
                      <TableCell className="py-1.5 px-2 font-mono font-bold text-blue-700">{p.product_code}</TableCell>
                      <TableCell className="py-1.5 px-2 font-medium">{p.product_name}</TableCell>
                      <TableCell className="py-1.5 px-2 text-center font-mono">{p.item_class || "-"}</TableCell>
                      <TableCell className="py-1.5 px-2 text-right font-mono">{p.conv_qty ?? 1}</TableCell>
                      <TableCell className="py-1.5 px-2 text-slate-600">{[p.unit1, p.unit2].filter(Boolean).join(" / ") || "-"}</TableCell>
                      <TableCell className="py-1.5 px-2 text-center">
                        <Button size="sm" onClick={() => onSelectProd(p)} className="h-6 px-2 text-[11px] bg-emerald-600 hover:bg-emerald-700 text-white">
                          เลือก
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setIsProdModalOpen(false)} className="h-7 text-xs">
              ปิด
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Modal: ค้นหาเลขที่งาน / เลขคัสซี ── */}
      <Dialog open={isSerialModalOpen} onOpenChange={setIsSerialModalOpen}>
        <DialogContent className="max-w-4xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 text-slate-900 dark:text-slate-100">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold flex items-center gap-2">
              <Search className="w-4 h-4 text-emerald-600" />
              ค้นหาเลขที่งาน / เลขตัวถัง
            </DialogTitle>
          </DialogHeader>
          <div className="flex items-center gap-2">
            <Input
              value={serialQuery}
              onChange={(e) => setSerialQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && onSearchSerial(serialQuery)}
              placeholder="พิมพ์เลขที่งาน, เลขคัสซี, รหัสสินค้า หรือชื่อลูกค้า..."
              className="h-8 text-xs flex-1"
              autoFocus
            />
            <Button size="sm" onClick={() => onSearchSerial(serialQuery)} className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white">
              ค้นหา
            </Button>
          </div>
          <div className="max-h-[380px] overflow-auto border rounded-md">
            <Table>
              <TableHeader className="bg-slate-100 dark:bg-slate-800 sticky top-0 text-[11px]">
                <TableRow>
                  <TableHead className="py-1.5 px-2 w-44">เลขที่งาน / คัสซี</TableHead>
                  <TableHead className="py-1.5 px-2 w-24">รหัสสินค้า</TableHead>
                  <TableHead className="py-1.5 px-2">ชื่อสินค้า / รุ่น</TableHead>
                  <TableHead className="py-1.5 px-2">ลูกค้า</TableHead>
                  <TableHead className="py-1.5 px-2 w-24">วันที่ล่าสุด</TableHead>
                  <TableHead className="py-1.5 px-2 text-center w-20">เลือก</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="divide-y text-xs">
                {loadingSerial ? (
                  <TableRow><TableCell colSpan={6} className="text-center py-6 text-slate-400">กำลังค้นหา...</TableCell></TableRow>
                ) : serialList.length === 0 ? (
                  <TableRow><TableCell colSpan={6} className="text-center py-6 text-slate-400">ไม่พบเลขที่งาน / คัสซี</TableCell></TableRow>
                ) : (
                  serialList.map((s) => (
                    <TableRow key={s.serial_no} onDoubleClick={() => onSelectSerial(s)} className="hover:bg-emerald-50/70 cursor-pointer">
                      <TableCell className="py-1.5 px-2 font-mono font-bold text-indigo-700">{s.serial_no}</TableCell>
                      <TableCell className="py-1.5 px-2 font-mono">{s.product_code || "-"}</TableCell>
                      <TableCell className="py-1.5 px-2">{s.product_name || "-"}</TableCell>
                      <TableCell className="py-1.5 px-2">{s.customer_name || s.customer_code || "-"}</TableCell>
                      <TableCell className="py-1.5 px-2 font-mono">{s.sale_date_formatted || "-"}</TableCell>
                      <TableCell className="py-1.5 px-2 text-center">
                        <Button size="sm" onClick={() => onSelectSerial(s)} className="h-6 px-2 text-[11px] bg-emerald-600 hover:bg-emerald-700 text-white">
                          เลือก
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setIsSerialModalOpen(false)} className="h-7 text-xs">
              ปิด
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Modal: รายละเอียดรายการขาย (F3 / F4 Drill-down) ── */}
      <Dialog open={isDetailModalOpen} onOpenChange={setIsDetailModalOpen}>
        <DialogContent className="max-w-2xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold">
              รายละเอียดรายการขาย — เลขที่ {selectedDetailDoc?.doc_no || "-"}
            </DialogTitle>
          </DialogHeader>
          {selectedDetailDoc && (
            <div className="grid grid-cols-2 gap-3 text-xs border rounded-lg p-3 bg-slate-50/80 dark:bg-slate-800/40">
              <div><span className="text-slate-500">วันที่ขาย:</span> <strong className="font-mono">{selectedDetailDoc.sale_date_formatted || "-"}</strong></div>
              <div><span className="text-slate-500">เลขที่อ้างอิง:</span> <strong className="font-mono">{selectedDetailDoc.ref_no || selectedDetailDoc.doc_no || "-"}</strong></div>
              <div className="col-span-2"><span className="text-slate-500">ลูกค้า:</span> <strong className="font-mono text-blue-700">{selectedDetailDoc.customer_code}</strong> — <strong>{selectedDetailDoc.customer_name}</strong></div>
              <div className="col-span-2"><span className="text-slate-500">สินค้า:</span> <strong className="font-mono text-indigo-700">{selectedDetailDoc.product_code}</strong> — <strong>{selectedDetailDoc.product_name}</strong></div>
              <div><span className="text-slate-500">เลขที่งาน / คัสซี:</span> <strong className="font-mono">{selectedDetailDoc.serial_no || "-"}</strong></div>
              <div><span className="text-slate-500">สี:</span> <strong className="font-mono">{selectedDetailDoc.color_code || "-"}</strong></div>
              <div><span className="text-slate-500">ปริมาณ #1 / #2:</span> <strong className="font-mono">{selectedDetailDoc.qty1} / {selectedDetailDoc.qty2}</strong></div>
              <div><span className="text-slate-500">ยอดขาย:</span> <strong className="font-mono text-emerald-700">{formatCurrency(selectedDetailDoc.sales_amount || 0)} บาท</strong></div>
            </div>
          )}
          <DialogFooter className="flex items-center justify-between sm:justify-between">
            <div className="flex items-center gap-1.5">
              {selectedDetailDoc?.customer_code && (
                <Button
                  type="button" variant="outline" size="sm" className="h-7 text-xs text-blue-700 border-blue-200"
                  onClick={() => {
                    setIsDetailModalOpen(false)
                    onDrillCustomer(selectedDetailDoc.customer_code, selectedDetailDoc.customer_name, "F7")
                  }}
                >
                  สรุป 12 เดือนลูกค้ารายนี้ (F7)
                </Button>
              )}
              {selectedDetailDoc?.serial_no && selectedDetailDoc.serial_no !== "-" && (
                <Button
                  type="button" variant="outline" size="sm" className="h-7 text-xs text-indigo-700 border-indigo-200"
                  onClick={() => {
                    setIsDetailModalOpen(false)
                    onDrillSerial(selectedDetailDoc.serial_no, "F8")
                  }}
                >
                  ดูกำไร/ขาดทุนเลขงานนี้ (F8)
                </Button>
              )}
            </div>
            <Button variant="outline" size="sm" onClick={() => setIsDetailModalOpen(false)} className="h-7 text-xs">
              ปิดหน้าต่าง
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
