"use client"

import React, { useMemo, useState } from "react"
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
import { formatCurrency } from "@/lib/utils"
import {
  Arm140InvoiceRecord,
  ChassisLookupItem,
  CustomerMasterItem,
  EmployeeLookupItem,
  FixedAssetLookupItem,
  LookupOption,
  ProductStockLookupItem,
  VehicleRequestLookupItem,
} from "./types"

export type Arm140LookupKind =
  | "COMPANY"
  | "BRANCH"
  | "FILTER_DEPARTMENT"
  | "CUSTOMER"
  | "EMPLOYEE"
  | "BILL_TO_CUSTOMER"
  | "BILL_TO_EMPLOYEE"
  | "DEPARTMENT"
  | "SALESMAN"
  | "WAREHOUSE"
  | "ROUTE"
  | "CHASSIS"
  | "COLOR"
  | "PRODUCT"
  | "FIXED_ASSET"
  | "VEHICLE_REQUEST"
  | null

interface Arm140LookupModalProps {
  kind: Arm140LookupKind
  onClose: () => void
  customers: CustomerMasterItem[]
  employees: EmployeeLookupItem[]
  companies: LookupOption[]
  branches: LookupOption[]
  departments: LookupOption[]
  salesmen: LookupOption[]
  warehouses: LookupOption[]
  routes: LookupOption[]
  colors: LookupOption[]
  frames: ChassisLookupItem[]
  products: ProductStockLookupItem[]
  fixedAssets: FixedAssetLookupItem[]
  vehicleRequests: VehicleRequestLookupItem[]
  loading?: boolean
  onSelectCustomer: (c: CustomerMasterItem, isBillTo: boolean) => void
  onSelectEmployee: (e: EmployeeLookupItem, isBillTo: boolean) => void
  onSelectCode: (kind: Exclude<Arm140LookupKind, null>, code: string, name: string) => void
  onSelectChassis: (f: ChassisLookupItem) => void
  onSelectProduct: (p: ProductStockLookupItem) => void
  onSelectFixedAsset: (a: FixedAssetLookupItem) => void
  onSelectVehicleRequest: (v: VehicleRequestLookupItem) => void
}

const TITLE_MAP: Record<Exclude<Arm140LookupKind, null>, string> = {
  COMPANY: "ค้นหาบริษัท",
  BRANCH: "ค้นหาสาขา",
  FILTER_DEPARTMENT: "ค้นหาแผนก",
  CUSTOMER: "ค้นหาลูกค้าทั่วไป",
  EMPLOYEE: "ค้นหาพนักงานซื้อสินค้า",
  BILL_TO_CUSTOMER: "ค้นหาผู้ซื้อสำหรับออกใบกำกับภาษีในนาม (ลูกค้า)",
  BILL_TO_EMPLOYEE: "ค้นหาผู้ซื้อสำหรับออกใบกำกับภาษีในนาม (พนักงาน)",
  DEPARTMENT: "ค้นหาแผนก",
  SALESMAN: "ค้นหาพนักงานขาย",
  WAREHOUSE: "ค้นหาคลังสินค้า",
  ROUTE: "ค้นหาเส้นทางจัดส่ง",
  CHASSIS: "ค้นหาเลขตัวถังรถยนต์",
  COLOR: "ค้นหารหัสสี",
  PRODUCT: "ค้นหารหัสสินค้าและยอดคงเหลือในคลัง",
  FIXED_ASSET: "ค้นหาทะเบียนทรัพย์สินถาวรที่พร้อมจำหน่าย",
  VEHICLE_REQUEST: "ค้นหาใบคำขอซื้อรถยนต์",
}

