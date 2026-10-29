'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import {
  ShieldCheck,
  Search,
  Plus,
  Edit,
  X,
  Phone,
  MapPin,
  Briefcase,
  CreditCard,
  Car,
  CheckCircle2,
  AlertCircle,
  Copy,
  Save,
  UserCheck,
  HeartHandshake,
  Home,
  Trash2,
  Sparkles,
  Users,
} from 'lucide-react';
import { AS400DatePicker } from '@/components/ui/as400-date-picker';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || '';
const PAGE_SIZE = 10;

interface LookupItem {
  code: string;
  name: string;
  name_en?: string;
}

interface MasterLookups {
  CM: LookupItem[];
  BN: LookupItem[];
  PE: LookupItem[];
  NA: LookupItem[];
  NT: LookupItem[];
  RL: LookupItem[];
  ST: LookupItem[];
  OC: LookupItem[];
  PS: LookupItem[];
  BU: LookupItem[];
  CR: LookupItem[];
  OB: LookupItem[];
  BD: LookupItem[];
  BK: LookupItem[];
  RT: LookupItem[];
}

interface CarIdCardItem {
  seq: number;
  status: string;
  card_code: string;
  card_type_name?: string;
  card_no: string;
  issue_date: string;
  expire_date: string;
  issue_place: string;
}

interface CarGuarantorItem {
  status: string;
  guarantor_type: string;
  guarantor_type_label: string;
  guarantor_code: string;
  company_code: string;
  branch_code: string;
  prefix?: string;
  first_name?: string;
  last_name?: string;
  guarantor_name: string;
  guarantor_name_eng: string;
  address_line1: string;
  address_line2: string;
  id_card_tax_no: string;
  telephone: string;
  occupation: string;
}

interface GuarantorFormData {
  original_name: string;
  guarantor_code: string;
  guarantor_type: string;
  prefix: string;
  first_name: string;
  last_name: string;
  guarantor_name: string;
  guarantor_name_eng: string;
  company_code: string;
  branch_code: string;
  status: string;
  gender: string;
  marital_status: string;
  birth_date: string;
  nationality: string;
  race: string;
  religion: string;
  customer_status: string;
  id_card_tax_no: string;
  telephone: string;
  address_line1: string;
  address_line2: string;
  reg_zipcode: string;

  // Screen 2: ACPFML (ข้อมูลด้านครอบครัว)
  spouse_first_name: string;
  spouse_last_name: string;
  spouse_birth_date: string;
  spouse_working: string;
  spouse_income: number;
  children_studying: number;
  children_not_studying: number;

  // Screen 3: ACPACM (ข้อมูลเกี่ยวกับการงาน)
  employment_type: string;
  occupation_code: string;
  position: string;
  business_type: string;
  salary: number;
  bonus: number;
  other_income: number;
  expenses: number;
  workplace_name: string;
  workplace_address1: string;
  workplace_address2: string;
  workplace_zipcode: string;
  workplace_phone: string;
  hire_date: string;

  // Screen 4: ACPIDF / IDFSFL (ข้อมูลบัตรประจำตัว BIKEC1)
  id_cards: CarIdCardItem[];

  // Screen 5: ACPGRP (ข้อมูลบ้านและที่พักอาศัย)
  cur_address1: string;
  cur_address2: string;
  cur_zipcode: string;
  cur_phone: string;
  residence_start_date: string;
  residence_status: string;
  monthly_rent: number;
  doc_address1: string;
  doc_address2: string;
  doc_zipcode: string;
  doc_phone: string;

  // Screen 6: ACPEDT (รถยนต์ที่ใช้และบุคคลอ้างอิง)
  vehicle_purpose: string;
  vehicle_brand: string;
  leasing_company: string;
  monthly_installment: number;
  credit_card_code: string;
  reference_person: string;
  reference_relation: string;
  reference_address1: string;
  reference_address2: string;
  reference_phone: string;
}

const DEFAULT_LOOKUPS: MasterLookups = {
  CM: [{ code: '99', name: 'บ.ระยองอีซูซุเซลส์ จก.' }],
  BN: [
    { code: '00', name: 'สำนักงานใหญ่' },
    { code: '01', name: 'สาขาแกลง' },
    { code: '02', name: 'สาขาปลวกแดง' },
  ],
  PE: [
    { code: '1', name: 'นาย' },
    { code: '2', name: 'นาง' },
    { code: '3', name: 'น.ส.' },
    { code: '4', name: 'บจก.' },
    { code: '5', name: 'หจก.' },
  ],
  NA: [
    { code: '001', name: 'ไทย' },
    { code: '002', name: 'จีน' },
  ],
  NT: [
    { code: '001', name: 'ไทย' },
    { code: '002', name: 'จีน' },
  ],
  RL: [
    { code: '001', name: 'พุทธ' },
    { code: '002', name: 'คริสต์' },
    { code: '003', name: 'อิสลาม' },
  ],
  ST: [
    { code: '01', name: 'ปกติ' },
    { code: '02', name: 'ติดตาม' },
  ],
  OC: [
    { code: '001', name: 'รับราชการ/รัฐวิสาหกิจ' },
    { code: '002', name: 'พนักงานบริษัทเอกชน' },
    { code: '003', name: 'ค้าขาย/ธุรกิจส่วนตัว' },
    { code: '004', name: 'เกษตรกรรม/ประมง' },
    { code: '005', name: 'รับจ้างทั่วไป' },
  ],
  PS: [
    { code: '001', name: 'เจ้าของกิจการ' },
    { code: '002', name: 'ผู้จัดการ' },
    { code: '003', name: 'พนักงาน' },
  ],
  BU: [
    { code: '001', name: 'เกษตรกรรม' },
    { code: '002', name: 'การประมง' },
    { code: '003', name: 'อุตสาหกรรม/โรงงาน' },
    { code: '004', name: 'พาณิชยกรรม/ค้าขาย' },
    { code: '005', name: 'ขนส่ง/โลจิสติกส์' },
    { code: '006', name: 'รับเหมาก่อสร้าง' },
    { code: '007', name: 'บริการ' },
  ],
  CR: [
    { code: '001', name: 'บัตรประจำตัวประชาชน' },
    { code: '002', name: 'บัตรประจำตัวผู้เสียภาษี' },
    { code: '003', name: 'บัตรประกันสังคม' },
  ],
  OB: [
    { code: '001', name: 'ใช้ส่วนตัว' },
    { code: '002', name: 'ใช้ในกิจการค้าขาย' },
    { code: '003', name: 'ใช้รับจ้างขนส่ง' },
    { code: '004', name: 'ใช้ในการเกษตร' },
  ],
  BD: [
    { code: '001', name: 'อีซูซุ' },
    { code: '002', name: 'โตโยต้า' },
    { code: '003', name: 'นิสสัน' },
    { code: '004', name: 'มิตซูบิชิ' },
    { code: '005', name: 'ฮอนด้า' },
  ],
  BK: [],
  RT: [
    { code: '001', name: 'บิดา-มารดา' },
    { code: '002', name: 'พี่-น้อง' },
    { code: '003', name: 'ญาติ' },
    { code: '004', name: 'เพื่อน' },
  ],
};

const EMPTY_FORM: GuarantorFormData = {
  original_name: '',
  guarantor_code: '',
  guarantor_type: '1',
  prefix: '1',
  first_name: '',
  last_name: '',
  guarantor_name: '',
  guarantor_name_eng: '',
  company_code: '99',
  branch_code: '00',
  status: 'A',
  gender: 'M',
  marital_status: 'S',
  birth_date: '',
  nationality: '001',
  race: '001',
  religion: '001',
  customer_status: '01',
  id_card_tax_no: '',
  telephone: '',
  address_line1: '',
  address_line2: '',
  reg_zipcode: '',

  spouse_first_name: '',
  spouse_last_name: '',
  spouse_birth_date: '',
  spouse_working: 'Y',
  spouse_income: 0,
  children_studying: 0,
  children_not_studying: 0,

  employment_type: 'P',
  occupation_code: '001',
  position: '001',
  business_type: '001',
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

  id_cards: [],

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

  vehicle_purpose: '001',
  vehicle_brand: '001',
  leasing_company: '',
  monthly_installment: 0,
  credit_card_code: '',
  reference_person: '',
  reference_relation: '001',
  reference_address1: '',
  reference_address2: '',
  reference_phone: '',
};

function calcDurationText(dmyStr: string): { years: number; months: number; days: number } | null {
  if (!dmyStr) return null;
  const clean = dmyStr.trim().replace(/-/g, '/').replace(/\./g, '/');
  const parts = clean.split('/');
  if (parts.length !== 3) return null;
  const dd = parseInt(parts[0], 10);
  const mm = parseInt(parts[1], 10);
  let yy = parseInt(parts[2], 10);
  if (isNaN(dd) || isNaN(mm) || isNaN(yy)) return null;

  const now = new Date();
  const currentCE = now.getFullYear();
  const currentBE = currentCE + 543;

  let birthYearBE = yy;
  if (yy < 100) {
    const cur2d = currentBE % 100;
    birthYearBE = yy <= cur2d ? 2500 + yy : 2400 + yy;
  } else if (yy < 2400) {
    birthYearBE = yy + 543;
  }
  const birthYearCE = birthYearBE - 543;
  const birthDate = new Date(birthYearCE, mm - 1, dd);
  if (isNaN(birthDate.getTime()) || birthDate > now) return null;

  let years = now.getFullYear() - birthDate.getFullYear();
  let months = now.getMonth() - birthDate.getMonth();
  let days = now.getDate() - birthDate.getDate();

  if (days < 0) {
    months -= 1;
    const prevMonth = new Date(now.getFullYear(), now.getMonth(), 0);
    days += prevMonth.getDate();
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }
  return { years: Math.max(0, years), months: Math.max(0, months), days: Math.max(0, days) };
}

