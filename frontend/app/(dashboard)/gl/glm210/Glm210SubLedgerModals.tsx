"use client"

import React, { useCallback, useEffect, useState } from "react"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { AlertCircle, Check } from "lucide-react"
import { Button } from "@/components/ui/button"
import { GL_API_BASE } from "../_shared/glUtils"
import { GlAccountLookupModal } from "../_shared/GlLookupModals"
import {
  GlCustomerLookupModal,
  GlVendorLookupModal,
} from "../_shared/GlLinkingLookups"
import { Glm210PurchaseSalesSection } from "./Glm210PurchaseSalesSection"
import { Glm210AssetSection, calcAssetEndDateDmy } from "./Glm210AssetSection"
import { Glm210WhtSection } from "./Glm210WhtSection"
import { Glm210PrepaidSection } from "./Glm210PrepaidSection"
import {
  Glm210AssetItem,
  Glm210LineForm,
  Glm210PartnerInfo,
  Glm210PrepaidItem,
  Glm210PurchaseSalesItem,
  Glm210SubLedgerMeta,
  Glm210SubLedgerPayload,
  SubLedgerLinkType,
} from "./types"

interface Glm210SubLedgerModalsProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  line: Glm210LineForm | null
  initialLinkType?: SubLedgerLinkType | null
  companyCode: string
  branchCode: string
  year?: number
  period?: number
  docCode?: string
  docNo?: number
  otherLines?: Glm210LineForm[]
  defaultDate: string
  defaultPartnerCode: string
  defaultPartnerName: string
  firstLineAccountCode?: string
  firstLineAccountName?: string
  isReadOnly: boolean
  onSave: (linkType: SubLedgerLinkType, payload: Glm210SubLedgerPayload | null) => void
}

const LINK_OPTIONS: { value: SubLedgerLinkType; label: string }[] = [
  { value: "N", label: "ไม่เชื่อมต่อ" },
  { value: "1", label: "ระบบซื้อ" },
  { value: "2", label: "ระบบขาย" },
  { value: "3", label: "เพิ่มทรัพย์สิน" },
  { value: "4", label: "จำหน่ายทรัพย์สิน" },
  { value: "5", label: "หัก ณ ที่จ่าย (จ่าย)" },
  { value: "6", label: "หัก ณ ที่จ่าย (รับ)" },
  { value: "7", label: "ค่าใช้จ่ายจ่ายล่วงหน้า" },
]

function defaultWhtTypeFromAcc(acc: string): "A" | "B" | "C" {
  const s = (acc || "").replace(/-/g, "").trim()
  if (s.startsWith("5802")) return "A"
  if (s.startsWith("5801")) return "C"
  return "B"
}

function resolveSubLedgerRcd(lt: "1" | "2", docType: string, vatDocType: string): string {
  const vdt = vatDocType === "2" ? "2" : "1"
  if (lt === "1") {
    if (docType === "1") return vdt === "1" ? "602" : "600"
    if (docType === "2") return "231"
    if (docType === "3") return "251"
    return "601"
  }
  if (docType === "1") return vdt === "1" ? "112" : "111"
  if (docType === "2") return "131"
  if (docType === "3") return "151"
  return "111"
}

function resolveApArDcd(lt: "1" | "2", docType: string): string {
  if (lt === "1") {
    if (docType === "2") return "231"
    if (docType === "3") return "251"
    if (docType === "4") return "602"
    return ""
  }
  if (docType === "2") return "131"
  if (docType === "3") return "151"
  if (docType === "4") return "112"
  return ""
}

