'use client'

import React, { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import {
  Search,
  UserPlus,
  Save,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ChevronLeft,
  ChevronRight,
  LogOut,
  Plus,
  Trash2,
  Copy,
  Sparkles,
} from 'lucide-react'
import { AS400DatePicker, parseAS400Date } from '@/components/ui/as400-date-picker'

interface LookupOption {
  code: string
  name: string
  name_en?: string
  val1?: number
  val2?: number
}

interface MasterLookups {
  CM: LookupOption[]
  BN: LookupOption[]
  PE: LookupOption[]
  NA: LookupOption[]
  NT: LookupOption[]
  RL: LookupOption[]
  ST: LookupOption[]
  OC: LookupOption[]
  PS: LookupOption[]
  BU: LookupOption[]
  CR: LookupOption[]
  OB: LookupOption[]
  BD: LookupOption[]
  BK: LookupOption[]
  RT: LookupOption[]
}

interface CarIdCardItem {
  seq: number
  card_code: string
  card_type_name?: string
  card_no: string
  issue_date: string
  expire_date: string
  issue_place: string
  status: string
}

interface CarCustomer {
  customer_no: number
  customer_code: string
  entity_type: string
  customer_type: string
  prefix: string
  first_name: string
  last_name: string
  customer_name_thai: string
  company_code?: string
  branch_code?: string
  gender: string
  marital_status: string
  birth_date: string
  nationality: string
  race: string
  religion: string
  customer_status: string
  id_card: string
  tax_id: string
  phone: string
  telephone: string
  reg_address1: string
  reg_address2: string
  reg_zipcode: string
  address_line1: string
  occupation: string
  position: string
  salary: number
  status: string
}

interface CustomerFormState {
  // Screen 1: ACPNO + ACPNAM + ACPDET (ข้อมูลทั่วไปและที่อยู่ตามบัตรประชาชน)
  customer_no: number | null
  company_code: string
  branch_code: string
  entity_type: string
  prefix: string
  first_name: string
  last_name: string
  status: string
  gender: string
  marital_status: string
  birth_date: string
  nationality: string
  race: string
  religion: string
  customer_status: string
  reg_address1: string
  reg_address2: string
  reg_zipcode: string
  phone: string
  id_card: string

  // Screen 2: ACPFML (ข้อมูลด้านครอบครัว)
  spouse_first_name: string
  spouse_last_name: string
  spouse_birth_date: string
  spouse_working: string
  spouse_income: number
  children_studying: number
  children_not_studying: number

  // Screen 3: ACPACM (ข้อมูลเกี่ยวกับการงาน)
  employment_type: string
  occupation_code: string
  position: string
  business_type: string
  salary: number
  bonus: number
  other_income: number
  expenses: number
  workplace_name: string
  workplace_address1: string
  workplace_address2: string
  workplace_zipcode: string
  workplace_phone: string
  hire_date: string

  // Screen 4: ACPIDF / IDFSFL (ข้อมูลบัตรประจำตัวผู้ซื้อ - BIKECI)
  id_cards: CarIdCardItem[]

  // Screen 5: ACPGRP (ข้อมูลบ้านและที่พักอาศัย)
  cur_address1: string
  cur_address2: string
  cur_zipcode: string
  cur_phone: string
  residence_start_date: string
  residence_status: string
  monthly_rent: number
  doc_address1: string
  doc_address2: string
  doc_zipcode: string
  doc_phone: string

  // Screen 6: ACPEDT (รถยนต์ที่ใช้และบุคคลอ้างอิง)
  vehicle_purpose: string
  vehicle_brand: string
  leasing_company: string
  monthly_installment: number
  credit_card_code: string
  reference_person: string
  reference_relation: string
  reference_address1: string
  reference_address2: string
  reference_phone: string
}

const DEFAULT_LOOKUPS: MasterLookups = {
  CM: [{ code: '99', name: 'บ.ระยองอีซูซุเซลส์ จก.' }],
  BN: [{ code: '00', name: 'สำนักงานใหญ่' }],
  PE: [
    { code: '1', name: 'นาย' },
    { code: '2', name: 'นาง' },
    { code: '3', name: 'น.ส.' },
    { code: '4', name: 'บจก.' },
    { code: '5', name: 'หจก.' },
  ],
  NA: [
    { code: 'THA', name: 'ไทย' },
    { code: 'FGN', name: 'ต่างชาติ' },
  ],
  NT: [
    { code: 'THA', name: 'ไทย' },
    { code: 'FGN', name: 'ต่างชาติ' },
  ],
  RL: [
    { code: '001', name: 'พุทธ' },
    { code: '002', name: 'อิสลาม' },
    { code: '003', name: 'คริสต์' },
  ],
  ST: [
    { code: '01', name: 'ปกติ' },
    { code: '02', name: 'ติดตาม' },
  ],
  OC: [{ code: '001', name: 'พนักงานบริษัท' }],
  PS: [{ code: '001', name: 'พนักงาน' }],
  BU: [{ code: '001', name: 'ค้าขาย' }],
  CR: [
    { code: '001', name: 'บัตรประจำตัวประชาชน' },
    { code: '002', name: 'บัตรประจำตัวผู้เสียภาษี' },
    { code: '003', name: 'บัตรประกันสังคม' },
  ],
  OB: [{ code: '001', name: 'ใช้งานทั่วไป' }],
  BD: [{ code: '001', name: 'ISUZU' }],
  BK: [{ code: '001', name: 'ธนาคารกรุงเทพ' }],
  RT: [
    { code: '001', name: 'บิดา-มารดา' },
    { code: '002', name: 'พี่-น้อง' },
    { code: '003', name: 'ญาติ' },
  ],
}

const EMPTY_FORM: CustomerFormState = {
  customer_no: null,
  company_code: '99',
  branch_code: '00',
  entity_type: '1',
  prefix: '1',
  first_name: '',
  last_name: '',
  status: 'A',
  gender: 'M',
  marital_status: 'S',
  birth_date: '',
  nationality: 'THA',
  race: 'THA',
  religion: '001',
  customer_status: '01',
  reg_address1: '',
  reg_address2: '',
  reg_zipcode: '',
  phone: '',
  id_card: '',

  spouse_first_name: '',
  spouse_last_name: '',
  spouse_birth_date: '',
  spouse_working: 'Y',
  spouse_income: 0,
  children_studying: 0,
  children_not_studying: 0,

  employment_type: 'P',
  occupation_code: '',
  position: '',
  business_type: '',
  salary: 0,
  bonus: 0,
  other_income: 0,
  expenses: 0,
  workplace_name: '',
  workplace_address1: '',
  workplace_address2: '',
  workplace_zipcode: '',
  workplace_phone: '',
  hire_date: '',

  id_cards: [
    {
      seq: 1,
      card_code: '001',
      card_type_name: 'บัตรประจำตัวประชาชน',
      card_no: '',
      issue_date: '',
      expire_date: '',
      issue_place: '',
      status: 'A',
    },
  ],

  cur_address1: '',
  cur_address2: '',
  cur_zipcode: '',
  cur_phone: '',
  residence_start_date: '',
  residence_status: '1',
  monthly_rent: 0,
  doc_address1: '',
  doc_address2: '',
  doc_zipcode: '',
  doc_phone: '',

  vehicle_purpose: '',
  vehicle_brand: '',
  leasing_company: '',
  monthly_installment: 0,
  credit_card_code: '',
  reference_person: '',
  reference_relation: '001',
  reference_address1: '',
  reference_address2: '',
  reference_phone: '',
}

function calculateAgeYMD(dateStr: string): { years: number; months: number; days: number } {
  const parsed = parseAS400Date(dateStr)
  if (!parsed) return { years: 0, months: 0, days: 0 }
  let birthYear = parsed.year
  if (birthYear > 2400) birthYear -= 543
  const now = new Date()
  let years = now.getFullYear() - birthYear
  let months = now.getMonth() + 1 - parsed.month
  let days = now.getDate() - parsed.day
  if (days < 0) {
    months -= 1
    days += 30
  }
  if (months < 0) {
    years -= 1
    months += 12
  }
  if (years < 0 || years > 130) return { years: 0, months: 0, days: 0 }
  return { years, months, days }
}

const INPUT_CLS =
  'h-7 w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-red-500'
const SELECT_CLS =
  'h-7 w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-red-500'
const LABEL_CLS = 'block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-0.5 truncate'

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
  const [typeFilter, setTypeFilter] = useState('ALL')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [selectedIndex, setSelectedIndex] = useState<number>(0)
  const [currentPage, setCurrentPage] = useState(1)
  const itemsPerPage = 10

  // Modal & Form State
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [isEditMode, setIsEditMode] = useState(false)
  const [activeTab, setActiveTab] = useState<1 | 2 | 3 | 4 | 5 | 6 | 7>(1)
  const [form, setForm] = useState<CustomerFormState>(EMPTY_FORM)
  const [ordersHistory, setOrdersHistory] = useState<any[]>([])

  // Toast Notification
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const showToast = (type: 'success' | 'error', text: string) => {
    setToast({ type, text })
    setTimeout(() => setToast(null), 3500)
  }

  // Load BIKCDE Master Lookups
  useEffect(() => {
    fetch('/api/v1/car/master-lookups')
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

  const fetchCustomers = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (search.trim()) params.set('search', search.trim())
      if (typeFilter !== 'ALL') params.set('customer_type', typeFilter)
      if (statusFilter !== 'ALL') params.set('status', statusFilter)
      params.set('limit', '300')

      const res = await fetch(`/api/v1/car/customers?${params.toString()}`)
      if (!res.ok) throw new Error('Failed to fetch customers')
      const data = await res.json()
      setCustomers(data.items || [])
      setTotalCount(data.total || 0)
      setSelectedIndex(0)
      setCurrentPage(1)
    } catch {
      showToast('error', 'ไม่สามารถโหลดข้อมูลประวัติลูกค้าได้')
    } finally {
      setLoading(false)
    }
  }, [search, typeFilter, statusFilter])

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchCustomers()
    }, 200)
    return () => clearTimeout(timer)
  }, [fetchCustomers])

  const handleGenerateNextCode = async () => {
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
  }

  const openAddModal = () => {
    setIsEditMode(false)
    setForm(EMPTY_FORM)
    setOrdersHistory([])
    setActiveTab(1)
    setIsModalOpen(true)
  }

  const openEditModal = async (cust: CarCustomer) => {
    setIsEditMode(true)
    setActiveTab(1)
    setIsModalOpen(true)
    try {
      const res = await fetch(`/api/v1/car/customers/${cust.customer_no}`)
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
        company_code: detail.company_code || '99',
        branch_code: detail.branch_code || '00',
        entity_type: detail.entity_type || '1',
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
        reference_relation: detail.reference_relation || '001',
        reference_address1: detail.reference_address1 || '',
        reference_address2: detail.reference_address2 || '',
        reference_phone: detail.reference_phone || '',
      })
      setOrdersHistory(detail.orders_history || [])
    } catch {
      showToast('error', 'ไม่สามารถโหลดข้อมูลรายละเอียดลูกค้าได้')
    }
  }

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    if (!form.first_name.trim()) {
      showToast('error', 'กรุณาระบุชื่อลูกค้า')
      setActiveTab(1)
      return
    }
    setSaving(true)
    try {
      const url = isEditMode ? `/api/v1/car/customers/${form.customer_no}` : '/api/v1/car/customers'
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

      const payload = {
        ...form,
        id_cards: syncedCards,
        occupation: form.business_type,
      }

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.detail || 'เกิดข้อผิดพลาดในการบันทึกข้อมูล')
      showToast('success', data.message || 'บันทึกประวัติลูกค้าเรียบร้อยแล้ว')
      setIsModalOpen(false)
      fetchCustomers()
    } catch (err: any) {
      showToast('error', err.message || 'ไม่สามารถบันทึกข้อมูลได้')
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
      return {
        ...prev,
        id_cards: next.map((c, idx) => ({ ...c, seq: idx + 1 })),
      }
    })
  }

  const handleUpdateIdCardRow = (index: number, field: keyof CarIdCardItem, value: string) => {
    setForm((prev) => {
      const next = [...prev.id_cards]
      next[index] = { ...next[index], [field]: value }
      let primaryId = prev.id_card
      if (next[index].card_code === '001' && field === 'card_no') {
        primaryId = value
      }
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

  useEffect(() => {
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
  }, [isModalOpen, isEditMode, paginatedCustomers, selectedIndex, totalPages, router, form.company_code, form.branch_code])

  const handleModalEnterKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.key !== 'Enter') return
    const target = e.target as HTMLElement
    if (target.tagName === 'TEXTAREA' || target.tagName === 'BUTTON') return
    e.preventDefault()
    const container = e.currentTarget
    const focusables = Array.from(
      container.querySelectorAll<HTMLElement>(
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

  const custAge = calculateAgeYMD(form.birth_date)
  const spouseAge = calculateAgeYMD(form.spouse_birth_date)
  const workTenure = calculateAgeYMD(form.hire_date)

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden text-xs rounded-lg border border-border shadow-xs">
      {/* Toast Notification */}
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
          <span className="px-2 py-0.5 text-[11px] font-bold bg-red-600 text-white rounded font-mono shadow-xs">
            CRM110C
          </span>
          <h1 className="text-sm font-bold text-slate-900 dark:text-white">
            บันทึก/แก้ไข ประวัติลูกค้า
          </h1>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            ทั้งหมด <strong className="text-slate-700 dark:text-slate-200">{totalCount.toLocaleString()}</strong> รายการ
          </span>
        </div>
        <div className="hidden sm:flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-400">
          <span className="px-2 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-medium">
            99 — บ.ระยองอีซูซุเซลส์ จก. (00 — สำนักงานใหญ่)
          </span>
        </div>
      </div>

      {/* 2. Filter Bar (All inputs/selects/buttons strictly h-7 / 28px) */}
      <div className="shrink-0 px-4 py-2 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-1 min-w-[260px] max-w-lg">
          <span className="text-xs font-medium text-slate-600 dark:text-slate-400 shrink-0">
            ค้นหาลูกค้า:
          </span>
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
            {[
              { key: 'ALL', label: 'ทั้งหมด' },
              { key: '1', label: '1 — บุคคลทั่วไป' },
              { key: '2', label: '2 — นิติบุคคล' },
            ].map((tab) => (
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

      {/* 3. Main Data Table (Scrollable flex-1 min-h-0) */}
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
                    key={c.customer_no}
                    onClick={() => setSelectedIndex(idx)}
                    onDoubleClick={() => openEditModal(c)}
                    title="ดับเบิลคลิกเพื่อดูหรือแก้ไขข้อมูล (F5)"
                    className={`transition-colors cursor-pointer select-none ${
                      isSelected
                        ? 'bg-amber-50/90 dark:bg-amber-950/30 font-medium'
                        : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <td className="py-2 px-3 text-center text-slate-400 font-mono">
                      {isSelected ? (
                        <span className="text-red-600 font-bold">▶</span>
                      ) : (
                        (currentPage - 1) * itemsPerPage + idx + 1
                      )}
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
                    <td className="py-2 px-3 font-mono font-bold text-red-700 dark:text-red-400">
                      {c.customer_code}
                    </td>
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
                    <td className="py-2 px-3 font-semibold text-slate-900 dark:text-white">
                      {c.customer_name_thai}
                    </td>
                    <td className="py-2 px-3 font-mono text-slate-600 dark:text-slate-300">
                      {c.id_card || '-'}
                    </td>
                    <td className="py-2 px-3 font-mono text-slate-700 dark:text-slate-300">
                      {c.phone || '-'}
                    </td>
                    <td className="py-2 px-3 text-slate-600 dark:text-slate-400 max-w-[260px] truncate">
                      {[c.reg_address1, c.reg_address2, c.reg_zipcode].filter(Boolean).join(' ') || '-'}
                    </td>
                    <td className="py-2 px-3 text-center font-mono text-slate-600 dark:text-slate-400">
                      {c.birth_date || '-'}
                    </td>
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
          <div className="text-[11px] text-slate-500">
            (ดับเบิลคลิกแถวในตารางเพื่อดูหรือแก้ไขข้อมูล)
          </div>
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

      {/* 5. Ultra-Compact 6-Tab Popup Modal (Zero Horizontal & Vertical Scrollbars, 28px h-7 Inputs, No X Button) */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/50 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white dark:bg-slate-900 w-full max-w-4xl rounded-lg shadow-2xl border border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden text-xs">
            {/* Fixed Modal Header (No X button per Rule 9) */}
            <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/80 shrink-0">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 text-[11px] font-bold bg-red-600 text-white rounded font-mono">
                    CRM110C
                  </span>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    {isEditMode
                      ? `แก้ไขประวัติลูกค้า: ${form.customer_no} ${form.first_name} ${form.last_name}`
                      : 'เพิ่มประวัติลูกค้าใหม่'}
                  </h2>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                      isEditMode
                        ? 'bg-amber-50 text-amber-700 border-amber-300'
                        : 'bg-emerald-50 text-emerald-700 border-emerald-300'
                    }`}
                  >
                    {isEditMode ? 'โหมดแก้ไขข้อมูล' : 'โหมดเพิ่มข้อมูล'}
                  </span>
                </div>

                {/* Status Toggle in Header Right (Gold Standard SSM120/SSM130) */}
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                    สถานะ:
                  </span>
                  <div className="flex items-center bg-white dark:bg-slate-900 p-0.5 rounded border border-slate-300 dark:border-slate-700 h-7">
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, status: 'A' })}
                      className={`h-5 px-2.5 text-[11px] font-semibold rounded-xs transition-colors cursor-pointer ${
                        form.status === 'A'
                          ? 'bg-emerald-600 text-white shadow-xs'
                          : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      ปกติ
                    </button>
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, status: 'I' })}
                      className={`h-5 px-2.5 text-[11px] font-semibold rounded-xs transition-colors cursor-pointer ${
                        form.status === 'I'
                          ? 'bg-rose-600 text-white shadow-xs'
                          : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      ยกเลิก
                    </button>
                  </div>
                </div>
              </div>

              {/* Single-Line Compact 6-Tab Bar (Zero Horizontal Scrollbar) */}
              <div className="mt-2 pt-2 border-t border-slate-200/80 dark:border-slate-700 flex items-center gap-1 overflow-hidden">
                {[
                  { id: 1, label: '1. ข้อมูลทั่วไป/ที่อยู่' },
                  { id: 2, label: '2. ครอบครัว' },
                  { id: 3, label: '3. การงาน/รายได้' },
                  { id: 4, label: `4. บัตรประจำตัว (${form.id_cards.length})` },
                  { id: 5, label: '5. ที่พักอาศัย/ส่งเอกสาร' },
                  { id: 6, label: '6. รถที่ใช้/บุคคลอ้างอิง' },
                  ...(isEditMode ? [{ id: 7, label: `7. ประวัติสั่งจอง (${ordersHistory.length})` }] : []),
                ].map((t) => {
                  const isActive = activeTab === t.id
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setActiveTab(t.id as any)}
                      className={`h-7 px-2.5 text-[11px] font-semibold rounded transition-colors whitespace-nowrap cursor-pointer ${
                        isActive
                          ? 'bg-red-600 text-white shadow-xs'
                          : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {t.label}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Compact 2-Row Identity Strip (ACPNO + ACPNAM) — All Inputs 28px (h-7) */}
            <div className="px-4 py-2 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 shrink-0 space-y-1.5">
              <div className="grid grid-cols-12 gap-2 items-end">
                {/* บริษัท */}
                <div className="col-span-4">
                  <label className={LABEL_CLS}>บริษัท</label>
                  <select
                    value={form.company_code}
                    disabled={isEditMode}
                    onChange={(e) => setForm({ ...form, company_code: e.target.value })}
                    className={`${SELECT_CLS} ${
                      isEditMode
                        ? 'text-red-700 dark:text-red-400 font-bold bg-slate-100 [&:disabled]:[-webkit-text-fill-color:currentColor]'
                        : 'font-semibold'
                    }`}
                  >
                    {lookups.CM.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code} — {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* สาขา */}
                <div className="col-span-3">
                  <label className={LABEL_CLS}>สาขา</label>
                  <select
                    value={form.branch_code}
                    disabled={isEditMode}
                    onChange={(e) => setForm({ ...form, branch_code: e.target.value })}
                    className={`${SELECT_CLS} ${
                      isEditMode
                        ? 'text-red-700 dark:text-red-400 font-bold bg-slate-100 [&:disabled]:[-webkit-text-fill-color:currentColor]'
                        : 'font-semibold'
                    }`}
                  >
                    {lookups.BN.map((b) => (
                      <option key={b.code} value={b.code}>
                        {b.code} — {b.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* ประเภทบุคคล */}
                <div className="col-span-3">
                  <label className={LABEL_CLS}>ประเภทบุคคล</label>
                  <div className="grid grid-cols-2 gap-1 bg-slate-100 dark:bg-slate-800 p-0.5 rounded border border-slate-300 dark:border-slate-700 h-7">
                    <button
                      type="button"
                      disabled={isEditMode}
                      onClick={() => setForm({ ...form, entity_type: '1', prefix: '1' })}
                      className={`text-[11px] font-semibold rounded-xs transition-all cursor-pointer ${
                        form.entity_type === '1'
                          ? 'bg-red-600 text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      1 — บุคคลทั่วไป
                    </button>
                    <button
                      type="button"
                      disabled={isEditMode}
                      onClick={() => setForm({ ...form, entity_type: '2', prefix: '4' })}
                      className={`text-[11px] font-semibold rounded-xs transition-all cursor-pointer ${
                        form.entity_type === '2'
                          ? 'bg-red-600 text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      2 — นิติบุคคล
                    </button>
                  </div>
                </div>

                {/* รหัสลูกค้า */}
                <div className="col-span-2">
                  <div className="flex items-center justify-between mb-0.5">
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                      รหัสลูกค้า
                    </label>
                    {!isEditMode && (
                      <button
                        type="button"
                        onClick={handleGenerateNextCode}
                        disabled={generatingCode}
                        className="text-[10px] font-semibold text-blue-600 hover:text-blue-700 flex items-center gap-0.5 cursor-pointer"
                        title="สร้างรหัสลูกค้าอัตโนมัติ (F4)"
                      >
                        <Sparkles className="w-2.5 h-2.5" />
                        <span>F4 สร้างรหัส</span>
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    disabled={isEditMode}
                    maxLength={6}
                    value={form.customer_no ?? ''}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => {
                      const v = e.target.value.replace(/\D/g, '')
                      setForm({ ...form, customer_no: v ? parseInt(v, 10) : null })
                    }}
                    className={`${INPUT_CLS} font-mono ${
                      isEditMode
                        ? 'text-red-700 dark:text-red-400 font-bold bg-slate-100 [&:disabled]:[-webkit-text-fill-color:currentColor]'
                        : 'font-semibold'
                    }`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-12 gap-2 items-end">
                {/* คำนำหน้าชื่อ */}
                <div className="col-span-3">
                  <label className={LABEL_CLS}>คำนำหน้าชื่อ</label>
                  <select
                    value={form.prefix}
                    onChange={(e) => setForm({ ...form, prefix: e.target.value })}
                    className={SELECT_CLS}
                  >
                    {lookups.PE.map((p) => (
                      <option key={p.code} value={p.code}>
                        {p.code} — {p.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* ชื่อ */}
                <div className="col-span-5">
                  <label className={LABEL_CLS}>
                    {form.entity_type === '1' ? 'ชื่อ *' : 'ชื่อนิติบุคคล / บริษัท *'}
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={15}
                    value={form.first_name}
                    onChange={(e) => setForm({ ...form, first_name: e.target.value })}
                    className={INPUT_CLS}
                  />
                </div>

                {/* นามสกุล */}
                <div className="col-span-4">
                  <label className={LABEL_CLS}>
                    {form.entity_type === '1' ? 'นามสกุล' : 'คำต่อท้าย / สาขา'}
                  </label>
                  <input
                    type="text"
                    maxLength={25}
                    value={form.last_name}
                    onChange={(e) => setForm({ ...form, last_name: e.target.value })}
                    className={INPUT_CLS}
                  />
                </div>
              </div>
            </div>

            {/* Modal Form Body (Zero Outer Scrollbars — 28px h-7 Inputs) */}
            <form
              onSubmit={handleSave}
              onKeyDown={handleModalEnterKeyDown}
              className="p-3 bg-slate-50/60 dark:bg-slate-900/40"
            >
              {/* TAB 1: ACPDET — ข้อมูลทั่วไปและที่อยู่ตามบัตรประชาชน */}
              {activeTab === 1 && (
                <div className="space-y-2.5">
                  <div className="bg-white dark:bg-slate-900 p-3 rounded-md border border-slate-200 dark:border-slate-800 space-y-2">
                    <div className="text-[11px] font-bold text-slate-700 dark:text-slate-300 border-b border-slate-100 dark:border-slate-800 pb-1">
                      ข้อมูลส่วนบุคคลและสถานภาพ
                    </div>
                    <div className="grid grid-cols-12 gap-2.5">
                      <div className="col-span-3">
                        <label className={LABEL_CLS}>เพศ</label>
                        <select
                          value={form.gender}
                          onChange={(e) => setForm({ ...form, gender: e.target.value })}
                          className={SELECT_CLS}
                        >
                          <option value="M">ชาย</option>
                          <option value="F">หญิง</option>
                        </select>
                      </div>
                      <div className="col-span-3">
                        <label className={LABEL_CLS}>สถานภาพสมรส</label>
                        <select
                          value={form.marital_status}
                          onChange={(e) => setForm({ ...form, marital_status: e.target.value })}
                          className={SELECT_CLS}
                        >
                          <option value="S">โสด</option>
                          <option value="M">สมรส</option>
                          <option value="W">หม้าย / หย่า</option>
                        </select>
                      </div>
                      <div className="col-span-3">
                        <label className={LABEL_CLS}>วัน/เดือน/ปี เกิด</label>
                        <AS400DatePicker
                          value={form.birth_date}
                          onChange={(val) => setForm({ ...form, birth_date: val })}
                        />
                      </div>
                      <div className="col-span-3">
                        <label className={LABEL_CLS}>อายุ (คำนวณอัตโนมัติ)</label>
                        <div className="grid grid-cols-3 gap-1">
                          <div className="h-7 px-1 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded flex items-center justify-center text-[11px] font-mono text-red-700 dark:text-red-400 font-bold">
                            {custAge.years} ปี
                          </div>
                          <div className="h-7 px-1 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded flex items-center justify-center text-[11px] font-mono text-red-700 dark:text-red-400 font-bold">
                            {custAge.months} ด.
                          </div>
                          <div className="h-7 px-1 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded flex items-center justify-center text-[11px] font-mono text-red-700 dark:text-red-400 font-bold">
                            {custAge.days} ว.
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-12 gap-2.5">
                      <div className="col-span-3">
                        <label className={LABEL_CLS}>สัญชาติ</label>
                        <select
                          value={form.nationality}
                          onChange={(e) => setForm({ ...form, nationality: e.target.value })}
                          className={SELECT_CLS}
                        >
                          {lookups.NA.map((item) => (
                            <option key={item.code} value={item.code}>
                              {item.code} — {item.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="col-span-3">
                        <label className={LABEL_CLS}>เชื้อชาติ</label>
                        <select
                          value={form.race}
                          onChange={(e) => setForm({ ...form, race: e.target.value })}
                          className={SELECT_CLS}
                        >
                          {lookups.NT.map((item) => (
                            <option key={item.code} value={item.code}>
                              {item.code} — {item.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="col-span-3">
                        <label className={LABEL_CLS}>ศาสนา</label>
                        <select
                          value={form.religion}
                          onChange={(e) => setForm({ ...form, religion: e.target.value })}
                          className={SELECT_CLS}
                        >
                          {lookups.RL.map((item) => (
                            <option key={item.code} value={item.code}>
                              {item.code} — {item.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="col-span-3">
                        <label className={LABEL_CLS}>สถานะลูกค้า</label>
                        <select
                          value={form.customer_status}
                          onChange={(e) => setForm({ ...form, customer_status: e.target.value })}
                          className={SELECT_CLS}
                        >
                          {lookups.ST.map((item) => (
                            <option key={item.code} value={item.code}>
                              {item.code} — {item.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>

                  <div className="bg-white dark:bg-slate-900 p-3 rounded-md border border-slate-200 dark:border-slate-800 space-y-2">
                    <div className="text-[11px] font-bold text-slate-700 dark:text-slate-300 border-b border-slate-100 dark:border-slate-800 pb-1">
                      ที่อยู่ตามบัตรประชาชนและข้อมูลติดต่อหลัก
                    </div>
                    <div className="grid grid-cols-12 gap-2.5">
                      <div className="col-span-6">
                        <label className={LABEL_CLS}>ที่อยู่ตามบัตรประชาชน บรรทัดที่ 1</label>
                        <input
                          type="text"
                          maxLength={35}
                          value={form.reg_address1}
                          onChange={(e) => setForm({ ...form, reg_address1: e.target.value })}
                          className={INPUT_CLS}
                        />
                      </div>
                      <div className="col-span-6">
                        <label className={LABEL_CLS}>ที่อยู่ตามบัตรประชาชน บรรทัดที่ 2</label>
                        <input
                          type="text"
                          maxLength={35}
                          value={form.reg_address2}
                          onChange={(e) => setForm({ ...form, reg_address2: e.target.value })}
                          className={INPUT_CLS}
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-12 gap-2.5">
                      <div className="col-span-3">
                        <label className={LABEL_CLS}>รหัสไปรษณีย์</label>
                        <input
                          type="text"
                          maxLength={5}
                          value={form.reg_zipcode}
                          onChange={(e) => setForm({ ...form, reg_zipcode: e.target.value })}
                          className={`${INPUT_CLS} font-mono`}
                        />
                      </div>
                      <div className="col-span-4">
                        <label className={LABEL_CLS}>เบอร์โทรศัพท์</label>
                        <input
                          type="text"
                          maxLength={15}
                          value={form.phone}
                          onChange={(e) => setForm({ ...form, phone: e.target.value })}
                          className={`${INPUT_CLS} font-mono`}
                        />
                      </div>
                      <div className="col-span-5">
                        <label className={LABEL_CLS}>เลขบัตรประชาชน / เลขผู้เสียภาษี</label>
                        <input
                          type="text"
                          maxLength={15}
                          value={form.id_card}
                          onChange={(e) => setForm({ ...form, id_card: e.target.value })}
                          className={`${INPUT_CLS} font-mono`}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: ACPFML — ข้อมูลด้านครอบครัว */}
              {activeTab === 2 && (
                <div className="bg-white dark:bg-slate-900 p-3 rounded-md border border-slate-200 dark:border-slate-800 space-y-2.5">
                  <div className="text-[11px] font-bold text-slate-700 dark:text-slate-300 border-b border-slate-100 dark:border-slate-800 pb-1">
                    ข้อมูลคู่สมรสและบุตร
                  </div>
                  <div className="grid grid-cols-12 gap-2.5">
                    <div className="col-span-4">
                      <label className={LABEL_CLS}>ชื่อคู่สมรส</label>
                      <input
                        type="text"
                        maxLength={15}
                        value={form.spouse_first_name}
                        onChange={(e) => setForm({ ...form, spouse_first_name: e.target.value })}
                        className={INPUT_CLS}
                      />
                    </div>
                    <div className="col-span-4">
                      <label className={LABEL_CLS}>นามสกุลคู่สมรส</label>
                      <input
                        type="text"
                        maxLength={25}
                        value={form.spouse_last_name}
                        onChange={(e) => setForm({ ...form, spouse_last_name: e.target.value })}
                        className={INPUT_CLS}
                      />
                    </div>
                    <div className="col-span-4">
                      <label className={LABEL_CLS}>วัน/เดือน/ปี เกิดคู่สมรส</label>
                      <AS400DatePicker
                        value={form.spouse_birth_date}
                        onChange={(val) => setForm({ ...form, spouse_birth_date: val })}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-12 gap-2.5">
                    <div className="col-span-4">
                      <label className={LABEL_CLS}>อายุคู่สมรส (คำนวณอัตโนมัติ)</label>
                      <div className="grid grid-cols-3 gap-1">
                        <div className="h-7 px-1 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded flex items-center justify-center text-[11px] font-mono text-red-700 dark:text-red-400 font-bold">
                          {spouseAge.years} ปี
                        </div>
                        <div className="h-7 px-1 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded flex items-center justify-center text-[11px] font-mono text-red-700 dark:text-red-400 font-bold">
                          {spouseAge.months} เดือน
                        </div>
                        <div className="h-7 px-1 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded flex items-center justify-center text-[11px] font-mono text-red-700 dark:text-red-400 font-bold">
                          {spouseAge.days} วัน
                        </div>
                      </div>
                    </div>
                    <div className="col-span-4">
                      <label className={LABEL_CLS}>การทำงานของคู่สมรส</label>
                      <div className="grid grid-cols-2 gap-1 bg-slate-100 dark:bg-slate-800 p-0.5 rounded border border-slate-300 dark:border-slate-700 h-7">
                        <button
                          type="button"
                          onClick={() => setForm({ ...form, spouse_working: 'Y' })}
                          className={`text-[11px] font-semibold rounded-xs transition-all cursor-pointer ${
                            form.spouse_working === 'Y'
                              ? 'bg-red-600 text-white shadow-xs'
                              : 'text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          ทำงาน
                        </button>
                        <button
                          type="button"
                          onClick={() => setForm({ ...form, spouse_working: 'N' })}
                          className={`text-[11px] font-semibold rounded-xs transition-all cursor-pointer ${
                            form.spouse_working === 'N'
                              ? 'bg-red-600 text-white shadow-xs'
                              : 'text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          ไม่ทำงาน
                        </button>
                      </div>
                    </div>
                    <div className="col-span-4">
                      <label className={LABEL_CLS}>รายได้คู่สมรสต่อเดือน (บาท)</label>
                      <input
                        type="number"
                        step="0.01"
                        value={form.spouse_income}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) => setForm({ ...form, spouse_income: parseFloat(e.target.value) || 0 })}
                        className={`${INPUT_CLS} font-mono text-right`}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-12 gap-2.5">
                    <div className="col-span-4">
                      <label className={LABEL_CLS}>จำนวนบุตรที่กำลังศึกษา (คน)</label>
                      <input
                        type="number"
                        min={0}
                        max={99}
                        value={form.children_studying}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) =>
                          setForm({ ...form, children_studying: parseInt(e.target.value, 10) || 0 })
                        }
                        className={`${INPUT_CLS} font-mono text-right`}
                      />
                    </div>
                    <div className="col-span-4">
                      <label className={LABEL_CLS}>จำนวนบุตรที่ไม่ได้ศึกษา (คน)</label>
                      <input
                        type="number"
                        min={0}
                        max={99}
                        value={form.children_not_studying}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) =>
                          setForm({ ...form, children_not_studying: parseInt(e.target.value, 10) || 0 })
                        }
                        className={`${INPUT_CLS} font-mono text-right`}
                      />
                    </div>
                    <div className="col-span-4">
                      <label className={LABEL_CLS}>รวมจำนวนบุตรทั้งหมด (คน)</label>
                      <input
                        type="text"
                        disabled
                        value={`${(form.children_studying || 0) + (form.children_not_studying || 0)} คน`}
                        className="h-7 w-full px-2 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-xs font-mono text-right text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 3: ACPACM — ข้อมูลเกี่ยวกับการงาน */}
              {activeTab === 3 && (
                <div className="bg-white dark:bg-slate-900 p-3 rounded-md border border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="text-[11px] font-bold text-slate-700 dark:text-slate-300 border-b border-slate-100 dark:border-slate-800 pb-1">
                    ข้อมูลเกี่ยวกับการงานและรายได้
                  </div>

                  <div className="grid grid-cols-12 gap-2.5">
                    <div className="col-span-3">
                      <label className={LABEL_CLS}>ประเภทการจ้าง</label>
                      <div className="grid grid-cols-3 gap-0.5 bg-slate-100 dark:bg-slate-800 p-0.5 rounded border border-slate-300 dark:border-slate-700 h-7">
                        {[
                          { k: 'P', l: 'ประจำ' },
                          { k: 'C', l: 'สัญญา' },
                          { k: 'T', l: 'ชั่วคราว' },
                        ].map((opt) => (
                          <button
                            key={opt.k}
                            type="button"
                            onClick={() => setForm({ ...form, employment_type: opt.k })}
                            className={`text-[11px] font-semibold rounded-xs transition-all cursor-pointer ${
                              form.employment_type === opt.k
                                ? 'bg-red-600 text-white shadow-xs'
                                : 'text-slate-600 dark:text-slate-400'
                            }`}
                          >
                            {opt.l}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="col-span-3">
                      <label className={LABEL_CLS}>อาชีพ</label>
                      <select
                        value={form.occupation_code}
                        onChange={(e) => setForm({ ...form, occupation_code: e.target.value })}
                        className={SELECT_CLS}
                      >
                        <option value="">— เลือกอาชีพ —</option>
                        {lookups.OC.map((item) => (
                          <option key={item.code} value={item.code}>
                            {item.code} — {item.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="col-span-3">
                      <label className={LABEL_CLS}>ตำแหน่ง</label>
                      <select
                        value={form.position}
                        onChange={(e) => setForm({ ...form, position: e.target.value })}
                        className={SELECT_CLS}
                      >
                        <option value="">— เลือกตำแหน่ง —</option>
                        {lookups.PS.map((item) => (
                          <option key={item.code} value={item.code}>
                            {item.code} — {item.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="col-span-3">
                      <label className={LABEL_CLS}>ประเภทธุรกิจ</label>
                      <select
                        value={form.business_type}
                        onChange={(e) => setForm({ ...form, business_type: e.target.value })}
                        className={SELECT_CLS}
                      >
                        <option value="">— เลือกประเภทธุรกิจ —</option>
                        {lookups.BU.map((item) => (
                          <option key={item.code} value={item.code}>
                            {item.code} — {item.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-12 gap-2.5">
                    <div className="col-span-3">
                      <label className={LABEL_CLS}>เงินเดือน (บาท)</label>
                      <input
                        type="number"
                        step="0.01"
                        value={form.salary}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) => setForm({ ...form, salary: parseFloat(e.target.value) || 0 })}
                        className={`${INPUT_CLS} font-mono text-right`}
                      />
                    </div>
                    <div className="col-span-3">
                      <label className={LABEL_CLS}>โบนัสต่อปี (บาท)</label>
                      <input
                        type="number"
                        step="0.01"
                        value={form.bonus}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) => setForm({ ...form, bonus: parseFloat(e.target.value) || 0 })}
                        className={`${INPUT_CLS} font-mono text-right`}
                      />
                    </div>
                    <div className="col-span-3">
                      <label className={LABEL_CLS}>รายได้อื่น (บาท)</label>
                      <input
                        type="number"
                        step="0.01"
                        value={form.other_income}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) => setForm({ ...form, other_income: parseFloat(e.target.value) || 0 })}
                        className={`${INPUT_CLS} font-mono text-right`}
                      />
                    </div>
                    <div className="col-span-3">
                      <label className={LABEL_CLS}>รายจ่ายต่อเดือน (บาท)</label>
                      <input
                        type="number"
                        step="0.01"
                        value={form.expenses}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) => setForm({ ...form, expenses: parseFloat(e.target.value) || 0 })}
                        className={`${INPUT_CLS} font-mono text-right`}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-12 gap-2.5">
                    <div className="col-span-4">
                      <label className={LABEL_CLS}>ชื่อสถานที่ทำงาน</label>
                      <input
                        type="text"
                        maxLength={30}
                        value={form.workplace_name}
                        onChange={(e) => setForm({ ...form, workplace_name: e.target.value })}
                        className={INPUT_CLS}
                      />
                    </div>
                    <div className="col-span-3">
                      <label className={LABEL_CLS}>เบอร์โทรศัพท์ที่ทำงาน</label>
                      <input
                        type="text"
                        maxLength={15}
                        value={form.workplace_phone}
                        onChange={(e) => setForm({ ...form, workplace_phone: e.target.value })}
                        className={`${INPUT_CLS} font-mono`}
                      />
                    </div>
                    <div className="col-span-2">
                      <label className={LABEL_CLS}>วันที่เริ่มทำงาน</label>
                      <AS400DatePicker
                        value={form.hire_date}
                        onChange={(val) => setForm({ ...form, hire_date: val })}
                      />
                    </div>
                    <div className="col-span-3">
                      <label className={LABEL_CLS}>อายุการทำงาน (อัตโนมัติ)</label>
                      <div className="grid grid-cols-3 gap-1">
                        <div className="h-7 px-1 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded flex items-center justify-center text-[11px] font-mono text-red-700 dark:text-red-400 font-bold">
                          {workTenure.years} ปี
                        </div>
                        <div className="h-7 px-1 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded flex items-center justify-center text-[11px] font-mono text-red-700 dark:text-red-400 font-bold">
                          {workTenure.months} ด.
                        </div>
                        <div className="h-7 px-1 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded flex items-center justify-center text-[11px] font-mono text-red-700 dark:text-red-400 font-bold">
                          {workTenure.days} ว.
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-12 gap-2.5">
                    <div className="col-span-5">
                      <label className={LABEL_CLS}>ที่อยู่ที่ทำงาน บรรทัดที่ 1</label>
                      <input
                        type="text"
                        maxLength={35}
                        value={form.workplace_address1}
                        onChange={(e) => setForm({ ...form, workplace_address1: e.target.value })}
                        className={INPUT_CLS}
                      />
                    </div>
                    <div className="col-span-5">
                      <label className={LABEL_CLS}>ที่อยู่ที่ทำงาน บรรทัดที่ 2</label>
                      <input
                        type="text"
                        maxLength={35}
                        value={form.workplace_address2}
                        onChange={(e) => setForm({ ...form, workplace_address2: e.target.value })}
                        className={INPUT_CLS}
                      />
                    </div>
                    <div className="col-span-2">
                      <label className={LABEL_CLS}>รหัสไปรษณีย์</label>
                      <input
                        type="text"
                        maxLength={5}
                        value={form.workplace_zipcode}
                        onChange={(e) => setForm({ ...form, workplace_zipcode: e.target.value })}
                        className={`${INPUT_CLS} font-mono`}
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 4: ACPIDF / IDFSFL — ข้อมูลบัตรประจำตัวผู้ซื้อ (BIKECI) */}
              {activeTab === 4 && (
                <div className="bg-white dark:bg-slate-900 p-3 rounded-md border border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-1.5">
                    <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                      รายการบัตรประจำตัวผู้ซื้อ (ตารางย่อย)
                    </span>
                    <button
                      type="button"
                      onClick={handleAddIdCardRow}
                      className="h-7 px-2.5 bg-red-600 hover:bg-red-700 text-white text-[11px] font-semibold rounded flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>เพิ่มรายการบัตร</span>
                    </button>
                  </div>

                  <div className="max-h-[190px] overflow-y-auto border border-slate-200 dark:border-slate-800 rounded">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-700">
                        <tr>
                          <th className="py-1.5 px-2 w-8 text-center">#</th>
                          <th className="py-1.5 px-2 w-48">รหัส / ประเภทบัตร</th>
                          <th className="py-1.5 px-2 w-36">เลขที่บัตร</th>
                          <th className="py-1.5 px-2 w-32">วันที่ออกบัตร</th>
                          <th className="py-1.5 px-2 w-32">วันที่หมดอายุ</th>
                          <th className="py-1.5 px-2">สถานที่ออกบัตร</th>
                          <th className="py-1.5 px-2 w-10 text-center">ลบ</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {form.id_cards.map((card, idx) => (
                          <tr key={idx}>
                            <td className="py-1.5 px-2 text-center font-mono text-slate-400">
                              {idx + 1}
                            </td>
                            <td className="py-1.5 px-2">
                              <select
                                value={card.card_code}
                                onChange={(e) => handleUpdateIdCardRow(idx, 'card_code', e.target.value)}
                                className={SELECT_CLS}
                              >
                                {lookups.CR.map((cr) => (
                                  <option key={cr.code} value={cr.code}>
                                    {cr.code} — {cr.name}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="py-1.5 px-2">
                              <input
                                type="text"
                                maxLength={15}
                                value={card.card_no}
                                onChange={(e) => handleUpdateIdCardRow(idx, 'card_no', e.target.value)}
                                className={`${INPUT_CLS} font-mono`}
                              />
                            </td>
                            <td className="py-1.5 px-2">
                              <AS400DatePicker
                                value={card.issue_date}
                                onChange={(val) => handleUpdateIdCardRow(idx, 'issue_date', val)}
                              />
                            </td>
                            <td className="py-1.5 px-2">
                              <AS400DatePicker
                                value={card.expire_date}
                                onChange={(val) => handleUpdateIdCardRow(idx, 'expire_date', val)}
                              />
                            </td>
                            <td className="py-1.5 px-2">
                              <input
                                type="text"
                                maxLength={40}
                                value={card.issue_place}
                                onChange={(e) => handleUpdateIdCardRow(idx, 'issue_place', e.target.value)}
                                className={INPUT_CLS}
                              />
                            </td>
                            <td className="py-1.5 px-2 text-center">
                              {form.id_cards.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => handleRemoveIdCardRow(idx)}
                                  className="p-1 text-rose-500 hover:bg-rose-50 rounded cursor-pointer"
                                  title="ลบรายการบัตร"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* TAB 5: ACPGRP — ข้อมูลบ้านและที่พักอาศัย */}
              {activeTab === 5 && (
                <div className="space-y-2.5">
                  <div className="bg-white dark:bg-slate-900 p-3 rounded-md border border-slate-200 dark:border-slate-800 space-y-2">
                    <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-1">
                      <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                        ที่อยู่ปัจจุบันและสถานะที่พักอาศัย
                      </span>
                      <button
                        type="button"
                        onClick={copyRegAddressToCurrent}
                        className="h-6 px-2 text-[10px] font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded flex items-center gap-1 cursor-pointer"
                      >
                        <Copy className="w-3 h-3" />
                        <span>คัดลอกจากที่อยู่ตามบัตรประชาชน</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-12 gap-2.5">
                      <div className="col-span-5">
                        <label className={LABEL_CLS}>ที่อยู่ปัจจุบัน บรรทัดที่ 1</label>
                        <input
                          type="text"
                          maxLength={35}
                          value={form.cur_address1}
                          onChange={(e) => setForm({ ...form, cur_address1: e.target.value })}
                          className={INPUT_CLS}
                        />
                      </div>
                      <div className="col-span-5">
                        <label className={LABEL_CLS}>ที่อยู่ปัจจุบัน บรรทัดที่ 2</label>
                        <input
                          type="text"
                          maxLength={35}
                          value={form.cur_address2}
                          onChange={(e) => setForm({ ...form, cur_address2: e.target.value })}
                          className={INPUT_CLS}
                        />
                      </div>
                      <div className="col-span-2">
                        <label className={LABEL_CLS}>รหัสไปรษณีย์</label>
                        <input
                          type="text"
                          maxLength={5}
                          value={form.cur_zipcode}
                          onChange={(e) => setForm({ ...form, cur_zipcode: e.target.value })}
                          className={`${INPUT_CLS} font-mono`}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-12 gap-2.5">
                      <div className="col-span-3">
                        <label className={LABEL_CLS}>เบอร์โทรศัพท์ปัจจุบัน</label>
                        <input
                          type="text"
                          maxLength={15}
                          value={form.cur_phone}
                          onChange={(e) => setForm({ ...form, cur_phone: e.target.value })}
                          className={`${INPUT_CLS} font-mono`}
                        />
                      </div>
                      <div className="col-span-2">
                        <label className={LABEL_CLS}>วันที่เริ่มพักอาศัย</label>
                        <AS400DatePicker
                          value={form.residence_start_date}
                          onChange={(val) => setForm({ ...form, residence_start_date: val })}
                        />
                      </div>
                      <div className="col-span-5">
                        <label className={LABEL_CLS}>ฐานะที่พักอาศัย</label>
                        <div className="grid grid-cols-3 gap-1 bg-slate-100 dark:bg-slate-800 p-0.5 rounded border border-slate-300 dark:border-slate-700 h-7">
                          {[
                            { k: '1', l: '1 — เจ้าของบ้าน' },
                            { k: '2', l: '2 — ผู้อาศัย' },
                            { k: '3', l: '3 — ผู้เช่า' },
                          ].map((opt) => (
                            <button
                              key={opt.k}
                              type="button"
                              onClick={() => setForm({ ...form, residence_status: opt.k })}
                              className={`text-[11px] font-semibold rounded-xs transition-all cursor-pointer ${
                                form.residence_status === opt.k
                                  ? 'bg-red-600 text-white shadow-xs'
                                  : 'text-slate-600 dark:text-slate-400'
                              }`}
                            >
                              {opt.l}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="col-span-2">
                        <label className={LABEL_CLS}>ค่าเช่า/เดือน (บาท)</label>
                        <input
                          type="number"
                          step="0.01"
                          value={form.monthly_rent}
                          onFocus={(e) => e.target.select()}
                          onChange={(e) => setForm({ ...form, monthly_rent: parseFloat(e.target.value) || 0 })}
                          className={`${INPUT_CLS} font-mono text-right`}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="bg-white dark:bg-slate-900 p-3 rounded-md border border-slate-200 dark:border-slate-800 space-y-2">
                    <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-1">
                      <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                        ที่อยู่สำหรับจัดส่งเอกสาร
                      </span>
                      <button
                        type="button"
                        onClick={copyCurrentAddressToDoc}
                        className="h-6 px-2 text-[10px] font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded flex items-center gap-1 cursor-pointer"
                      >
                        <Copy className="w-3 h-3" />
                        <span>คัดลอกจากที่อยู่ปัจจุบัน</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-12 gap-2.5">
                      <div className="col-span-4">
                        <label className={LABEL_CLS}>ที่อยู่จัดส่งเอกสาร บรรทัดที่ 1</label>
                        <input
                          type="text"
                          maxLength={35}
                          value={form.doc_address1}
                          onChange={(e) => setForm({ ...form, doc_address1: e.target.value })}
                          className={INPUT_CLS}
                        />
                      </div>
                      <div className="col-span-4">
                        <label className={LABEL_CLS}>ที่อยู่จัดส่งเอกสาร บรรทัดที่ 2</label>
                        <input
                          type="text"
                          maxLength={35}
                          value={form.doc_address2}
                          onChange={(e) => setForm({ ...form, doc_address2: e.target.value })}
                          className={INPUT_CLS}
                        />
                      </div>
                      <div className="col-span-2">
                        <label className={LABEL_CLS}>รหัสไปรษณีย์</label>
                        <input
                          type="text"
                          maxLength={5}
                          value={form.doc_zipcode}
                          onChange={(e) => setForm({ ...form, doc_zipcode: e.target.value })}
                          className={`${INPUT_CLS} font-mono`}
                        />
                      </div>
                      <div className="col-span-2">
                        <label className={LABEL_CLS}>เบอร์โทรจัดส่งเอกสาร</label>
                        <input
                          type="text"
                          maxLength={15}
                          value={form.doc_phone}
                          onChange={(e) => setForm({ ...form, doc_phone: e.target.value })}
                          className={`${INPUT_CLS} font-mono`}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 6: ACPEDT — รถยนต์ที่ใช้และบุคคลอ้างอิง */}
              {activeTab === 6 && (
                <div className="space-y-2.5">
                  <div className="bg-white dark:bg-slate-900 p-3 rounded-md border border-slate-200 dark:border-slate-800 space-y-2">
                    <div className="text-[11px] font-bold text-slate-700 dark:text-slate-300 border-b border-slate-100 dark:border-slate-800 pb-1">
                      ข้อมูลรถยนต์ที่ใช้และการเช่าซื้อ
                    </div>
                    <div className="grid grid-cols-12 gap-2.5">
                      <div className="col-span-3">
                        <label className={LABEL_CLS}>วัตถุประสงค์ในการใช้รถ</label>
                        <select
                          value={form.vehicle_purpose}
                          onChange={(e) => setForm({ ...form, vehicle_purpose: e.target.value })}
                          className={SELECT_CLS}
                        >
                          <option value="">— เลือกวัตถุประสงค์ —</option>
                          {lookups.OB.map((item) => (
                            <option key={item.code} value={item.code}>
                              {item.code} — {item.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="col-span-3">
                        <label className={LABEL_CLS}>ยี่ห้อ / รูปแบบรถยนต์ที่ใช้</label>
                        <select
                          value={form.vehicle_brand}
                          onChange={(e) => setForm({ ...form, vehicle_brand: e.target.value })}
                          className={SELECT_CLS}
                        >
                          <option value="">— เลือกยี่ห้อ/รูปแบบรถ —</option>
                          {lookups.BD.map((item) => (
                            <option key={item.code} value={item.code}>
                              {item.code} — {item.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="col-span-2">
                        <label className={LABEL_CLS}>บัตรเครดิตที่ใช้</label>
                        <select
                          value={form.credit_card_code}
                          onChange={(e) => setForm({ ...form, credit_card_code: e.target.value })}
                          className={SELECT_CLS}
                        >
                          <option value="">— ไม่ระบุ —</option>
                          {lookups.BK.map((item) => (
                            <option key={item.code} value={item.code}>
                              {item.code} — {item.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="col-span-2">
                        <label className={LABEL_CLS}>บริษัทไฟแนนซ์ / ลิสซิ่ง</label>
                        <input
                          type="text"
                          maxLength={30}
                          value={form.leasing_company}
                          onChange={(e) => setForm({ ...form, leasing_company: e.target.value })}
                          className={INPUT_CLS}
                        />
                      </div>
                      <div className="col-span-2">
                        <label className={LABEL_CLS}>ผ่อนเดือนละ (บาท)</label>
                        <input
                          type="number"
                          step="0.01"
                          value={form.monthly_installment}
                          onFocus={(e) => e.target.select()}
                          onChange={(e) =>
                            setForm({ ...form, monthly_installment: parseFloat(e.target.value) || 0 })
                          }
                          className={`${INPUT_CLS} font-mono text-right`}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="bg-white dark:bg-slate-900 p-3 rounded-md border border-slate-200 dark:border-slate-800 space-y-2">
                    <div className="text-[11px] font-bold text-slate-700 dark:text-slate-300 border-b border-slate-100 dark:border-slate-800 pb-1">
                      บุคคลอ้างอิง / ผู้ติดต่อกรณีฉุกเฉิน
                    </div>
                    <div className="grid grid-cols-12 gap-2.5">
                      <div className="col-span-5">
                        <label className={LABEL_CLS}>ชื่อ - นามสกุล บุคคลอ้างอิง</label>
                        <input
                          type="text"
                          maxLength={40}
                          value={form.reference_person}
                          onChange={(e) => setForm({ ...form, reference_person: e.target.value })}
                          className={INPUT_CLS}
                        />
                      </div>
                      <div className="col-span-3">
                        <label className={LABEL_CLS}>ความสัมพันธ์</label>
                        <select
                          value={form.reference_relation}
                          onChange={(e) => setForm({ ...form, reference_relation: e.target.value })}
                          className={SELECT_CLS}
                        >
                          <option value="">— เลือกความสัมพันธ์ —</option>
                          {lookups.RT.map((item) => (
                            <option key={item.code} value={item.code}>
                              {item.code} — {item.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="col-span-4">
                        <label className={LABEL_CLS}>เบอร์โทรศัพท์บุคคลอ้างอิง</label>
                        <input
                          type="text"
                          maxLength={15}
                          value={form.reference_phone}
                          onChange={(e) => setForm({ ...form, reference_phone: e.target.value })}
                          className={`${INPUT_CLS} font-mono`}
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-12 gap-2.5">
                      <div className="col-span-6">
                        <label className={LABEL_CLS}>ที่อยู่บุคคลอ้างอิง บรรทัดที่ 1</label>
                        <input
                          type="text"
                          maxLength={35}
                          value={form.reference_address1}
                          onChange={(e) => setForm({ ...form, reference_address1: e.target.value })}
                          className={INPUT_CLS}
                        />
                      </div>
                      <div className="col-span-6">
                        <label className={LABEL_CLS}>ที่อยู่บุคคลอ้างอิง บรรทัดที่ 2</label>
                        <input
                          type="text"
                          maxLength={35}
                          value={form.reference_address2}
                          onChange={(e) => setForm({ ...form, reference_address2: e.target.value })}
                          className={INPUT_CLS}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 7: ประวัติการสั่งจองรถยนต์ (Edit Mode Only) */}
              {activeTab === 7 && isEditMode && (
                <div className="bg-white dark:bg-slate-900 p-3 rounded-md border border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="text-[11px] font-bold text-slate-700 dark:text-slate-300 border-b border-slate-100 dark:border-slate-800 pb-1">
                    ประวัติการสั่งจองรถยนต์ของลูกค้ารายนี้
                  </div>
                  {ordersHistory.length === 0 ? (
                    <div className="py-8 text-center text-xs text-slate-400">
                      ยังไม่มีประวัติใบจองรถยนต์สำหรับลูกค้ารายนี้
                    </div>
                  ) : (
                    <div className="max-h-[190px] overflow-y-auto border border-slate-200 dark:border-slate-800 rounded">
                      <table className="w-full text-left text-xs">
                        <thead className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 text-slate-500 border-b border-slate-200 dark:border-slate-700">
                          <tr>
                            <th className="py-1.5 px-3">เลขที่ใบจอง</th>
                            <th className="py-1.5 px-3">วันที่จอง</th>
                            <th className="py-1.5 px-3">แบบรถ</th>
                            <th className="py-1.5 px-3">เลขคัสซี</th>
                            <th className="py-1.5 px-3 text-right">ราคาสุทธิ</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {ordersHistory.map((ord) => (
                            <tr key={ord.order_no}>
                              <td className="py-1.5 px-3 font-mono font-bold text-red-600">
                                #{ord.order_no}
                              </td>
                              <td className="py-1.5 px-3 font-mono">{ord.order_date}</td>
                              <td className="py-1.5 px-3 font-mono">{ord.model_code}</td>
                              <td className="py-1.5 px-3 font-mono">{ord.chassis_no || '-'}</td>
                              <td className="py-1.5 px-3 text-right font-mono font-semibold">
                                {Number(ord.net_price || 0).toLocaleString('th-TH', {
                                  minimumFractionDigits: 2,
                                })}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* Fixed Modal Footer (All Buttons 28px h-7) */}
              <div className="mt-3 pt-2.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <div className="text-[11px] text-slate-500">
                  กรอกข้อมูลลูกค้าให้ครบถ้วนแล้วกดบันทึก
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="h-7 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 cursor-pointer"
                  >
                    ยกเลิก (Esc)
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="h-7 px-3.5 rounded bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5 shadow-xs cursor-pointer"
                  >
                    {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                    <span>บันทึกข้อมูล (Enter)</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