export default function CRM120CGuarantorMasterPage() {
  const router = useRouter();
  const [items, setItems] = useState<CarGuarantorItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [lookups, setLookups] = useState<MasterLookups>(DEFAULT_LOOKUPS);

  // Screen 1 Filters
  const [companyFilter, setCompanyFilter] = useState('99');
  const [branchFilter, setBranchFilter] = useState('00');
  const [search, setSearch] = useState('');
  const [guarantorType, setGuarantorType] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [page, setPage] = useState(1);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit'>('create');
  const [activeTab, setActiveTab] = useState<1 | 2 | 3 | 4 | 5 | 6>(1);
  const [formData, setFormData] = useState<GuarantorFormData>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [generatingCode, setGeneratingCode] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // F5 Copy from Customer Modal (AS/400 CRM120S ACPGNM)
  const [showCopyCustomerModal, setShowCopyCustomerModal] = useState(false);
  const [copyCustomerNo, setCopyCustomerNo] = useState('');
  const [copyingCustomer, setCopyingCustomer] = useState(false);

  // Subfile Form State for Tab 4 (BIKEC1 ID Cards)
  const [newCard, setNewCard] = useState<CarIdCardItem>({
    seq: 1,
    status: 'A',
    card_code: '001',
    card_no: '',
    issue_date: '',
    expire_date: '',
    issue_place: '',
  });
  const [editingCardIdx, setEditingCardIdx] = useState<number | null>(null);

  const showToast = (type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 3500);
  };

  useEffect(() => {
    fetch(`${API_BASE}/api/v1/car/master-lookups`)
      .then((res) => (res.ok ? res.json() : null))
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
          }));
        }
      })
      .catch(() => {});
  }, []);

  const fetchGuarantors = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (companyFilter) params.set('company_code', companyFilter);
      if (branchFilter) params.set('branch_code', branchFilter);
      if (search.trim()) params.set('search', search.trim());
      if (guarantorType !== 'ALL') params.set('guarantor_type', guarantorType);
      if (statusFilter !== 'ALL') params.set('status', statusFilter);
      params.set('limit', '500');

      const res = await fetch(`${API_BASE}/api/v1/car/guarantors?${params.toString()}`);
      if (!res.ok) throw new Error('Failed to load guarantors');
      const data = await res.json();
      setItems(data.items || []);
      setTotal(data.total || 0);
      setSelectedIndex(0);
      setPage(1);
    } catch (err) {
      console.error(err);
      showToast('error', 'ไม่สามารถโหลดข้อมูลทะเบียนผู้ค้ำประกันได้');
    } finally {
      setLoading(false);
    }
  }, [companyFilter, branchFilter, search, guarantorType, statusFilter]);

  useEffect(() => {
    fetchGuarantors();
  }, [fetchGuarantors]);

  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const pagedItems = items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const openCreateModal = () => {
    setModalMode('create');
    setFormData({
      ...EMPTY_FORM,
      company_code: companyFilter || '99',
      branch_code: branchFilter || '00',
    });
    setNewCard({
      seq: 1,
      status: 'A',
      card_code: '001',
      card_no: '',
      issue_date: '',
      expire_date: '',
      issue_place: '',
    });
    setEditingCardIdx(null);
    setActiveTab(1);
    setIsModalOpen(true);
  };

  const handleGenerateNextCode = async () => {
    if (modalMode === 'edit') return;
    setGeneratingCode(true);
    try {
      const params = new URLSearchParams({
        company_code: formData.company_code || '99',
        branch_code: formData.branch_code || '00',
      });
      const res = await fetch(`${API_BASE}/api/v1/car/guarantors/next-code?${params.toString()}`);
      if (!res.ok) throw new Error('Failed to generate code');
      const d = await res.json();
      if (d.guarantor_code) {
        setFormData((prev) => ({ ...prev, guarantor_code: String(d.guarantor_code) }));
        showToast('success', `สร้างรหัสผู้ค้ำประกันอัตโนมัติ: ${d.guarantor_code}`);
      }
    } catch (err) {
      console.error(err);
      showToast('error', 'ไม่สามารถสร้างรหัสผู้ค้ำประกันอัตโนมัติได้');
    } finally {
      setGeneratingCode(false);
    }
  };

  const handleCopyFromCustomer = async () => {
    if (!copyCustomerNo.trim()) {
      showToast('error', 'กรุณาระบุรหัสลูกค้าที่ต้องการดึงข้อมูล');
      return;
    }
    setCopyingCustomer(true);
    try {
      const res = await fetch(`${API_BASE}/api/v1/car/customers/${copyCustomerNo.trim()}`);
      if (!res.ok) throw new Error('ไม่พบรหัสลูกค้าในทะเบียน');
      const d = await res.json();
      setFormData((prev) => ({
        ...prev,
        guarantor_type: d.entity_type || '1',
        prefix: d.prefix || '1',
        first_name: d.first_name || '',
        last_name: d.last_name || '',
        guarantor_name: `${d.first_name || ''} ${d.last_name || ''}`.trim(),
        gender: d.gender || 'M',
        marital_status: d.marital_status || 'S',
        birth_date: d.birth_date || '',
        nationality: d.nationality === 'THA' ? '001' : d.nationality || '001',
        race: d.race === 'THA' ? '001' : d.race || '001',
        religion: d.religion || '001',
        customer_status: d.customer_status || '01',
        id_card_tax_no: d.id_card || '',
        telephone: d.phone || '',
        address_line1: d.reg_address1 || '',
        address_line2: d.reg_address2 || '',
        reg_zipcode: d.reg_zipcode || '',
        spouse_first_name: d.spouse_first_name || '',
        spouse_last_name: d.spouse_last_name || '',
        spouse_birth_date: d.spouse_birth_date || '',
        spouse_working: d.spouse_working || 'Y',
        spouse_income: Number(d.spouse_income || 0),
        children_studying: Number(d.children_studying || 0),
        children_not_studying: Number(d.children_not_studying || 0),
        employment_type: d.employment_type || 'P',
        occupation_code: d.occupation_code || '001',
        position: d.position || '001',
        business_type: d.business_type || d.occupation || '001',
        salary: Number(d.salary || 0),
        bonus: Number(d.bonus || 0),
        other_income: Number(d.other_income || 0),
        expenses: Number(d.expenses || 0),
        workplace_name: d.workplace_name || '',
        workplace_address1: d.workplace_address1 || '',
        workplace_address2: d.workplace_address2 || '',
        workplace_zipcode: d.workplace_zipcode || '',
        workplace_phone: d.workplace_phone || '',
        hire_date: d.hire_date || '',
        id_cards: Array.isArray(d.id_cards) ? d.id_cards : [],
        cur_address1: d.cur_address1 || '',
        cur_address2: d.cur_address2 || '',
        cur_zipcode: d.cur_zipcode || '',
        cur_phone: d.cur_phone || '',
        residence_start_date: d.residence_start_date || '',
        residence_status: d.residence_status || '1',
        monthly_rent: Number(d.monthly_rent || 0),
        doc_address1: d.doc_address1 || '',
        doc_address2: d.doc_address2 || '',
        doc_zipcode: d.doc_zipcode || '',
        doc_phone: d.doc_phone || '',
        vehicle_purpose: d.vehicle_purpose || '001',
        vehicle_brand: d.vehicle_brand || '001',
        leasing_company: d.leasing_company || '',
        monthly_installment: Number(d.monthly_installment || 0),
        credit_card_code: d.credit_card_code || '',
        reference_person: d.reference_person || '',
        reference_relation: d.reference_relation || '001',
        reference_address1: d.reference_address1 || '',
        reference_address2: d.reference_address2 || '',
        reference_phone: d.reference_phone || '',
      }));
      setShowCopyCustomerModal(false);
      setCopyCustomerNo('');
      showToast('success', `ดึงข้อมูลจากลูกค้ารหัส ${d.customer_no} เรียบร้อยแล้ว`);
    } catch (err: any) {
      showToast('error', err.message || 'ไม่พบข้อมูลลูกค้ารหัสที่ระบุ');
    } finally {
      setCopyingCustomer(false);
    }
  };

  const openEditModal = async (item: CarGuarantorItem) => {
    setModalMode('edit');
    setActiveTab(1);
    setEditingCardIdx(null);
    try {
      const params = new URLSearchParams({
        guarantor_type: item.guarantor_type || '1',
      });
      if (item.guarantor_code) params.set('code', item.guarantor_code);
      if (item.guarantor_name) params.set('name', item.guarantor_name);

      const res = await fetch(`${API_BASE}/api/v1/car/guarantors/detail?${params.toString()}`);
      if (!res.ok) throw new Error('Failed to fetch detail');
      const d = await res.json();

      setFormData({
        original_name: d.guarantor_name || item.guarantor_name,
        guarantor_code: d.guarantor_code || item.guarantor_code || '',
        guarantor_type: d.guarantor_type || item.guarantor_type || '1',
        prefix: d.prefix || '1',
        first_name: d.first_name || item.guarantor_name || '',
        last_name: d.last_name || '',
        guarantor_name: d.guarantor_name || item.guarantor_name || '',
        guarantor_name_eng: d.guarantor_name_eng || item.guarantor_name_eng || '',
        company_code: d.company_code || '99',
        branch_code: d.branch_code || '00',
        status: d.status || 'A',
        gender: d.gender || 'M',
        marital_status: d.marital_status || 'S',
        birth_date: d.birth_date || '',
        nationality: d.nationality === 'THA' ? '001' : d.nationality || '001',
        race: d.race === 'THA' ? '001' : d.race || '001',
        religion: d.religion || '001',
        customer_status: d.customer_status || '01',
        id_card_tax_no: d.id_card_tax_no || item.id_card_tax_no || '',
        telephone: d.telephone || item.telephone || '',
        address_line1: d.address_line1 || item.address_line1 || '',
        address_line2: d.address_line2 || item.address_line2 || '',
        reg_zipcode: d.reg_zipcode || '',

        spouse_first_name: d.spouse_first_name || '',
        spouse_last_name: d.spouse_last_name || '',
        spouse_birth_date: d.spouse_birth_date || '',
        spouse_working: d.spouse_working || 'Y',
        spouse_income: Number(d.spouse_income || 0),
        children_studying: Number(d.children_studying || 0),
        children_not_studying: Number(d.children_not_studying || 0),

        employment_type: d.employment_type || 'P',
        occupation_code: d.occupation_code || '001',
        position: d.position || '001',
        business_type: d.business_type || d.occupation || '001',
        salary: Number(d.salary || 0),
        bonus: Number(d.bonus || 0),
        other_income: Number(d.other_income || 0),
        expenses: Number(d.expenses || 0),
        workplace_name: d.workplace_name || '',
        workplace_address1: d.workplace_address1 || '',
        workplace_address2: d.workplace_address2 || '',
        workplace_zipcode: d.workplace_zipcode || '',
        workplace_phone: d.workplace_phone || '',
        hire_date: d.hire_date || '',

        id_cards: Array.isArray(d.id_cards) ? d.id_cards : [],

        cur_address1: d.cur_address1 || '',
        cur_address2: d.cur_address2 || '',
        cur_zipcode: d.cur_zipcode || '',
        cur_phone: d.cur_phone || '',
        residence_start_date: d.residence_start_date || '',
        residence_status: d.residence_status || '1',
        monthly_rent: Number(d.monthly_rent || 0),
        doc_address1: d.doc_address1 || '',
        doc_address2: d.doc_address2 || '',
        doc_zipcode: d.doc_zipcode || '',
        doc_phone: d.doc_phone || '',

        vehicle_purpose: d.vehicle_purpose || '001',
        vehicle_brand: d.vehicle_brand || '001',
        leasing_company: d.leasing_company || '',
        monthly_installment: Number(d.monthly_installment || 0),
        credit_card_code: d.credit_card_code || '',
        reference_person: d.reference_person || '',
        reference_relation: d.reference_relation || '001',
        reference_address1: d.reference_address1 || '',
        reference_address2: d.reference_address2 || '',
        reference_phone: d.reference_phone || '',
      });
      setIsModalOpen(true);
    } catch (err) {
      console.error(err);
      showToast('error', 'ไม่สามารถดึงรายละเอียดข้อมูลผู้ค้ำประกันได้');
    }
  };

  // Keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isModalOpen) {
        if (e.key === 'Escape') {
          e.preventDefault();
          if (showCopyCustomerModal) {
            setShowCopyCustomerModal(false);
          } else {
            setIsModalOpen(false);
          }
        } else if (e.key === 'F4' && modalMode === 'create') {
          e.preventDefault();
          handleGenerateNextCode();
        } else if (e.key === 'F5' && modalMode === 'create') {
          e.preventDefault();
          setShowCopyCustomerModal(true);
        }
        return;
      }

      if (e.key === 'F1') {
        e.preventDefault();
        openCreateModal();
      } else if (e.key === 'F3') {
        e.preventDefault();
        router.push('/car-sales');
      } else if (e.key === 'F5') {
        e.preventDefault();
        if (pagedItems[selectedIndex]) openEditModal(pagedItems[selectedIndex]);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) => Math.min(prev + 1, Math.max(0, pagedItems.length - 1)));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) => Math.max(prev - 1, 0));
      } else if (
        e.key === 'Enter' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'SELECT'
      ) {
        e.preventDefault();
        if (pagedItems[selectedIndex]) openEditModal(pagedItems[selectedIndex]);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isModalOpen, showCopyCustomerModal, pagedItems, selectedIndex, modalMode, router]);

  const handleCopyRegToCur = () => {
    setFormData((prev) => ({
      ...prev,
      cur_address1: prev.address_line1,
      cur_address2: prev.address_line2,
      cur_zipcode: prev.reg_zipcode,
      cur_phone: prev.telephone,
    }));
    showToast('success', 'คัดลอกที่อยู่ตามบัตรประชาชนมายังที่อยู่ปัจจุบันแล้ว');
  };

  const handleCopyCurToDoc = () => {
    setFormData((prev) => ({
      ...prev,
      doc_address1: prev.cur_address1 || prev.address_line1,
      doc_address2: prev.cur_address2 || prev.address_line2,
      doc_zipcode: prev.cur_zipcode || prev.reg_zipcode,
      doc_phone: prev.cur_phone || prev.telephone,
    }));
    showToast('success', 'คัดลอกที่อยู่ปัจจุบันมายังที่อยู่จัดส่งเอกสารแล้ว');
  };

  const handleSaveCardRow = () => {
    if (!newCard.card_no.trim()) {
      showToast('error', 'กรุณาระบุหมายเลขบัตร');
      return;
    }
    const cardTypeObj = lookups.CR.find((c) => c.code === newCard.card_code);
    const cardEntry: CarIdCardItem = {
      ...newCard,
      card_no: newCard.card_no.trim(),
      card_type_name: cardTypeObj?.name || 'บัตรประจำตัว',
    };

    setFormData((prev) => {
      const updated = [...prev.id_cards];
      if (editingCardIdx !== null && editingCardIdx >= 0 && editingCardIdx < updated.length) {
        updated[editingCardIdx] = { ...cardEntry, seq: editingCardIdx + 1 };
      } else {
        const existingIdx = updated.findIndex((c) => c.card_code === cardEntry.card_code);
        if (existingIdx >= 0) {
          updated[existingIdx] = { ...cardEntry, seq: existingIdx + 1 };
        } else {
          updated.push({ ...cardEntry, seq: updated.length + 1 });
        }
      }
      const primary001 = updated.find((c) => c.card_code === '001');
      return {
        ...prev,
        id_cards: updated,
        id_card_tax_no: primary001 ? primary001.card_no : prev.id_card_tax_no,
      };
    });

    setNewCard({
      seq: 1,
      status: 'A',
      card_code: '001',
      card_no: '',
      issue_date: '',
      expire_date: '',
      issue_place: '',
    });
    setEditingCardIdx(null);
  };

  const handleEditCardRow = (idx: number) => {
    const target = formData.id_cards[idx];
    if (!target) return;
    setNewCard({ ...target });
    setEditingCardIdx(idx);
  };

  const handleDeleteCardRow = (idx: number) => {
    setFormData((prev) => {
      const updated = prev.id_cards
        .filter((_, i) => i !== idx)
        .map((c, i) => ({ ...c, seq: i + 1 }));
      const primary001 = updated.find((c) => c.card_code === '001');
      return {
        ...prev,
        id_cards: updated,
        id_card_tax_no: primary001 ? primary001.card_no : '',
      };
    });
    if (editingCardIdx === idx) setEditingCardIdx(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.first_name.trim() && !formData.guarantor_name.trim()) {
      showToast('error', 'กรุณาระบุชื่อผู้ค้ำประกัน');
      return;
    }

    setSaving(true);
    try {
      const computedName =
        formData.first_name.trim()
          ? `${formData.first_name.trim()} ${formData.last_name.trim()}`.trim()
          : formData.guarantor_name.trim();

      const payload = {
        ...formData,
        guarantor_name: computedName,
        occupation: formData.business_type,
      };

      const method = modalMode === 'create' ? 'POST' : 'PUT';
      const res = await fetch(`${API_BASE}/api/v1/car/guarantors`, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'บันทึกข้อมูลไม่สำเร็จ');

      showToast('success', data.message || 'บันทึกข้อมูลผู้ค้ำประกันเรียบร้อยแล้ว');
      setIsModalOpen(false);
      fetchGuarantors();
    } catch (err: any) {
      showToast('error', err.message || 'เกิดข้อผิดพลาดในการบันทึกข้อมูล');
    } finally {
      setSaving(false);
    }
  };

  const birthAge = calcDurationText(formData.birth_date);
  const spouseAge = calcDurationText(formData.spouse_birth_date);
  const workTenure = calcDurationText(formData.hire_date);

  const selectedCompanyObj = lookups.CM.find((c) => c.code === formData.company_code) || {
    code: '99',
    name: 'บ.ระยองอีซูซุเซลส์ จก.',
  };
  const selectedBranchObj = lookups.BN.find((b) => b.code === formData.branch_code) || {
    code: '00',
    name: 'สำนักงานใหญ่',
  };

  return (
    <div className="flex flex-col min-h-[calc(100vh-4rem)] bg-slate-50/50 dark:bg-slate-950 p-4 md:p-6 space-y-4">
      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed top-5 right-5 z-[9999] flex items-center gap-2.5 px-4 py-3 rounded-xl shadow-lg border text-sm font-medium transition-all ${
            toast.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-600" />
          )}
          <span>{toast.text}</span>
        </div>
      )}

      {/* Top Header Bar (APM110 / SSM120 Standard) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-5 py-3.5 shadow-sm flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="bg-red-600 text-white text-xs font-bold px-2.5 py-1 rounded shadow-sm tracking-wide">
            CRM120C
          </span>
          <div>
            <h1 className="text-base md:text-lg font-bold text-slate-900 dark:text-white leading-tight">
              บันทึก/แก้ไข ประวัติผู้ค้ำประกัน
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              ทั้งหมด <strong className="text-slate-800 dark:text-slate-200">{total.toLocaleString()}</strong> รายการ
            </p>
          </div>
        </div>
      </div>

      {/* Filter Bar (Screen 1 — Company, Branch, Guarantor Type, Status & Search) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 shadow-sm space-y-3">
        {/* Row 1: บริษัท, สาขา, ประเภทบุคคล, สถานะ */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400 whitespace-nowrap">บริษัท</span>
            <select
              value={companyFilter}
              onChange={(e) => setCompanyFilter(e.target.value)}
              className="px-3 py-1.5 text-xs font-semibold border border-slate-200 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-red-500/20"
            >
              {lookups.CM.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} — {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400 whitespace-nowrap">สาขา</span>
            <select
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              className="px-3 py-1.5 text-xs font-semibold border border-slate-200 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-red-500/20"
            >
              {lookups.BN.map((b) => (
                <option key={b.code} value={b.code}>
                  {b.code} — {b.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg border border-slate-200 dark:border-slate-700">
            {[
              { key: 'ALL', label: 'ทั้งหมด' },
              { key: '1', label: '1 — บุคคลทั่วไป' },
              { key: '2', label: '2 — นิติบุคคล' },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setGuarantorType(tab.key)}
                className={`px-3 py-1 text-xs font-semibold rounded-md transition-all ${
                  guarantorType === tab.key
                    ? 'bg-white dark:bg-slate-900 text-red-600 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 ml-auto">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400 whitespace-nowrap">สถานะ</span>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-1.5 text-xs font-semibold border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-red-500/20"
            >
              <option value="ALL">ทั้งหมด</option>
              <option value="A">ปกติ</option>
              <option value="I">ยกเลิก</option>
            </select>
          </div>
        </div>

        {/* Row 2: ค้นหาผู้ค้ำประกัน */}
        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2 flex-1 min-w-[260px]">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400 whitespace-nowrap">
              ค้นหาผู้ค้ำประกัน:
            </span>
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                maxLength={40}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-4 py-1.5 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-red-500/30 focus:border-red-500"
              />
            </div>
            <button
              type="button"
              onClick={fetchGuarantors}
              className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg shadow-sm transition-colors"
            >
              ค้นหา...
            </button>
            {(search || guarantorType !== 'ALL' || statusFilter !== 'ALL') && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setGuarantorType('ALL');
                  setStatusFilter('ALL');
                }}
                className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-semibold rounded-lg transition-colors"
              >
                ล้างตัวกรอง
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Data Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm overflow-hidden flex-1 flex flex-col">
        <div className="overflow-x-auto flex-1">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-100/80 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                <th className="py-2.5 px-3 w-12 text-center">#</th>
                <th className="py-2.5 px-3 w-24 text-center">สถานะ</th>
                <th className="py-2.5 px-3 w-36">รหัสผู้ค้ำประกัน</th>
                <th className="py-2.5 px-3 w-28">ประเภท</th>
                <th className="py-2.5 px-3 min-w-[200px]">ชื่อ - นามสกุล / ชื่อผู้ค้ำประกัน</th>
                <th className="py-2.5 px-3 w-40">เลขบัตรประชาชน / ผู้เสียภาษี</th>
                <th className="py-2.5 px-3 w-32">เบอร์โทรศัพท์</th>
                <th className="py-2.5 px-3 min-w-[240px]">ที่อยู่ตามบัตรประชาชน</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-16 text-center text-slate-400">
                    กำลังโหลดข้อมูลทะเบียนผู้ค้ำประกัน...
                  </td>
                </tr>
              ) : pagedItems.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-16 text-center text-slate-400">
                    ไม่พบข้อมูลผู้ค้ำประกันตามเงื่อนไขที่ค้นหา
                  </td>
                </tr>
              ) : (
                pagedItems.map((item, idx) => {
                  const isSelected = idx === selectedIndex;
                  const rowNum = (page - 1) * PAGE_SIZE + idx + 1;
                  return (
                    <tr
                      key={`${item.guarantor_code}-${item.guarantor_name}-${idx}`}
                      onClick={() => setSelectedIndex(idx)}
                      onDoubleClick={() => openEditModal(item)}
                      title="ดับเบิลคลิกเพื่อดูหรือแก้ไขข้อมูล (F5)"
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-red-50/70 dark:bg-red-950/30 text-slate-900 dark:text-white'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/50 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <td className="py-2.5 px-3 text-center font-mono text-slate-400">
                        {isSelected ? <span className="text-red-600 font-bold">▶</span> : rowNum}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border ${
                            item.status === 'A'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400'
                              : 'bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-400'
                          }`}
                        >
                          {item.status === 'A' ? 'ปกติ' : 'ยกเลิก'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-mono font-bold text-red-700 dark:text-red-400">
                        {item.guarantor_code || '—'}
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold border ${
                            item.guarantor_type === '2'
                              ? 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/40 dark:text-purple-300'
                              : 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300'
                          }`}
                        >
                          {item.guarantor_type_label}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-slate-900 dark:text-white">
                        {item.guarantor_name}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-600 dark:text-slate-400">
                        {item.id_card_tax_no || '—'}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-600 dark:text-slate-400">
                        {item.telephone || '—'}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400 truncate max-w-[280px]">
                        {[item.address_line1, item.address_line2].filter(Boolean).join(' ') || '—'}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
          <div>
            ทั้งหมด <strong className="text-slate-800 dark:text-slate-200">{items.length.toLocaleString()}</strong> รายการ (แสดงหน้าละ {PAGE_SIZE} แถว)
          </div>
          <div className="flex items-center gap-2">
            <span>
              หน้า <strong className="text-slate-800 dark:text-slate-200">{page}</strong> / {totalPages}
            </span>
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => {
                setPage((p) => Math.max(1, p - 1));
                setSelectedIndex(0);
              }}
              className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 disabled:opacity-40"
            >
              &lt;
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => {
                setPage((p) => Math.min(totalPages, p + 1));
                setSelectedIndex(0);
              }}
              className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 disabled:opacity-40"
            >
              &gt;
            </button>
          </div>
        </div>

        {/* Bottom Function Key Bar (APM110 Standard) */}
        <div className="bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-3 text-slate-500">
            <span>(ดับเบิลคลิกแถวในตารางเพื่อดูหรือแก้ไขข้อมูล)</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={openCreateModal}
              className="flex items-center gap-1.5 px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg shadow-sm transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>เพิ่มผู้ค้ำประกัน (F1)</span>
            </button>
            <button
              type="button"
              onClick={() => router.push('/car-sales')}
              className="flex items-center gap-1.5 px-4 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold rounded-lg border border-slate-200 dark:border-slate-700 transition-colors"
            >
              <span>← ออก (F3)</span>
            </button>
          </div>
        </div>
      </div>

      {/* 6-Tab Modal (AS/400 CRM120S Complete Blueprint: ACPDET, ACPFML, ACPACM, ACPIDF, ACPGRP, ACPEDT) */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-3 md:p-6 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl w-full max-w-5xl max-h-[94vh] flex flex-col overflow-hidden">
            {/* Clean White Modal Header */}
            <div className="bg-white dark:bg-slate-900 px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5 flex-wrap">
                <span className="bg-red-600 text-white text-xs font-bold px-2.5 py-0.5 rounded">
                  CRM120C
                </span>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  {modalMode === 'create'
                    ? 'เพิ่มประวัติผู้ค้ำประกันใหม่'
                    : `แก้ไขประวัติผู้ค้ำประกัน: ${formData.guarantor_code || formData.guarantor_name}`}
                </h2>
                <span
                  className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
                    modalMode === 'create'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-amber-50 text-amber-700 border-amber-200'
                  }`}
                >
                  {modalMode === 'create' ? 'โหมดเพิ่มข้อมูล' : 'โหมดแก้ไข'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                {modalMode === 'create' && (
                  <button
                    type="button"
                    onClick={() => setShowCopyCustomerModal(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-lg text-xs font-bold transition-colors"
                  >
                    <Users className="w-3.5 h-3.5" />
                    <span>ดึงข้อมูลจากทะเบียนลูกค้า (F5)</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="text-slate-400 hover:text-slate-700 dark:hover:text-white p-1 rounded-lg transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Persistent Guarantor Identity Header (AS/400 ACPNO + ACPNAM) */}
            <div className="bg-slate-50/90 dark:bg-slate-800/60 px-5 py-3 border-b border-slate-200 dark:border-slate-800 space-y-2.5">
              {/* Row 1: บริษัท, สาขา, ประเภทบุคคล, รหัสผู้ค้ำประกัน */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                <div className="md:col-span-3">
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    บริษัท
                  </label>
                  {modalMode === 'edit' ? (
                    <input
                      type="text"
                      disabled
                      value={`${selectedCompanyObj.code} — ${selectedCompanyObj.name}`}
                      className="w-full px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-slate-100 dark:bg-slate-800 text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    />
                  ) : (
                    <select
                      value={formData.company_code}
                      onChange={(e) => setFormData({ ...formData, company_code: e.target.value })}
                      className="w-full px-3 py-1.5 text-xs font-semibold border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                    >
                      {lookups.CM.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.code} — {c.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div className="md:col-span-3">
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    สาขา
                  </label>
                  {modalMode === 'edit' ? (
                    <input
                      type="text"
                      disabled
                      value={`${selectedBranchObj.code} — ${selectedBranchObj.name}`}
                      className="w-full px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-slate-100 dark:bg-slate-800 text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    />
                  ) : (
                    <select
                      value={formData.branch_code}
                      onChange={(e) => setFormData({ ...formData, branch_code: e.target.value })}
                      className="w-full px-3 py-1.5 text-xs font-semibold border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                    >
                      {lookups.BN.map((b) => (
                        <option key={b.code} value={b.code}>
                          {b.code} — {b.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div className="md:col-span-3">
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    ประเภทผู้ค้ำประกัน
                  </label>
                  {modalMode === 'edit' ? (
                    <input
                      type="text"
                      disabled
                      value={
                        formData.guarantor_type === '2' ? '2 — นิติบุคคล' : '1 — บุคคลทั่วไป'
                      }
                      className="w-full px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-slate-100 dark:bg-slate-800 text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    />
                  ) : (
                    <div className="flex rounded-lg border border-slate-300 dark:border-slate-700 overflow-hidden bg-white dark:bg-slate-800">
                      {[
                        { val: '1', label: '1 — บุคคลทั่วไป' },
                        { val: '2', label: '2 — นิติบุคคล' },
                      ].map((t) => (
                        <button
                          key={t.val}
                          type="button"
                          onClick={() =>
                            setFormData({
                              ...formData,
                              guarantor_type: t.val,
                              prefix: t.val === '2' ? '4' : '1',
                            })
                          }
                          className={`flex-1 py-1.5 text-xs font-semibold transition-colors ${
                            formData.guarantor_type === t.val
                              ? 'bg-red-600 text-white'
                              : 'text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="md:col-span-3">
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                      รหัสผู้ค้ำประกัน
                    </label>
                    {modalMode === 'create' && (
                      <button
                        type="button"
                        disabled={generatingCode}
                        onClick={handleGenerateNextCode}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-600 hover:text-blue-700"
                      >
                        <Sparkles className="w-3 h-3" />
                        <span>สร้างรหัสอัตโนมัติ (F4)</span>
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    maxLength={6}
                    disabled={modalMode === 'edit'}
                    value={formData.guarantor_code}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        guarantor_code: e.target.value.replace(/\D/g, ''),
                      })
                    }
                    className={`w-full px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg font-mono ${
                      modalMode === 'edit'
                        ? 'bg-slate-100 dark:bg-slate-800 text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]'
                        : 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white'
                    }`}
                  />
                </div>
              </div>

              {/* Row 2: คำนำหน้าชื่อ, ชื่อ, นามสกุล, สถานะ */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                <div className="md:col-span-3">
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    คำนำหน้าชื่อ
                  </label>
                  <select
                    value={formData.prefix}
                    onChange={(e) => setFormData({ ...formData, prefix: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs font-semibold border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                  >
                    {lookups.PE.map((p) => (
                      <option key={p.code} value={p.code}>
                        {p.code} — {p.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-4">
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    ชื่อ <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={35}
                    value={formData.first_name}
                    onChange={(e) => setFormData({ ...formData, first_name: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 font-semibold"
                  />
                </div>

                <div className="md:col-span-3">
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    นามสกุล
                  </label>
                  <input
                    type="text"
                    maxLength={25}
                    value={formData.last_name}
                    onChange={(e) => setFormData({ ...formData, last_name: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 font-semibold"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    สถานะรายการ
                  </label>
                  <div className="flex items-center gap-3 pt-1">
                    {[
                      { val: 'A', label: 'ปกติ' },
                      { val: 'I', label: 'ยกเลิก' },
                    ].map((s) => (
                      <label key={s.val} className="inline-flex items-center gap-1.5 cursor-pointer text-xs">
                        <input
                          type="radio"
                          name="status"
                          value={s.val}
                          checked={formData.status === s.val}
                          onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                          className="accent-red-600"
                        />
                        <span
                          className={
                            formData.status === s.val
                              ? s.val === 'A'
                                ? 'font-bold text-emerald-700'
                                : 'font-bold text-rose-700'
                              : 'text-slate-500'
                          }
                        >
                          {s.label}
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* 6-Tab Navigation Bar (Matching AS/400 CRM120S ACPDET + ACPCON Options 1-5) */}
            <div className="flex border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 overflow-x-auto">
              {[
                { id: 1, label: '1. ข้อมูลทั่วไปและที่อยู่ตามบัตร', icon: UserCheck },
                { id: 2, label: '2. ข้อมูลด้านครอบครัว', icon: HeartHandshake },
                { id: 3, label: '3. ข้อมูลเกี่ยวกับการงาน', icon: Briefcase },
                { id: 4, label: `4. ข้อมูลบัตรประจำตัว (${formData.id_cards.length})`, icon: CreditCard },
                { id: 5, label: '5. ข้อมูลบ้านและที่พักอาศัย', icon: Home },
                { id: 6, label: '6. รถยนต์ที่ใช้และบุคคลอ้างอิง', icon: Car },
              ].map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id as any)}
                    className={`flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-bold border-b-2 transition-colors whitespace-nowrap ${
                      isActive
                        ? 'border-red-600 text-red-600 bg-red-50/40 dark:bg-red-950/20'
                        : 'border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Modal Form Content */}
            <form onSubmit={handleSave} className="flex-1 overflow-y-auto p-5 space-y-5">
              {/* TAB 1: ACPDET — ข้อมูลทั่วไปและที่อยู่ตามบัตรประชาชน */}
              {activeTab === 1 && (
                <div className="space-y-5">
                  <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-4">
                    <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-2">
                      <UserCheck className="w-4 h-4 text-red-600" />
                      ข้อมูลส่วนบุคคลและสถานภาพ
                    </h3>

                    <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          เพศ
                        </label>
                        <select
                          value={formData.gender}
                          onChange={(e) => setFormData({ ...formData, gender: e.target.value })}
                          className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                        >
                          <option value="M">ชาย</option>
                          <option value="F">หญิง</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          สถานภาพสมรส
                        </label>
                        <select
                          value={formData.marital_status}
                          onChange={(e) => setFormData({ ...formData, marital_status: e.target.value })}
                          className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                        >
                          <option value="S">โสด</option>
                          <option value="M">สมรส</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          วัน/เดือน/ปี เกิด
                        </label>
                        <AS400DatePicker
                          value={formData.birth_date}
                          onChange={(val) => setFormData({ ...formData, birth_date: val })}
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          อายุ (คำนวณอัตโนมัติ)
                        </label>
                        <div className="grid grid-cols-3 gap-1.5">
                          <div className="px-2 py-2 text-xs text-center font-bold border border-slate-200 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-800 text-red-700 dark:text-red-400">
                            {birthAge ? birthAge.years : 0} ปี
                          </div>
                          <div className="px-2 py-2 text-xs text-center font-bold border border-slate-200 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-800 text-red-700 dark:text-red-400">
                            {birthAge ? birthAge.months : 0} เดือน
                          </div>
                          <div className="px-2 py-2 text-xs text-center font-bold border border-slate-200 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-800 text-red-700 dark:text-red-400">
                            {birthAge ? birthAge.days : 0} วัน
                          </div>
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          สัญชาติ
                        </label>
                        <select
                          value={formData.nationality}
                          onChange={(e) => setFormData({ ...formData, nationality: e.target.value })}
                          className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                        >
                          {lookups.NA.map((n) => (
                            <option key={n.code} value={n.code}>
                              {n.code} — {n.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          เชื้อชาติ
                        </label>
                        <select
                          value={formData.race}
                          onChange={(e) => setFormData({ ...formData, race: e.target.value })}
                          className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                        >
                          {lookups.NT.map((n) => (
                            <option key={n.code} value={n.code}>
                              {n.code} — {n.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          ศาสนา
                        </label>
                        <select
                          value={formData.religion}
                          onChange={(e) => setFormData({ ...formData, religion: e.target.value })}
                          className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                        >
                          {lookups.RL.map((r) => (
                            <option key={r.code} value={r.code}>
                              {r.code} — {r.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          สถานะผู้ค้ำประกัน
                        </label>
                        <select
                          value={formData.customer_status}
                          onChange={(e) => setFormData({ ...formData, customer_status: e.target.value })}
                          className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                        >
                          {lookups.ST.map((st) => (
                            <option key={st.code} value={st.code}>
                              {st.code} — {st.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>

                  {/* ที่อยู่ตามบัตรประชาชน */}
                  <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-4">
                    <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-2">
                      <MapPin className="w-4 h-4 text-red-600" />
                      ที่อยู่ตามบัตรประชาชนและข้อมูลติดต่อหลัก
                    </h3>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          ที่อยู่ตามบัตรประชาชน บรรทัดที่ 1
                        </label>
                        <input
                          type="text"
                          maxLength={35}
                          value={formData.address_line1}
                          onChange={(e) => setFormData({ ...formData, address_line1: e.target.value })}
                          className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          ที่อยู่ตามบัตรประชาชน บรรทัดที่ 2
                        </label>
                        <input
                          type="text"
                          maxLength={35}
                          value={formData.address_line2}
                          onChange={(e) => setFormData({ ...formData, address_line2: e.target.value })}
                          className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                        />
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 md:col-span-2">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                            รหัสไปรษณีย์
                          </label>
                          <input
                            type="text"
                            maxLength={5}
                            value={formData.reg_zipcode}
                            onChange={(e) =>
                              setFormData({ ...formData, reg_zipcode: e.target.value.replace(/\D/g, '') })
                            }
                            className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 font-mono"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                            เบอร์โทรศัพท์
                          </label>
                          <input
                            type="text"
                            maxLength={15}
                            value={formData.telephone}
                            onChange={(e) => setFormData({ ...formData, telephone: e.target.value })}
                            className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 font-mono"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                            เลขบัตรประชาชน / เลขผู้เสียภาษี
                          </label>
                          <input
                            type="text"
                            maxLength={15}
                            value={formData.id_card_tax_no}
                            onChange={(e) => setFormData({ ...formData, id_card_tax_no: e.target.value })}
                            className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 font-mono"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: ACPFML — ข้อมูลด้านครอบครัว */}
              {activeTab === 2 && (
                <div className="space-y-5">
                  <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-4">
                    <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-2">
                      <HeartHandshake className="w-4 h-4 text-red-600" />
                      ข้อมูลด้านครอบครัวและคู่สมรส
                    </h3>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          ชื่อคู่สมรส
                        </label>
                        <input
                          type="text"
                          maxLength={15}
                          value={formData.spouse_first_name}
                          onChange={(e) => setFormData({ ...formData, spouse_first_name: e.target.value })}
                          className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                        />
                      </div>

                      <div className="md:col-span-2">
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          นามสกุลคู่สมรส
                        </label>
                        <input
                          type="text"
                          maxLength={25}
                          value={formData.spouse_last_name}
                          onChange={(e) => setFormData({ ...formData, spouse_last_name: e.target.value })}
                          className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          วัน/เดือน/ปี เกิดคู่สมรส
                        </label>
                        <AS400DatePicker
                          value={formData.spouse_birth_date}
                          onChange={(val) => setFormData({ ...formData, spouse_birth_date: val })}
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          อายุคู่สมรส (คำนวณอัตโนมัติ)
                        </label>
                        <div className="grid grid-cols-3 gap-1.5">
                          <div className="px-2 py-2 text-xs text-center font-bold border border-slate-200 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-800 text-red-700 dark:text-red-400">
                            {spouseAge ? spouseAge.years : 0} ปี
                          </div>
                          <div className="px-2 py-2 text-xs text-center font-bold border border-slate-200 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-800 text-red-700 dark:text-red-400">
                            {spouseAge ? spouseAge.months : 0} เดือน
                          </div>
                          <div className="px-2 py-2 text-xs text-center font-bold border border-slate-200 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-800 text-red-700 dark:text-red-400">
                            {spouseAge ? spouseAge.days : 0} วัน
                          </div>
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          สถานภาพการทำงานคู่สมรส
                        </label>
                        <div className="flex rounded-lg border border-slate-300 dark:border-slate-700 overflow-hidden bg-white dark:bg-slate-800">
                          {[
                            { val: 'Y', label: 'ทำงาน' },
                            { val: 'N', label: 'ไม่ทำงาน' },
                          ].map((opt) => (
                            <button
                              key={opt.val}
                              type="button"
                              onClick={() => setFormData({ ...formData, spouse_working: opt.val })}
                              className={`flex-1 py-2 text-xs font-semibold transition-colors ${
                                formData.spouse_working === opt.val
                                  ? 'bg-red-600 text-white'
                                  : 'text-slate-600 hover:bg-slate-100'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          รายได้คู่สมรสต่อเดือน (บาท)
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          value={formData.spouse_income}
                          onFocus={(e) => e.target.select()}
                          onChange={(e) =>
                            setFormData({ ...formData, spouse_income: parseFloat(e.target.value) || 0 })
                          }
                          className="w-full px-3 py-2 text-sm text-right font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          จำนวนบุตรที่กำลังศึกษา (คน)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={99}
                          value={formData.children_studying}
                          onFocus={(e) => e.target.select()}
                          onChange={(e) =>
                            setFormData({ ...formData, children_studying: parseInt(e.target.value, 10) || 0 })
                          }
                          className="w-full px-3 py-2 text-sm text-right font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          จำนวนบุตรที่ไม่ศึกษา (คน)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={99}
                          value={formData.children_not_studying}
                          onFocus={(e) => e.target.select()}
                          onChange={(e) =>
                            setFormData({
                              ...formData,
                              children_not_studying: parseInt(e.target.value, 10) || 0,
                            })
                          }
                          className="w-full px-3 py-2 text-sm text-right font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 3: ACPACM — ข้อมูลเกี่ยวกับการงาน */}
              {activeTab === 3 && (
                <div className="space-y-5">
                  <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-4">
                    <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-2">
                      <Briefcase className="w-4 h-4 text-red-600" />
                      ข้อมูลเกี่ยวกับการงานและรายได้
                    </h3>

                    <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          ประเภทการจ้าง
                        </label>
                        <div className="flex rounded-lg border border-slate-300 dark:border-slate-700 overflow-hidden bg-white dark:bg-slate-800">
                          {[
                            { val: 'P', label: 'ประจำ' },
                            { val: 'C', label: 'สัญญา' },
                            { val: 'T', label: 'ชั่วคราว' },
                          ].map((opt) => (
                            <button
                              key={opt.val}
                              type="button"
                              onClick={() => setFormData({ ...formData, employment_type: opt.val })}
                              className={`flex-1 py-2 text-xs font-semibold transition-colors ${
                                formData.employment_type === opt.val
                                  ? 'bg-red-600 text-white'
                                  : 'text-slate-600 hover:bg-slate-100'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          อาชีพ
                        </label>
                        <select
                          value={formData.occupation_code}
                          onChange={(e) => setFormData({ ...formData, occupation_code: e.target.value })}
                          className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                        >
                          <option value="">— เลือกอาชีพ —</option>
                          {lookups.OC.map((o) => (
                            <option key={o.code} value={o.code}>
                              {o.code} — {o.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          ตำแหน่ง
                        </label>
                        <select
                          value={formData.position}
                          onChange={(e) => setFormData({ ...formData, position: e.target.value })}
                          className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                        >
                          <option value="">— เลือกตำแหน่ง —</option>
                          {lookups.PS.map((p) => (
                            <option key={p.code} value={p.code}>
                              {p.code} — {p.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          ประเภทธุรกิจ
                        </label>
                        <select
                          value={formData.business_type}
                          onChange={(e) => setFormData({ ...formData, business_type: e.target.value })}
                          className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                        >
                          <option value="">— เลือกประเภทธุรกิจ —</option>
                          {lookups.BU.map((b) => (
                            <option key={b.code} value={b.code}>
                              {b.code} — {b.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          เงินเดือน (บาท)
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          value={formData.salary}
                          onFocus={(e) => e.target.select()}
                          onChange={(e) =>
                            setFormData({ ...formData, salary: parseFloat(e.target.value) || 0 })
                          }
                          className="w-full px-3 py-2 text-sm text-right font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          โบนัสต่อปี (บาท)
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          value={formData.bonus}
                          onFocus={(e) => e.target.select()}
                          onChange={(e) =>
                            setFormData({ ...formData, bonus: parseFloat(e.target.value) || 0 })
                          }
                          className="w-full px-3 py-2 text-sm text-right font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          รายได้อื่น (บาท)
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          value={formData.other_income}
                          onFocus={(e) => e.target.select()}
                          onChange={(e) =>
                            setFormData({ ...formData, other_income: parseFloat(e.target.value) || 0 })
                          }
                          className="w-full px-3 py-2 text-sm text-right font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          รายจ่ายต่อเดือน (บาท)
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          value={formData.expenses}
                          onFocus={(e) => e.target.select()}
                          onChange={(e) =>
                            setFormData({ ...formData, expenses: parseFloat(e.target.value) || 0 })
                          }
                          className="w-full px-3 py-2 text-sm text-right font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-slate-100 dark:border-slate-800">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          ชื่อสถานที่ทำงาน
                        </label>
                        <input
                          type="text"
                          maxLength={30}
                          value={formData.workplace_name}
                          onChange={(e) => setFormData({ ...formData, workplace_name: e.target.value })}
                          className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          เบอร์โทรศัพท์ที่ทำงาน
                        </label>
                        <input
                          type="text"
                          maxLength={15}
                          value={formData.workplace_phone}
                          onChange={(e) => setFormData({ ...formData, workplace_phone: e.target.value })}
                          className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 font-mono"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          ที่อยู่ที่ทำงาน บรรทัดที่ 1
                        </label>
                        <input
                          type="text"
                          maxLength={35}
                          value={formData.workplace_address1}
                          onChange={(e) => setFormData({ ...formData, workplace_address1: e.target.value })}
                          className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          ที่อยู่ที่ทำงาน บรรทัดที่ 2
                        </label>
                        <input
                          type="text"
                          maxLength={35}
                          value={formData.workplace_address2}
                          onChange={(e) => setFormData({ ...formData, workplace_address2: e.target.value })}
                          className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                        />
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 md:col-span-2">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                            รหัสไปรษณีย์ที่ทำงาน
                          </label>
                          <input
                            type="text"
                            maxLength={5}
                            value={formData.workplace_zipcode}
                            onChange={(e) =>
                              setFormData({
                                ...formData,
                                workplace_zipcode: e.target.value.replace(/\D/g, ''),
                              })
                            }
                            className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 font-mono"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                            วันที่เริ่มทำงาน
                          </label>
                          <AS400DatePicker
                            value={formData.hire_date}
                            onChange={(val) => setFormData({ ...formData, hire_date: val })}
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                            อายุการทำงาน (คำนวณอัตโนมัติ)
                          </label>
                          <div className="grid grid-cols-3 gap-1.5">
                            <div className="px-2 py-2 text-xs text-center font-bold border border-slate-200 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-800 text-red-700 dark:text-red-400">
                              {workTenure ? workTenure.years : 0} ปี
                            </div>
                            <div className="px-2 py-2 text-xs text-center font-bold border border-slate-200 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-800 text-red-700 dark:text-red-400">
                              {workTenure ? workTenure.months : 0} เดือน
                            </div>
                            <div className="px-2 py-2 text-xs text-center font-bold border border-slate-200 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-800 text-red-700 dark:text-red-400">
                              {workTenure ? workTenure.days : 0} วัน
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 4: ACPIDF / IDFSFL — ข้อมูลบัตรประจำตัว (BIKEC1) */}
              {activeTab === 4 && (
                <div className="space-y-5">
                  <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-4">
                    <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-2">
                      <CreditCard className="w-4 h-4 text-red-600" />
                      เพิ่ม / แก้ไขข้อมูลบัตรประจำตัวผู้ค้ำประกัน
                    </h3>

                    <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                      <div className="md:col-span-3">
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          ประเภทบัตร
                        </label>
                        <select
                          value={newCard.card_code}
                          onChange={(e) => setNewCard({ ...newCard, card_code: e.target.value })}
                          className="w-full px-3 py-2 text-xs font-semibold border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                        >
                          {lookups.CR.map((cr) => (
                            <option key={cr.code} value={cr.code}>
                              {cr.code} — {cr.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="md:col-span-3">
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          หมายเลขบัตร
                        </label>
                        <input
                          type="text"
                          maxLength={15}
                          value={newCard.card_no}
                          onChange={(e) => setNewCard({ ...newCard, card_no: e.target.value })}
                          className="w-full px-3 py-2 text-xs font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                        />
                      </div>

                      <div className="md:col-span-2">
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          วันที่ออกบัตร
                        </label>
                        <AS400DatePicker
                          value={newCard.issue_date}
                          onChange={(val) => setNewCard({ ...newCard, issue_date: val })}
                        />
                      </div>

                      <div className="md:col-span-2">
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          วันหมดอายุ
                        </label>
                        <AS400DatePicker
                          value={newCard.expire_date}
                          onChange={(val) => setNewCard({ ...newCard, expire_date: val })}
                        />
                      </div>

                      <div className="md:col-span-2">
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          สถานะบัตร
                        </label>
                        <select
                          value={newCard.status}
                          onChange={(e) => setNewCard({ ...newCard, status: e.target.value })}
                          className="w-full px-3 py-2 text-xs font-semibold border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                        >
                          <option value="A">ปกติ</option>
                          <option value="I">ยกเลิก</option>
                        </select>
                      </div>

                      <div className="md:col-span-8">
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          สถานที่ออกบัตร
                        </label>
                        <input
                          type="text"
                          maxLength={40}
                          value={newCard.issue_place}
                          onChange={(e) => setNewCard({ ...newCard, issue_place: e.target.value })}
                          className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                        />
                      </div>

                      <div className="md:col-span-4 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={handleSaveCardRow}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg shadow-sm transition-colors"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{editingCardIdx !== null ? 'อัปเดตรายการบัตร' : 'เพิ่มรายการบัตร'}</span>
                        </button>
                        {editingCardIdx !== null && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingCardIdx(null);
                              setNewCard({
                                seq: 1,
                                status: 'A',
                                card_code: '001',
                                card_no: '',
                                issue_date: '',
                                expire_date: '',
                                issue_place: '',
                              });
                            }}
                            className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-lg"
                          >
                            ยกเลิก
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* ตารางรายการบัตรประจำตัว */}
                  <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                          <th className="py-2.5 px-3 w-12 text-center">#</th>
                          <th className="py-2.5 px-3 w-20 text-center">สถานะ</th>
                          <th className="py-2.5 px-3 w-52">ประเภทบัตร</th>
                          <th className="py-2.5 px-3 w-40">หมายเลขบัตร</th>
                          <th className="py-2.5 px-3 w-28 text-center">วันที่ออกบัตร</th>
                          <th className="py-2.5 px-3 w-28 text-center">วันหมดอายุ</th>
                          <th className="py-2.5 px-3">สถานที่ออกบัตร</th>
                          <th className="py-2.5 px-3 w-20 text-center">จัดการ</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {formData.id_cards.length === 0 ? (
                          <tr>
                            <td colSpan={8} className="py-8 text-center text-slate-400">
                              ยังไม่มีรายการบัตรประจำตัว
                            </td>
                          </tr>
                        ) : (
                          formData.id_cards.map((c, idx) => {
                            const cType =
                              lookups.CR.find((cr) => cr.code === c.card_code)?.name ||
                              c.card_type_name ||
                              'บัตรประจำตัว';
                            return (
                              <tr key={`${c.card_code}-${idx}`} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                                <td className="py-2 px-3 text-center font-mono text-slate-500">{idx + 1}</td>
                                <td className="py-2 px-3 text-center">
                                  <span
                                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border ${
                                      c.status === 'A'
                                        ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                                        : 'bg-rose-50 text-rose-700 border-rose-300'
                                    }`}
                                  >
                                    {c.status === 'A' ? 'ปกติ' : 'ยกเลิก'}
                                  </span>
                                </td>
                                <td className="py-2 px-3 font-semibold text-slate-800 dark:text-slate-200">
                                  {c.card_code} — {cType}
                                </td>
                                <td className="py-2 px-3 font-mono font-bold text-red-700 dark:text-red-400">
                                  {c.card_no}
                                </td>
                                <td className="py-2 px-3 text-center font-mono">{c.issue_date || '—'}</td>
                                <td className="py-2 px-3 text-center font-mono">{c.expire_date || '—'}</td>
                                <td className="py-2 px-3 text-slate-600 dark:text-slate-400">
                                  {c.issue_place || '—'}
                                </td>
                                <td className="py-2 px-3 text-center">
                                  <div className="inline-flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => handleEditCardRow(idx)}
                                      className="p-1 text-blue-600 hover:bg-blue-50 rounded"
                                    >
                                      <Edit className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteCardRow(idx)}
                                      className="p-1 text-rose-600 hover:bg-rose-50 rounded"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* TAB 5: ACPGRP — ข้อมูลบ้านและที่พักอาศัย */}
              {activeTab === 5 && (
                <div className="space-y-5">
                  <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-4">
                    <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
                      <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                        <Home className="w-4 h-4 text-red-600" />
                        ที่อยู่ปัจจุบันและสถานะที่พักอาศัย
                      </h3>
                      <button
                        type="button"
                        onClick={handleCopyRegToCur}
                        className="inline-flex items-center gap-1.5 px-3 py-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-lg text-xs font-semibold transition-colors"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span>คัดลอกจากที่อยู่ตามบัตรประชาชน</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          ที่อยู่ปัจจุบัน บรรทัดที่ 1
                        </label>
                        <input
                          type="text"
                          maxLength={35}
                          value={formData.cur_address1}
                          onChange={(e) => setFormData({ ...formData, cur_address1: e.target.value })}
                          className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          ที่อยู่ปัจจุบัน บรรทัดที่ 2
                        </label>
                        <input
                          type="text"
                          maxLength={35}
                          value={formData.cur_address2}
                          onChange={(e) => setFormData({ ...formData, cur_address2: e.target.value })}
                          className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                        />
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 md:col-span-2">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                            รหัสไปรษณีย์ปัจจุบัน
                          </label>
                          <input
                            type="text"
                            maxLength={5}
                            value={formData.cur_zipcode}
                            onChange={(e) =>
                              setFormData({ ...formData, cur_zipcode: e.target.value.replace(/\D/g, '') })
                            }
                            className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 font-mono"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                            เบอร์โทรศัพท์ปัจจุบัน
                          </label>
                          <input
                            type="text"
                            maxLength={15}
                            value={formData.cur_phone}
                            onChange={(e) => setFormData({ ...formData, cur_phone: e.target.value })}
                            className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 font-mono"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                            วันที่เริ่มพักอาศัย
                          </label>
                          <AS400DatePicker
                            value={formData.residence_start_date}
                            onChange={(val) => setFormData({ ...formData, residence_start_date: val })}
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                            ค่าเช่าต่อเดือน (บาท)
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            value={formData.monthly_rent}
                            onFocus={(e) => e.target.select()}
                            onChange={(e) =>
                              setFormData({ ...formData, monthly_rent: parseFloat(e.target.value) || 0 })
                            }
                            className="w-full px-3 py-2 text-sm text-right font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                          />
                        </div>
                      </div>

                      <div className="md:col-span-2">
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          ฐานะที่พักอาศัย
                        </label>
                        <div className="grid grid-cols-3 gap-2 max-w-lg">
                          {[
                            { val: '1', label: '1 — เจ้าของบ้าน' },
                            { val: '2', label: '2 — ผู้อาศัย' },
                            { val: '3', label: '3 — ผู้เช่า' },
                          ].map((opt) => (
                            <button
                              key={opt.val}
                              type="button"
                              onClick={() => setFormData({ ...formData, residence_status: opt.val })}
                              className={`py-2 px-3 rounded-lg border text-xs font-semibold transition-colors ${
                                formData.residence_status === opt.val
                                  ? 'bg-red-600 text-white border-red-600'
                                  : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* ที่อยู่จัดส่งเอกสาร */}
                  <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-4">
                    <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
                      <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                        <Phone className="w-4 h-4 text-red-600" />
                        ที่อยู่สำหรับจัดส่งเอกสาร
                      </h3>
                      <button
                        type="button"
                        onClick={handleCopyCurToDoc}
                        className="inline-flex items-center gap-1.5 px-3 py-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-lg text-xs font-semibold transition-colors"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span>คัดลอกจากที่อยู่ปัจจุบัน</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          ที่อยู่จัดส่งเอกสาร บรรทัดที่ 1
                        </label>
                        <input
                          type="text"
                          maxLength={35}
                          value={formData.doc_address1}
                          onChange={(e) => setFormData({ ...formData, doc_address1: e.target.value })}
                          className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          ที่อยู่จัดส่งเอกสาร บรรทัดที่ 2
                        </label>
                        <input
                          type="text"
                          maxLength={35}
                          value={formData.doc_address2}
                          onChange={(e) => setFormData({ ...formData, doc_address2: e.target.value })}
                          className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          รหัสไปรษณีย์จัดส่งเอกสาร
                        </label>
                        <input
                          type="text"
                          maxLength={5}
                          value={formData.doc_zipcode}
                          onChange={(e) =>
                            setFormData({ ...formData, doc_zipcode: e.target.value.replace(/\D/g, '') })
                          }
                          className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 font-mono"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          เบอร์โทรศัพท์จัดส่งเอกสาร
                        </label>
                        <input
                          type="text"
                          maxLength={15}
                          value={formData.doc_phone}
                          onChange={(e) => setFormData({ ...formData, doc_phone: e.target.value })}
                          className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 font-mono"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 6: ACPEDT — รถยนต์ที่ใช้และบุคคลอ้างอิง */}
              {activeTab === 6 && (
                <div className="space-y-5">
                  <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-4">
                    <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-2">
                      <Car className="w-4 h-4 text-red-600" />
                      ข้อมูลรถยนต์ที่ใช้และบัตรเครดิต
                    </h3>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          วัตถุประสงค์ในการใช้รถ
                        </label>
                        <select
                          value={formData.vehicle_purpose}
                          onChange={(e) => setFormData({ ...formData, vehicle_purpose: e.target.value })}
                          className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                        >
                          <option value="">— เลือกวัตถุประสงค์ —</option>
                          {lookups.OB.map((ob) => (
                            <option key={ob.code} value={ob.code}>
                              {ob.code} — {ob.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          ยี่ห้อ / รูปแบบรถยนต์ที่ใช้
                        </label>
                        <select
                          value={formData.vehicle_brand}
                          onChange={(e) => setFormData({ ...formData, vehicle_brand: e.target.value })}
                          className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                        >
                          <option value="">— เลือกยี่ห้อ/รูปแบบรถ —</option>
                          {lookups.BD.map((bd) => (
                            <option key={bd.code} value={bd.code}>
                              {bd.code} — {bd.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          บัตรเครดิตที่ใช้
                        </label>
                        <select
                          value={formData.credit_card_code}
                          onChange={(e) => setFormData({ ...formData, credit_card_code: e.target.value })}
                          className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                        >
                          <option value="">— ไม่ระบุ —</option>
                          {lookups.BK.map((bk) => (
                            <option key={bk.code} value={bk.code}>
                              {bk.code} — {bk.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="md:col-span-2">
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          บริษัทไฟแนนซ์ / ลีสซิ่ง
                        </label>
                        <input
                          type="text"
                          maxLength={30}
                          value={formData.leasing_company}
                          onChange={(e) => setFormData({ ...formData, leasing_company: e.target.value })}
                          className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          ผ่อนชำระเดือนละ (บาท)
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          value={formData.monthly_installment}
                          onFocus={(e) => e.target.select()}
                          onChange={(e) =>
                            setFormData({
                              ...formData,
                              monthly_installment: parseFloat(e.target.value) || 0,
                            })
                          }
                          className="w-full px-3 py-2 text-sm text-right font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-4">
                    <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-2">
                      <ShieldCheck className="w-4 h-4 text-red-600" />
                      บุคคลอ้างอิง / ผู้ติดต่อกรณีฉุกเฉิน
                    </h3>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div className="md:col-span-2">
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          ชื่อ - นามสกุล บุคคลอ้างอิง
                        </label>
                        <input
                          type="text"
                          maxLength={40}
                          value={formData.reference_person}
                          onChange={(e) => setFormData({ ...formData, reference_person: e.target.value })}
                          className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          ความสัมพันธ์
                        </label>
                        <select
                          value={formData.reference_relation}
                          onChange={(e) => setFormData({ ...formData, reference_relation: e.target.value })}
                          className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                        >
                          <option value="">— เลือกความสัมพันธ์ —</option>
                          {lookups.RT.map((rt) => (
                            <option key={rt.code} value={rt.code}>
                              {rt.code} — {rt.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          ที่อยู่บุคคลอ้างอิง บรรทัดที่ 1
                        </label>
                        <input
                          type="text"
                          maxLength={35}
                          value={formData.reference_address1}
                          onChange={(e) => setFormData({ ...formData, reference_address1: e.target.value })}
                          className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          ที่อยู่บุคคลอ้างอิง บรรทัดที่ 2
                        </label>
                        <input
                          type="text"
                          maxLength={35}
                          value={formData.reference_address2}
                          onChange={(e) => setFormData({ ...formData, reference_address2: e.target.value })}
                          className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          เบอร์โทรศัพท์บุคคลอ้างอิง
                        </label>
                        <input
                          type="text"
                          maxLength={15}
                          value={formData.reference_phone}
                          onChange={(e) => setFormData({ ...formData, reference_phone: e.target.value })}
                          className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 font-mono"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Modal Footer */}
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <div className="text-xs text-slate-400">
                  {modalMode === 'edit'
                    ? `กำลังแก้ไขข้อมูลผู้ค้ำประกัน: ${formData.guarantor_code || formData.guarantor_name}`
                    : 'กรอกข้อมูลผู้ค้ำประกันให้ครบถ้วนแล้วกดบันทึก'}
                </div>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    ยกเลิก (Esc)
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="flex items-center gap-1.5 px-5 py-2 text-xs font-bold rounded-lg bg-red-600 hover:bg-red-700 text-white shadow-sm transition-colors disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{saving ? 'กำลังบันทึก...' : 'บันทึกข้อมูล (Enter)'}</span>
                  </button>
                </div>
              </div>
            </form>
          </div>

          {/* F5 Copy from Customer Dialog (AS/400 CRM120S ACPGNM) */}
          {showCopyCustomerModal && (
            <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl w-full max-w-md p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Users className="w-4 h-4 text-blue-600" />
                    ดึงข้อมูลจากทะเบียนลูกค้า (F5)
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowCopyCustomerModal(false)}
                    className="text-slate-400 hover:text-slate-700"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    ระบุรหัสลูกค้า 6 หลักที่ต้องการคัดลอกข้อมูล
                  </label>
                  <input
                    type="text"
                    maxLength={6}
                    autoFocus
                    value={copyCustomerNo}
                    onChange={(e) => setCopyCustomerNo(e.target.value.replace(/\D/g, ''))}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleCopyFromCustomer();
                      }
                    }}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                  />
                </div>
                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowCopyCustomerModal(false)}
                    className="px-3.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 text-slate-700"
                  >
                    ยกเลิก
                  </button>
                  <button
                    type="button"
                    disabled={copyingCustomer}
                    onClick={handleCopyFromCustomer}
                    className="px-4 py-1.5 text-xs font-bold rounded-lg bg-blue-600 hover:bg-blue-700 text-white"
                  >
                    {copyingCustomer ? 'กำลังดึงข้อมูล...' : 'ดึงข้อมูลลูกค้า'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