export function Glm210SubLedgerModals({
  open,
  onOpenChange,
  line,
  initialLinkType,
  companyCode,
  branchCode,
  year = 26,
  period = 1,
  docCode = "",
  docNo = 0,
  otherLines = [],
  defaultDate,
  defaultPartnerCode,
  defaultPartnerName,
  firstLineAccountCode = "",
  firstLineAccountName = "",
  isReadOnly,
  onSave,
}: Glm210SubLedgerModalsProps) {
  const [linkType, setLinkType] = useState<SubLedgerLinkType>("N")
  const [form, setForm] = useState<Glm210SubLedgerPayload>({ link_type: "N" })
  const [modalError, setModalError] = useState<string | null>(null)
  const [checkingDup, setCheckingDup] = useState(false)
  const [vendorLookupOpen, setVendorLookupOpen] = useState(false)
  const [customerLookupOpen, setCustomerLookupOpen] = useState(false)
  const [accLookupOpen, setAccLookupOpen] = useState(false)
  const [psMeta, setPsMeta] = useState<Glm210SubLedgerMeta | null>(null)

  const [psItems, setPsItems] = useState<Glm210PurchaseSalesItem[]>([])
  const [psDraft, setPsDraft] = useState<Glm210PurchaseSalesItem>({
    doc_type: "1",
    branch_code: branchCode || "00",
    dept_code: "00",
    tax_invoice_no: "",
    tax_invoice_date: defaultDate || "",
    vendor_type: "",
    partner_code: "",
    partner_name: "",
    establishment_type: "00",
    branch_no: "",
    tax_id: "",
    account_code: "",
    account_name: "",
    currency_code: "BHT",
    exchange_rate: 1,
    cur_amount: 0,
    base_amount: 0,
    has_vat: "Y",
    vat_doc_type: "1",
    vat_rate: 7,
    vat_amount: 0,
    status: "A",
  })
  const [editingPsIdx, setEditingPsIdx] = useState<number | null>(null)
  const [psIsWalkin, setPsIsWalkin] = useState(false)

  const [assetItems, setAssetItems] = useState<Glm210AssetItem[]>([])
  const [editingAssetIdx, setEditingAssetIdx] = useState<number | null>(null)
  const [assetDraft, setAssetDraft] = useState<Glm210AssetItem>({
    doc_type: "1",
    branch_code: branchCode || "00",
    dept_code: "00",
    tax_invoice_no: "",
    tax_invoice_date: defaultDate || "",
    partner_code: "",
    partner_name: "",
    account_code: "",
    account_name: "",
    asset_group: "",
    asset_type: "",
    asset_type_name: "",
    asset_serial: 0,
    dep_type: "101",
    start_date: defaultDate || "",
    end_date: calcAssetEndDateDmy(defaultDate || "", 5),
    useful_life: 5,
    base_amount: 0,
    salvage_value: 1,
    depreciated_amt: 0,
    asset_name: "",
    asset_desc2: "",
    status: "A",
  })

  const [prepaidGen, setPrepaidGen] = useState({
    prefix_code: "0000",
    account_code: "",
    account_name: "",
    partner_code: "",
    start_date: defaultDate || "",
    num_months: 12,
    narration: "",
  })
  const [prepaidItems, setPrepaidItems] = useState<Glm210PrepaidItem[]>([])

  useEffect(() => {
    if (!open) return
    fetch(`${GL_API_BASE}/glm210/subledger/meta?company_code=${encodeURIComponent(companyCode || "99")}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setPsMeta(data)
      })
      .catch(() => { })
  }, [open, companyCode])

  const isWalkinLocal = useCallback((kind: "1" | "2", code: string) => {
    const c = (code || "").trim().toUpperCase()
    if (!c) return false
    if (kind === "1") {
      return (c.length === 5 && c >= "99900" && c <= "99999") || c === "11111" || c === "66666" || c === "AMEND"
    }
    return c === "2999999"
  }, [])

  const fetchPartnerInfo = useCallback(
    async (code: string, targetLink?: SubLedgerLinkType) => {
      const c = (code || "").trim().toUpperCase()
      const eff = targetLink || linkType
      if (!c) {
        if (eff === "1" || eff === "2") setPsIsWalkin(false)
        return
      }
      if (eff === "1" || eff === "2") setPsIsWalkin(isWalkinLocal(eff, c))
      const kind = eff === "2" || eff === "6" ? "customer" : "vendor"
      try {
        const res = await fetch(
          `${GL_API_BASE}/glm210/subledger/partner-info?kind=${kind}&code=${encodeURIComponent(c)}&company_code=${encodeURIComponent(companyCode || "99")}`
        )
        if (!res.ok) return
        const info: Glm210PartnerInfo = await res.json()
        if (eff === "1" || eff === "2") {
          setPsIsWalkin(Boolean(info.is_walkin))
          setPsDraft((prev) => ({
            ...prev,
            partner_code: c,
            partner_name: info.is_walkin ? prev.partner_name || info.partner_name || "" : info.partner_name || prev.partner_name || "",
            establishment_type: info.establishment_type || prev.establishment_type || "00",
            branch_no: info.branch_no ?? prev.branch_no ?? "",
            tax_id: info.tax_id ?? prev.tax_id ?? "",
            vendor_type: eff === "1" && info.vendor_type ? info.vendor_type : prev.vendor_type,
            account_code: prev.doc_type === "4" && !prev.account_code.trim() && info.linked_account_code ? info.linked_account_code : prev.account_code,
            account_name: prev.doc_type === "4" && !prev.account_code.trim() && info.linked_account_name ? info.linked_account_name : prev.account_name,
          }))
        } else if (eff === "3" || eff === "4") {
          setAssetDraft((prev) => ({
            ...prev,
            partner_code: c,
            partner_name: info.partner_name || prev.partner_name || "",
          }))
        } else if (eff === "5" || eff === "6") {
          setForm((prev) => ({
            ...prev,
            partner_code: c,
            partner_name: info.partner_name || prev.partner_name || "",
            payee_name: info.partner_name || prev.payee_name || "",
            address1: info.address1 || prev.address1 || "",
            address2: info.address2 || prev.address2 || "",
            address3: eff === "5" ? (info.address3 || prev.address3 || "") : "",
            tax_id: eff === "5" ? (info.tax_id || prev.tax_id || "") : prev.tax_id,
          }))
        }
      } catch {
        // Ignore silent lookup failures
      }
    },
    [companyCode, isWalkinLocal, linkType]
  )

  useEffect(() => {
    if (!open || !line) return
    const lt = (initialLinkType || line.link_type || "N") as SubLedgerLinkType
    const sl = line.sub_ledger || undefined
    const lineAmt = Math.max(Number(line.debit || 0), Number(line.credit || 0))
    const defBrn = line.prefix_code && line.prefix_code.length >= 2 ? line.prefix_code.slice(0, 2) : (branchCode || "00")
    const defDep = line.prefix_code && line.prefix_code.length >= 4 ? line.prefix_code.slice(2, 4) : "00"
    const savedPs = Array.isArray(sl?.items) ? sl!.items! : []

    setLinkType(lt)
    setModalError(null)
    setEditingPsIdx(null)
    setEditingAssetIdx(null)

    if ((lt === "1" || lt === "2") && savedPs.length > 0) {
      if (savedPs[0].doc_type === "1" || savedPs[0].doc_type === "4") {
        setPsItems(savedPs.map((it, i) => ({ ...it, sub_seq: i + 1 })))
        setPsDraft({ ...savedPs[0] })
        setEditingPsIdx(0)
      } else {
        setPsItems([])
        setPsDraft({ ...savedPs[0] })
      }
      setPsIsWalkin(isWalkinLocal(lt, savedPs[0].partner_code))
    } else {
      setPsItems([])
      const initCode = sl?.partner_code ?? line.ref_code ?? defaultPartnerCode ?? ""
      const initRate = sl?.vat_rate ?? (psMeta?.default_vat_rate ?? 7)
      const lineAcc = (line.account_code || "").replace(/-/g, "").trim()
      const isPurchaseVatAcc = lt === "1" && !sl && (lineAcc === "093000" || lineAcc === "541000")
      const defVatDocType = isPurchaseVatAcc
        ? (lineAcc === "093000" ? "2" : "1")
        : (sl?.vat_doc_type ?? "1")
      const defAccCode = isPurchaseVatAcc
        ? (firstLineAccountCode || line.account_code || "")
        : (sl?.account_code || line.account_code || "")
      const defAccName = isPurchaseVatAcc
        ? (firstLineAccountName || line.account_name || "")
        : (sl?.account_name || line.account_name || "")
      setPsDraft({
        doc_type: isPurchaseVatAcc ? "1" : (sl?.doc_type ?? "1"),
        branch_code: sl?.branch_code || defBrn,
        dept_code: sl?.dept_code || defDep,
        tax_invoice_no: sl?.tax_invoice_no ?? line.ref_doc_no ?? "",
        tax_invoice_date: sl?.tax_invoice_date ?? line.ref_date_formatted ?? defaultDate ?? "",
        vendor_type: sl?.vendor_type ?? "",
        partner_code: initCode,
        partner_name: sl?.partner_name ?? defaultPartnerName ?? "",
        establishment_type: sl?.establishment_type ?? "00",
        branch_no: sl?.branch_no ?? "",
        tax_id: sl?.tax_id ?? "",
        account_code: defAccCode,
        account_name: defAccName,
        currency_code: sl?.currency_code || "BHT",
        exchange_rate: sl?.exchange_rate ?? 1,
        cur_amount: sl?.cur_amount ?? 0,
        base_amount: sl?.base_amount ?? 0,
        has_vat: isPurchaseVatAcc ? "Y" : (sl?.has_vat ?? "Y"),
        vat_doc_type: defVatDocType,
        vat_rate: initRate,
        vat_amount: sl?.vat_amount ?? 0,
        status: sl?.status ?? "A",
      })
      if ((lt === "1" || lt === "2") && initCode.trim()) fetchPartnerInfo(initCode, lt)
      else setPsIsWalkin(false)
    }

    const savedAssets = Array.isArray(sl?.asset_items) ? sl!.asset_items! : []
    const defAsb = (sl?.asset_group || line.account_code?.slice(0, 2) || "").toUpperCase()
    const defStart = sl?.start_date || defaultDate || ""
    const defLife = sl?.useful_life ?? (sl?.dep_type === "100" ? 0 : 5)
    if ((lt === "3" || lt === "4") && savedAssets.length > 0) {
      setAssetItems(savedAssets.map((it, i) => ({ ...it, sub_seq: i + 1 })))
      setAssetDraft({ ...savedAssets[0] })
      setEditingAssetIdx(0)
    } else {
      setAssetItems([])
      const initAssetPartner = sl?.partner_code ?? line.ref_code ?? defaultPartnerCode ?? ""
      setAssetDraft({
        doc_type: "1",
        branch_code: sl?.branch_code || defBrn,
        dept_code: sl?.dept_code || defDep,
        tax_invoice_no: sl?.tax_invoice_no ?? line.ref_doc_no ?? "",
        tax_invoice_date: sl?.tax_invoice_date ?? line.ref_date_formatted ?? defaultDate ?? "",
        partner_code: initAssetPartner,
        partner_name: sl?.partner_name ?? defaultPartnerName ?? "",
        account_code: sl?.account_code || line.account_code || "",
        account_name: sl?.account_name || line.account_name || "",
        asset_group: defAsb,
        asset_type: sl?.asset_type ?? "",
        asset_type_name: sl?.asset_type_name ?? "",
        asset_serial: sl?.asset_serial ?? 0,
        dep_type: sl?.dep_type || "101",
        start_date: defStart,
        end_date: sl?.end_date || calcAssetEndDateDmy(defStart, defLife),
        useful_life: defLife,
        base_amount: sl?.base_amount ?? (lt === "3" ? lineAmt : 0),
        salvage_value: sl?.salvage_value ?? (sl?.dep_type === "100" ? lineAmt : 1),
        depreciated_amt: sl?.depreciated_amt ?? (lt === "4" ? lineAmt : 0),
        asset_name: sl?.asset_name ?? line.narration ?? "",
        asset_desc2: sl?.asset_desc2 ?? "",
        status: sl?.status ?? line.status ?? "A",
      })
      if ((lt === "3" || lt === "4") && initAssetPartner.trim()) fetchPartnerInfo(initAssetPartner, lt)
    }

    const savedPrepaid = Array.isArray(sl?.prepaid_items) ? sl!.prepaid_items! : []
    setPrepaidItems(savedPrepaid)
    setPrepaidGen({
      prefix_code: sl?.prefix_code || line.prefix_code || "0000",
      account_code: sl?.account_code || "",
      account_name: sl?.account_name || "",
      partner_code: sl?.partner_code || defaultPartnerCode || "",
      start_date: sl?.start_date || defaultDate || "",
      num_months: sl?.num_months || savedPrepaid.length || 12,
      narration: sl?.narration || line.narration || "",
    })

    const defWhtType = sl?.wht_type && sl.wht_type !== "R" ? sl.wht_type : defaultWhtTypeFromAcc(line.account_code)
    const initWhtPartner = sl?.partner_code ?? line.ref_code ?? defaultPartnerCode ?? ""
    setForm({
      link_type: lt,
      status: sl?.status ?? line.status ?? "A",
      branch_code: sl?.branch_code || defBrn,
      dept_code: sl?.dept_code || defDep,
      pay_date: sl?.pay_date || sl?.tax_invoice_date || defaultDate || "",
      cert_date: sl?.cert_date || sl?.pay_date || defaultDate || "",
      tax_invoice_date: sl?.tax_invoice_date ?? defaultDate ?? "",
      account_code: sl?.account_code || line.account_code || "",
      account_name: sl?.account_name || line.account_name || "",
      partner_code: initWhtPartner,
      partner_name: sl?.payee_name ?? sl?.partner_name ?? defaultPartnerName ?? "",
      payee_name: sl?.payee_name ?? sl?.partner_name ?? defaultPartnerName ?? "",
      address1: sl?.address1 ?? "",
      address2: sl?.address2 ?? "",
      address3: sl?.address3 ?? "",
      address4: sl?.address4 ?? (lt === "5" ? defaultPartnerName : ""),
      tax_id: sl?.tax_id ?? "",
      wht_type: lt === "6" ? "R" : defWhtType,
      wht_doc_code: sl?.wht_doc_code ?? (defWhtType === "A" ? "W03" : defWhtType === "C" ? "W01" : "W53"),
      wht_doc_no: sl?.wht_doc_no ?? 0,
      expense_type: sl?.expense_type ?? "",
      wht_income_type: sl?.wht_income_type ?? "",
      wht_rate: sl?.wht_rate ?? 3,
      base_amount: sl?.base_amount ?? 0,
      wht_amount: sl?.wht_amount ?? (lt === "5" || lt === "6" ? lineAmt : 0),
    })
    if ((lt === "5" || lt === "6") && initWhtPartner.trim() && !sl?.payee_name) {
      fetchPartnerInfo(initWhtPartner, lt)
    }
  }, [open, line, initialLinkType, branchCode, defaultDate, defaultPartnerCode, defaultPartnerName, fetchPartnerInfo, isWalkinLocal, psMeta?.default_vat_rate])

  const patchForm = (patch: Partial<Glm210SubLedgerPayload>) => {
    setForm((prev) => ({ ...prev, ...patch }))
    setModalError(null)
  }

  const isVat = linkType === "1" || linkType === "2"
  const isAsset = linkType === "3" || linkType === "4"
  const isWht = linkType === "5" || linkType === "6"
  const isPrepaid = linkType === "7"
  const lineAmount = line ? Math.max(Number(line.debit || 0), Number(line.credit || 0)) : 0
  const isDebitLine = line ? Number(line.debit || 0) > 0 : true
  const activeLinkLabel = LINK_OPTIONS.find((o) => o.value === linkType)?.label || "ระบบย่อย"

  const checkPurchaseSalesDuplicate = useCallback(
    async (
      item: Glm210PurchaseSalesItem,
      sameLineItems: Glm210PurchaseSalesItem[],
      ignoreIndex: number | null
    ): Promise<string | null> => {
      if (linkType !== "1" && linkType !== "2") return null
      if (item.status === "I") return null
      const inv = (item.tax_invoice_no || "").trim().toUpperCase()
      const pcode = (item.partner_code || "").trim().toUpperCase()
      if (!inv || !pcode) return null

      const curBrn =
        line?.prefix_code && line.prefix_code.length >= 2
          ? line.prefix_code.slice(0, 2)
          : (item.branch_code || branchCode || "00").slice(0, 2)
      const curRcd = resolveSubLedgerRcd(linkType, item.doc_type, item.vat_doc_type || "1")
      const curApAr = resolveApArDcd(linkType, item.doc_type)

      // Layer 1: Same-line duplicate check
      for (let i = 0; i < sameLineItems.length; i++) {
        if (ignoreIndex !== null && i === ignoreIndex) continue
        const other = sameLineItems[i]
        if (other.status === "I") continue
        if (
          (other.tax_invoice_no || "").trim().toUpperCase() === inv &&
          (other.partner_code || "").trim().toUpperCase() === pcode &&
          resolveSubLedgerRcd(linkType, other.doc_type, other.vat_doc_type || "1") === curRcd
        ) {
          return `เลขที่ใบกำกับภาษี ${inv} ซ้ำกับใบย่อย #${i + 1} ในบรรทัดเดียวกัน`
        }
      }

      // Layer 2: Cross-line duplicate check within the same voucher
      for (const ol of otherLines) {
        if (ol.status === "I" || ol.link_type !== linkType || !ol.sub_ledger) continue
        const olItems: Glm210PurchaseSalesItem[] =
          Array.isArray(ol.sub_ledger.items) && ol.sub_ledger.items.length > 0
            ? ol.sub_ledger.items
            : [ol.sub_ledger as unknown as Glm210PurchaseSalesItem]
        const olBrn =
          ol.prefix_code && ol.prefix_code.length >= 2
            ? ol.prefix_code.slice(0, 2)
            : (branchCode || "00").slice(0, 2)
        for (const oit of olItems) {
          if (!oit || oit.status === "I") continue
          const oInv = (oit.tax_invoice_no || "").trim().toUpperCase()
          const oPcode = (oit.partner_code || "").trim().toUpperCase()
          if (oInv !== inv || oPcode !== pcode) continue
          const oRcd = resolveSubLedgerRcd(linkType, oit.doc_type || "1", oit.vat_doc_type || "1")
          const oApAr = resolveApArDcd(linkType, oit.doc_type || "1")
          const sameRcd = oRcd === curRcd && (linkType === "2" || olBrn === curBrn)
          const sameApAr = Boolean(curApAr && oApAr && curApAr === oApAr)
          if (sameRcd || sameApAr) {
            return `เลขที่ใบกำกับภาษี ${inv} ซ้ำกับบรรทัดที่ ${ol.seq_no}`
          }
        }
      }

      // Layer 3: Real-time database duplicate check (excluding current voucher in edit mode)
      try {
        const qs = new URLSearchParams({
          link_type: linkType,
          doc_type: item.doc_type || "1",
          vat_doc_type: item.vat_doc_type || "1",
          year: String(year || 26),
          company_code: companyCode || "99",
          branch_code: branchCode || "00",
          line_branch_code: curBrn,
          partner_code: pcode,
          tax_invoice_no: inv,
          exclude_doc_code: docCode || "",
          exclude_doc_no: String(docNo || 0),
        })
        const res = await fetch(`${GL_API_BASE}/glm210/subledger/check-duplicate?${qs.toString()}`)
        if (res.ok) {
          const data = await res.json().catch(() => ({}))
          if (data?.duplicate) {
            return data.message || `เลขที่ใบกำกับภาษี ${inv} มีอยู่แล้วในระบบ`
          }
        }
      } catch {
        // Ignore transient network errors; server PUT/POST still enforces duplicates
      }
      return null
    },
    [linkType, line, branchCode, otherLines, year, companyCode, docCode, docNo]
  )

  const handleConfirm = async () => {
    if (linkType === "N") {
      onSave("N", null)
      onOpenChange(false)
      return
    }
    if (isVat) {
      const pLabel = linkType === "1" ? "เจ้าหนี้" : "ลูกหนี้"
      let finalItems: Glm210PurchaseSalesItem[] = []
      if ((psDraft.doc_type === "1" || psDraft.doc_type === "4") && psItems.length > 0) {
        if (editingPsIdx !== null && editingPsIdx >= 0 && editingPsIdx < psItems.length) {
          finalItems = psItems.map((it, i) => (i === editingPsIdx ? { ...psDraft, sub_seq: i + 1 } : it))
        } else if (psDraft.tax_invoice_no.trim()) {
          finalItems = [...psItems, { ...psDraft, sub_seq: psItems.length + 1 }]
        } else {
          finalItems = psItems.map((it, i) => ({ ...it, sub_seq: i + 1 }))
        }
      } else {
        finalItems = [{ ...psDraft, sub_seq: 1 }]
      }
      if (finalItems.length === 0) {
        setModalError("กรุณากรอกข้อมูลใบกำกับภาษี / เอกสารอย่างน้อย 1 รายการ")
        return
      }
      for (let i = 0; i < finalItems.length; i++) {
        const it = finalItems[i]
        const pfx = finalItems.length > 1 ? `ใบย่อย #${i + 1}: ` : ""
        if (!it.tax_invoice_no?.trim()) { setModalError(`${pfx}กรุณาระบุเลขที่ใบกำกับภาษี / เอกสาร`); return }
        if (!it.partner_code?.trim()) { setModalError(`${pfx}กรุณาระบุรหัส${pLabel}`); return }
        if (!it.partner_name?.trim()) { setModalError(`${pfx}กรุณาระบุชื่อ${pLabel}`); return }
        const allowNeg = it.doc_type === "3" || it.doc_type === "4"
        if (
          allowNeg
            ? Math.abs(Number(it.cur_amount || 0)) <= 0 || Math.abs(Number(it.base_amount || 0)) <= 0
            : Number(it.cur_amount || 0) <= 0 || Number(it.base_amount || 0) <= 0
        ) {
          setModalError(
            it.doc_type === "4"
              ? `${pfx}กรุณาระบุมูลค่าฐานภาษีก่อนภาษีมูลค่าเพิ่มไม่เท่ากับ 0`
              : `${pfx}กรุณาระบุมูลค่าฐานภาษีก่อนภาษีมูลค่าเพิ่มมากกว่า 0`
          )
          return
        }
        if (
          it.status !== "I" &&
          it.has_vat === "Y" &&
          Number(it.vat_rate || 0) > 0 &&
          Math.abs(Number(it.vat_amount || 0)) >= Math.abs(Number(it.base_amount || 0))
        ) {
          setModalError(`${pfx}ยอดภาษีมูลค่าเพิ่มต้องน้อยกว่ามูลค่าฐานภาษี (กรุณาระบุมูลค่าฐานภาษีก่อน VAT)`)
          return
        }
        if (it.doc_type === "3") {
          it.cur_amount = -Math.abs(Number(it.cur_amount || 0))
          it.base_amount = -Math.abs(Number(it.base_amount || 0))
          it.vat_amount = it.has_vat === "Y" ? -Math.abs(Number(it.vat_amount || 0)) : 0
        }
        if (linkType === "1" && it.doc_type === "4" && !it.vendor_type?.trim()) {
          setModalError(`${pfx}กรุณาเลือกประเภทเจ้าหนี้สำหรับการเชื่อมระบบเจ้าหนี้`)
          return
        }
      }
      setCheckingDup(true)
      try {
        for (let i = 0; i < finalItems.length; i++) {
          if (finalItems[i].status === "I") continue
          const dupMsg = await checkPurchaseSalesDuplicate(finalItems[i], finalItems, i)
          if (dupMsg) {
            const pfx = finalItems.length > 1 ? `ใบย่อย #${i + 1}: ` : ""
            setModalError(`${pfx}${dupMsg}`)
            return
          }
        }
      } finally {
        setCheckingDup(false)
      }
      const dType = finalItems[0].doc_type
      if (linkType === "1") {
        if (dType === "2" && !isDebitLine) { setModalError("ใบเพิ่มหนี้ระบบซื้อ (ประเภท 2) ใช้ได้เฉพาะบรรทัดด้านเดบิตเท่านั้น"); return }
        if (dType === "3" && isDebitLine) { setModalError("ใบลดหนี้ระบบซื้อ (ประเภท 3) ใช้ได้เฉพาะบรรทัดด้านเครดิตเท่านั้น"); return }
      } else {
        if (dType === "2" && isDebitLine) { setModalError("ใบเพิ่มหนี้ระบบขาย (ประเภท 2) ใช้ได้เฉพาะบรรทัดด้านเครดิตเท่านั้น"); return }
        if (dType === "3" && !isDebitLine) { setModalError("ใบลดหนี้ระบบขาย (ประเภท 3) ใช้ได้เฉพาะบรรทัดด้านเดบิตเท่านั้น"); return }
      }
      if (dType === "4") {
        const activeApArItems = finalItems.filter((it) => it.status !== "I")
        const sumTotal = Math.round(
          activeApArItems.reduce(
            (acc, it) => acc + Number(it.base_amount || 0) + (it.has_vat === "Y" ? Number(it.vat_amount || 0) : 0),
            0
          ) * 100
        ) / 100
        const absSumTotal = Math.round(Math.abs(sumTotal) * 100) / 100
        if (absSumTotal > lineAmount + 0.01) {
          if (editingPsIdx !== null && editingPsIdx < finalItems.length) {
            const normalizedItems = finalItems.map((it, i) => ({
              ...it,
              tax_invoice_no: it.tax_invoice_no.trim().toUpperCase(),
              partner_code: it.partner_code.trim().toUpperCase(),
              sub_seq: i + 1,
            }))
            const overAmt = Math.round((absSumTotal - lineAmount) * 100) / 100
            const nextIdx = editingPsIdx + 1 < normalizedItems.length ? editingPsIdx + 1 : editingPsIdx
            setPsItems(normalizedItems)
            setEditingPsIdx(nextIdx)
            setPsDraft({ ...normalizedItems[nextIdx] })
            setModalError(
              `อัปเดตใบย่อย #${editingPsIdx + 1} แล้ว (รวม ${sumTotal.toLocaleString("en-US", { minimumFractionDigits: 2 })} บาท) — ยังเกินยอดบรรทัดบัญชี (${lineAmount.toLocaleString("en-US", { minimumFractionDigits: 2 })}) อยู่ ${overAmt.toLocaleString("en-US", { minimumFractionDigits: 2 })} บาท กรุณาแก้ไขใบที่ #${nextIdx + 1} ต่อไป`
            )
            return
          }
          setModalError(`ยอดมูลค่ารวมภาษี (${sumTotal.toLocaleString("en-US", { minimumFractionDigits: 2 })}) เกินยอดบรรทัดบัญชี (${lineAmount.toLocaleString("en-US", { minimumFractionDigits: 2 })})`)
          return
        }
        if (activeApArItems.length > 0 && absSumTotal < lineAmount - 0.01) {
          const remain = Math.round((lineAmount - absSumTotal) * 100) / 100
          const hadDraftDoc = Boolean(psDraft.tax_invoice_no.trim())
          const normalizedItems = finalItems.map((it, i) => ({
            ...it,
            tax_invoice_no: it.tax_invoice_no.trim().toUpperCase(),
            partner_code: it.partner_code.trim().toUpperCase(),
            sub_seq: i + 1,
          }))
          const baseItem = editingPsIdx !== null && editingPsIdx < normalizedItems.length
            ? normalizedItems[editingPsIdx]
            : normalizedItems[normalizedItems.length - 1]
          setPsItems(normalizedItems)
          setEditingPsIdx(null)
          setPsDraft({
            ...baseItem,
            tax_invoice_no: "",
            cur_amount: 0,
            base_amount: 0,
            vat_rate: baseItem.has_vat === "Y" ? (psMeta?.default_vat_rate ?? 7) : 0,
            vat_amount: 0,
            status: "A",
          })
          const sumStr = sumTotal.toLocaleString("en-US", { minimumFractionDigits: 2 })
          const remStr = remain.toLocaleString("en-US", { minimumFractionDigits: 2 })
          const lineStr = lineAmount.toLocaleString("en-US", { minimumFractionDigits: 2 })
          const nextSeq = normalizedItems.length + 1
          setModalError(
            hadDraftDoc
              ? `บันทึกใบตั้งหนี้แล้ว (รวม ${sumStr} บาท) — กรุณากรอกใบที่ #${nextSeq} อีก ${remStr} บาท ให้ครบยอดบรรทัดบัญชี ${lineStr} บาท`
              : `ยอดมูลค่ารวมภาษี (${sumStr}) ยังไม่ครบยอดบรรทัดบัญชี (${lineStr}) — กรุณากรอกใบที่ #${nextSeq} อีก ${remStr} บาท`
          )
          return
        }
      }
      if (dType === "1") {
        const activeVatItems = finalItems.filter((it) => it.status !== "I" && it.has_vat === "Y")
        const sumVat = Math.round(activeVatItems.reduce((acc, it) => acc + Number(it.vat_amount || 0), 0) * 100) / 100
        if (sumVat > lineAmount + 0.01) {
          if (editingPsIdx !== null && editingPsIdx < finalItems.length) {
            const normalizedItems = finalItems.map((it, i) => ({
              ...it,
              tax_invoice_no: it.tax_invoice_no.trim().toUpperCase(),
              partner_code: it.partner_code.trim().toUpperCase(),
              sub_seq: i + 1,
            }))
            const overAmt = Math.round((sumVat - lineAmount) * 100) / 100
            const nextIdx = editingPsIdx + 1 < normalizedItems.length ? editingPsIdx + 1 : editingPsIdx
            setPsItems(normalizedItems)
            setEditingPsIdx(nextIdx)
            setPsDraft({ ...normalizedItems[nextIdx] })
            setModalError(
              `อัปเดตใบย่อย #${editingPsIdx + 1} แล้ว (รวมภาษี ${sumVat.toLocaleString("en-US", { minimumFractionDigits: 2 })} บาท) — ยังเกินยอดบรรทัดบัญชี (${lineAmount.toLocaleString("en-US", { minimumFractionDigits: 2 })}) อยู่ ${overAmt.toLocaleString("en-US", { minimumFractionDigits: 2 })} บาท กรุณาแก้ไขใบที่ #${nextIdx + 1} ต่อไป`
            )
            return
          }
          setModalError(`ยอดภาษีรวม (${sumVat.toLocaleString("en-US", { minimumFractionDigits: 2 })}) เกินยอดบรรทัดบัญชี`)
          return
        }
        if (activeVatItems.length > 0 && sumVat < lineAmount - 0.01) {
          const remain = Math.round((lineAmount - sumVat) * 100) / 100
          const hadDraftDoc = Boolean(psDraft.tax_invoice_no.trim())
          const normalizedItems = finalItems.map((it, i) => ({
            ...it,
            tax_invoice_no: it.tax_invoice_no.trim().toUpperCase(),
            partner_code: it.partner_code.trim().toUpperCase(),
            sub_seq: i + 1,
          }))
          const baseItem = editingPsIdx !== null && editingPsIdx < normalizedItems.length
            ? normalizedItems[editingPsIdx]
            : normalizedItems[normalizedItems.length - 1]
          setPsItems(normalizedItems)
          setEditingPsIdx(null)
          setPsDraft({
            ...baseItem,
            tax_invoice_no: "",
            cur_amount: 0,
            base_amount: 0,
            vat_rate: baseItem.has_vat === "Y" ? (psMeta?.default_vat_rate ?? 7) : 0,
            vat_amount: 0,
            status: "A",
          })
          const sumStr = sumVat.toLocaleString("en-US", { minimumFractionDigits: 2 })
          const remStr = remain.toLocaleString("en-US", { minimumFractionDigits: 2 })
          const lineStr = lineAmount.toLocaleString("en-US", { minimumFractionDigits: 2 })
          const nextSeq = normalizedItems.length + 1
          setModalError(
            hadDraftDoc
              ? `บันทึกใบย่อยแล้ว (รวมภาษี ${sumStr} บาท) — กรุณากรอกใบกำกับภาษีใบที่ #${nextSeq} อีก ${remStr} บาท ให้ครบยอดบรรทัดบัญชี ${lineStr} บาท`
              : `ยอดภาษีรวม (${sumStr}) ยังไม่ครบยอดบรรทัดบัญชี (${lineStr}) — กรุณากรอกใบกำกับภาษีใบที่ #${nextSeq} อีก ${remStr} บาท`
          )
          return
        }
      }
      onSave(linkType, { link_type: linkType, ...finalItems[0], items: finalItems })
      onOpenChange(false)
      return
    }

    if (isAsset) {
      let finalAssets: Glm210AssetItem[] = []
      if (assetItems.length > 0) {
        if (editingAssetIdx !== null && editingAssetIdx >= 0 && editingAssetIdx < assetItems.length) {
          finalAssets = assetItems.map((it, i) => (i === editingAssetIdx ? { ...assetDraft, sub_seq: i + 1 } : it))
        } else if (assetDraft.asset_type.trim()) {
          finalAssets = [...assetItems, { ...assetDraft, sub_seq: assetItems.length + 1 }]
        } else {
          finalAssets = assetItems.map((it, i) => ({ ...it, sub_seq: i + 1 }))
        }
      } else {
        finalAssets = [{ ...assetDraft, sub_seq: 1 }]
      }
      for (let i = 0; i < finalAssets.length; i++) {
        const it = finalAssets[i]
        const pfx = finalAssets.length > 1 ? `ทรัพย์สิน #${i + 1}: ` : ""
        if (!it.tax_invoice_no?.trim()) { setModalError(`${pfx}กรุณาระบุเลขที่ใบกำกับภาษี / เอกสารทรัพย์สิน`); return }
        if (!it.asset_group?.trim() || !it.asset_type?.trim()) { setModalError(`${pfx}กรุณาระบุหมวดทรัพย์สินและประเภทย่อยทรัพย์สิน`); return }
        if (linkType === "3") {
          if (it.dep_type !== "100" && Number(it.useful_life || 0) <= 0) { setModalError(`${pfx}กรุณาระบุอายุการใช้งาน (ปี) มากกว่า 0`); return }
          if (Number(it.base_amount || 0) <= 0) { setModalError(`${pfx}กรุณาระบุราคาทุนทรัพย์สินมากกว่า 0`); return }
          if (!it.asset_name?.trim()) { setModalError(`${pfx}กรุณาระบุรายละเอียดทรัพย์สิน`); return }
        } else {
          if (Number(it.asset_serial || 0) <= 0) { setModalError(`${pfx}กรุณาเลือกทรัพย์สินที่ต้องการจำหน่าย`); return }
          if (it.status !== "I" && Number(it.depreciated_amt || 0) <= 0) { setModalError(`${pfx}กรุณาระบุยอดค่าเสื่อมราคาสะสมมากกว่า 0`); return }
        }
      }
      if (linkType === "3") {
        const activeAssets = finalAssets.filter((x) => x.status !== "I")
        const sumCost = Math.round(activeAssets.reduce((a, x) => a + Number(x.base_amount || 0), 0) * 100) / 100
        if (sumCost > lineAmount + 0.01) {
          if (editingAssetIdx !== null && editingAssetIdx < finalAssets.length) {
            const normalizedAssets = finalAssets.map((it, i) => ({ ...it, sub_seq: i + 1 }))
            const overAmt = Math.round((sumCost - lineAmount) * 100) / 100
            const nextIdx = editingAssetIdx + 1 < normalizedAssets.length ? editingAssetIdx + 1 : editingAssetIdx
            setAssetItems(normalizedAssets)
            setEditingAssetIdx(nextIdx)
            setAssetDraft({ ...normalizedAssets[nextIdx] })
            setModalError(
              `อัปเดตทรัพย์สิน #${editingAssetIdx + 1} แล้ว (รวม ${sumCost.toLocaleString("en-US", { minimumFractionDigits: 2 })} บาท) — ยังเกินยอดบรรทัดบัญชี (${lineAmount.toLocaleString("en-US", { minimumFractionDigits: 2 })}) อยู่ ${overAmt.toLocaleString("en-US", { minimumFractionDigits: 2 })} บาท กรุณาแก้ไขรายการที่ #${nextIdx + 1} ต่อไป`
            )
            return
          }
          setModalError(`ยอดรวมราคาทุนทรัพย์สิน (${sumCost.toLocaleString("en-US", { minimumFractionDigits: 2 })}) เกินยอดบรรทัดบัญชี`)
          return
        }
        if (activeAssets.length > 0 && sumCost < lineAmount - 0.01) {
          const remain = Math.round((lineAmount - sumCost) * 100) / 100
          const hadDraftCost = Number(assetDraft.base_amount || 0) > 0 && Boolean(assetDraft.asset_type?.trim())
          const normalizedAssets = finalAssets.map((it, i) => ({ ...it, sub_seq: i + 1 }))
          const baseItem = editingAssetIdx !== null && editingAssetIdx < normalizedAssets.length
            ? normalizedAssets[editingAssetIdx]
            : normalizedAssets[normalizedAssets.length - 1]
          setAssetItems(normalizedAssets)
          setEditingAssetIdx(null)
          setAssetDraft({ ...baseItem, base_amount: 0, asset_serial: 0, salvage_value: baseItem.dep_type === "100" ? 0 : 1, status: "A" })
          const sumStr = sumCost.toLocaleString("en-US", { minimumFractionDigits: 2 })
          const remStr = remain.toLocaleString("en-US", { minimumFractionDigits: 2 })
          const lineStr = lineAmount.toLocaleString("en-US", { minimumFractionDigits: 2 })
          setModalError(
            hadDraftCost
              ? `บันทึกรายการทรัพย์สินแล้ว (รวมราคาทุน ${sumStr} บาท) — กรุณากรอกทรัพย์สินรายการที่ #${normalizedAssets.length + 1} อีก ${remStr} บาท ให้ครบยอดบรรทัดบัญชี ${lineStr} บาท`
              : `ยอดรวมราคาทุนทรัพย์สิน (${sumStr}) ยังไม่ครบยอดบรรทัดบัญชี (${lineStr}) — กรุณากรอกทรัพย์สินรายการที่ #${normalizedAssets.length + 1} อีก ${remStr} บาท`
          )
          return
        }
      } else {
        const activeDisp = finalAssets.filter((x) => x.status !== "I")
        const sumDepr = Math.round(activeDisp.reduce((a, x) => a + Number(x.depreciated_amt || 0), 0) * 100) / 100
        if (activeDisp.length > 0 && Math.abs(sumDepr - lineAmount) > 0.01) {
          setModalError(
            `ยอดรวมค่าเสื่อมราคาสะสม (${sumDepr.toLocaleString("en-US", { minimumFractionDigits: 2 })}) ต้องเท่ากับยอดบรรทัดบัญชี (${lineAmount.toLocaleString("en-US", { minimumFractionDigits: 2 })})`
          )
          return
        }
      }
      onSave(linkType, { link_type: linkType, ...finalAssets[0], asset_items: finalAssets })
      onOpenChange(false)
      return
    }

    if (isWht) {
      if (!(form.pay_date || form.tax_invoice_date || "").trim()) { setModalError("กรุณาระบุวันที่จ่ายเงิน"); return }
      if (!(form.payee_name || form.partner_name || "").trim()) { setModalError("กรุณาระบุชื่อผู้รับเงิน / ผู้ถูกหักภาษี"); return }
      if (!(form.address1 || "").trim()) { setModalError("กรุณาระบุที่อยู่ (บรรทัดที่ 1)"); return }
      if (!(form.tax_id || "").trim()) {
        setModalError(linkType === "6" ? "กรุณาระบุเลขที่หนังสือรับรองที่ถูกหัก" : "กรุณาระบุเลขประจำตัวผู้เสียภาษี")
        return
      }
      if (linkType === "6" && !(form.cert_date || "").trim()) { setModalError("กรุณาระบุวันที่หนังสือรับรอง"); return }
      if (!(form.expense_type || "").trim()) { setModalError("กรุณาเลือกประเภทเงินได้"); return }
      if (Number(form.base_amount || 0) === 0) { setModalError("กรุณาระบุจำนวนเงินที่จ่าย (ไม่รวมภาษีมูลค่าเพิ่ม)"); return }
      if (form.status !== "I" && Math.abs(Math.abs(Number(form.wht_amount || 0)) - lineAmount) > 0.01) {
        setModalError("ยอดภาษีหัก ณ ที่จ่ายต้องเท่ากับยอดบรรทัดบัญชี")
        return
      }
      onSave(linkType, { ...form, link_type: linkType })
      onOpenChange(false)
      return
    }

    if (isPrepaid) {
      if (!isDebitLine) { setModalError("ค่าใช้จ่ายจ่ายล่วงหน้าเชื่อมโยงได้เฉพาะบรรทัดด้านเดบิตเท่านั้น"); return }
      if (prepaidItems.length === 0) { setModalError("กรุณากด 'สร้างตารางตัดจ่ายอัตโนมัติ' หรือเพิ่มงวดตัดจ่ายอย่างน้อย 1 งวด"); return }
      const activeSum = prepaidItems.filter((x) => x.status !== "I").reduce((a, x) => a + Number(x.amount || 0), 0)
      if (prepaidItems.some((x) => x.status !== "I") && Math.abs(activeSum - lineAmount) > 0.01) {
        setModalError("ยอดรวมตารางตัดจ่ายต้องเท่ากับยอดบรรทัดค่าใช้จ่ายจ่ายล่วงหน้า")
        return
      }
      onSave("7", { link_type: "7", ...prepaidGen, prepaid_items: prepaidItems })
      onOpenChange(false)
    }
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          showClose={false}
          className="max-w-4xl w-[95vw] max-h-[90vh] flex flex-col overflow-hidden p-0 gap-0"
        >
          <DialogHeader className="shrink-0 px-4 py-2.5 border-b bg-slate-50 dark:bg-slate-900">
            <DialogTitle className="text-sm font-bold text-slate-900 dark:text-slate-100">
              เชื่อมโยง{activeLinkLabel} — บรรทัดที่ {line?.seq_no ?? 1}
              {line?.account_code ? ` (${line.account_code})` : ""}
            </DialogTitle>
          </DialogHeader>

          <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3 text-xs">
            {isVat && (
              <Glm210PurchaseSalesSection
                linkType={linkType as "1" | "2"}
                companyCode={companyCode}
                lineAccountCode={line?.account_code || ""}
                lineAmount={lineAmount}
                isDebitLine={isDebitLine}
                isReadOnly={isReadOnly}
                meta={psMeta}
                items={psItems}
                draft={psDraft}
                editingIndex={editingPsIdx}
                isWalkinPartner={psIsWalkin}
                onChangeItems={setPsItems}
                onChangeDraft={setPsDraft}
                onChangeEditingIndex={setEditingPsIdx}
                onOpenPartnerLookup={() => {
                  if (linkType === "1") setVendorLookupOpen(true)
                  else setCustomerLookupOpen(true)
                }}
                onOpenAccountLookup={() => setAccLookupOpen(true)}
                onFetchPartnerInfo={(c) => fetchPartnerInfo(c)}
                onClearError={() => setModalError(null)}
                onLocalError={(msg) => setModalError(msg)}
                onCheckDuplicate={checkPurchaseSalesDuplicate}
              />
            )}

            {isAsset && (
              <Glm210AssetSection
                linkType={linkType as "3" | "4"}
                companyCode={companyCode}
                lineAmount={lineAmount}
                isDebitLine={isDebitLine}
                isReadOnly={isReadOnly}
                meta={psMeta}
                items={assetItems}
                draft={assetDraft}
                editingIndex={editingAssetIdx}
                onChangeItems={setAssetItems}
                onChangeDraft={setAssetDraft}
                onChangeEditingIndex={setEditingAssetIdx}
                onOpenVendorLookup={() => setVendorLookupOpen(true)}
                onOpenAccountLookup={() => setAccLookupOpen(true)}
                onFetchVendorInfo={(c) => fetchPartnerInfo(c)}
                onClearError={() => setModalError(null)}
                onLocalError={(msg) => setModalError(msg)}
              />
            )}

            {isWht && (
              <Glm210WhtSection
                linkType={linkType as "5" | "6"}
                companyCode={companyCode}
                branchCode={branchCode}
                year={year}
                period={period}
                lineAccountCode={line?.account_code || ""}
                lineAccountName={line?.account_name || ""}
                lineAmount={lineAmount}
                isDebitLine={isDebitLine}
                isReadOnly={isReadOnly}
                meta={psMeta}
                form={form}
                onChangeForm={patchForm}
                onOpenPartnerLookup={() => {
                  if (linkType === "5") setVendorLookupOpen(true)
                  else setCustomerLookupOpen(true)
                }}
                onOpenAccountLookup={() => setAccLookupOpen(true)}
                onFetchPartnerInfo={(c) => fetchPartnerInfo(c)}
              />
            )}

            {isPrepaid && (
              <Glm210PrepaidSection
                companyCode={companyCode}
                defaultDate={defaultDate}
                defaultPrefix={line?.prefix_code || "0000"}
                defaultPartnerCode={defaultPartnerCode}
                defaultNarration={line?.narration || ""}
                lineAmount={lineAmount}
                isReadOnly={isReadOnly}
                genPrefix={prepaidGen.prefix_code}
                genAccount={prepaidGen.account_code}
                genAccountName={prepaidGen.account_name}
                genVendorCode={prepaidGen.partner_code}
                genStartDate={prepaidGen.start_date}
                genNumMonths={prepaidGen.num_months}
                genNarration={prepaidGen.narration}
                items={prepaidItems}
                onChangeGen={(patch) => {
                  setPrepaidGen((prev) => ({ ...prev, ...patch }))
                  setModalError(null)
                }}
                onChangeItems={(next) => {
                  setPrepaidItems(next)
                  setModalError(null)
                }}
                onOpenVendorLookup={() => setVendorLookupOpen(true)}
                onLocalError={(msg) => setModalError(msg)}
                onClearError={() => setModalError(null)}
              />
            )}

            {modalError && (
              <div className="rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{modalError}</span>
              </div>
            )}
          </div>

          <DialogFooter className="shrink-0 px-4 py-2.5 border-t bg-slate-50 dark:bg-slate-900 flex flex-row items-center justify-end gap-2">
            {!isReadOnly && (
              <Button
                type="button"
                size="sm"
                disabled={checkingDup}
                onClick={handleConfirm}
                className="h-7 px-3 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold gap-1"
              >
                <Check className="w-3.5 h-3.5" />
                {checkingDup ? "กำลังตรวจสอบ..." : "ตกลง"}
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="h-7 px-3 text-xs"
            >
              ปิด (F12)
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <GlVendorLookupModal
        open={vendorLookupOpen}
        onOpenChange={setVendorLookupOpen}
        onSelect={(v) => {
          if (linkType === "1") {
            setPsDraft((prev) => ({ ...prev, partner_code: v.code, partner_name: v.display_name || v.thai_name }))
            fetchPartnerInfo(v.code, "1")
          } else if (linkType === "3" || linkType === "4") {
            setAssetDraft((prev) => ({ ...prev, partner_code: v.code, partner_name: v.display_name || v.thai_name }))
            fetchPartnerInfo(v.code, linkType)
          } else if (linkType === "5") {
            patchForm({ partner_code: v.code, partner_name: v.display_name || v.thai_name, payee_name: v.display_name || v.thai_name })
            fetchPartnerInfo(v.code, "5")
          } else if (linkType === "7") {
            setPrepaidGen((prev) => ({ ...prev, partner_code: v.code }))
          } else {
            patchForm({ partner_code: v.code, partner_name: v.display_name || v.thai_name })
          }
          setVendorLookupOpen(false)
        }}
      />

      <GlCustomerLookupModal
        open={customerLookupOpen}
        onOpenChange={setCustomerLookupOpen}
        onSelect={(c) => {
          if (linkType === "2") {
            setPsDraft((prev) => ({ ...prev, partner_code: c.code, partner_name: c.display_name || c.thai_name }))
            fetchPartnerInfo(c.code, "2")
          } else if (linkType === "6") {
            patchForm({ partner_code: c.code, partner_name: c.display_name || c.thai_name, payee_name: c.display_name || c.thai_name })
            fetchPartnerInfo(c.code, "6")
          } else {
            patchForm({ partner_code: c.code, partner_name: c.display_name || c.thai_name })
          }
          setCustomerLookupOpen(false)
        }}
      />

      <GlAccountLookupModal
        open={accLookupOpen}
        onOpenChange={setAccLookupOpen}
        companyCode={companyCode}
        detailOnly={true}
        onSelect={(acc) => {
          if (linkType === "1" || linkType === "2") {
            setPsDraft((prev) => ({ ...prev, account_code: acc.account_code, account_name: acc.display_name || acc.thai_name }))
          } else if (linkType === "3" || linkType === "4") {
            setAssetDraft((prev) => ({ ...prev, account_code: acc.account_code, account_name: acc.display_name || acc.thai_name }))
          } else if (linkType === "5" || linkType === "6") {
            patchForm({ account_code: acc.account_code, account_name: acc.display_name || acc.thai_name })
          }
          setAccLookupOpen(false)
        }}
      />
    </>
  )
}
