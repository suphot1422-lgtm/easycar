"use client"

import React, { useEffect, useMemo, useState } from "react"
import { AlertCircle, AlertTriangle, Check, Search, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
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
import {
  Arm150DocumentSummary,
  Arm150LookupKind,
  ChassisLookupItem,
  LookupOption,
  OpenInvoiceLookupItem,
  PartyLookupItem,
  ProductLookupItem,
  ebcdicCodeCompare,
} from "./types"

interface Arm150LookupModalProps {
  open: boolean
  kind: Arm150LookupKind | null
  onClose: () => void
  apiPrefix?: string
  companyCode?: string
  branchCode?: string
  warehouseCode?: string
  customerType?: string
  customerCode?: string
  chassisNo?: string
  companies?: LookupOption[]
  branches?: LookupOption[]
  parties: PartyLookupItem[]
  referParties: PartyLookupItem[]
  salesmen: LookupOption[]
  departments: LookupOption[]
  warehouses: LookupOption[]
  colors: LookupOption[]
  products: ProductLookupItem[]
  chassisList: ChassisLookupItem[]
  refInvoices: OpenInvoiceLookupItem[]
  documents: Arm150DocumentSummary[]
  onSelectParty: (p: PartyLookupItem, isRefer: boolean) => void
  onSelectOption: (kind: Arm150LookupKind, opt: LookupOption) => void
  onSelectProduct: (p: ProductLookupItem) => void
  onSelectChassis: (c: ChassisLookupItem) => void
  onSelectRefInvoice: (inv: OpenInvoiceLookupItem) => void
  onSelectDocument: (doc: Arm150DocumentSummary) => void
}

const LOOKUP_TITLES: Record<Arm150LookupKind, string> = {
  COMPANY: "ค้นหารหัสบริษัท",
  BRANCH: "ค้นหารหัสสาขา",
  FILTER_DEPARTMENT: "ค้นหารหัสแผนก",
  CUSTOMER: "ค้นหาและเลือกรหัสลูกค้า",
  REFER_CUSTOMER: "ค้นหาและเลือกรหัสลูกค้าอ้างอิงออกใบกำกับภาษี",
  SALESMAN: "ค้นหารหัสพนักงานขาย",
  DEPARTMENT: "ค้นหารหัสแผนก",
  WAREHOUSE: "ค้นหารหัสคลังสินค้า",
  CHASSIS_CODE: "ค้นหาเลขตัวถังรถยนต์ (เรียงตามเลขตัวถัง)",
  CHASSIS_NAME: "ค้นหารุ่นรถยนต์และเลขตัวถัง (เรียงตามชื่อรุ่น)",
  PRODUCT_CODE: "ค้นหารหัสสินค้า (เรียงตามรหัสสินค้า)",
  PRODUCT_NAME: "ค้นหาชื่อสินค้า (เรียงตามชื่อสินค้า)",
  COLOR_CODE: "ค้นหารหัสสีสินค้า",
  COLOR_NAME: "ค้นหาชื่อสีสินค้า",
  REF_INVOICE: "เลือกใบกำกับภาษีเดิมเพื่อดึงรายการอ้างอิง",
  RETRIEVE_DOC: "ค้นหาและดึงเอกสารใบลดหนี้ / ใบเพิ่มหนี้",
}

export function Arm150LookupModal(props: Arm150LookupModalProps) {
  const {
    open,
    kind,
    onClose,
    apiPrefix = "/api/v1/billing/arm150",
    companyCode = "99",
    branchCode = "00",
    warehouseCode = "",
    customerType = "2",
    customerCode = "",
    chassisNo = "",
    companies = [],
    branches = [],
    parties,
    referParties,
    salesmen,
    departments,
    warehouses,
    colors,
    products,
    chassisList,
    refInvoices,
    documents,
    onSelectParty,
    onSelectOption,
    onSelectProduct,
    onSelectChassis,
    onSelectRefInvoice,
    onSelectDocument,
  } = props

  const [kw, setKw] = useState("")
  const [customerGroupFilter, setCustomerGroupFilter] = useState<"ALL" | "1" | "2">("ALL")
  const [searching, setSearching] = useState(false)
  const [liveParties, setLiveParties] = useState<PartyLookupItem[] | null>(null)
  const [liveProducts, setLiveProducts] = useState<ProductLookupItem[] | null>(null)
  const [liveChassis, setLiveChassis] = useState<ChassisLookupItem[] | null>(null)
  const [liveColors, setLiveColors] = useState<LookupOption[] | null>(null)
  const [liveInvoices, setLiveInvoices] = useState<OpenInvoiceLookupItem[] | null>(null)
  const [liveDocs, setLiveDocs] = useState<Arm150DocumentSummary[] | null>(null)
  const q = kw.trim().toLowerCase()

  useEffect(() => {
    if (!open) {
      setKw("")
      setCustomerGroupFilter("ALL")
      setLiveParties(null)
      setLiveProducts(null)
      setLiveChassis(null)
      setLiveColors(null)
      setLiveInvoices(null)
      setLiveDocs(null)
    }
  }, [open, kind])

  useEffect(() => {
    if (!open || !kind) return
    const qStr = kw.trim()
    let cancelled = false
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      const serverKinds = [
        "CUSTOMER",
        "REFER_CUSTOMER",
        "PRODUCT_CODE",
        "PRODUCT_NAME",
        "CHASSIS_CODE",
        "CHASSIS_NAME",
        "COLOR_CODE",
        "COLOR_NAME",
        "REF_INVOICE",
        "RETRIEVE_DOC",
      ]
      if (!serverKinds.includes(kind)) return
      setSearching(true)
      try {
        if (kind === "CUSTOMER" || kind === "REFER_CUSTOMER") {
          const res = await fetch(`/api/v1/general-sales/lookups/customers?limit=500`, { signal: controller.signal })
          if (res.ok && !cancelled) {
            const raw = await res.json()
            const arr = Array.isArray(raw) ? raw : raw.records || raw.items || []
            const mapped: PartyLookupItem[] = arr.map((c: Record<string, unknown>) => ({
              code: String(c.customer_code || "").trim(),
              customer_type: String(c.customer_group || (String(c.customer_code || "").startsWith("1") ? "1" : "2")),
              name: String(c.customer_name || "").trim(),
              addr1: String(c.address1 || "").trim(),
              addr2: String(c.address2 || "").trim(),
              tax_id: String(c.tax_id || "").trim(),
              branch_label: String(c.customer_group_label || (String(c.customer_code || "").startsWith("1") ? "บุคคลธรรมดา" : "บริษัท / นิติบุคคล")),
              credit_days: Number(c.credit_days ?? 30),
              department_code: String(c.department_code || ""),
            }))
            if (!cancelled) setLiveParties(mapped)
          }
        } else if (kind === "PRODUCT_CODE" || kind === "PRODUCT_NAME") {
          const sb = kind === "PRODUCT_NAME" ? "name" : "code"
          const res = await fetch(`${apiPrefix}/lookups/products?company_code=${encodeURIComponent(companyCode)}&warehouse_code=${encodeURIComponent(warehouseCode)}&search_by=${sb}&q=${encodeURIComponent(qStr)}&limit=120`, { signal: controller.signal })
          if (res.ok && !cancelled) setLiveProducts((await res.json()).records || [])
        } else if (kind === "CHASSIS_CODE" || kind === "CHASSIS_NAME") {
          const sb = kind === "CHASSIS_NAME" ? "name" : "code"
          const res = await fetch(`${apiPrefix}/lookups/chassis?company_code=${encodeURIComponent(companyCode)}&branch_code=${encodeURIComponent(branchCode)}&search_by=${sb}&q=${encodeURIComponent(qStr)}&limit=100`, { signal: controller.signal })
          if (res.ok && !cancelled) setLiveChassis((await res.json()).records || [])
        } else if (kind === "COLOR_CODE" || kind === "COLOR_NAME") {
          const sb = kind === "COLOR_NAME" ? "name" : "code"
          const res = await fetch(`${apiPrefix}/lookups/colors?search_by=${sb}&q=${encodeURIComponent(qStr)}&limit=120`, { signal: controller.signal })
          if (res.ok && !cancelled) setLiveColors((await res.json()).records || [])
        } else if (kind === "REF_INVOICE") {
          const res = await fetch(`${apiPrefix}/lookups/open-invoices?company_code=${encodeURIComponent(companyCode)}&branch_code=${encodeURIComponent(branchCode)}&customer_code=${encodeURIComponent(customerCode)}&chassis_no=${encodeURIComponent(chassisNo)}&include_settled=true&q=${encodeURIComponent(qStr)}&limit=120`, { signal: controller.signal })
          if (res.ok && !cancelled) setLiveInvoices((await res.json()).records || [])
        } else if (kind === "RETRIEVE_DOC") {
          const res = await fetch(`${apiPrefix}/documents?company_code=${encodeURIComponent(companyCode)}&branch_code=ALL&q=${encodeURIComponent(qStr)}&limit=100`, { signal: controller.signal })
          if (res.ok && !cancelled) setLiveDocs((await res.json()).records || [])
        }
      } catch {
        // fallback to preloaded list or aborted request
      } finally {
        if (!cancelled) setSearching(false)
      }
    }, 200)
    return () => {
      cancelled = true
      controller.abort()
      clearTimeout(timer)
    }
  }, [open, kind, kw, apiPrefix, companyCode, branchCode, warehouseCode, customerType, customerCode, chassisNo])

  const productSrc = liveProducts ?? products
  const filteredProducts = useMemo(() => {
    const list = productSrc.filter(
      (p) => !q || p.product_code.toLowerCase().includes(q) || p.name.toLowerCase().includes(q)
    )
    if (kind === "PRODUCT_NAME") {
      return [...list].sort((a, b) => a.name.localeCompare(b.name, "th"))
    }
    return [...list].sort((a, b) => ebcdicCodeCompare(a.product_code, b.product_code))
  }, [productSrc, q, kind])

  const chassisSrc = liveChassis ?? chassisList
  const filteredChassis = useMemo(() => {
    const seen = new Set<string>()
    const deduped: ChassisLookupItem[] = []
    for (const c of chassisSrc) {
      const key = (c.chassis_no || "").trim()
      if (!key || seen.has(key)) continue
      seen.add(key)
      deduped.push(c)
    }
    const list = deduped.filter(
      (c) =>
        !q ||
        (c.chassis_no || "").toLowerCase().includes(q) ||
        (c.engine_no || "").toLowerCase().includes(q) ||
        (c.model_name || "").toLowerCase().includes(q) ||
        (c.customer_code || "").toLowerCase().includes(q) ||
        (c.customer_name || "").toLowerCase().includes(q)
    )
    if (kind === "CHASSIS_NAME") {
      return [...list].sort((a, b) => (a.model_name || "").localeCompare(b.model_name || "", "th"))
    }
    return [...list].sort((a, b) => ebcdicCodeCompare(a.chassis_no || "", b.chassis_no || ""))
  }, [chassisSrc, q, kind])

  if (!kind) return null

  const isCustomerKind = kind === "CUSTOMER" || kind === "REFER_CUSTOMER"
  const activeParties = liveParties ?? (kind === "REFER_CUSTOMER" ? referParties : parties)
  const filteredCustomers = activeParties.filter((p) => {
    const grp = p.code.startsWith("1") ? "1" : p.code.startsWith("2") ? "2" : p.customer_type || ""
    if (customerGroupFilter !== "ALL" && grp !== customerGroupFilter) return false
    if (!q) return true
    const cleanQ = q.replace(/-/g, "")
    return (
      p.code.toLowerCase().includes(cleanQ) ||
      p.name.toLowerCase().includes(q)
    )
  })
  const formatCustHyphen = (code: string) =>
    code.length >= 2 && !code.includes("-") ? `${code[0]}-${code.slice(1)}` : code

  const activeInvoices = liveInvoices ?? refInvoices
  const activeDocs = liveDocs ?? documents
  const optionSource =
    kind === "COMPANY"
      ? companies
      : kind === "BRANCH"
        ? branches
        : kind === "SALESMAN"
          ? salesmen
          : kind === "DEPARTMENT" || kind === "FILTER_DEPARTMENT"
            ? departments
            : kind === "WAREHOUSE"
              ? warehouses
              : liveColors ?? colors

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent showClose={false} className={isCustomerKind ? "sm:max-w-3xl p-0 overflow-hidden" : "max-w-3xl p-4"}>
        {isCustomerKind ? (
          <div className="flex items-center justify-between px-4 py-2.5 bg-slate-900 text-white">
            <span className="text-sm font-bold">{LOOKUP_TITLES[kind]}</span>
            <button type="button" onClick={onClose} className="p-1 rounded hover:bg-slate-800 text-slate-300 hover:text-white">
              <X className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <DialogHeader>
            <DialogTitle className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {LOOKUP_TITLES[kind]}
            </DialogTitle>
          </DialogHeader>
        )}

        <div className={isCustomerKind ? "p-3.5 space-y-2.5" : "space-y-2.5"}>
          {isCustomerKind && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-slate-500 font-medium mr-1">ประเภทลูกค้า:</span>
              {([
                { k: "ALL", label: "ทั้งหมด" },
                { k: "1", label: "1 — บุคคลธรรมดา" },
                { k: "2", label: "2 — บริษัท / นิติบุคคล" },
              ] as const).map((g) => (
                <button
                  key={g.k}
                  type="button"
                  onClick={() => setCustomerGroupFilter(g.k)}
                  className={`px-2.5 py-1 rounded text-xs font-semibold border transition-colors ${
                    customerGroupFilter === g.k
                      ? "bg-emerald-600 text-white border-emerald-600"
                      : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {g.label}
                </button>
              ))}
            </div>
          )}

          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-2.5 top-2" />
              <Input
                value={kw}
                autoFocus
                onChange={(e) => setKw(e.target.value)}
                className="h-8 pl-8 text-xs border-emerald-400 focus-visible:ring-emerald-500"
              />
            </div>
            {isCustomerKind ? (
              <span className="text-xs font-medium text-slate-500 shrink-0">
                {searching ? "กำลังโหลด..." : `${filteredCustomers.length} รายการ`}
              </span>
            ) : (
              <>
                <Button type="button" variant="outline" size="sm" onClick={() => setKw("")} className="h-8 text-xs">
                  ล้างคำค้น
                </Button>
                {searching && <span className="text-[11px] text-slate-500 shrink-0">กำลังค้นหา...</span>}
              </>
            )}
          </div>

          <div className="max-h-[380px] overflow-y-auto rounded border border-slate-200 dark:border-slate-800">
            {isCustomerKind && (
              <Table>
                <TableHeader className="bg-slate-50 dark:bg-slate-800/80 sticky top-0">
                  <TableRow className="h-8">
                    <TableHead className="h-8 py-1 px-2.5 text-[11px] w-28 font-semibold">รหัสลูกค้า</TableHead>
                    <TableHead className="h-8 py-1 px-2.5 text-[11px] font-semibold">ชื่อลูกค้า</TableHead>
                    <TableHead className="h-8 py-1 px-2.5 text-[11px] w-36 font-semibold">ประเภท</TableHead>
                    <TableHead className="h-8 py-1 px-2.5 text-[11px] w-20 text-right font-semibold">เครดิต</TableHead>
                    <TableHead className="h-8 py-1 px-2.5 text-[11px] w-16 text-center font-semibold">เลือก</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredCustomers.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center py-8 text-xs text-muted-foreground">
                        ไม่พบรายชื่อลูกค้าที่ค้นหา
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredCustomers.slice(0, 200).map((p) => {
                      const grp = p.code.startsWith("1") ? "1" : p.code.startsWith("2") ? "2" : ""
                      const grpLabel = grp === "1" ? "บุคคลธรรมดา" : grp === "2" ? "บริษัท / นิติบุคคล" : p.branch_label || "-"
                      return (
                        <TableRow
                          key={p.code}
                          onClick={() => {
                            onSelectParty(p, kind === "REFER_CUSTOMER")
                            onClose()
                          }}
                          className="h-8 border-b hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer"
                        >
                          <TableCell className="h-8 py-1 px-2.5 text-xs font-mono font-bold text-blue-700 dark:text-blue-400">
                            {formatCustHyphen(p.code)}
                          </TableCell>
                          <TableCell className="h-8 py-1 px-2.5 text-xs font-medium text-slate-900 dark:text-slate-100">
                            {p.name}
                          </TableCell>
                          <TableCell className="h-8 py-1 px-2.5">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold ${
                                grp === "2"
                                  ? "bg-amber-50 text-amber-800 border border-amber-200"
                                  : grp === "1"
                                    ? "bg-sky-50 text-sky-800 border border-sky-200"
                                    : "text-slate-500"
                              }`}
                            >
                              {grpLabel}
                            </span>
                          </TableCell>
                          <TableCell className="h-8 py-1 px-2.5 text-right text-xs font-mono text-slate-700">
                            {p.credit_days ?? 0} วัน
                          </TableCell>
                          <TableCell className="h-8 py-1 px-2.5 text-center">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                onSelectParty(p, kind === "REFER_CUSTOMER")
                                onClose()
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
            )}

          {(kind === "COMPANY" ||
            kind === "BRANCH" ||
            kind === "FILTER_DEPARTMENT" ||
            kind === "SALESMAN" ||
            kind === "DEPARTMENT" ||
            kind === "WAREHOUSE" ||
            kind === "COLOR_CODE" ||
            kind === "COLOR_NAME") && (
              <Table>
                <TableHeader className="bg-slate-50 dark:bg-slate-800/80 sticky top-0">
                  <TableRow>
                    <TableHead className="w-28 text-xs font-bold">รหัส</TableHead>
                    <TableHead className="text-xs font-bold">คำอธิบาย</TableHead>
                    <TableHead className="w-20 text-center text-xs font-bold">เลือก</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {optionSource
                    .filter((o) => !q || o.code.toLowerCase().includes(q) || o.name.toLowerCase().includes(q))
                    .slice(0, 500)
                    .map((o) => (
                      <TableRow
                        key={o.code}
                        onDoubleClick={() => {
                          onSelectOption(kind, o)
                          onClose()
                        }}
                        className="cursor-pointer hover:bg-rose-50/50"
                      >
                        <TableCell className="text-xs font-mono font-bold">{o.code}</TableCell>
                        <TableCell className="text-xs">{o.name}</TableCell>
                        <TableCell className="text-center">
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => {
                              onSelectOption(kind, o)
                              onClose()
                            }}
                            className="h-6 px-2 text-[11px] bg-rose-600 hover:bg-rose-700 text-white"
                          >
                            เลือก
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                </TableBody>
              </Table>
            )}

          {(kind === "PRODUCT_CODE" || kind === "PRODUCT_NAME") && (
            <Table>
              <TableHeader className="bg-slate-50 dark:bg-slate-800/80 sticky top-0">
                <TableRow>
                  <TableHead className="w-36 text-xs font-bold">รหัสสินค้า</TableHead>
                  <TableHead className="text-xs font-bold">ชื่อสินค้า</TableHead>
                  <TableHead className="w-20 text-center text-xs font-bold">หน่วย</TableHead>
                  <TableHead className="w-24 text-right text-xs font-bold">คงเหลือ</TableHead>
                  <TableHead className="w-28 text-right text-xs font-bold">ราคาก่อน VAT</TableHead>
                  <TableHead className="w-20 text-center text-xs font-bold">เลือก</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredProducts.slice(0, 120).map((p) => (
                  <TableRow
                    key={p.product_code}
                    onDoubleClick={() => {
                      onSelectProduct(p)
                      onClose()
                    }}
                    className="cursor-pointer hover:bg-rose-50/50"
                  >
                    <TableCell className="text-xs font-mono font-bold">{p.product_code}</TableCell>
                    <TableCell className="text-xs">{p.name}</TableCell>
                    <TableCell className="text-center text-xs">{p.unit_major || "-"}</TableCell>
                    <TableCell className="text-right text-xs font-mono">
                      {p.on_hand_major}/{p.on_hand_minor}
                    </TableCell>
                    <TableCell className="text-right text-xs font-mono">
                      {formatCurrency(p.unit_price_major)}
                    </TableCell>
                    <TableCell className="text-center">
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => {
                          onSelectProduct(p)
                          onClose()
                        }}
                        className="h-6 px-2 text-[11px] bg-rose-600 hover:bg-rose-700 text-white"
                      >
                        เลือก
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}

          {(kind === "CHASSIS_CODE" || kind === "CHASSIS_NAME") && (
            <Table>
              <TableHeader className="bg-slate-50 dark:bg-slate-800/80 sticky top-0">
                <TableRow>
                  <TableHead className="w-40 text-xs font-bold">เลขตัวถัง</TableHead>
                  <TableHead className="w-32 text-xs font-bold">เลขเครื่อง</TableHead>
                  <TableHead className="text-xs font-bold">รุ่นรถ / ลูกค้า</TableHead>
                  <TableHead className="w-20 text-center text-xs font-bold">เลือก</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredChassis.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center py-8 text-xs text-muted-foreground">
                      ไม่พบข้อมูลเลขตัวถังที่ค้นหา
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredChassis.slice(0, 100).map((c, idx) => (
                    <TableRow
                      key={`${c.chassis_no}-${idx}`}
                      onDoubleClick={() => {
                        onSelectChassis(c)
                        onClose()
                      }}
                      className="cursor-pointer hover:bg-rose-50/50"
                    >
                      <TableCell className="text-xs font-mono font-bold">{c.chassis_no}</TableCell>
                      <TableCell className="text-xs font-mono">{c.engine_no}</TableCell>
                      <TableCell className="text-xs">
                        <div className="font-semibold">{c.model_name}</div>
                        {c.customer_name && <div className="text-[11px] text-slate-500">{c.customer_code} — {c.customer_name}</div>}
                      </TableCell>
                      <TableCell className="text-center">
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => {
                            onSelectChassis(c)
                            onClose()
                          }}
                          className="h-6 px-2 text-[11px] bg-rose-600 hover:bg-rose-700 text-white"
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

          {kind === "REF_INVOICE" && (
            <Table>
              <TableHeader className="bg-slate-50 dark:bg-slate-800/80 sticky top-0">
                <TableRow>
                  <TableHead className="w-20 text-center text-xs font-bold">ประเภท</TableHead>
                  <TableHead className="w-32 text-xs font-bold">เลขที่ใบกำกับ</TableHead>
                  <TableHead className="w-24 text-center text-xs font-bold">วันที่</TableHead>
                  <TableHead className="text-xs font-bold">ลูกหนี้</TableHead>
                  <TableHead className="w-28 text-right text-xs font-bold">ยอดใบกำกับ</TableHead>
                  <TableHead className="w-28 text-right text-xs font-bold">คงเหลือ</TableHead>
                  <TableHead className="w-20 text-center text-xs font-bold">ดึงข้อมูล</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {activeInvoices
                  .filter(
                    (iv) =>
                      !q ||
                      iv.invoice_no.toLowerCase().includes(q) ||
                      iv.customer_code.toLowerCase().includes(q) ||
                      iv.customer_name.toLowerCase().includes(q)
                  )
                  .slice(0, 120)
                  .map((iv, idx) => (
                    <TableRow
                      key={`${iv.invoice_doc_code}-${iv.invoice_no}-${idx}`}
                      onDoubleClick={() => {
                        onSelectRefInvoice(iv)
                        onClose()
                      }}
                      className="cursor-pointer hover:bg-rose-50/50"
                    >
                      <TableCell className="text-center text-xs font-mono">{iv.invoice_doc_code}</TableCell>
                      <TableCell className="text-xs font-mono font-bold">{iv.invoice_no}</TableCell>
                      <TableCell className="text-center text-xs font-mono">{iv.invoice_date}</TableCell>
                      <TableCell className="text-xs">
                        {iv.customer_code} — {iv.customer_name}
                      </TableCell>
                      <TableCell className="text-right text-xs font-mono">{formatCurrency(iv.invoice_amount)}</TableCell>
                      <TableCell className="text-right text-xs font-mono font-bold">
                        {formatCurrency(iv.open_balance)}
                      </TableCell>
                      <TableCell className="text-center">
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => {
                            onSelectRefInvoice(iv)
                            onClose()
                          }}
                          className="h-6 px-2 text-[11px] bg-rose-600 hover:bg-rose-700 text-white"
                        >
                          ดึงข้อมูล
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
              </TableBody>
            </Table>
          )}

          {kind === "RETRIEVE_DOC" && (
            <Table>
              <TableHeader className="bg-slate-50 dark:bg-slate-800/80 sticky top-0">
                <TableRow>
                  <TableHead className="w-20 text-center text-xs font-bold">สถานะ</TableHead>
                  <TableHead className="w-40 text-xs font-bold">ประเภทเอกสาร</TableHead>
                  <TableHead className="w-24 text-xs font-bold">เลขที่</TableHead>
                  <TableHead className="w-24 text-center text-xs font-bold">วันที่</TableHead>
                  <TableHead className="text-xs font-bold">ลูกหนี้</TableHead>
                  <TableHead className="w-28 text-right text-xs font-bold">ยอดสุทธิ</TableHead>
                  <TableHead className="w-20 text-center text-xs font-bold">เปิดดู</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {activeDocs
                  .filter(
                    (d) =>
                      !q ||
                      d.doc_no.toLowerCase().includes(q) ||
                      d.customer_code.toLowerCase().includes(q) ||
                      d.customer_name.toLowerCase().includes(q)
                  )
                  .slice(0, 100)
                  .map((d) => (
                    <TableRow
                      key={`${d.year}-${d.doc_code}-${d.doc_no}`}
                      onDoubleClick={() => {
                        onSelectDocument(d)
                        onClose()
                      }}
                      className="cursor-pointer hover:bg-rose-50/50"
                    >
                      <TableCell className="text-center text-xs font-bold">
                        {d.status === "I" ? "ยกเลิก" : "ปกติ"}
                      </TableCell>
                      <TableCell className="text-xs">{d.doc_type_desc}</TableCell>
                      <TableCell className="text-xs font-mono font-bold">{d.doc_no}</TableCell>
                      <TableCell className="text-center text-xs font-mono">{d.doc_date}</TableCell>
                      <TableCell className="text-xs">{d.customer_code} — {d.customer_name}</TableCell>
                      <TableCell className="text-right text-xs font-mono font-bold">
                        {formatCurrency(d.total_amount)}
                      </TableCell>
                      <TableCell className="text-center">
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => {
                            onSelectDocument(d)
                            onClose()
                          }}
                          className="h-6 px-2 text-[11px] bg-rose-600 hover:bg-rose-700 text-white"
                        >
                          เปิด
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
              </TableBody>
            </Table>
          )}
        </div>
        </div>

        <DialogFooter className={isCustomerKind ? "px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 flex items-center justify-between sm:justify-between" : undefined}>
          {isCustomerKind && (
            <span className="text-[11px] text-slate-500">คลิกที่แถวรายการเพื่อเลือกข้อมูลเข้าสู่แบบฟอร์ม</span>
          )}
          <Button type="button" variant="outline" size="sm" onClick={onClose} className="h-8 text-xs font-bold">
            {isCustomerKind ? "ปิดหน้าต่าง (F12)" : "ปิดหน้าต่าง"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

interface Arm150CancelDialogProps {
  open: boolean
  onClose: () => void
  docNo: string
  docTypeDesc: string
  customerName: string
  totalAmount: number
  cancelling: boolean
  cancelError?: string
  onConfirm: (reason: string) => void
}

export function Arm150CancelDialog(props: Arm150CancelDialogProps) {
  const { open, onClose, docNo, docTypeDesc, customerName, totalAmount, cancelling, cancelError, onConfirm } = props
  const [reason, setReason] = useState("ยกเลิกเอกสารและคืนยอดสต็อก/ลูกหนี้")

  return (
    <Dialog open={open} onOpenChange={(v) => !v && !cancelling && onClose()}>
      <DialogContent showClose={false} className="max-w-md p-5">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base font-bold text-rose-700 dark:text-rose-400">
            <AlertTriangle className="w-5 h-5" />
            ยืนยันการยกเลิกเอกสาร
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-3 text-xs text-slate-700 dark:text-slate-300">
          {cancelError && (
            <div className="rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{cancelError}</span>
            </div>
          )}
          <div className="rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50/70 dark:bg-rose-950/40 p-3 space-y-1">
            <div>ประเภทเอกสาร: <strong>{docTypeDesc}</strong></div>
            <div>เลขที่เอกสาร: <strong className="font-mono">{docNo}</strong></div>
            <div>ลูกหนี้: <strong>{customerName}</strong></div>
            <div>จำนวนเงินสุทธิ: <strong className="font-mono">{formatCurrency(totalAmount)} บาท</strong></div>
          </div>
          <p className="text-slate-600 dark:text-slate-400">
            เมื่อยืนยันการยกเลิก ระบบจะเปลี่ยนสถานะเอกสารเป็นยกเลิก คืนยอดเคลื่อนไหวสินค้าในคลัง คืนยอดหนี้คงค้างของใบกำกับที่ตัดไว้ และปรับปรุงทะเบียนภาษีขายและบัญชีแยกประเภทให้อัตโนมัติ
          </p>
          <div>
            <label className="block text-[11px] font-semibold mb-1">ระบุเหตุผลการยกเลิก</label>
            <Input
              value={reason}
              disabled={cancelling}
              onChange={(e) => setReason(e.target.value)}
              className="h-8 text-xs"
            />
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" size="sm" disabled={cancelling} onClick={onClose} className="h-8 text-xs">
            ย้อนกลับ
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={cancelling}
            onClick={() => onConfirm(reason)}
            className="h-8 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold"
          >
            {cancelling ? "กำลังยกเลิกเอกสาร..." : "ยืนยันยกเลิกเอกสาร"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
