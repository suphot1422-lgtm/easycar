"use client"

import React, { useState, useEffect } from "react"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Search, AlertTriangle } from "lucide-react"
import { formatCurrency } from "@/lib/utils"
import {
  AccessoryItemOption,
  ChassisOption,
  ColorOption,
  CustomerOption,
  FinanceOption,
  ModelOption,
  SalesmanOption,
} from "./types"

export type LookupModalKind =
  | null
  | "customer"
  | "salesman"
  | "broker"
  | "chassis"
  | "model"
  | "color"
  | "finance"
  | "accessory"
  | "compulsory_ins"
  | "voluntary_ins"

interface Crm210LookupModalProps {
  kind: LookupModalKind
  companyCode: string
  onClose: () => void
  onSelectCustomer: (c: CustomerOption) => void
  onSelectSalesman: (s: SalesmanOption) => void
  onSelectBroker: (f: FinanceOption) => void
  onSelectChassis: (ch: ChassisOption) => void
  onSelectModel: (m: ModelOption) => void
  onSelectColor: (col: ColorOption) => void
  onSelectFinance: (f: FinanceOption) => void
  onSelectAccessory: (a: AccessoryItemOption) => void
  onSelectCompulsoryIns: (f: FinanceOption) => void
  onSelectVoluntaryIns: (f: FinanceOption) => void
}

const TITLE_MAP: Record<Exclude<LookupModalKind, null>, string> = {
  customer: "ค้นหารหัสลูกค้า",
  salesman: "ค้นหาพนักงานขาย",
  broker: "ค้นหาผู้แนะนำ / นายหน้า",
  chassis: "ค้นหาเลขตัวถัง / รถยนต์ในคลัง",
  model: "ค้นหาแบบรุ่นรถยนต์",
  color: "ค้นหาสีรถยนต์",
  finance: "ค้นหาบริษัทไฟแนนซ์ / ลีสซิ่ง",
  accessory: "ค้นหาของแถม / อุปกรณ์ตกแต่ง",
  compulsory_ins: "ค้นหาบริษัท พ.ร.บ.",
  voluntary_ins: "ค้นหาบริษัทประกันภัยรถยนต์",
}