export function Arm140LookupModal(p: Arm140LookupModalProps) {
  const [search, setSearch] = useState("")
  const q = search.trim().toLowerCase()

  const filteredCustomers = useMemo(() => {
    if (p.kind !== "CUSTOMER" && p.kind !== "BILL_TO_CUSTOMER") return []
    return p.customers
      .filter((c) => !q || `${c.customer_code} ${c.customer_name} ${c.eng_name || ""}`.toLowerCase().includes(q))
      .slice(0, 120)
  }, [p.kind, p.customers, q])

  const filteredEmployees = useMemo(() => {
    if (p.kind !== "EMPLOYEE" && p.kind !== "BILL_TO_EMPLOYEE") return []
    return p.employees
      .filter((e) => !q || `${e.customer_code} ${e.emp_no} ${e.name} ${e.tax_id}`.toLowerCase().includes(q))
      .slice(0, 120)
  }, [p.kind, p.employees, q])

  const filteredCodes = useMemo(() => {
    const map: Partial<Record<Exclude<Arm140LookupKind, null>, LookupOption[]>> = {
      COMPANY: p.companies,
      BRANCH: p.branches,
      FILTER_DEPARTMENT: p.departments,
      DEPARTMENT: p.departments,
      SALESMAN: p.salesmen,
      WAREHOUSE: p.warehouses,
      ROUTE: p.routes,
      COLOR: p.colors,
    }
    const src = p.kind ? map[p.kind] || [] : []
    return src.filter((x) => !q || `${x.code} ${x.name}`.toLowerCase().includes(q)).slice(0, 120)
  }, [p.kind, p.companies, p.branches, p.departments, p.salesmen, p.warehouses, p.routes, p.colors, q])

  const filteredFrames = useMemo(() => {
    if (p.kind !== "CHASSIS") return []
    return p.frames
      .filter((f) => !q || `${f.frame_no} ${f.model_code} ${f.job_description} ${f.customer_name}`.toLowerCase().includes(q))
      .slice(0, 120)
  }, [p.kind, p.frames, q])

  const filteredProducts = useMemo(() => {
    if (p.kind !== "PRODUCT") return []
    return p.products
      .filter((x) => !q || `${x.product_code} ${x.product_name}`.toLowerCase().includes(q))
      .slice(0, 120)
  }, [p.kind, p.products, q])

  const filteredAssets = useMemo(() => {
    if (p.kind !== "FIXED_ASSET") return []
    return p.fixedAssets
      .filter((a) => !q || `${a.asset_code} ${a.barcode} ${a.description1} ${a.description2}`.toLowerCase().includes(q))
      .slice(0, 120)
  }, [p.kind, p.fixedAssets, q])

  const filteredRequests = useMemo(() => {
    if (p.kind !== "VEHICLE_REQUEST") return []
    return p.vehicleRequests
      .filter((v) => !q || `${v.request_no} ${v.customer_code} ${v.customer_name} ${v.chassis_no} ${v.contract_no}`.toLowerCase().includes(q))
      .slice(0, 100)
  }, [p.kind, p.vehicleRequests, q])

  if (!p.kind) return null
  const isBillTo = p.kind === "BILL_TO_CUSTOMER" || p.kind === "BILL_TO_EMPLOYEE"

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
          <DialogTitle className="text-sm font-bold text-slate-800 dark:text-slate-100">
            {TITLE_MAP[p.kind]}
          </DialogTitle>
        </DialogHeader>

        <div className="px-4 py-2 border-b bg-card shrink-0">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="พิมพ์รหัส หรือ ชื่อที่ต้องการค้นหา..."
              className="h-8 pl-8 text-xs"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-2">
          {(p.kind === "CUSTOMER" || p.kind === "BILL_TO_CUSTOMER") && (
            <Table className="text-xs">
              <TableHeader>
                <TableRow className="bg-slate-100 dark:bg-slate-800">
                  <TableHead className="w-28 font-bold">รหัสลูกค้า</TableHead>
                  <TableHead className="font-bold">ชื่อลูกค้า</TableHead>
                  <TableHead className="font-bold">ที่อยู่</TableHead>
                  <TableHead className="w-20 text-right font-bold">เครดิต</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredCustomers.map((c) => (
                  <TableRow
                    key={c.customer_code}
                    onClick={() => {
                      p.onSelectCustomer(c, isBillTo)
                      setSearch("")
                      p.onClose()
                    }}
                    className="cursor-pointer hover:bg-blue-50 dark:hover:bg-blue-950/30"
                  >
                    <TableCell className="font-mono font-bold text-blue-700 dark:text-blue-400">{c.customer_code}</TableCell>
                    <TableCell className="font-semibold">{c.customer_name}</TableCell>
                    <TableCell className="text-muted-foreground truncate max-w-[260px]">{c.address1 || "-"}</TableCell>
                    <TableCell className="text-right font-mono">{c.credit_days ?? 30} วัน</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}

          {(p.kind === "EMPLOYEE" || p.kind === "BILL_TO_EMPLOYEE") && (
            <Table className="text-xs">
              <TableHeader>
                <TableRow className="bg-slate-100 dark:bg-slate-800">
                  <TableHead className="w-28 font-bold">รหัสผู้ซื้อ</TableHead>
                  <TableHead className="font-bold">ชื่อ - นามสกุลพนักงาน</TableHead>
                  <TableHead className="w-36 font-bold">เลขประจำตัวประชาชน</TableHead>
                  <TableHead className="font-bold">ที่อยู่</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredEmployees.map((e) => (
                  <TableRow
                    key={e.customer_code}
                    onClick={() => {
                      p.onSelectEmployee(e, isBillTo)
                      setSearch("")
                      p.onClose()
                    }}
                    className="cursor-pointer hover:bg-blue-50 dark:hover:bg-blue-950/30"
                  >
                    <TableCell className="font-mono font-bold text-blue-700 dark:text-blue-400">{e.customer_code}</TableCell>
                    <TableCell className="font-semibold">{e.name}</TableCell>
                    <TableCell className="font-mono">{e.tax_id || "-"}</TableCell>
                    <TableCell className="text-muted-foreground truncate max-w-[220px]">{e.address1 || "-"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}

          {(p.kind === "COMPANY" ||
            p.kind === "BRANCH" ||
            p.kind === "FILTER_DEPARTMENT" ||
            p.kind === "DEPARTMENT" ||
            p.kind === "SALESMAN" ||
            p.kind === "WAREHOUSE" ||
            p.kind === "ROUTE" ||
            p.kind === "COLOR") && (
            <Table className="text-xs">
              <TableHeader>
                <TableRow className="bg-slate-100 dark:bg-slate-800">
                  <TableHead className="w-28 font-bold">รหัส</TableHead>
                  <TableHead className="font-bold">คำอธิบายรายการ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredCodes.map((x) => (
                  <TableRow
                    key={x.code}
                    onClick={() => {
                      p.onSelectCode(p.kind!, x.code, x.name)
                      setSearch("")
                      p.onClose()
                    }}
                    className="cursor-pointer hover:bg-blue-50 dark:hover:bg-blue-950/30"
                  >
                    <TableCell className="font-mono font-bold text-blue-700 dark:text-blue-400">{x.code}</TableCell>
                    <TableCell>{x.name}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}

          {p.kind === "PRODUCT" && (
            <Table className="text-xs">
              <TableHeader>
                <TableRow className="bg-slate-100 dark:bg-slate-800">
                  <TableHead className="w-36 font-bold">รหัสสินค้า</TableHead>
                  <TableHead className="font-bold">ชื่อสินค้า / รายละเอียด</TableHead>
                  <TableHead className="w-16 text-center font-bold">หน่วย</TableHead>
                  <TableHead className="w-24 text-right font-bold">ราคาขาย</TableHead>
                  <TableHead className="w-24 text-right font-bold">คงเหลือในคลัง</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredProducts.map((pr) => (
                  <TableRow
                    key={pr.product_code}
                    onClick={() => {
                      p.onSelectProduct(pr)
                      setSearch("")
                      p.onClose()
                    }}
                    className="cursor-pointer hover:bg-blue-50 dark:hover:bg-blue-950/30"
                  >
                    <TableCell className="font-mono font-bold text-blue-700 dark:text-blue-400">{pr.product_code}</TableCell>
                    <TableCell className="font-semibold">{pr.product_name}</TableCell>
                    <TableCell className="text-center">{pr.unit1_name}</TableCell>
                    <TableCell className="text-right font-mono">{formatCurrency(pr.unit_price)}</TableCell>
                    <TableCell className="text-right font-mono font-bold text-emerald-700 dark:text-emerald-400">
                      {pr.stock_control === "Y" ? pr.stock_qty1.toLocaleString("en-US") : "ไม่คุมสต็อก"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}

          {p.kind === "FIXED_ASSET" && (
            <Table className="text-xs">
              <TableHeader>
                <TableRow className="bg-slate-100 dark:bg-slate-800">
                  <TableHead className="w-24 font-bold">รหัสทรัพย์สิน</TableHead>
                  <TableHead className="w-16 text-center font-bold">ลำดับ</TableHead>
                  <TableHead className="w-36 font-bold">รหัสบาร์โค้ด</TableHead>
                  <TableHead className="font-bold">ชื่อทรัพย์สิน</TableHead>
                  <TableHead className="w-28 text-right font-bold">ราคาทุน</TableHead>
                  <TableHead className="w-28 text-right font-bold">ค่าเสื่อมสะสม</TableHead>
                  <TableHead className="w-28 text-right font-bold">มูลค่าสุทธิ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredAssets.map((a) => (
                  <TableRow
                    key={`${a.asset_code}-${a.asset_serial}`}
                    onClick={() => {
                      p.onSelectFixedAsset(a)
                      setSearch("")
                      p.onClose()
                    }}
                    className="cursor-pointer hover:bg-amber-50 dark:hover:bg-amber-950/30"
                  >
                    <TableCell className="font-mono font-bold text-amber-700 dark:text-amber-400">{a.asset_code}</TableCell>
                    <TableCell className="text-center font-mono">{a.asset_serial}</TableCell>
                    <TableCell className="font-mono text-[11px]">{a.barcode || "-"}</TableCell>
                    <TableCell>
                      <div className="font-semibold">{a.description1}</div>
                      {a.description2 && <div className="text-[11px] text-muted-foreground">{a.description2}</div>}
                    </TableCell>
                    <TableCell className="text-right font-mono">{formatCurrency(a.cost_amount)}</TableCell>
                    <TableCell className="text-right font-mono">{formatCurrency(a.accum_depr)}</TableCell>
                    <TableCell className="text-right font-mono font-bold text-emerald-700 dark:text-emerald-400">
                      {formatCurrency(a.net_book_value)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}

          {p.kind === "CHASSIS" && (
            <Table className="text-xs">
              <TableHeader>
                <TableRow className="bg-slate-100 dark:bg-slate-800">
                  <TableHead className="w-40 font-bold">เลขตัวถัง</TableHead>
                  <TableHead className="w-28 font-bold">รหัสแบบรถ</TableHead>
                  <TableHead className="font-bold">รุ่น / รายละเอียดงาน</TableHead>
                  <TableHead className="font-bold">ลูกค้า</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredFrames.map((f) => (
                  <TableRow
                    key={f.frame_no}
                    onClick={() => {
                      p.onSelectChassis(f)
                      setSearch("")
                      p.onClose()
                    }}
                    className="cursor-pointer hover:bg-blue-50 dark:hover:bg-blue-950/30"
                  >
                    <TableCell className="font-mono font-bold text-blue-700 dark:text-blue-400">{f.frame_no}</TableCell>
                    <TableCell className="font-mono">{f.model_code || "-"}</TableCell>
                    <TableCell>{f.job_description || "-"}</TableCell>
                    <TableCell className="text-muted-foreground">{f.customer_name || f.customer_code || "-"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}

          {p.kind === "VEHICLE_REQUEST" && (
            <Table className="text-xs">
              <TableHeader>
                <TableRow className="bg-slate-100 dark:bg-slate-800">
                  <TableHead className="w-24 font-bold">เลขที่ใบคำขอ</TableHead>
                  <TableHead className="w-24 font-bold">วันที่คำขอ</TableHead>
                  <TableHead className="font-bold">ผู้จอง / ลูกค้า</TableHead>
                  <TableHead className="w-36 font-bold">เลขตัวถัง</TableHead>
                  <TableHead className="w-28 font-bold">สัญญา / งวด</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredRequests.map((v) => (
                  <TableRow
                    key={v.request_no}
                    onClick={() => {
                      p.onSelectVehicleRequest(v)
                      setSearch("")
                      p.onClose()
                    }}
                    className="cursor-pointer hover:bg-blue-50 dark:hover:bg-blue-950/30"
                  >
                    <TableCell className="font-mono font-bold text-blue-700 dark:text-blue-400">{v.request_no}</TableCell>
                    <TableCell className="font-mono">{v.order_date_formatted}</TableCell>
                    <TableCell className="font-semibold">{v.customer_name}</TableCell>
                    <TableCell className="font-mono">{v.chassis_no || "-"}</TableCell>
                    <TableCell className="font-mono">{v.contract_no || "-"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>

        <div className="px-4 py-2 border-t bg-slate-50 dark:bg-slate-900 flex items-center justify-between shrink-0">
          <span className="text-[11px] text-muted-foreground">คลิกที่แถวรายการเพื่อเลือกข้อมูลเข้าสู่แบบฟอร์ม</span>
          <Button type="button" variant="outline" size="sm" onClick={p.onClose} className="h-7 px-3 text-xs">
            ปิดหน้าต่าง (F12)
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

interface Arm140CancelDialogProps {
  target: Arm140InvoiceRecord | null
  cancelling: boolean
  errorMsg: string
  onClose: () => void
  onConfirm: () => void
}

export function Arm140CancelDialog({ target, cancelling, errorMsg, onClose, onConfirm }: Arm140CancelDialogProps) {
  return (
    <Dialog open={Boolean(target)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent showClose={false} className="sm:max-w-md p-0 overflow-hidden">
        <DialogHeader className="px-4 py-3 border-b bg-rose-50 dark:bg-rose-950/40">
          <DialogTitle className="text-sm font-bold text-rose-700 dark:text-rose-300 flex items-center gap-2">
            <XCircle className="w-4 h-4" />
            ยืนยันการยกเลิกใบส่งสินค้า / ใบกำกับภาษี
          </DialogTitle>
        </DialogHeader>
        <div className="p-4 space-y-3 text-xs">
          <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
            ต้องการยกเลิกเอกสารเลขที่ <span className="font-mono font-bold text-rose-700">{target?.doc_no}</span> ของ{" "}
            <span className="font-semibold">{target?.customer_name}</span> ยอดสุทธิ{" "}
            <span className="font-mono font-bold">{formatCurrency(target?.total_amount || 0)}</span> บาท ใช่หรือไม่?
          </p>
          <p className="text-[11px] text-muted-foreground">
            ระบบจะปรับสถานะเอกสารเป็นยกเลิก คืนยอดสินค้าคงคลัง/ทะเบียนทรัพย์สิน และกลับรายการภาษีขายและบัญชีแยกประเภทให้อัตโนมัติ
          </p>
          {errorMsg && (
            <div className="rounded border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-700 font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>
        <div className="px-4 py-2.5 border-t bg-slate-50 dark:bg-slate-900 flex items-center justify-end gap-2">
          <Button type="button" variant="outline" size="sm" disabled={cancelling} onClick={onClose} className="h-8 px-3 text-xs">
            ปิดหน้าต่าง
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={cancelling}
            onClick={onConfirm}
            className="h-8 px-4 text-xs bg-rose-600 hover:bg-rose-700 text-white font-semibold"
          >
            {cancelling ? "กำลังยกเลิก..." : "ยืนยันยกเลิกเอกสาร"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
