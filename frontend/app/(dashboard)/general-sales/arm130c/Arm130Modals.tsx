"use client"

import React, { useState, useEffect, useMemo } from "react"
import { Search, Check, PackageCheck, AlertCircle, X, XCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { cn, formatCurrency, formatDocNo } from "@/lib/utils"
import {
  CustomerMasterItem,
  InvoiceRecord,
  LookupOption,
  PendingSalesOrder,
  PendingSalesOrderItem,
  formatCustomerHyphen,
} from "./types"

export type CodeLookupKind =
  | null
  | "COMPANY"
  | "BRANCH"
  | "CUSTOMER"
  | "SHIP_TO_CUSTOMER"
  | "DEPARTMENT"
  | "SHIP_FROM"
  | "SHIP_TO_ROUTE"
  | "WAREHOUSE"
  | "COLOR"

interface CodeLookupModalProps {
  kind: CodeLookupKind
  onClose: () => void
  companies: LookupOption[]
  branches: LookupOption[]
  customers: CustomerMasterItem[]
  departments: LookupOption[]
  routes: LookupOption[]
  warehouses: LookupOption[]
  colors?: LookupOption[]
  onSelectCustomer: (c: CustomerMasterItem) => void
  onSelectShipToCustomer: (c: CustomerMasterItem) => void
  onSelectCode: (
    kind: Exclude<CodeLookupKind, null | "CUSTOMER" | "SHIP_TO_CUSTOMER">,
    code: string
  ) => void
}

export function Arm130CodeLookupModal({
  kind,
  onClose,
  companies,
  branches,
  customers,
  departments,
  routes,
  warehouses,
  colors = [],
  onSelectCustomer,
  onSelectShipToCustomer,
  onSelectCode,
}: CodeLookupModalProps) {
  const [search, setSearch] = useState("")
  const [customerGroup, setCustomerGroup] = useState<"ALL" | "1" | "2">("ALL")

  useEffect(() => {
    if (kind) {
      setSearch("")
      setCustomerGroup("ALL")
    }
  }, [kind])

  const titleMap: Record<Exclude<CodeLookupKind, null>, string> = {
    COMPANY: "ค้นหารหัสบริษัท",
    BRANCH: "ค้นหารหัสสาขา",
    CUSTOMER: "ค้นหาและเลือกรหัสลูกค้า",
    SHIP_TO_CUSTOMER: "ค้นหาและเลือกรหัสลูกค้าสถานที่ส่งมอบ",
    DEPARTMENT: "ค้นหารหัสแผนก",
    SHIP_FROM: "ค้นหารหัสต้นทางจัดส่ง",
    SHIP_TO_ROUTE: "ค้นหารหัสปลายทางจัดส่ง",
    WAREHOUSE: "ค้นหารหัสคลังสินค้า",
    COLOR: "ค้นหารหัสสีสินค้า",
  }

  const isCustomerKind = kind === "CUSTOMER" || kind === "SHIP_TO_CUSTOMER"

  const filteredCustomers = useMemo(() => {
    if (!isCustomerKind) return []
    const q = search.trim().toLowerCase()
    const qNoDash = q.replace(/-/g, "")
    return customers.filter((c) => {
      const grp =
        c.customer_group ||
        (c.customer_code.startsWith("1") ? "1" : c.customer_code.startsWith("2") ? "2" : "")
      if (customerGroup !== "ALL" && grp !== customerGroup) return false
      if (!q) return true
      return (
        c.customer_code.toLowerCase().includes(qNoDash) ||
        formatCustomerHyphen(c.customer_code).toLowerCase().includes(q) ||
        (c.customer_name || "").toLowerCase().includes(q) ||
        (c.eng_name || "").toLowerCase().includes(q)
      )
    })
  }, [isCustomerKind, customers, search, customerGroup])

  const filteredOptions = useMemo(() => {
    if (!kind || isCustomerKind) return []
    const src =
      kind === "COMPANY"
        ? companies
        : kind === "BRANCH"
        ? branches
        : kind === "DEPARTMENT"
        ? departments
        : kind === "WAREHOUSE"
        ? warehouses
        : kind === "COLOR"
        ? colors
        : routes
    const q = search.trim().toLowerCase()
    if (!q) return src
    return src.filter(
      (o) => o.code.toLowerCase().includes(q) || (o.name || "").toLowerCase().includes(q)
    )
  }, [kind, isCustomerKind, companies, branches, departments, warehouses, colors, routes, search])

  if (!kind) return null

  const handlePickCustomer = (c: CustomerMasterItem) => {
    if (kind === "CUSTOMER") onSelectCustomer(c)
    else onSelectShipToCustomer(c)
    setSearch("")
    onClose()
  }

  return (
    <Dialog open={Boolean(kind)} onOpenChange={(v) => !v && onClose()}>
      <DialogContent
        showClose={false}
        className={
          isCustomerKind
            ? "max-w-3xl max-h-[82vh] flex flex-col p-0 overflow-hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl rounded-xl"
            : "sm:max-w-xl p-0 overflow-hidden"
        }
      >
        {isCustomerKind ? (
          <div className="px-4 py-2.5 bg-slate-900 text-white flex items-center justify-between shrink-0">
            <DialogTitle className="text-sm font-bold text-white">{titleMap[kind]}</DialogTitle>
            <button
              type="button"
              onClick={onClose}
              className="text-slate-300 hover:text-white p-1 rounded cursor-pointer"
              aria-label="ปิดหน้าต่าง"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <DialogHeader className="px-4 py-2.5 border-b bg-slate-50 dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <DialogTitle className="text-sm font-bold text-slate-800 dark:text-slate-100">
                {titleMap[kind]}
              </DialogTitle>
              <Button type="button" variant="outline" size="sm" onClick={onClose} className="h-7 px-3 text-xs">
                ปิดหน้าต่าง
              </Button>
            </div>
          </DialogHeader>
        )}

        <div className={isCustomerKind ? "p-3 space-y-2 text-xs flex-1 overflow-hidden flex flex-col" : "p-3 space-y-2.5"}>
          {isCustomerKind && (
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
                  onClick={() => setCustomerGroup(tab.key)}
                  className={`h-7 px-2.5 rounded text-xs font-semibold transition-colors cursor-pointer ${
                    customerGroup === tab.key
                      ? "bg-emerald-600 text-white shadow-xs"
                      : "bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}

          <div className="flex items-center gap-2">
            {!isCustomerKind && (
              <span className="text-xs font-medium text-muted-foreground shrink-0">คำค้นหา</span>
            )}
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                autoFocus
                maxLength={30}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className={
                  isCustomerKind
                    ? "h-8 pl-8 text-xs bg-white dark:bg-slate-900 border-emerald-500 focus-visible:ring-emerald-500"
                    : "h-7 pl-8 text-xs"
                }
              />
            </div>
            {isCustomerKind && (
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400 shrink-0 tabular-nums">
                {filteredCustomers.length} รายการ
              </span>
            )}
          </div>

          <div className={isCustomerKind ? "border border-slate-200 dark:border-slate-700 rounded overflow-hidden flex-1 overflow-y-auto" : "max-h-[340px] overflow-auto border rounded"}>
            <Table className="text-xs">
              <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800">
                {isCustomerKind ? (
                  <TableRow className="h-8 border-b">
                    <TableHead className="h-8 py-1 px-2.5 text-[11px] w-28 font-semibold">รหัสลูกค้า</TableHead>
                    <TableHead className="h-8 py-1 px-2.5 text-[11px] font-semibold">ชื่อลูกค้า</TableHead>
                    <TableHead className="h-8 py-1 px-2.5 text-[11px] w-36 font-semibold">ประเภท</TableHead>
                    <TableHead className="h-8 py-1 px-2.5 text-[11px] w-20 text-right font-semibold">เครดิต</TableHead>
                    <TableHead className="h-8 py-1 px-2.5 text-[11px] w-16 text-center font-semibold">เลือก</TableHead>
                  </TableRow>
                ) : (
                  <TableRow className="h-8">
                    <TableHead className="w-28 font-semibold">รหัส</TableHead>
                    <TableHead className="font-semibold">รายละเอียด</TableHead>
                    <TableHead className="w-20 text-center font-semibold">เลือก</TableHead>
                  </TableRow>
                )}
              </TableHeader>
              <TableBody>
                {isCustomerKind ? (
                  filteredCustomers.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center py-8 text-muted-foreground">
                        ไม่พบรายชื่อลูกค้าที่ค้นหา
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredCustomers.map((c) => {
                      const grp =
                        c.customer_group ||
                        (c.customer_code.startsWith("1") ? "1" : c.customer_code.startsWith("2") ? "2" : "")
                      const grpLabel =
                        c.customer_group_label ||
                        (grp === "1" ? "บุคคลธรรมดา" : grp === "2" ? "บริษัท / นิติบุคคล" : "-")
                      return (
                        <TableRow
                          key={c.customer_code}
                          onClick={() => handlePickCustomer(c)}
                          className="h-8 border-b hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer"
                        >
                          <TableCell className="h-8 py-1 px-2.5 font-mono font-bold text-blue-700 dark:text-blue-400">
                            {c.customer_code_formatted || formatCustomerHyphen(c.customer_code)}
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
                            {c.credit_days ?? 0} วัน
                          </TableCell>
                          <TableCell className="h-8 py-1 px-2.5 text-center">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                handlePickCustomer(c)
                              }}
                              className="h-6 px-2.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer"
                            >
                              เลือก
                            </button>
                          </TableCell>
                        </TableRow>
                      )
                    })
                  )
                ) : filteredOptions.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={3} className="text-center py-8 text-muted-foreground">
                      ไม่พบข้อมูลรหัสตามเงื่อนไข
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredOptions.map((opt) => (
                    <TableRow
                      key={opt.code}
                      onDoubleClick={() => {
                        onSelectCode(kind, opt.code)
                        setSearch("")
                        onClose()
                      }}
                      className="cursor-pointer hover:bg-blue-50/60 dark:hover:bg-slate-800"
                    >
                      <TableCell className="font-mono font-bold text-blue-700 dark:text-blue-400">
                        {opt.code}
                      </TableCell>
                      <TableCell>{opt.name}</TableCell>
                      <TableCell className="text-center">
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => {
                            onSelectCode(kind, opt.code)
                            setSearch("")
                            onClose()
                          }}
                          className="h-6 px-2.5 text-[11px] bg-blue-600 hover:bg-blue-700 text-white"
                        >
                          เลือก
                        </Button>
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
  )
}

interface PendingSoModalProps {
  open: boolean
  onOpenChange: (v: boolean) => void
  loading: boolean
  orders: PendingSalesOrder[]
  selectedItemKeys?: Set<string>
  onSelectOrder: (so: PendingSalesOrder) => void
  onSelectOrderItem: (so: PendingSalesOrder, item: PendingSalesOrderItem) => void
}

export function Arm130PendingSoModal({
  open,
  onOpenChange,
  loading,
  orders,
  selectedItemKeys,
  onSelectOrder,
  onSelectOrderItem,
}: PendingSoModalProps) {
  const [search, setSearch] = useState("")

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    const availableOrders = orders
      .map((o) => ({
        ...o,
        items: o.items.filter((it) => !selectedItemKeys?.has(`${it.order_no}-${it.seq_no}`)),
      }))
      .filter((o) => o.items.length > 0)

    if (!q) return availableOrders
    return availableOrders.filter(
      (o) =>
        String(o.order_no).includes(q) ||
        o.customer_code.toLowerCase().includes(q) ||
        (o.customer_name || "").toLowerCase().includes(q) ||
        o.items.some(
          (it) =>
            it.product_code.toLowerCase().includes(q) ||
            (it.product_name || "").toLowerCase().includes(q) ||
            (it.serial_no || "").toLowerCase().includes(q)
        )
    )
  }, [orders, search, selectedItemKeys])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showClose={false} className="sm:max-w-5xl p-0 overflow-hidden">
        <DialogHeader className="px-4 py-2.5 border-b bg-slate-50 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <DialogTitle className="text-sm font-bold flex items-center gap-2 text-slate-800 dark:text-slate-100">
              <PackageCheck className="w-4 h-4 text-emerald-600" />
              เลือกใบคำสั่งซื้อลูกค้าที่อนุมัติแล้วและมียอดค้างส่ง
            </DialogTitle>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              className="h-7 px-3 text-xs"
            >
              ปิดหน้าต่าง
            </Button>
          </div>
        </DialogHeader>

        <div className="p-3 space-y-2.5">
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-muted-foreground shrink-0">
              ค้นหาเลขที่ใบสั่งขาย / ลูกค้า / สินค้า
            </span>
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                autoFocus
                maxLength={30}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-7 pl-8 text-xs"
              />
            </div>
          </div>

          <div className="max-h-[400px] overflow-auto border rounded">
            <Table className="text-xs">
              <TableHeader className="sticky top-0 bg-slate-100 dark:bg-slate-800">
                <TableRow className="h-8">
                  <TableHead className="w-24 text-center font-semibold">ใบสั่งขาย</TableHead>
                  <TableHead className="w-20 text-center font-semibold">วันที่สั่ง</TableHead>
                  <TableHead className="font-semibold">ลูกค้า</TableHead>
                  <TableHead className="font-semibold">รายการสินค้าค้างส่ง (เลือกทีละรายการได้)</TableHead>
                  <TableHead className="w-20 text-right font-semibold">ค้างส่งรวม</TableHead>
                  <TableHead className="w-28 text-right font-semibold">มูลค่าค้างส่ง</TableHead>
                  <TableHead className="w-24 text-center font-semibold">ดึงทั้งใบ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-10 text-muted-foreground">
                      กำลังค้นหาใบคำสั่งซื้อค้างส่ง...
                    </TableCell>
                  </TableRow>
                ) : filtered.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-10 text-muted-foreground">
                      ไม่พบใบคำสั่งซื้อที่อนุมัติแล้วและมียอดค้างส่ง
                    </TableCell>
                  </TableRow>
                ) : (
                  filtered.map((so) => {
                    const totalBo = so.items.reduce((s, i) => s + (Number(i.balance_qty) || 0), 0)
                    const totalAmt = so.items.reduce((s, i) => s + (Number(i.amount) || 0), 0)
                    const checkShortage = (it: PendingSalesOrderItem) => {
                      if (typeof it.is_stock_shortage === "boolean") return it.is_stock_shortage
                      const hasStk = (it.stock_control || it.stock_flag) === "Y"
                      return hasStk && Number(it.stock_qty1 ?? 0) < Number(it.balance_qty || 0)
                    }
                    const hasAnyShortage = so.items.some(checkShortage)
                    return (
                      <TableRow
                        key={so.order_no}
                        onDoubleClick={() => {
                          if (hasAnyShortage) return
                          onSelectOrder(so)
                          onOpenChange(false)
                        }}
                        className={cn(
                          "align-top",
                          hasAnyShortage
                            ? "hover:bg-slate-50/60 dark:hover:bg-slate-800/40"
                            : "cursor-pointer hover:bg-emerald-50/40 dark:hover:bg-slate-800"
                        )}
                      >
                        <TableCell className="text-center font-mono font-bold text-blue-700 dark:text-blue-400">
                          {formatDocNo(so.order_no)}
                        </TableCell>
                        <TableCell className="text-center font-mono">{so.order_date_formatted}</TableCell>
                        <TableCell>
                          <div className="font-mono font-semibold">{formatCustomerHyphen(so.customer_code)}</div>
                          <div className="text-slate-700 dark:text-slate-300">{so.customer_name}</div>
                        </TableCell>
                        <TableCell className="space-y-1">
                          {so.items.map((it) => {
                            const hasStk = (it.stock_control || it.stock_flag) === "Y"
                            const isShortage = checkShortage(it)
                            return (
                              <div
                                key={`${it.order_no}-${it.seq_no}`}
                                className={cn(
                                  "flex items-center justify-between gap-2 text-[11px] px-2 py-1 rounded",
                                  isShortage
                                    ? "bg-rose-50/90 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900"
                                    : "bg-slate-50/70 dark:bg-slate-900/40"
                                )}
                              >
                                <div className={cn(isShortage && "text-slate-500 dark:text-slate-400")}>
                                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                                    {it.product_code}
                                  </span>{" "}
                                  {it.product_name}
                                  {it.serial_no ? (
                                    <span className="ml-1 font-mono text-rose-700 dark:text-rose-400 font-semibold">
                                      [{it.serial_no}]
                                    </span>
                                  ) : null}{" "}
                                  (คลัง {it.warehouse} · ค้างส่ง {it.balance_qty} {it.unit1_name || "ชิ้น"}
                                  {it.balance_qty2 ? ` / ${it.balance_qty2} ${it.unit2_name || ""}` : ""}
                                  {hasStk ? (
                                    <span className={cn(isShortage ? "text-rose-600 font-bold" : "text-emerald-700 font-medium")}>
                                      {" "}· คงคลัง {it.stock_qty1 ?? 0}
                                    </span>
                                  ) : ""}
                                  )
                                  {isShortage && (
                                    <span className="ml-1.5 inline-flex items-center rounded bg-rose-100 dark:bg-rose-900/60 border border-rose-300 dark:border-rose-700 px-1.5 py-0.5 text-[10px] font-bold text-rose-700 dark:text-rose-300">
                                      สต็อกไม่พอ
                                    </span>
                                  )}
                                </div>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  disabled={isShortage}
                                  title={isShortage ? "สต็อกคงเหลือไม่เพียงพอ ไม่สามารถเลือกได้" : "เลือกรายการนี้"}
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    if (isShortage) return
                                    onSelectOrderItem(so, it)
                                    onOpenChange(false)
                                  }}
                                  className={cn(
                                    "h-5 px-2 text-[10px] shrink-0",
                                    isShortage
                                      ? "border-slate-300 bg-slate-100 text-slate-400 cursor-not-allowed opacity-60"
                                      : "border-emerald-400 text-emerald-700 hover:bg-emerald-50"
                                  )}
                                >
                                  เลือก
                                </Button>
                              </div>
                            )
                          })}
                        </TableCell>
                        <TableCell className="text-right font-mono font-bold text-emerald-700 dark:text-emerald-400">
                          {totalBo.toLocaleString()}
                        </TableCell>
                        <TableCell className="text-right font-mono font-semibold">
                          {formatCurrency(totalAmt)}
                        </TableCell>
                        <TableCell className="text-center">
                          <Button
                            type="button"
                            size="sm"
                            disabled={hasAnyShortage}
                            title={hasAnyShortage ? "มีรายการสต็อกไม่พอ กรุณาเลือกเฉพาะรายการที่มีสต็อก" : "ตัดส่งทุกรายการในใบสั่งขาย"}
                            onClick={() => {
                              if (hasAnyShortage) return
                              onSelectOrder(so)
                              onOpenChange(false)
                            }}
                            className={cn(
                              "h-6 px-2.5 text-[11px] gap-1",
                              hasAnyShortage
                                ? "bg-slate-200 text-slate-400 cursor-not-allowed opacity-70 hover:bg-slate-200"
                                : "bg-emerald-600 hover:bg-emerald-700 text-white"
                            )}
                          >
                            <Check className="w-3 h-3" />
                            ตัดส่งทั้งใบ
                          </Button>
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
  )
}

interface CancelDialogProps {
  target: InvoiceRecord | null
  cancelling: boolean
  errorMsg: string
  onClose: () => void
  onConfirm: (reason: string) => void
}

export function Arm130CancelDialog({
  target,
  cancelling,
  errorMsg,
  onClose,
  onConfirm,
}: CancelDialogProps) {
  const [reason, setReason] = useState("")

  if (!target) return null

  return (
    <Dialog open={Boolean(target)} onOpenChange={(v) => !v && onClose()}>
      <DialogContent showClose={false} className="sm:max-w-md p-0 overflow-hidden">
        <DialogHeader className="px-4 py-3 border-b bg-rose-50 dark:bg-rose-950/40">
          <DialogTitle className="text-sm font-bold flex items-center gap-2 text-rose-800 dark:text-rose-200">
            <XCircle className="w-4 h-4 text-rose-600" />
            ยืนยันการยกเลิกใบส่งสินค้า / ใบกำกับภาษี
          </DialogTitle>
        </DialogHeader>

        <div className="p-4 space-y-3 text-xs">
          <div className="rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-2.5 space-y-1">
            <div className="flex justify-between">
              <span className="text-muted-foreground">เลขที่เอกสาร:</span>
              <span className="font-mono font-bold text-red-700 dark:text-red-400">
                {formatDocNo(target.doc_no)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">ลูกค้า:</span>
              <span className="font-semibold">
                {formatCustomerHyphen(target.customer_code)} — {target.customer_name}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">ยอดรวมสุทธิ:</span>
              <span className="font-mono font-bold">{formatCurrency(target.total_amount)} บาท</span>
            </div>
            {Boolean(target.order_no || target.ref_order_no) && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">ใบสั่งขายที่คืนยอดค้างส่ง:</span>
                <Badge variant="outline" className="font-mono text-[11px]">
                  {formatDocNo(target.order_no || target.ref_order_no || 0)}
                </Badge>
              </div>
            )}
          </div>

          <div className="space-y-1">
            <label className="font-medium text-slate-700 dark:text-slate-300">
              หมายเหตุการยกเลิกเอกสาร
            </label>
            <Input
              maxLength={60}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="h-8 text-xs"
            />
          </div>

          <div className="text-[11px] text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded p-2">
            เมื่อยืนยันยกเลิก ระบบจะปรับสถานะเอกสารเป็นยกเลิก คืนยอดค้างส่งในใบคำสั่งซื้อ คืนสต็อกสินค้าคงคลัง และปรับลดยอดลูกหนี้กับภาษีขายโดยอัตโนมัติ
          </div>

          {errorMsg && (
            <div className="rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={cancelling}
              onClick={onClose}
              className="h-8 px-3 text-xs"
            >
              ปิดหน้าต่าง
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={cancelling}
              onClick={() => onConfirm(reason)}
              className="h-8 px-3.5 text-xs bg-rose-600 hover:bg-rose-700 text-white font-semibold"
            >
              {cancelling ? "กำลังยกเลิกเอกสาร..." : "ยืนยันยกเลิกเอกสาร"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