export function Crm210LookupModal({
  kind,
  companyCode,
  onClose,
  onSelectCustomer,
  onSelectSalesman,
  onSelectBroker,
  onSelectChassis,
  onSelectModel,
  onSelectColor,
  onSelectFinance,
  onSelectAccessory,
  onSelectCompulsoryIns,
  onSelectVoluntaryIns,
}: Crm210LookupModalProps) {
  const [search, setSearch] = useState("")
  const [customerGroup, setCustomerGroup] = useState<"ALL" | "1" | "2">("ALL")
  const [loading, setLoading] = useState(false)
  const [rows, setRows] = useState<any[]>([])

  useEffect(() => {
    if (!kind) return
    setSearch("")
    setCustomerGroup("ALL")
    setRows([])
  }, [kind])

  useEffect(() => {
    if (!kind) return
    const timer = setTimeout(async () => {
      setLoading(true)
      try {
        const q = encodeURIComponent(search.trim())
        let url = ""
        if (kind === "customer") {
          url = `/api/car/lookups/customers?search=${q}&customer_group=${customerGroup}&limit=80`
        } else if (kind === "salesman") {
          url = `/api/car/lookups/salesmen?search=${q}&company=${encodeURIComponent(companyCode)}`
        } else if (kind === "chassis") {
          url = `/api/car/lookups/chassis?search=${q}&limit=80`
        } else if (kind === "model") {
          url = `/api/car/lookups/models?search=${q}`
        } else if (kind === "color") {
          url = `/api/car/lookups/colors?search=${q}`
        } else if (
          kind === "finance" ||
          kind === "broker" ||
          kind === "compulsory_ins" ||
          kind === "voluntary_ins"
        ) {
          url = `/api/car/lookups/finance-companies?search=${q}`
        } else if (kind === "accessory") {
          url = `/api/car/lookups/accessories-items?search=${q}`
        }
        if (url) {
          const res = await fetch(url)
          if (res.ok) {
            const data = await res.json()
            setRows(Array.isArray(data) ? data : [])
          }
        }
      } catch {
        setRows([])
      } finally {
        setLoading(false)
      }
    }, 150)
    return () => clearTimeout(timer)
  }, [kind, search, customerGroup, companyCode])

  if (!kind) return null

  const handleSelect = (r: any) => {
    if (kind === "customer") onSelectCustomer(r)
    else if (kind === "salesman") onSelectSalesman(r)
    else if (kind === "broker") onSelectBroker(r)
    else if (kind === "chassis") onSelectChassis(r)
    else if (kind === "model") onSelectModel(r)
    else if (kind === "color") onSelectColor(r)
    else if (kind === "finance") onSelectFinance(r)
    else if (kind === "accessory") onSelectAccessory(r)
    else if (kind === "compulsory_ins") onSelectCompulsoryIns(r)
    else if (kind === "voluntary_ins") onSelectVoluntaryIns(r)
    onClose()
  }

  return (
    <Dialog open={!!kind} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-3xl p-0 overflow-hidden gap-0">
        <DialogHeader className="bg-blue-900 text-white px-4 py-2.5">
          <DialogTitle className="text-sm font-bold">{TITLE_MAP[kind]}</DialogTitle>
        </DialogHeader>

        <div className="p-3 space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <Input
                autoFocus
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="พิมพ์รหัสหรือชื่อเพื่อกรองทันที..."
                className="h-8 pl-8 text-xs"
              />
            </div>

            {kind === "customer" && (
              <div className="flex items-center gap-1 text-xs">
                {(
                  [
                    ["ALL", "ทั้งหมด"],
                    ["1", "1 — บุคคลธรรมดา"],
                    ["2", "2 — บริษัท / นิติบุคคล"],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setCustomerGroup(val)}
                    className={`px-2.5 py-1 rounded border text-xs font-semibold ${
                      customerGroup === val
                        ? "bg-blue-900 text-white border-blue-900"
                        : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="border rounded-md max-h-[360px] overflow-auto">
            <Table className="w-full text-xs">
              <TableHeader className="bg-slate-100 dark:bg-slate-800 sticky top-0 z-10">
                <TableRow>
                  <TableHead className="py-1.5 px-2 font-bold w-32">รหัส</TableHead>
                  <TableHead className="py-1.5 px-2 font-bold">รายละเอียด</TableHead>
                  {kind === "chassis" && (
                    <>
                      <TableHead className="py-1.5 px-2 font-bold">เลขเครื่อง</TableHead>
                      <TableHead className="py-1.5 px-2 font-bold">สี / คลัง</TableHead>
                    </>
                  )}
                  {kind === "customer" && (
                    <TableHead className="py-1.5 px-2 font-bold w-28">ประเภท</TableHead>
                  )}
                  {kind === "accessory" && (
                    <TableHead className="py-1.5 px-2 font-bold text-right w-24">ราคา</TableHead>
                  )}
                  <TableHead className="py-1.5 px-2 font-bold text-center w-20">เลือก</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center py-6 text-slate-400">
                      กำลังค้นหาข้อมูล...
                    </TableCell>
                  </TableRow>
                ) : rows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center py-6 text-slate-400">
                      ไม่พบข้อมูลที่ตรงกับคำค้นหา
                    </TableCell>
                  </TableRow>
                ) : (
                  rows.map((r, i) => {
                    const code =
                      r.code_formatted ||
                      r.frame_no ||
                      r.item_code ||
                      r.code ||
                      ""
                    const name =
                      r.name ||
                      r.item_name ||
                      r.item_name_thai ||
                      r.item_name_eng ||
                      ""
                    return (
                      <TableRow
                        key={i}
                        onDoubleClick={() => handleSelect(r)}
                        className="hover:bg-blue-50/70 dark:hover:bg-slate-800/70 cursor-pointer"
                      >
                        <TableCell className="py-1.5 px-2 font-mono font-semibold text-blue-700 dark:text-blue-300">
                          {code}
                        </TableCell>
                        <TableCell className="py-1.5 px-2">{name}</TableCell>
                        {kind === "chassis" && (
                          <>
                            <TableCell className="py-1.5 px-2 font-mono">{r.engine_no || "-"}</TableCell>
                            <TableCell className="py-1.5 px-2">
                              {r.color_name || r.color_code} ({r.current_whs})
                            </TableCell>
                          </>
                        )}
                        {kind === "customer" && (
                          <TableCell className="py-1.5 px-2">
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[11px]">
                              {r.customer_type === "2" ? "นิติบุคคล" : "บุคคล"}
                            </span>
                          </TableCell>
                        )}
                        {kind === "accessory" && (
                          <TableCell className="py-1.5 px-2 text-right font-mono">
                            {formatCurrency(r.unit_price || 0)}
                          </TableCell>
                        )}
                        <TableCell className="py-1.5 px-2 text-center">
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => handleSelect(r)}
                            className="h-6 px-2.5 text-[11px] bg-emerald-600 hover:bg-emerald-700 text-white"
                          >
                            เลือก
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

interface CancelConfirmModalProps {
  orderNo: number | null
  loading: boolean
  error: string
  onClose: () => void
  onConfirm: () => void
}

export function Crm210CancelModal({
  orderNo,
  loading,
  error,
  onClose,
  onConfirm,
}: CancelConfirmModalProps) {
  if (orderNo === null) return null
  return (
    <Dialog open={orderNo !== null} onOpenChange={(open) => !open && !loading && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-rose-700 dark:text-rose-400 text-sm">
            <AlertTriangle className="w-5 h-5" />
            ยืนยันการยกเลิกใบขอซื้อรถยนต์
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-3 text-xs text-slate-700 dark:text-slate-300">
          <p>
            คุณต้องการยกเลิกใบขอซื้อรถยนต์เลขที่{" "}
            <strong className="font-mono text-rose-700 dark:text-rose-400">
              {String(orderNo).padStart(6, "0")}
            </strong>{" "}
            ใช่หรือไม่? ระบบจะเปลี่ยนสถานะเอกสารเป็นยกเลิกและปลดล็อกเลขตัวถังกลับเข้าคลัง
          </p>
          {error && (
            <div className="rounded border border-rose-300 bg-rose-50 px-3 py-2 text-rose-700 font-semibold">
              {error}
            </div>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={loading}>
              ปิดหน้าต่าง
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={onConfirm}
              disabled={loading}
              className="bg-rose-600 hover:bg-rose-700 text-white"
            >
              {loading ? "กำลังยกเลิก..." : "ยืนยันยกเลิกเอกสาร"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
