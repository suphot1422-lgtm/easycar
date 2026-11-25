"use client"

import React, { useState, useEffect, useCallback, useMemo } from "react"
import { useRouter } from "next/navigation"
import { exportReportToExcel } from "@/lib/report-exporter"
import { Arm220ListView } from "./Arm220ListView"
import { Arm220DepositModal } from "./Arm220DepositModal"
import {
  Arm220EditChequeModal,
  Arm220DetailModal,
  Arm220CustomerSearchModal,
  Arm220CodeLookupModal,
} from "./Arm220Modals"
import { Arm220PrintModal } from "./Arm220PrintModal"
import {
  Arm220ChequeItem,
  Arm220Counts,
  Arm220CustomerItem,
  Arm220GlEntry,
  Arm220GlPreviewResponse,
  Arm220Lookups,
  Arm220PrintPayload,
  extractApiError,
  formatDocNo6,
  getChequeRowKey,
  getMonthStartDateStr,
  getTodayDateStr,
} from "./types"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || ""

export default function ChequeDepositPage() {
  const router = useRouter()

  const [activeTab, setActiveTab] = useState<"pending" | "deposited" | "gl">("pending")
  const [lookups, setLookups] = useState<Arm220Lookups>({
    companies: [],
    branches: [],
    banks: [],
    payin_types: [
      { code: "L", label: "ในเขต" },
      { code: "U", label: "ต่างจังหวัด" },
    ],
    cheque_statuses: [
      { code: "O", label: "เช็คในมือ" },
      { code: "E", label: "รอนำฝาก" },
      { code: "P", label: "นำฝากแล้ว" },
      { code: "H", label: "ระงับเช็ค" },
    ],
  })

  // ตัวกรอง
  const [companyFilter, setCompanyFilter] = useState("ALL")
  const [branchFilter, setBranchFilter] = useState("ALL")
  const [bankFilter, setBankFilter] = useState("ALL")
  const [statusFilter, setStatusFilter] = useState("ALL")
  const [dateFrom, setDateFrom] = useState(getMonthStartDateStr)
  const [dateTo, setDateTo] = useState(getTodayDateStr)
  const [customerFilter, setCustomerFilter] = useState("")
  const [customerFilterName, setCustomerFilterName] = useState("")
  const [searchQuery, setSearchQuery] = useState("")
  const [page, setPage] = useState(1)

  // ข้อมูลรายการ
  const [items, setItems] = useState<Arm220ChequeItem[]>([])
  const [glEntries, setGlEntries] = useState<Arm220GlEntry[]>([])
  const [counts, setCounts] = useState<Arm220Counts>({
    pending_count: 0,
    pending_amount: 0,
    deposited_count: 0,
    deposited_amount: 0,
    cancelled_count: 0,
  })
  const [totalAmount, setTotalAmount] = useState(0)
  const [glDebitTotal, setGlDebitTotal] = useState(0)
  const [glCreditTotal, setGlCreditTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [listError, setListError] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)

  // การเลือกแถวและติ๊กเลือกเช็ค
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set())
  const [activeRowKey, setActiveRowKey] = useState<string | null>(null)

  // หน้าต่างนำฝากเช็ค
  const [depositOpen, setDepositOpen] = useState(false)
  const [depositTargets, setDepositTargets] = useState<Arm220ChequeItem[]>([])
  const [clearDate, setClearDate] = useState(getTodayDateStr)
  const [depositBankCode, setDepositBankCode] = useState("")
  const [depositPayin, setDepositPayin] = useState("")
  const [depositNarrative, setDepositNarrative] = useState("")
  const [glPreview, setGlPreview] = useState<Arm220GlPreviewResponse | null>(null)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [depositSubmitting, setDepositSubmitting] = useState(false)
  const [depositError, setDepositError] = useState<string | null>(null)
  const [depositErrorField, setDepositErrorField] = useState<string | null>(null)

  // หน้าต่างแก้ไขเช็ค
  const [editOpen, setEditOpen] = useState(false)
  const [editTarget, setEditTarget] = useState<Arm220ChequeItem | null>(null)
  const [editStatus, setEditStatus] = useState("O")
  const [editDate, setEditDate] = useState("")
  const [editPayin, setEditPayin] = useState("L")
  const [editBank, setEditBank] = useState("")
  const [editChequeNo, setEditChequeNo] = useState("")
  const [editConfirmStep, setEditConfirmStep] = useState(false)
  const [editSaving, setEditSaving] = useState(false)
  const [editError, setEditError] = useState<string | null>(null)
  const [editErrorField, setEditErrorField] = useState<string | null>(null)

  // หน้าต่างรายละเอียดและค้นหา
  const [detailOpen, setDetailOpen] = useState(false)
  const [detailTarget, setDetailTarget] = useState<Arm220ChequeItem | null>(null)
  const [reversing, setReversing] = useState(false)
  const [detailError, setDetailError] = useState<string | null>(null)

  const [customerSearchOpen, setCustomerSearchOpen] = useState(false)
  const [customerSearchQuery, setCustomerSearchQuery] = useState("")
  const [customerResults, setCustomerResults] = useState<Arm220CustomerItem[]>([])
  const [customerLoading, setCustomerLoading] = useState(false)

  const [branchSearchOpen, setBranchSearchOpen] = useState(false)
  const [bankSearchTarget, setBankSearchTarget] = useState<"deposit" | "edit" | null>(null)

  // หน้าต่างพิมพ์ใบนำฝาก
  const [printOpen, setPrintOpen] = useState(false)
  const [printPayload, setPrintPayload] = useState<Arm220PrintPayload | null>(null)

  const activeRow = useMemo(() => {
    if (items.length === 0) return null
    return items.find((r) => getChequeRowKey(r) === activeRowKey) || items[0]
  }, [items, activeRowKey])

  // โหลดข้อมูลตั้งต้น
  useEffect(() => {
    fetch(`${API_BASE}/api/v1/receipts/arm220c/lookups`)
      .then((res) => (res.ok ? res.json().catch(() => null) : null))
      .then((data) => {
        if (data && data.companies) setLookups(data)
      })
      .catch(() => {})
  }, [])

  // โหลดรายการเช็ค & รายการบัญชีแยกประเภท
  const fetchData = useCallback(async () => {
    setLoading(true)
    setListError(null)
    try {
      const params = new URLSearchParams()
      params.set("tab", activeTab === "gl" ? "deposited" : activeTab)
      if (companyFilter !== "ALL") params.set("company_code", companyFilter)
      if (branchFilter !== "ALL") params.set("branch_code", branchFilter)
      if (bankFilter !== "ALL") params.set("bank_code", bankFilter)
      if (statusFilter !== "ALL") params.set("status", statusFilter)
      if (dateFrom.trim()) params.set("from_date", dateFrom.trim())
      if (dateTo.trim()) params.set("to_date", dateTo.trim())
      if (customerFilter.trim()) params.set("customer_code", customerFilter.trim())
      if (searchQuery.trim()) params.set("search", searchQuery.trim())

      const glParams = new URLSearchParams()
      if (companyFilter !== "ALL") glParams.set("company_code", companyFilter)
      if (branchFilter !== "ALL") glParams.set("branch_code", branchFilter)
      if (dateFrom.trim()) glParams.set("from_date", dateFrom.trim())
      if (dateTo.trim()) glParams.set("to_date", dateTo.trim())
      if (searchQuery.trim()) glParams.set("search", searchQuery.trim())

      const [resChq, resGl] = await Promise.all([
        fetch(`${API_BASE}/api/v1/receipts/arm220c/cheques?${params.toString()}`),
        fetch(`${API_BASE}/api/v1/receipts/arm220c/gl-entries?${glParams.toString()}`),
      ])

      if (!resChq.ok) {
        const errJ = await resChq.json().catch(() => ({}))
        throw new Error(extractApiError(errJ, "ไม่สามารถโหลดรายการเช็ครับได้").message)
      }
      const chqData = await resChq.json().catch(() => ({}))
      const nextItems: Arm220ChequeItem[] = chqData.items || []
      setItems(nextItems)
      setTotalAmount(Number(chqData.total_amount) || 0)
      if (chqData.counts) setCounts(chqData.counts)
      if (nextItems.length > 0 && !activeRowKey) {
        setActiveRowKey(getChequeRowKey(nextItems[0]))
      }

      if (resGl.ok) {
        const glData = await resGl.json().catch(() => ({}))
        setGlEntries(glData.items || [])
        setGlDebitTotal(Number(glData.debit_total) || 0)
        setGlCreditTotal(Number(glData.credit_total) || 0)
      }
    } catch (e: any) {
      setListError(e.message || "เกิดข้อผิดพลาดในการโหลดข้อมูล")
    } finally {
      setLoading(false)
    }
  }, [activeTab, companyFilter, branchFilter, bankFilter, statusFilter, dateFrom, dateTo, customerFilter, searchQuery])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  // ค้นหาลูกค้า
  useEffect(() => {
    if (!customerSearchOpen) return
    let active = true
    setCustomerLoading(true)
    const params = new URLSearchParams()
    if (customerSearchQuery.trim()) params.set("search", customerSearchQuery.trim())
    if (companyFilter !== "ALL") params.set("company_code", companyFilter)
    params.set("limit", "100")

    fetch(`${API_BASE}/api/v1/receipts/arm220c/customers?${params.toString()}`)
      .then((res) => (res.ok ? res.json().catch(() => ({ items: [] })) : { items: [] }))
      .then((d) => {
        if (active) setCustomerResults(d.items || [])
      })
      .catch(() => {
        if (active) setCustomerResults([])
      })
      .finally(() => {
        if (active) setCustomerLoading(false)
      })
    return () => {
      active = false
    }
  }, [customerSearchOpen, customerSearchQuery, companyFilter])

  // พรีวิวคู่บัญชีแยกประเภทอัตโนมัติในหน้าต่างนำฝาก
  useEffect(() => {
    if (!depositOpen || depositTargets.length === 0) return
    let active = true
    setPreviewLoading(true)
    fetch(`${API_BASE}/api/v1/receipts/arm220c/preview-gl`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        items: depositTargets.map((c) => ({
          year_2d: c.year_2d,
          company_code: c.company_code,
          branch_code: c.branch_code,
          doc_code: c.doc_code,
          doc_no: c.doc_no,
          seq_no: c.seq_no,
        })),
        clear_date: clearDate,
        deposit_bank_code: depositBankCode.trim() || undefined,
        payin_type: depositPayin || undefined,
        narrative: depositNarrative.trim() || undefined,
      }),
    })
      .then(async (res) => {
        if (!res.ok) return null
        return res.json().catch(() => null)
      })
      .then((data) => {
        if (active && data) setGlPreview(data)
      })
      .catch(() => {})
      .finally(() => {
        if (active) setPreviewLoading(false)
      })
    return () => {
      active = false
    }
  }, [depositOpen, depositTargets, clearDate, depositBankCode, depositPayin, depositNarrative])

  const handleToggleKey = (row: Arm220ChequeItem) => {
    const k = getChequeRowKey(row)
    setSelectedKeys((prev) => {
      const next = new Set(prev)
      if (next.has(k)) next.delete(k)
      else next.add(k)
      return next
    })
  }

  const handleTogglePageKeys = (rows: Arm220ChequeItem[]) => {
    const keys = rows.map(getChequeRowKey)
    const allSelected = keys.length > 0 && keys.every((k) => selectedKeys.has(k))
    setSelectedKeys((prev) => {
      const next = new Set(prev)
      keys.forEach((k) => {
        if (allSelected) next.delete(k)
        else next.add(k)
      })
      return next
    })
  }

  const openDepositModal = (targets: Arm220ChequeItem[]) => {
    const eligible = targets.filter((r) => r.doc_status === "A" && r.cheque_status !== "P")
    if (eligible.length === 0) {
      setListError("กรุณาเลือกเช็ครับที่รอนำฝากอย่างน้อย 1 ฉบับ")
      return
    }
    setListError(null)
    setDepositTargets(eligible)
    setClearDate(getTodayDateStr())
    setDepositBankCode("")
    setDepositPayin("")
    setDepositNarrative("")
    setDepositError(null)
    setDepositErrorField(null)
    setGlPreview(null)
    setDepositOpen(true)
  }

  const handleConfirmDeposit = async () => {
    setDepositError(null)
    setDepositErrorField(null)
    if (!clearDate.trim()) {
      setDepositError("กรุณาระบุวันที่นำฝากเช็คให้ถูกต้อง (วว/ดด/ปป)")
      setDepositErrorField("clear_date")
      return
    }
    setDepositSubmitting(true)
    try {
      const res = await fetch(`${API_BASE}/api/v1/receipts/arm220c/deposit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: depositTargets.map((c) => ({
            year_2d: c.year_2d,
            company_code: c.company_code,
            branch_code: c.branch_code,
            doc_code: c.doc_code,
            doc_no: c.doc_no,
            seq_no: c.seq_no,
          })),
          clear_date: clearDate.trim(),
          deposit_bank_code: depositBankCode.trim() || undefined,
          payin_type: depositPayin || undefined,
          narrative: depositNarrative.trim() || undefined,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        const parsed = extractApiError(data, "ไม่สามารถบันทึกการนำฝากเช็คได้")
        setDepositError(parsed.message)
        setDepositErrorField(parsed.field)
        return
      }

      setDepositOpen(false)
      setSelectedKeys(new Set())
      setSuccessMessage(data.message || "นำฝากเช็คเข้าบัญชีเรียบร้อยแล้ว")

      // เปิดตัวอย่างใบนำฝากเช็คทันทีหลังบันทึกสำเร็จ
      const firstTarget = depositTargets[0]
      const voucherText = (data.voucher_nos || [])
        .map((v: any) => formatDocNo6(v.voucher_no))
        .join(", ")
      setPrintPayload({
        title: "ใบนำฝากเช็คเข้าบัญชี",
        company_name: firstTarget?.company_name || "บริษัท ระยองอีซูซุเซลส์ จำกัด",
        branch_name: firstTarget?.branch_name || "สำนักงานใหญ่",
        clear_date: data.clear_date || clearDate,
        voucher_nos: voucherText,
        cheques: (data.cheques || []).map((ch: any) => {
          const bk = lookups.banks.find((b) => b.code === ch.bank_code)
          return {
            cheque_no: ch.cheque_no,
            doc_no: ch.doc_no,
            customer_code: ch.customer_code,
            customer_name: ch.customer_name,
            orig_cheque_date: ch.orig_cheque_date,
            clear_date: ch.clear_date,
            bank_code: ch.bank_code,
            bank_name: bk?.name || ch.bank_code,
            payin_label: ch.payin_type === "U" ? "ต่างจังหวัด" : "ในเขต",
            amount: Number(ch.amount) || 0,
          }
        }),
        gl_lines: data.gl_lines || [],
        total_amount: Number(data.total_amount) || 0,
      })
      setPrintOpen(true)
      fetchData()
    } catch {
      setDepositError("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้")
    } finally {
      setDepositSubmitting(false)
    }
  }

  const openEditModal = (row: Arm220ChequeItem) => {
    setEditTarget(row)
    setEditStatus(row.cheque_status || "O")
    setEditDate(row.cheque_date || getTodayDateStr())
    setEditPayin(row.payin_type || "L")
    setEditBank(row.bank_code || "")
    setEditChequeNo(row.cheque_no || "")
    setEditConfirmStep(false)
    setEditError(null)
    setEditErrorField(null)
    setEditOpen(true)
  }

  const handleSubmitEdit = async () => {
    if (!editTarget) return
    setEditError(null)
    setEditErrorField(null)
    if (!editDate.trim()) {
      setEditError("กรุณาระบุวันที่หน้าเช็คให้ถูกต้อง (วว/ดด/ปป)")
      setEditErrorField("cheque_date")
      return
    }
    if (!editBank.trim()) {
      setEditError("กรุณาระบุรหัสธนาคาร")
      setEditErrorField("bank_code")
      return
    }
    if (!editChequeNo.trim()) {
      setEditError("กรุณาระบุเลขที่เช็ค")
      setEditErrorField("cheque_no")
      return
    }
    if (!editConfirmStep) {
      setEditConfirmStep(true)
      return
    }

    setEditSaving(true)
    try {
      const res = await fetch(`${API_BASE}/api/v1/receipts/arm220c/cheque`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          key: {
            year_2d: editTarget.year_2d,
            company_code: editTarget.company_code,
            branch_code: editTarget.branch_code,
            doc_code: editTarget.doc_code,
            doc_no: editTarget.doc_no,
            seq_no: editTarget.seq_no,
          },
          cheque_status: editStatus,
          cheque_date: editDate.trim(),
          payin_type: editPayin,
          bank_code: editBank.trim().toUpperCase(),
          cheque_no: editChequeNo.trim(),
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        const parsed = extractApiError(data, "ไม่สามารถบันทึกการแก้ไขข้อมูลเช็คได้")
        setEditError(parsed.message)
        setEditErrorField(parsed.field)
        setEditConfirmStep(false)
        return
      }
      setEditOpen(false)
      setSuccessMessage(data.message || "บันทึกการแก้ไขข้อมูลเช็คเรียบร้อยแล้ว")
      fetchData()
    } catch {
      setEditError("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้")
    } finally {
      setEditSaving(false)
    }
  }

  const handleReverseDeposit = async (cheque: Arm220ChequeItem) => {
    setDetailError(null)
    setReversing(true)
    try {
      const res = await fetch(`${API_BASE}/api/v1/receipts/arm220c/reverse`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          key: {
            year_2d: cheque.year_2d,
            company_code: cheque.company_code,
            branch_code: cheque.branch_code,
            doc_code: cheque.doc_code,
            doc_no: cheque.doc_no,
            seq_no: cheque.seq_no,
          },
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setDetailError(extractApiError(data, "ไม่สามารถยกเลิกการนำฝากเช็คได้").message)
        return
      }
      setDetailOpen(false)
      setSuccessMessage(data.message || "ยกเลิกการนำฝากเช็คเรียบร้อยแล้ว")
      fetchData()
    } catch {
      setDetailError("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้")
    } finally {
      setReversing(false)
    }
  }

  const openPrintForRows = (rowsToPrint: Arm220ChequeItem[], customGl?: Arm220GlEntry[]) => {
    if (rowsToPrint.length === 0) return
    const first = rowsToPrint[0]
    const total = rowsToPrint.reduce((s, r) => s + (r.amount || 0), 0)
    const vouSet = Array.from(new Set(rowsToPrint.map((r) => r.gl_voucher_no).filter((v) => v > 0)))
    const glList =
      customGl ||
      glEntries.filter((g) =>
        rowsToPrint.some(
          (r) => g.cheque_no === r.cheque_no || (r.gl_voucher_no > 0 && g.voucher_no === r.gl_voucher_no)
        )
      )
    setPrintPayload({
      title: "ใบนำฝากเช็คเข้าบัญชี",
      company_name: first.company_name || "บริษัท ระยองอีซูซุเซลส์ จำกัด",
      branch_name: first.branch_name || "สำนักงานใหญ่",
      clear_date: first.clear_date || getTodayDateStr(),
      voucher_nos: vouSet.map((v) => formatDocNo6(v)).join(", "),
      cheques: rowsToPrint.map((r) => ({
        cheque_no: r.cheque_no,
        doc_no: r.doc_no,
        customer_code: r.customer_code,
        customer_name: r.customer_name,
        orig_cheque_date: r.cheque_date,
        clear_date: r.clear_date,
        bank_code: r.bank_code,
        bank_name: r.bank_name,
        payin_label: r.payin_label,
        amount: r.amount,
      })),
      gl_lines: glList,
      total_amount: total,
    })
    setPrintOpen(true)
  }

  const handleExportExcel = () => {
    if (activeTab === "gl") {
      if (glEntries.length === 0) return
      exportReportToExcel({
        reportCode: "รายการลงบัญชีนำฝากเช็ค",
        reportTitle: "รายงานการลงบัญชีแยกประเภทการนำฝากเช็คเข้าบัญชี",
        params: {
          ช่วงวันที่: dateFrom && dateTo ? `${dateFrom} - ${dateTo}` : "ทั้งหมด",
        },
        headers: ["วันที่ลงบัญชี", "เลขที่ใบสำคัญ", "ลำดับ", "รหัสบัญชี", "ชื่อบัญชี", "เลขที่เช็ค", "คำอธิบาย", "เดบิต", "เครดิต"],
        rows: glEntries.map((g) => [
          g.post_date,
          formatDocNo6(g.voucher_no),
          g.seq_no,
          g.account_code,
          g.account_name,
          g.cheque_no,
          g.narrative,
          g.debit_amount,
          g.credit_amount,
        ]),
        summary: {
          ยอดเดบิตรวม: glDebitTotal,
          ยอดเครดิตรวม: glCreditTotal,
        },
      })
      return
    }
    if (items.length === 0) return
    exportReportToExcel({
      reportCode: "ทะเบียนนำฝากเช็คเข้าบัญชี",
      reportTitle: "รายงานทะเบียนเช็ครับและการนำฝากเช็คเข้าบัญชี",
      params: {
        สถานะ: activeTab === "pending" ? "เช็ครับที่รอนำฝาก" : "ประวัติเช็คที่นำฝากแล้ว",
        ช่วงวันที่ครบกำหนด: dateFrom && dateTo ? `${dateFrom} - ${dateTo}` : "ทั้งหมด",
      },
      headers: [
        "สถานะ", "วันครบกำหนด", "วันที่นำฝากจริง", "เลขที่เช็ค", "รหัสธนาคาร", "ชื่อธนาคาร",
        "ประเภทนำฝาก", "รหัสลูกค้า", "ชื่อลูกค้า", "เลขที่ใบเสร็จ", "จำนวนเงิน",
      ],
      rows: items.map((r) => [
        r.cheque_status_label, r.cheque_date, r.clear_date, r.cheque_no, r.bank_code, r.bank_name,
        r.payin_label, r.customer_code, r.customer_name, formatDocNo6(r.doc_no), r.amount,
      ]),
      summary: {
        จำนวนเช็คทั้งหมด: `${items.length} ฉบับ`,
        ยอดรวมเช็คสุทธิ: totalAmount,
      },
    })
  }

  // คีย์บอร์ดลัด
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        router.push("/receipts")
      } else if (e.key === "F5") {
        e.preventDefault()
        fetchData()
      } else if (e.key === "F2") {
        e.preventDefault()
        if (!depositOpen && !editOpen && !detailOpen) {
          setCustomerSearchOpen(true)
        }
      } else if (e.key === "F1") {
        e.preventDefault()
        if (!depositOpen && !editOpen && activeRow) {
          openEditModal(activeRow)
        }
      } else if (e.key === "F12" || e.key === "Escape") {
        if (bankSearchTarget) {
          e.preventDefault()
          setBankSearchTarget(null)
        } else if (branchSearchOpen) {
          e.preventDefault()
          setBranchSearchOpen(false)
        } else if (customerSearchOpen) {
          e.preventDefault()
          setCustomerSearchOpen(false)
        } else if (printOpen) {
          e.preventDefault()
          setPrintOpen(false)
        } else if (detailOpen) {
          e.preventDefault()
          setDetailOpen(false)
        } else if (editOpen) {
          e.preventDefault()
          setEditOpen(false)
        } else if (depositOpen) {
          e.preventDefault()
          setDepositOpen(false)
        }
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [
    router, fetchData, activeRow, depositOpen, editOpen, detailOpen,
    printOpen, customerSearchOpen, branchSearchOpen, bankSearchTarget,
  ])

  const selectedCheques = items.filter((r) => selectedKeys.has(getChequeRowKey(r)))
  const branchLookupItems = lookups.branches
    .filter((b) => companyFilter === "ALL" || b.company_code === companyFilter)
    .map((b) => ({ code: b.code, name: `${b.company_code} — ${b.name}`, extra: b.company_code }))
  const bankLookupItems = lookups.banks.map((b) => ({ code: b.code, name: b.name }))

  return (
    <div className="h-[calc(100vh-3.5rem)] p-2 sm:p-3 flex flex-col">
      <Arm220ListView
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        lookups={lookups}
        items={items}
        glEntries={glEntries}
        counts={counts}
        totalAmount={totalAmount}
        glDebitTotal={glDebitTotal}
        glCreditTotal={glCreditTotal}
        loading={loading}
        listError={listError}
        successMessage={successMessage}
        onClearMessages={() => {
          setListError(null)
          setSuccessMessage(null)
        }}
        page={page}
        setPage={setPage}
        selectedKeys={selectedKeys}
        onToggleKey={handleToggleKey}
        onTogglePageKeys={handleTogglePageKeys}
        activeRowKey={activeRow ? getChequeRowKey(activeRow) : null}
        activeRow={activeRow}
        onSelectRow={(row) => setActiveRowKey(getChequeRowKey(row))}
        onDoubleClickRow={(row) => {
          setActiveRowKey(getChequeRowKey(row))
          if (row.doc_status === "A" && row.cheque_status !== "P") openDepositModal([row])
          else {
            setDetailTarget(row)
            setDetailError(null)
            setDetailOpen(true)
          }
        }}
        companyFilter={companyFilter}
        setCompanyFilter={setCompanyFilter}
        branchFilter={branchFilter}
        setBranchFilter={setBranchFilter}
        bankFilter={bankFilter}
        setBankFilter={setBankFilter}
        statusFilter={statusFilter}
        setStatusFilter={setStatusFilter}
        dateFrom={dateFrom}
        setDateFrom={setDateFrom}
        dateTo={dateTo}
        setDateTo={setDateTo}
        customerFilter={customerFilter}
        setCustomerFilter={(v) => {
          setCustomerFilter(v)
          if (!v.trim()) setCustomerFilterName("")
        }}
        customerFilterName={customerFilterName}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        onOpenCustomerSearch={() => setCustomerSearchOpen(true)}
        onOpenBranchSearch={() => setBranchSearchOpen(true)}
        onOpenDepositSelected={() =>
          openDepositModal(selectedCheques.length > 0 ? selectedCheques : activeRow ? [activeRow] : [])
        }
        onDepositSingle={(row) => openDepositModal([row])}
        onEditSelected={openEditModal}
        onViewDetail={(row) => {
          setDetailTarget(row)
          setDetailError(null)
          setDetailOpen(true)
        }}
        onPrintSelected={() =>
          openPrintForRows(selectedCheques.length > 0 ? selectedCheques : activeRow ? [activeRow] : items)
        }
        onExportExcel={handleExportExcel}
        onRefresh={fetchData}
        onExit={() => router.push("/receipts")}
      />

      <Arm220DepositModal
        open={depositOpen}
        onOpenChange={setDepositOpen}
        cheques={depositTargets}
        lookups={lookups}
        clearDate={clearDate}
        setClearDate={setClearDate}
        depositBankCode={depositBankCode}
        setDepositBankCode={setDepositBankCode}
        payinType={depositPayin}
        setPayinType={setDepositPayin}
        narrative={depositNarrative}
        setNarrative={setDepositNarrative}
        glPreview={glPreview}
        previewLoading={previewLoading}
        submitting={depositSubmitting}
        formError={depositError}
        errorField={depositErrorField}
        onClearError={() => {
          setDepositError(null)
          setDepositErrorField(null)
        }}
        onOpenBankSearch={() => setBankSearchTarget("deposit")}
        onConfirmDeposit={handleConfirmDeposit}
      />

      <Arm220EditChequeModal
        open={editOpen}
        onOpenChange={setEditOpen}
        cheque={editTarget}
        lookups={lookups}
        editStatus={editStatus}
        setEditStatus={setEditStatus}
        editDate={editDate}
        setEditDate={setEditDate}
        editPayin={editPayin}
        setEditPayin={setEditPayin}
        editBank={editBank}
        setEditBank={setEditBank}
        editChequeNo={editChequeNo}
        setEditChequeNo={setEditChequeNo}
        confirmStep={editConfirmStep}
        setConfirmStep={setEditConfirmStep}
        saving={editSaving}
        formError={editError}
        errorField={editErrorField}
        onClearError={() => {
          setEditError(null)
          setEditErrorField(null)
        }}
        onOpenBankSearch={() => setBankSearchTarget("edit")}
        onSubmitEdit={handleSubmitEdit}
      />

      <Arm220DetailModal
        open={detailOpen}
        onOpenChange={setDetailOpen}
        cheque={detailTarget}
        glEntries={glEntries}
        reversing={reversing}
        detailError={detailError}
        onPrintSlip={(chq, gl) => {
          setDetailOpen(false)
          openPrintForRows([chq], gl)
        }}
        onReverseDeposit={handleReverseDeposit}
      />

      <Arm220CustomerSearchModal
        open={customerSearchOpen}
        onOpenChange={setCustomerSearchOpen}
        customers={customerResults}
        loading={customerLoading}
        searchQuery={customerSearchQuery}
        setSearchQuery={setCustomerSearchQuery}
        onSelectCustomer={(c) => {
          setCustomerFilter(c.customer_code)
          setCustomerFilterName(c.customer_name)
          setPage(1)
        }}
      />

      <Arm220CodeLookupModal
        open={branchSearchOpen}
        onOpenChange={setBranchSearchOpen}
        title="ค้นหารหัสสาขา"
        mode="branch"
        items={branchLookupItems}
        onSelect={(code) => {
          setBranchFilter(code)
          setPage(1)
        }}
      />

      <Arm220CodeLookupModal
        open={bankSearchTarget !== null}
        onOpenChange={(v) => {
          if (!v) setBankSearchTarget(null)
        }}
        title="ค้นหารหัสธนาคาร"
        mode="bank"
        items={bankLookupItems}
        onSelect={(code) => {
          if (bankSearchTarget === "deposit") {
            setDepositBankCode(code)
            setDepositError(null)
            setDepositErrorField(null)
          } else if (bankSearchTarget === "edit") {
            setEditBank(code)
            setEditError(null)
            setEditErrorField(null)
          }
          setBankSearchTarget(null)
        }}
      />

      <Arm220PrintModal
        open={printOpen}
        onOpenChange={setPrintOpen}
        data={printPayload}
      />
    </div>
  )
}
