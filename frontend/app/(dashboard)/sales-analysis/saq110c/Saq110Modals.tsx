"use client"

import React from "react"
import { Search, X } from "lucide-react"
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
  custGroup: "ALL" | "1" | "2"
  setCustGroup: (v: "ALL" | "1" | "2") => void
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
  custGroup,
  setCustGroup,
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
      {/* ── Modal: F1 ค้นหาและเลือกรหัสลูกค้า (1=BIKMAS บุคคล, 2=BIKCM1 บริษัท) ── */}
      <Dialog open={isCustModalOpen} onOpenChange={setIsCustModalOpen}>
        <DialogContent
          showClose={false}
          className="max-w-3xl max-h-[82vh] flex flex-col p-0 overflow-hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl rounded-xl text-slate-900 dark:text-slate-100"
        >
          <div className="px-4 py-2.5 bg-slate-900 text-white flex items-center justify-between shrink-0">
            <DialogTitle className="text-sm font-bold text-white">ค้นหาและเลือกรหัสลูกค้า</DialogTitle>
            <button
              type="button"
              onClick={() => setIsCustModalOpen(false)}
              className="text-slate-300 hover:text-white p-1 rounded cursor-pointer"
              aria-label="ปิดหน้าต่าง"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-3 space-y-2 text-xs flex-1 overflow-hidden flex flex-col">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 mr-1">ประเภทลูกค้า:</span>
              {([
                { key: "ALL", label: "ทั้งหมด" },
                { key: "1", label: "1 — บุคคลธรรมดา" },
                { key: "2", label: "2 — บริษัท / นิติบุคคล" },
              ] as const).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setCustGroup(tab.key)}
                  className={`h-7 px-2.5 rounded text-xs font-semibold transition-colors cursor-pointer ${
                    custGroup === tab.key
                      ? "bg-emerald-600 text-white shadow-xs"
                      : "bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <Input
                  value={custQuery}
                  onChange={(e) => setCustQuery(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && onSearchCust(custQuery)}
                  className="h-8 pl-8 text-xs bg-white dark:bg-slate-900 border-emerald-500 focus-visible:ring-emerald-500"
                  autoFocus
                />
              </div>
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400 shrink-0 tabular-nums">
                {custList.length} รายการ
              </span>
            </div>

            <div className="border border-slate-200 dark:border-slate-700 rounded overflow-hidden flex-1 overflow-y-auto">
              <Table>
                <TableHeader className="bg-slate-100 dark:bg-slate-800 sticky top-0 z-10">
                  <TableRow className="h-8 border-b">
                    <TableHead className="h-8 py-1 px-2.5 text-[11px] w-28 font-semibold">รหัสลูกค้า</TableHead>
                    <TableHead className="h-8 py-1 px-2.5 text-[11px] font-semibold">ชื่อลูกค้า</TableHead>
                    <TableHead className="h-8 py-1 px-2.5 text-[11px] w-36 font-semibold">ประเภท</TableHead>
                    <TableHead className="h-8 py-1 px-2.5 text-[11px] w-28 text-right font-semibold">ยอดขายสะสม</TableHead>
                    <TableHead className="h-8 py-1 px-2.5 text-[11px] w-16 text-center font-semibold">เลือก</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loadingCust ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center py-8 text-xs text-muted-foreground">
                        กำลังค้นหาลูกค้า...
                      </TableCell>
                    </TableRow>
                  ) : custList.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center py-8 text-xs text-muted-foreground">
                        ไม่พบรายชื่อลูกค้าที่ค้นหา
                      </TableCell>
                    </TableRow>
                  ) : (
                    custList.map((c) => {
                      const grp = c.customer_group || (c.customer_code.startsWith("1") ? "1" : c.customer_code.startsWith("2") ? "2" : "")
                      const grpLabel = c.customer_group_label || (grp === "1" ? "บุคคลธรรมดา" : grp === "2" ? "บริษัท / นิติบุคคล" : "-")
                      return (
                        <TableRow
                          key={c.customer_code}
                          onClick={() => onSelectCust(c)}
                          className="h-8 border-b hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer"
                        >
                          <TableCell className="h-8 py-1 px-2.5 font-mono font-bold text-blue-700 dark:text-blue-400">
                            {c.customer_code_formatted || c.customer_code}
                          </TableCell>
                          <TableCell className="h-8 py-1 px-2.5 font-medium text-slate-900 dark:text-slate-100">
                            {c.customer_name}
                          </TableCell>
                          <TableCell className="h-8 py-1 px-2.5">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold ${
                                grp === "2"
                                  ? "bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300"
                                  : grp === "1"
                                    ? "bg-sky-50 text-sky-800 border border-sky-200 dark:bg-sky-950/40 dark:text-sky-300"
                                    : "text-slate-500"
                              }`}
                            >
                              {grpLabel}
                            </span>
                          </TableCell>
                          <TableCell className="h-8 py-1 px-2.5 text-right font-mono text-slate-700 dark:text-slate-300">
                            {formatCurrency(c.total_sales || 0)}
                          </TableCell>
                          <TableCell className="h-8 py-1 px-2.5 text-center">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                onSelectCust(c)
                              }}
                              className="h-6 px-2.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer"
                            >
                              เลือก
                            </button>
                          </TableCell>
                        </TableRow>
                      )
                    })
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── Modal: F2 ค้นหาสินค้า ── */}
      <Dialog open={isProdModalOpen} onOpenChange={setIsProdModalOpen}>
        <DialogContent
          showClose={false}
          className="max-w-4xl max-h-[82vh] flex flex-col p-0 overflow-hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl rounded-xl text-slate-900 dark:text-slate-100"
        >
          <div className="px-4 py-2.5 bg-slate-900 text-white flex items-center justify-between shrink-0">
            <DialogTitle className="text-sm font-bold text-white">ค้นหาและเลือกรหัสสินค้า</DialogTitle>
            <button
              type="button"
              onClick={() => setIsProdModalOpen(false)}
              className="text-slate-300 hover:text-white p-1 rounded cursor-pointer"
              aria-label="ปิดหน้าต่าง"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="p-3 space-y-2 text-xs flex-1 overflow-hidden flex flex-col">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <Input
                  value={prodQuery}
                  onChange={(e) => setProdQuery(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && onSearchProd(prodQuery)}
                  placeholder="พิมพ์รหัสสินค้า หรือชื่อสินค้า..."
                  className="h-8 pl-8 text-xs bg-white dark:bg-slate-900 border-emerald-500 focus-visible:ring-emerald-500"
                  autoFocus
                />
              </div>
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400 shrink-0 tabular-nums">
                {prodList.length} รายการ
              </span>
            </div>
            <div className="border border-slate-200 dark:border-slate-700 rounded overflow-hidden flex-1 overflow-y-auto">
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
                      onClick={() => onSelectProd(p)}
                      className="h-8 border-b hover:bg-emerald-50/70 dark:hover:bg-slate-800/60 cursor-pointer"
                    >
                      <TableCell className="py-1.5 px-2 font-mono font-bold text-blue-700 dark:text-blue-400">{p.product_code}</TableCell>
                      <TableCell className="py-1.5 px-2 font-medium">{p.product_name}</TableCell>
                      <TableCell className="py-1.5 px-2 text-center font-mono">{p.item_class || "-"}</TableCell>
                      <TableCell className="py-1.5 px-2 text-right font-mono">{p.conv_qty ?? 1}</TableCell>
                      <TableCell className="py-1.5 px-2 text-slate-600 dark:text-slate-300">{[p.unit1, p.unit2].filter(Boolean).join(" / ") || "-"}</TableCell>
                      <TableCell className="py-1.5 px-2 text-center">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            onSelectProd(p)
                          }}
                          className="h-6 px-2.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer"
                        >
                          เลือก
                        </button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── Modal: ค้นหาเลขที่งาน / เลขคัสซี ── */}
      <Dialog open={isSerialModalOpen} onOpenChange={setIsSerialModalOpen}>
        <DialogContent
          showClose={false}
          className="max-w-4xl max-h-[82vh] flex flex-col p-0 overflow-hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl rounded-xl text-slate-900 dark:text-slate-100"
        >
          <div className="px-4 py-2.5 bg-slate-900 text-white flex items-center justify-between shrink-0">
            <DialogTitle className="text-sm font-bold text-white">ค้นหาเลขที่งาน / เลขตัวถัง</DialogTitle>
            <button
              type="button"
              onClick={() => setIsSerialModalOpen(false)}
              className="text-slate-300 hover:text-white p-1 rounded cursor-pointer"
              aria-label="ปิดหน้าต่าง"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="p-3 space-y-2 text-xs flex-1 overflow-hidden flex flex-col">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <Input
                  value={serialQuery}
                  onChange={(e) => setSerialQuery(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && onSearchSerial(serialQuery)}
                  placeholder="พิมพ์เลขที่งาน, เลขคัสซี, รหัสสินค้า หรือชื่อลูกค้า..."
                  className="h-8 pl-8 text-xs bg-white dark:bg-slate-900 border-emerald-500 focus-visible:ring-emerald-500"
                  autoFocus
                />
              </div>
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400 shrink-0 tabular-nums">
                {serialList.length} รายการ
              </span>
            </div>
            <div className="border border-slate-200 dark:border-slate-700 rounded overflow-hidden flex-1 overflow-y-auto">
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
                    <TableRow
                      key={s.serial_no}
                      onClick={() => onSelectSerial(s)}
                      className="h-8 border-b hover:bg-emerald-50/70 dark:hover:bg-slate-800/60 cursor-pointer"
                    >
                      <TableCell className="py-1.5 px-2 font-mono font-bold text-indigo-700 dark:text-indigo-400">{s.serial_no}</TableCell>
                      <TableCell className="py-1.5 px-2 font-mono">{s.product_code || "-"}</TableCell>
                      <TableCell className="py-1.5 px-2">{s.product_name || "-"}</TableCell>
                      <TableCell className="py-1.5 px-2">{s.customer_name || s.customer_code || "-"}</TableCell>
                      <TableCell className="py-1.5 px-2 font-mono">{s.sale_date_formatted || "-"}</TableCell>
                      <TableCell className="py-1.5 px-2 text-center">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            onSelectSerial(s)
                          }}
                          className="h-6 px-2.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer"
                        >
                          เลือก
                        </button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
            </div>
          </div>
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
