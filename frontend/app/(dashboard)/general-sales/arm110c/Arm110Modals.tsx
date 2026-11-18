"use client"

import React from "react"
import { AlertCircle, XCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { formatCurrency } from "@/lib/utils"
import {
  CustomerLookupItem,
  ProductLookupItem,
  CodeOptionItem,
  CodeLookupType,
  formatCustomerCodeWithHyphen,
  formatOrderNo6,
} from "./types"

interface Arm110ModalsProps {
  customerLookupOpen: boolean
  setCustomerLookupOpen: (v: boolean) => void
  customerSearch: string
  setCustomerSearch: (v: string) => void
  loadingCustomers: boolean
  filteredCustomers: CustomerLookupItem[]
  onSelectCustomer: (c: CustomerLookupItem) => void

  codeLookupType: CodeLookupType
  setCodeLookupType: (v: CodeLookupType) => void
  codeLookupSearch: string
  setCodeLookupSearch: (v: string) => void
  activeCodeLookupItems: CodeOptionItem[]
  onSelectCodeItem: (item: CodeOptionItem) => void

  productLookupOpen: boolean
  setProductLookupOpen: (v: boolean) => void
  productSearch: string
  setProductSearch: (v: string) => void
  loadingProducts: boolean
  filteredProducts: ProductLookupItem[]
  onSelectProduct: (p: ProductLookupItem) => void
}

export function Arm110Modals(props: Arm110ModalsProps) {
  const {
    customerLookupOpen,
    setCustomerLookupOpen,
    customerSearch,
    setCustomerSearch,
    loadingCustomers,
    filteredCustomers,
    onSelectCustomer,
    codeLookupType,
    setCodeLookupType,
    codeLookupSearch,
    setCodeLookupSearch,
    activeCodeLookupItems,
    onSelectCodeItem,
    productLookupOpen,
    setProductLookupOpen,
    productSearch,
    setProductSearch,
    loadingProducts,
    filteredProducts,
    onSelectProduct,
  } = props

  return (
    <>
      <Dialog open={customerLookupOpen} onOpenChange={setCustomerLookupOpen}>
        <DialogContent
          showClose={false}
          className="max-w-3xl max-h-[82vh] flex flex-col p-4 bg-background border shadow-2xl rounded-lg"
        >
          <DialogHeader className="pb-2 border-b shrink-0">
            <DialogTitle className="text-sm font-semibold">ค้นหาและเลือกลูกค้า (F2)</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2 text-xs flex-1 overflow-hidden flex flex-col">
            <Input
              value={customerSearch}
              onChange={(e) => setCustomerSearch(e.target.value)}
              className="h-7 text-xs bg-background"
              autoFocus
            />
            <div className="border border-border rounded overflow-hidden flex-1 overflow-y-auto">
              <Table>
                <TableHeader className="bg-muted/70 sticky top-0">
                  <TableRow className="h-7 border-b">
                    <TableHead className="h-7 py-1 px-2 text-[11px] w-28 font-mono">รหัสลูกค้า</TableHead>
                    <TableHead className="h-7 py-1 px-2 text-[11px]">ชื่อลูกค้า</TableHead>
                    <TableHead className="h-7 py-1 px-2 text-[11px]">ที่อยู่</TableHead>
                    <TableHead className="h-7 py-1 px-2 text-[11px] w-16 text-right">เครดิต</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loadingCustomers ? (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center py-8 text-xs text-muted-foreground">
                        กำลังค้นหาลูกค้า...
                      </TableCell>
                    </TableRow>
                  ) : filteredCustomers.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center py-8 text-xs text-muted-foreground">
                        ไม่พบรายชื่อลูกค้าที่ค้นหา
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredCustomers.map((c) => (
                      <TableRow
                        key={c.customer_code}
                        className="h-8 border-b hover:bg-muted/50 cursor-pointer"
                        onClick={() => onSelectCustomer(c)}
                      >
                        <TableCell className="h-8 py-1 px-2 font-mono font-bold text-blue-700">
                          {c.customer_code_formatted || formatCustomerCodeWithHyphen(c.customer_code)}
                        </TableCell>
                        <TableCell className="h-8 py-1 px-2 font-medium">{c.customer_name}</TableCell>
                        <TableCell className="h-8 py-1 px-2 text-muted-foreground truncate max-w-[240px]">
                          {c.address || "-"}
                        </TableCell>
                        <TableCell className="h-8 py-1 px-2 text-right font-mono">{c.credit_days} วัน</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
          <div className="flex justify-end pt-2 border-t">
            <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => setCustomerLookupOpen(false)}>
              ปิดหน้าต่าง (F12)
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={codeLookupType !== null} onOpenChange={(open) => !open && setCodeLookupType(null)}>
        <DialogContent
          showClose={false}
          className="max-w-lg max-h-[80vh] flex flex-col p-4 bg-background border shadow-2xl rounded-lg"
        >
          <DialogHeader className="pb-2 border-b shrink-0">
            <DialogTitle className="text-sm font-semibold">
              {codeLookupType === "BRANCH" && "ค้นหารหัสสาขา (F2)"}
              {codeLookupType === "DEPARTMENT" && "ค้นหารหัสแผนก (F2)"}
              {codeLookupType === "ACCOUNT_TYPE" && "ค้นหาประเภทการขาย (F2)"}
              {codeLookupType === "SALESMAN" && "ค้นหารหัสพนักงานขาย (F2)"}
              {codeLookupType === "ROUTE" && "ค้นหาเส้นทางขนส่ง (F2)"}
              {codeLookupType === "WAREHOUSE" && "ค้นหารหัสคลังสินค้า (F2)"}
              {codeLookupType === "COLOR" && "ค้นหารหัสสี (F2)"}
              {codeLookupType === "CURRENCY" && "ค้นหารหัสสกุลเงิน (F2)"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2 text-xs flex-1 overflow-hidden flex flex-col">
            <Input
              value={codeLookupSearch}
              onChange={(e) => setCodeLookupSearch(e.target.value)}
              className="h-7 text-xs bg-background"
              autoFocus
            />
            <div className="border border-border rounded overflow-hidden flex-1 overflow-y-auto">
              <Table>
                <TableHeader className="bg-muted/70 sticky top-0">
                  <TableRow className="h-7 border-b">
                    <TableHead className="h-7 py-1 px-2 text-[11px] w-24 font-mono">รหัส</TableHead>
                    <TableHead className="h-7 py-1 px-2 text-[11px]">คำอธิบาย</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {activeCodeLookupItems.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={2} className="text-center py-8 text-xs text-muted-foreground">
                        ไม่พบข้อมูลรหัสที่ค้นหา
                      </TableCell>
                    </TableRow>
                  ) : (
                    activeCodeLookupItems.map((item) => (
                      <TableRow
                        key={item.code}
                        className="h-8 border-b hover:bg-muted/50 cursor-pointer"
                        onClick={() => onSelectCodeItem(item)}
                      >
                        <TableCell className="h-8 py-1 px-2 font-mono font-bold text-blue-700">
                          {item.code}
                        </TableCell>
                        <TableCell className="h-8 py-1 px-2 font-medium">{item.name}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
          <div className="flex justify-end pt-2 border-t">
            <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => setCodeLookupType(null)}>
              ปิดหน้าต่าง (F12)
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={productLookupOpen} onOpenChange={setProductLookupOpen}>
        <DialogContent
          showClose={false}
          className="max-w-3xl max-h-[80vh] flex flex-col p-4 bg-background border shadow-2xl rounded-lg"
        >
          <DialogHeader className="pb-2 border-b shrink-0">
            <DialogTitle className="text-sm font-semibold">ค้นหาและเลือกสินค้า (F2)</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2 text-xs flex-1 overflow-hidden flex flex-col">
            <Input
              value={productSearch}
              onChange={(e) => setProductSearch(e.target.value)}
              className="h-7 text-xs bg-background"
              autoFocus
            />
            <div className="border border-border rounded overflow-hidden flex-1 overflow-y-auto">
              <Table>
                <TableHeader className="bg-muted/70 sticky top-0">
                  <TableRow className="h-7 border-b">
                    <TableHead className="h-7 py-1 px-2 text-[11px] w-28 font-mono">รหัสสินค้า</TableHead>
                    <TableHead className="h-7 py-1 px-2 text-[11px]">ชื่อสินค้า</TableHead>
                    <TableHead className="h-7 py-1 px-2 text-[11px] w-24 text-center">หน่วยนับ</TableHead>
                    <TableHead className="h-7 py-1 px-2 text-[11px] w-24 text-right">ราคาขาย</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loadingProducts ? (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center py-8 text-xs text-muted-foreground">
                        กำลังค้นหาสินค้า...
                      </TableCell>
                    </TableRow>
                  ) : filteredProducts.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center py-8 text-xs text-muted-foreground">
                        ไม่พบรายการสินค้าที่ค้นหา
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredProducts.map((p) => (
                      <TableRow
                        key={p.product_code}
                        className="h-8 border-b hover:bg-muted/50 cursor-pointer"
                        onClick={() => onSelectProduct(p)}
                      >
                        <TableCell className="h-8 py-1 px-2 font-mono font-bold text-blue-700">
                          {p.product_code}
                        </TableCell>
                        <TableCell className="h-8 py-1 px-2 font-medium">{p.product_name}</TableCell>
                        <TableCell className="h-8 py-1 px-2 text-center text-muted-foreground">
                          {[p.unit, p.unit2].filter(Boolean).join(" / ") || "-"}
                        </TableCell>
                        <TableCell className="h-8 py-1 px-2 text-right font-mono">
                          {formatCurrency(p.unit_price)}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
          <div className="flex justify-end pt-2 border-t">
            <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => setProductLookupOpen(false)}>
              ปิดหน้าต่าง (F12)
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}

export interface Arm110CancelTarget {
  orderNo: number
  companyCode: string
  branchCode: string
  fiscalYear?: number
  customerName: string
  totalAmount: number
}

interface Arm110CancelModalProps {
  target: Arm110CancelTarget | null
  reason: string
  setReason: (v: string) => void
  cancelling: boolean
  errorMsg: string | null
  onClose: () => void
  onConfirm: () => void
}

export function Arm110CancelModal({
  target,
  reason,
  setReason,
  cancelling,
  errorMsg,
  onClose,
  onConfirm,
}: Arm110CancelModalProps) {
  return (
    <Dialog open={target !== null} onOpenChange={(open) => !open && !cancelling && onClose()}>
      <DialogContent
        showClose={false}
        className="max-w-md flex flex-col p-4 bg-background border shadow-2xl rounded-lg"
      >
        <DialogHeader className="pb-2 border-b shrink-0">
          <DialogTitle className="text-sm font-bold text-rose-700 dark:text-rose-400 flex items-center gap-2">
            <XCircle className="w-4 h-4 shrink-0" />
            <span>ยืนยันการยกเลิกใบคำสั่งซื้อลูกค้า</span>
          </DialogTitle>
        </DialogHeader>

        {target && (
          <div className="space-y-3 py-3 text-xs">
            <div className="rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-2.5 space-y-1">
              <div>
                <span className="text-muted-foreground">เลขที่ใบสั่งขาย: </span>
                <strong className="font-mono text-rose-700 dark:text-rose-400">
                  {formatOrderNo6(target.orderNo)}
                </strong>
              </div>
              <div>
                <span className="text-muted-foreground">ลูกค้า: </span>
                <strong>{target.customerName}</strong>
              </div>
              <div>
                <span className="text-muted-foreground">ยอดรวมสุทธิ: </span>
                <strong className="font-mono">{formatCurrency(target.totalAmount)} บาท</strong>
              </div>
            </div>

            <div className="space-y-1">
              <label className="font-medium text-slate-700 dark:text-slate-300">
                เหตุผลการยกเลิก
              </label>
              <Input
                maxLength={30}
                disabled={cancelling}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="ระบุเหตุผลการยกเลิก (ถ้ามี)..."
                className="h-7 text-xs bg-background"
              />
            </div>

            {errorMsg && (
              <div className="rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2 border-t">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={cancelling}
            onClick={onClose}
            className="h-7 text-xs"
          >
            ปิดหน้าต่าง (F12)
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={cancelling}
            onClick={onConfirm}
            className="h-7 text-xs bg-rose-600 hover:bg-rose-700 text-white font-semibold"
          >
            {cancelling ? "กำลังยกเลิก..." : "ยืนยันยกเลิกใบสั่งขาย"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
