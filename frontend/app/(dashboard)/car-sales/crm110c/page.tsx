'use client'

import React, { useState, useEffect, useCallback, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import {
  Search,
  UserPlus,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ChevronLeft,
  ChevronRight,
  LogOut,
} from 'lucide-react'
import { parseAS400Date } from '@/components/ui/as400-date-picker'
import {
  CarCustomer,
  CarIdCardItem,
  CustomerFormState,
  DEFAULT_LOOKUPS,
  EMPTY_FORM,
  MasterLookups,
  calculateAgeYMD,
} from './types'
import { CustomerModal } from './CustomerModal'
import { Ssm120CorporateTab } from './Ssm120CorporateTab'

export default function CRM110CCustomerMasterPage() {
  const router = useRouter()
  const [customers, setCustomers] = useState<CarCustomer[]>([])
  const [totalCount, setTotalCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [generatingCode, setGeneratingCode] = useState(false)
  const [lookups, setLookups] = useState<MasterLookups>(DEFAULT_LOOKUPS)

  // Filters & Pagination
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState<'1' | '2'>('1')
  const [corporateTotal, setCorporateTotal] = useState(0)
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [selectedIndex, setSelectedIndex] = useState<number>(0)
  const [currentPage, setCurrentPage] = useState(1)
  const itemsPerPage = 10

  // Modal & Form State
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [isEditMode, setIsEditMode] = useState(false)
  const [activeTab, setActiveTab] = useState<1 | 2 | 3 | 4 | 5 | 6 | 7>(1)
  const [form, setForm] = useState<CustomerFormState>(EMPTY_FORM)
  const [ordersHistory, setOrdersHistory] = useState<Record<string, unknown>[]>([])

  // Toast Notification
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const showToast = useCallback((type: 'success' | 'error', text: string) => {
    setToast({ type, text })
    setTimeout(() => setToast(null), 3500)
  }, [])

  useEffect(() => {
    fetch('/api/v1/car/master-lookups?company_code=ALL')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) {
          setLookups((prev) => ({
            CM: data.CM?.length ? data.CM : prev.CM,
            BN: data.BN?.length ? data.BN : prev.BN,
            PE: data.PE?.length ? data.PE : prev.PE,
            NA: data.NA?.length ? data.NA : prev.NA,
            NT: data.NT?.length ? data.NT : prev.NT,
            RL: data.RL?.length ? data.RL : prev.RL,
            ST: data.ST?.length ? data.ST : prev.ST,
            OC: data.OC?.length ? data.OC : prev.OC,
            PS: data.PS?.length ? data.PS : prev.PS,
            BU: data.BU?.length ? data.BU : prev.BU,
            CR: data.CR?.length ? data.CR : prev.CR,
            OB: data.OB?.length ? data.OB : prev.OB,
            BD: data.BD?.length ? data.BD : prev.BD,
            BK: data.BK?.length ? data.BK : prev.BK,
            RT: data.RT?.length ? data.RT : prev.RT,
          }))
        }
      })
      .catch(() => {})
  }, [])

  const fetchCustomers = useCallback(async (options?: { preservePage?: boolean; highlightCustomerNo?: number | null }) => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (search.trim()) params.set('search', search.trim())
      params.set('customer_type', '1')
      if (statusFilter !== 'ALL') params.set('status', statusFilter)
      params.set('limit', '300')

      const res = await fetch(`/api/v1/car/customers?${params.toString()}`)
      if (!res.ok) throw new Error('Failed to fetch customers')
      const data = await res.json()
      const items: CarCustomer[] = data.items || []
      setCustomers(items)
      setTotalCount(data.total || 0)
      if (options?.highlightCustomerNo != null) {
        const matchIdx = items.findIndex((c) => c.customer_no === options.highlightCustomerNo)
        if (matchIdx >= 0) {
          setCurrentPage(Math.floor(matchIdx / itemsPerPage) + 1)
          setSelectedIndex(matchIdx % itemsPerPage)
          return
        }
      }
      if (options?.preservePage) {
        const maxPage = Math.max(1, Math.ceil(items.length / itemsPerPage))
        setCurrentPage((prev) => Math.min(prev, maxPage))
      } else {
        setSelectedIndex(0)
        setCurrentPage(1)
      }
    } catch {
      showToast('error', 'ไม่สามารถโหลดข้อมูลประวัติลูกค้าได้')
    } finally {
      setLoading(false)
    }
  }, [search, statusFilter, showToast])

  useEffect(() => {
    if (typeFilter !== '1') return
    const timer = setTimeout(() => {
      fetchCustomers()
    }, 200)
    return () => clearTimeout(timer)
  }, [fetchCustomers, typeFilter])

  const handleGenerateNextCode = useCallback(async () => {
    if (isEditMode) return
    setGeneratingCode(true)
    try {
      const params = new URLSearchParams({
        company_code: form.company_code || '99',
        branch_code: form.branch_code || '00',
      })
      const res = await fetch(`/api/v1/car/customers/next-code?${params.toString()}`)
      if (!res.ok) throw new Error('Failed')
      const data = await res.json()
      setForm((prev) => ({ ...prev, customer_no: data.customer_no }))
      showToast('success', `สร้างรหัสลูกค้าอัตโนมัติ: ${data.customer_no}`)
    } catch {
      showToast('error', 'ไม่สามารถสร้างรหัสลูกค้าอัตโนมัติได้')
    } finally {
      setGeneratingCode(false)
    }
  }, [isEditMode, form.company_code, form.branch_code])

  const openAddModal = useCallback(() => {
    setIsEditMode(false)
    setForm({
      ...EMPTY_FORM,
      company_code: lookups.CM[0]?.code || '99',
      branch_code: lookups.BN[0]?.code || '00',
    })
    setOrdersHistory([])
    setActiveTab(1)
    setIsModalOpen(true)
  }, [lookups.CM, lookups.BN])

  const openEditModal = useCallback(async (cust: CarCustomer) => {
    setIsEditMode(true)
    setActiveTab(1)
    setIsModalOpen(true)
    try {
      const qs = new URLSearchParams()
      if (cust.company_code) qs.set('company_code', cust.company_code)
      if (cust.branch_code) qs.set('branch_code', cust.branch_code)
      if (cust.entity_type) qs.set('entity_type', cust.entity_type)
      const qStr = qs.toString()
      const res = await fetch(`/api/v1/car/customers/${cust.customer_no}${qStr ? `?${qStr}` : ''}`)
      if (!res.ok) throw new Error('Failed to fetch detail')
      const detail = await res.json()
      const loadedCards: CarIdCardItem[] =
        detail.id_cards && detail.id_cards.length > 0
          ? detail.id_cards
          : [
              {
                seq: 1,
                card_code: '001',
                card_type_name: 'บัตรประจำตัวประชาชน',
                card_no: detail.id_card || '',
                issue_date: '',
                expire_date: '',
                issue_place: '',
                status: 'A',
              },
            ]
      const natVal = !detail.nationality || detail.nationality === '001' ? 'THA' : detail.nationality
      const raceVal = !detail.race || detail.race === '001' ? 'THA' : detail.race
      setForm({
        customer_no: detail.customer_no,
        company_code: detail.company_code || cust.company_code || '99',
        branch_code: detail.branch_code || cust.branch_code || '00',
        entity_type: detail.entity_type || cust.entity_type || '1',
        prefix: detail.prefix || '1',
        first_name: detail.first_name || '',
        last_name: detail.last_name || '',
        status: detail.status || 'A',
        gender: detail.gender || 'M',
        marital_status: detail.marital_status || 'S',
        birth_date: detail.birth_date || '',
        nationality: natVal,
        race: raceVal,
        religion: detail.religion || '001',
        customer_status: detail.customer_status || '01',
        reg_address1: detail.reg_address1 || '',
        reg_address2: detail.reg_address2 || '',
        reg_zipcode: detail.reg_zipcode || '',
        phone: detail.phone || '',
        id_card: detail.id_card || (loadedCards[0]?.card_no ?? ''),
        spouse_first_name: detail.spouse_first_name || detail.spouse_name || '',
        spouse_last_name: detail.spouse_last_name || '',
        spouse_birth_date: detail.spouse_birth_date || '',
        spouse_working: detail.spouse_working || 'Y',
        spouse_income: Number(detail.spouse_income || 0),
        children_studying: Number(detail.children_studying || 0),
        children_not_studying: Number(detail.children_not_studying || 0),
        employment_type: detail.employment_type || 'P',
        occupation_code: detail.occupation_code || '',
        position: detail.position || '',
        business_type: detail.business_type || detail.occupation || '',
        salary: Number(detail.salary || 0),
        bonus: Number(detail.bonus || 0),
        other_income: Number(detail.other_income || 0),
        expenses: Number(detail.expenses || 0),
        workplace_name: detail.workplace_name || '',
        workplace_address1: detail.workplace_address1 || '',
        workplace_address2: detail.workplace_address2 || '',
        workplace_zipcode: detail.workplace_zipcode || '',
        workplace_phone: detail.workplace_phone || '',
        hire_date: detail.hire_date || '',
        id_cards: loadedCards,
        cur_address1: detail.cur_address1 || '',
        cur_address2: detail.cur_address2 || '',
        cur_zipcode: detail.cur_zipcode || '',
        cur_phone: detail.cur_phone || '',
        residence_start_date: detail.residence_start_date || '',
        residence_status: detail.residence_status || '1',
        monthly_rent: Number(detail.monthly_rent || 0),
        doc_address1: detail.doc_address1 || '',
        doc_address2: detail.doc_address2 || '',
        doc_zipcode: detail.doc_zipcode || '',
        doc_phone: detail.doc_phone || '',
        vehicle_purpose: detail.vehicle_purpose || '',
        vehicle_brand: detail.vehicle_brand || '',
        leasing_company: detail.leasing_company || '',
        monthly_installment: Number(detail.monthly_installment || 0),
        credit_card_code: detail.credit_card_code || '',
        reference_person: detail.reference_person || '',
        reference_relation: detail.reference_relation || '',
        reference_address1: detail.reference_address1 || '',
        reference_address2: detail.reference_address2 || '',
        reference_phone: detail.reference_phone || '',
      })
      setOrdersHistory(detail.orders_history || [])
    } catch {
      showToast('error', 'ไม่สามารถโหลดข้อมูลรายละเอียดลูกค้าได้')
    }
  }, [])

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    if (!form.first_name.trim()) {
      showToast('error', 'กรุณาระบุชื่อลูกค้า')
      setActiveTab(1)
      return
    }
    setSaving(true)
    try {
      const qs = new URLSearchParams()
      if (isEditMode) {
        if (form.company_code) qs.set('company_code', form.company_code)
        if (form.branch_code) qs.set('branch_code', form.branch_code)
        if (form.entity_type) qs.set('entity_type', form.entity_type)
      }
      const url = isEditMode
        ? `/api/v1/car/customers/${form.customer_no}${qs.toString() ? `?${qs.toString()}` : ''}`
        : '/api/v1/car/customers'
      const method = isEditMode ? 'PUT' : 'POST'
      const syncedCards = [...form.id_cards]
      if (form.id_card.trim()) {
        const idx001 = syncedCards.findIndex((c) => c.card_code === '001')
        if (idx001 >= 0) {
          syncedCards[idx001] = { ...syncedCards[idx001], card_no: form.id_card.trim() }
        } else {
          syncedCards.unshift({
            seq: 1,
            card_code: '001',
            card_type_name: 'บัตรประจำตัวประชาชน',
            card_no: form.id_card.trim(),
            issue_date: '',
            expire_date: '',
            issue_place: '',
            status: 'A',
          })
        }
      }
      const payload = { ...form, id_cards: syncedCards, occupation: form.business_type }
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.detail || 'เกิดข้อผิดพลาดในการบันทึกข้อมูล')
      showToast('success', data.message || 'บันทึกประวัติลูกค้าเรียบร้อยแล้ว')
      setIsModalOpen(false)
      fetchCustomers({ preservePage: isEditMode, highlightCustomerNo: data.customer_no ?? form.customer_no })
    } catch (err: unknown) {
      showToast('error', err instanceof Error ? err.message : 'ไม่สามารถบันทึกข้อมูลได้')
    } finally {
      setSaving(false)
    }
  }

  const handleAddIdCardRow = () => {
    setForm((prev) => ({
      ...prev,
      id_cards: [
        ...prev.id_cards,
        {
          seq: prev.id_cards.length + 1,
          card_code: '002',
          card_type_name: 'บัตรประจำตัวผู้เสียภาษี',
          card_no: '',
          issue_date: '',
          expire_date: '',
          issue_place: '',
          status: 'A',
        },
      ],
    }))
  }

  const handleRemoveIdCardRow = (index: number) => {
    setForm((prev) => {
      const next = prev.id_cards.filter((_, idx) => idx !== index)
      return { ...prev, id_cards: next.map((c, idx) => ({ ...c, seq: idx + 1 })) }
    })
  }

  const handleUpdateIdCardRow = (index: number, field: keyof CarIdCardItem, value: string) => {
    setForm((prev) => {
      const next = [...prev.id_cards]
      next[index] = { ...next[index], [field]: value }
      let primaryId = prev.id_card
      if (next[index].card_code === '001' && field === 'card_no') primaryId = value
      return { ...prev, id_cards: next, id_card: primaryId }
    })
  }

  const copyRegAddressToCurrent = () => {
    setForm((prev) => ({
      ...prev,
      cur_address1: prev.reg_address1,
      cur_address2: prev.reg_address2,
      cur_zipcode: prev.reg_zipcode,
      cur_phone: prev.phone,
    }))
    showToast('success', 'คัดลอกที่อยู่ตามบัตรประชาชนมายังที่อยู่ปัจจุบันแล้ว')
  }

  const copyCurrentAddressToDoc = () => {
    setForm((prev) => ({
      ...prev,
      doc_address1: prev.cur_address1 || prev.reg_address1,
      doc_address2: prev.cur_address2 || prev.reg_address2,
      doc_zipcode: prev.cur_zipcode || prev.reg_zipcode,
      doc_phone: prev.cur_phone || prev.phone,
    }))
    showToast('success', 'คัดลอกที่อยู่สำหรับจัดส่งเอกสารแล้ว')
  }

  const totalPages = Math.max(1, Math.ceil(customers.length / itemsPerPage))
  const paginatedCustomers = customers.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  )

  const headerContextLabel = useMemo(() => {
    const activeRow = paginatedCustomers[selectedIndex]
    const cmpCode = activeRow?.company_code || lookups.CM[0]?.code || '99'
    const brnCode = activeRow?.branch_code || lookups.BN[0]?.code || '00'
    const cmpName = lookups.CM.find((c) => c.code === cmpCode)?.name || ''
    const brnName = lookups.BN.find((b) => b.code === brnCode)?.name || ''
    return `${cmpCode}${cmpName ? ` — ${cmpName}` : ''} (${brnCode}${brnName ? ` — ${brnName}` : ''})`
  }, [paginatedCustomers, selectedIndex, lookups.CM, lookups.BN])

  useEffect(() => {
    if (typeFilter !== '1') return
    const handleKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName
      const isInputFocused = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT'

      if (isModalOpen) {
        if (e.key === 'Escape' || e.key === 'F12') {
          e.preventDefault()
          setIsModalOpen(false)
        } else if (e.key === 'F4' && !isEditMode) {
          e.preventDefault()
          handleGenerateNextCode()
        }
        return
      }

      if (e.key === 'F1') {
        e.preventDefault()
        openAddModal()
      } else if (e.key === 'F5') {
        e.preventDefault()
        if (paginatedCustomers[selectedIndex]) openEditModal(paginatedCustomers[selectedIndex])
      } else if (e.key === 'F3') {
        e.preventDefault()
        router.push('/car-sales')
      } else if (!isInputFocused) {
        if (e.key === 'ArrowDown') {
          e.preventDefault()
          setSelectedIndex((prev) => Math.min(prev + 1, Math.max(0, paginatedCustomers.length - 1)))
        } else if (e.key === 'ArrowUp') {
          e.preventDefault()
          setSelectedIndex((prev) => Math.max(prev - 1, 0))
        } else if (e.key === 'PageDown') {
          e.preventDefault()
          setCurrentPage((prev) => Math.min(totalPages, prev + 1))
          setSelectedIndex(0)
        } else if (e.key === 'PageUp') {
          e.preventDefault()
          setCurrentPage((prev) => Math.max(1, prev - 1))
          setSelectedIndex(0)
        } else if (e.key === 'Enter') {
          e.preventDefault()
          if (paginatedCustomers[selectedIndex]) openEditModal(paginatedCustomers[selectedIndex])
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [typeFilter, isModalOpen, isEditMode, paginatedCustomers, selectedIndex, totalPages, router, handleGenerateNextCode, openAddModal, openEditModal])

  const handleModalEnterKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.key !== 'Enter') return
    const target = e.target as HTMLElement
    if (target.tagName === 'TEXTAREA' || target.tagName === 'BUTTON') return
    e.preventDefault()
    const focusables = Array.from(
      e.currentTarget.querySelectorAll<HTMLElement>(
        'input:not([disabled]):not([type="hidden"]):not([type="radio"]):not([type="checkbox"]), select:not([disabled])'
      )
    ).filter((el) => el.offsetParent !== null)
    const idx = focusables.indexOf(target)
    if (idx >= 0 && idx < focusables.length - 1) {
      focusables[idx + 1].focus()
      if (focusables[idx + 1] instanceof HTMLInputElement) {
        ;(focusables[idx + 1] as HTMLInputElement).select()
      }
    } else if (idx === focusables.length - 1) {
      handleSave()
    }
  }

  const custAge = calculateAgeYMD(form.birth_date, parseAS400Date)
  const spouseAge = calculateAgeYMD(form.spouse_birth_date, parseAS400Date)
  const workTenure = calculateAgeYMD(form.hire_date, parseAS400Date)

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden text-xs rounded-lg border border-border shadow-xs">
      {toast && (
        <div
          className={`fixed top-4 right-4 z-[9999] flex items-center gap-2 px-3.5 py-2 rounded-lg shadow-lg text-xs font-medium border animate-in fade-in slide-in-from-top-2 ${
            toast.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-200 dark:border-emerald-800'
              : 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950 dark:text-rose-200 dark:border-rose-800'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
          )}
          <span>{toast.text}</span>
        </div>
      )}

      {/* 1. Header Bar */}
      <div className="shrink-0 px-4 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/50 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <h1 className="text-sm font-bold text-slate-900 dark:text-white">บันทึก/แก้ไข ประวัติลูกค้า</h1>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            ทั้งหมด{' '}
            <strong className="text-slate-700 dark:text-slate-200">
              {(typeFilter === '1' ? totalCount : corporateTotal).toLocaleString()}
            </strong>{' '}
            รายการ
          </span>
        </div>
        <div className="hidden sm:flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-400">
          <span className="px-2 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-medium">
            {headerContextLabel}
          </span>
        </div>
      </div>

      {/* 2. Filter Bar */}
      <div className="shrink-0 px-4 py-2 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-1 min-w-[260px] max-w-lg">
          <span className="text-xs font-medium text-slate-600 dark:text-slate-400 shrink-0">ค้นหาลูกค้า:</span>
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              maxLength={40}
              className="h-7 w-full pl-8 pr-3 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-xs focus:outline-none focus:ring-1 focus:ring-red-500"
            />
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-0.5 rounded border border-slate-200 dark:border-slate-700 h-7">
            {([
              { key: '1', label: '1 — บุคคลทั่วไป' },
              { key: '2', label: '2 — นิติบุคคล' },
            ] as const).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setTypeFilter(tab.key)}
                className={`h-6 px-2.5 text-[11px] font-medium rounded-xs transition-all cursor-pointer ${
                  typeFilter === tab.key
                    ? 'bg-white dark:bg-slate-900 text-red-600 shadow-xs font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-7 px-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-xs text-slate-700 dark:text-slate-300 focus:outline-none"
          >
            <option value="ALL">สถานะ: ทั้งหมด</option>
            <option value="A">สถานะ: ปกติ</option>
            <option value="I">สถานะ: ยกเลิก</option>
          </select>
        </div>
      </div>

      {/* 3. Main Data Table & 4. Bottom Bar */}
      {typeFilter === '2' ? (
        <Ssm120CorporateTab
          search={search}
          statusFilter={statusFilter}
          onTotalChange={setCorporateTotal}
          onExit={() => router.push('/car-sales')}
          onNotify={showToast}
        />
      ) : (
      <>
      <div className="flex-1 min-h-0 overflow-auto bg-white dark:bg-slate-900">
        <table className="w-full text-left border-collapse">
          <thead className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800/95 border-b border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
            <tr>
              <th className="py-2 px-3 w-10 text-center">#</th>
              <th className="py-2 px-3 w-20 text-center">สถานะ</th>
              <th className="py-2 px-3 w-24">รหัสลูกค้า</th>
              <th className="py-2 px-3 w-24 text-center">ประเภท</th>
              <th className="py-2 px-3 min-w-[160px]">ชื่อลูกค้า</th>
              <th className="py-2 px-3 w-36">เลขบัตรประชาชน</th>
              <th className="py-2 px-3 w-32">เบอร์โทรศัพท์</th>
              <th className="py-2 px-3">ที่อยู่ตามทะเบียนบ้าน</th>
              <th className="py-2 px-3 w-24 text-center">วันเกิด</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {loading ? (
              <tr>
                <td colSpan={9} className="py-12 text-center text-slate-400">
                  <Loader2 className="w-5 h-5 animate-spin mx-auto mb-1.5 text-red-600" />
                  กำลังโหลดข้อมูลประวัติลูกค้า...
                </td>
              </tr>
            ) : paginatedCustomers.length === 0 ? (
              <tr>
                <td colSpan={9} className="py-12 text-center text-slate-400">
                  ไม่พบข้อมูลลูกค้าตามเงื่อนไขที่ค้นหา
                </td>
              </tr>
            ) : (
              paginatedCustomers.map((c, idx) => {
                const isSelected = idx === selectedIndex
                return (
                  <tr
                    key={`${c.company_code || '99'}-${c.branch_code || '00'}-${c.entity_type}-${c.customer_no}`}
                    onClick={() => setSelectedIndex(idx)}
                    onDoubleClick={() => openEditModal(c)}
                    title="ดับเบิลคลิกเพื่อดูหรือแก้ไขข้อมูล (F5)"
                    className={`transition-colors cursor-pointer select-none ${
                      isSelected ? 'bg-amber-50/90 dark:bg-amber-950/30 font-medium' : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <td className="py-2 px-3 text-center text-slate-400 font-mono">
                      {isSelected ? <span className="text-red-600 font-bold">▶</span> : (currentPage - 1) * itemsPerPage + idx + 1}
                    </td>
                    <td className="py-2 px-3 text-center">
                      {c.status === 'A' ? (
                        <span className="bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400 font-medium px-2 py-0.5 rounded-full border text-[11px]">
                          ปกติ
                        </span>
                      ) : (
                        <span className="bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-400 font-medium px-2 py-0.5 rounded-full border text-[11px]">
                          ยกเลิก
                        </span>
                      )}
                    </td>
                    <td className="py-2 px-3 font-mono font-bold text-red-700 dark:text-red-400">{c.customer_code}</td>
                    <td className="py-2 px-3 text-center">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium ${
                          c.entity_type === '1'
                            ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300'
                            : 'bg-purple-50 text-purple-700 dark:bg-purple-950/50 dark:text-purple-300'
                        }`}
                      >
                        {c.customer_type}
                      </span>
                    </td>
                    <td className="py-2 px-3 font-semibold text-slate-900 dark:text-white">{c.customer_name_thai}</td>
                    <td className="py-2 px-3 font-mono text-slate-600 dark:text-slate-300">{c.id_card || '-'}</td>
                    <td className="py-2 px-3 font-mono text-slate-700 dark:text-slate-300">{c.phone || '-'}</td>
                    <td className="py-2 px-3 text-slate-600 dark:text-slate-400 max-w-[260px] truncate">
                      {[c.reg_address1, c.reg_address2, c.reg_zipcode].filter(Boolean).join(' ') || '-'}
                    </td>
                    <td className="py-2 px-3 text-center font-mono text-slate-600 dark:text-slate-400">{c.birth_date || '-'}</td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>

      {/* 4. Bottom Pagination & Action Bar */}
      <div className="shrink-0 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60">
        <div className="px-4 py-1.5 flex items-center justify-between text-[11px] text-slate-500 border-b border-slate-200/70 dark:border-slate-800">
          <div>
            ทั้งหมด <strong className="text-slate-700 dark:text-slate-200">{customers.length}</strong> รายการ (แสดงหน้าละ {itemsPerPage} แถว)
          </div>
          <div className="flex items-center gap-1.5">
            <span>
              หน้า <strong className="text-slate-700 dark:text-slate-200">{currentPage}</strong> / {totalPages}
            </span>
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => {
                setCurrentPage((p) => Math.max(1, p - 1))
                setSelectedIndex(0)
              }}
              className="h-6 w-6 inline-flex items-center justify-center rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={() => {
                setCurrentPage((p) => Math.min(totalPages, p + 1))
                setSelectedIndex(0)
              }}
              className="h-6 w-6 inline-flex items-center justify-center rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 disabled:opacity-40 cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="px-4 py-2 bg-slate-100/90 dark:bg-slate-900/90 flex items-center justify-between">
          <div className="text-[11px] text-slate-500">(ดับเบิลคลิกแถวในตารางเพื่อดูหรือแก้ไขข้อมูล)</div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={openAddModal}
              className="h-7 px-3 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded shadow-xs flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>+ เพิ่มลูกค้าใหม่ (F1)</span>
            </button>
            <button
              type="button"
              onClick={() => router.push('/car-sales')}
              className="h-7 px-3 bg-white hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded border border-slate-300 dark:border-slate-700 flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>ออก (F3)</span>
            </button>
          </div>
        </div>
      </div>
      </>
      )}

      <CustomerModal
        isOpen={isModalOpen}
        isEditMode={isEditMode}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        form={form}
        setForm={setForm}
        lookups={lookups}
        ordersHistory={ordersHistory}
        saving={saving}
        generatingCode={generatingCode}
        custAge={custAge}
        spouseAge={spouseAge}
        workTenure={workTenure}
        onGenerateCode={handleGenerateNextCode}
        onSave={handleSave}
        onClose={() => setIsModalOpen(false)}
        onAddCard={handleAddIdCardRow}
        onRemoveCard={handleRemoveIdCardRow}
        onUpdateCard={handleUpdateIdCardRow}
        onCopyRegToCurrent={copyRegAddressToCurrent}
        onCopyCurrentToDoc={copyCurrentAddressToDoc}
        onEnterKeyDown={handleModalEnterKeyDown}
      />
    </div>
  )
}
