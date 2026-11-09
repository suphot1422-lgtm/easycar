'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import {
  Search,
  RefreshCw,
  BookOpen,
  FileText,
  Layers,
  Building2,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Printer,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Eye,
  X,
  BarChart3,
  Download,
  FolderTree,
  Calendar,
  FileSpreadsheet,
  SlidersHorizontal,
  ArrowUpRight,
} from 'lucide-react';
import { AS400DatePicker } from '@/components/ui/as400-date-picker';

type GLQMode = 'F1' | 'F2' | 'F3' | 'F4' | 'F5';

interface NavSnapshot {
  mode: GLQMode;
  companyCode: string;
  branchCode: string;
  year: string;
  period: number;
  accountCode: string;
  prefixCode: string;
  docCode: string;
  docNo: string;
  docDate: string;
  searchInput: string;
  label: string;
}

interface CompanyOption {
  code: string;
  thai_name: string;
  eng_name?: string;
}

interface BranchOption {
  code: string;
  thai_name: string;
}

interface PrefixOption {
  raw_code: string;
  formatted_code: string;
  thai_name: string;
  eng_name?: string;
}

interface DocCodeOption {
  doc_code: string;
  thai_name: string;
  eng_name?: string;
  tx_count: number;
  voucher_count: number;
}

const MODE_CONFIG: Record<
  GLQMode,
  {
    fKey: GLQMode;
    shortTitle: string;
    thaiTitle: string;
    engTitle: string;
    subtitle: string;
  }
> = {
  F1: {
    fKey: 'F1',
    shortTitle: 'F1 ผังบัญชี',
    thaiTitle: 'รายละเอียดผังบัญชี',
    engTitle: 'F1 - Account Code Description',
    subtitle: 'แสดงรหัสบัญชี ชื่อบัญชีภาษาอังกฤษ ชื่อบัญชีภาษาไทย และรหัสควบคุม AC / ST / RC',
  },
  F2: {
    fKey: 'F2',
    shortTitle: 'F2 แยกตามรหัสเอกสาร',
    thaiTitle: 'สมุดรายวันแยกตามรหัสเอกสาร',
    engTitle: 'F2 - G/L By Document Code',
    subtitle: 'แสดงรายการบันทึกบัญชีแยกตามรหัสเอกสาร เลขที่ใบสำคัญ วันที่ แผนก รหัสบัญชี เดบิต และเครดิต',
  },
  F3: {
    fKey: 'F3',
    shortTitle: 'F3 แยกตามรหัสบัญชี',
    thaiTitle: 'บัญชีแยกประเภทตามรหัสบัญชี',
    engTitle: 'F3 - G/L By Account Code',
    subtitle: 'แสดงยอดยกมาต้นงวด (BALANCE FORWARD) รายการเคลื่อนไหวระหว่างงวด และยอดคงเหลือยกไป (BALANCE LEFT)',
  },
  F4: {
    fKey: 'F4',
    shortTitle: 'F4 งบทดลองตามแผนก',
    thaiTitle: 'งบทดลองแยกตามรหัสส่วนงาน/แผนก (Prefix)',
    engTitle: 'F4 - Trial Balance By Prefix',
    subtitle: 'แสดงยอดประจำงวด (Current Month Amount) และยอดสะสมต้นปีถึงงวดปัจจุบัน (Year To Date Amount) ตามรหัสส่วนงาน',
  },
  F5: {
    fKey: 'F5',
    shortTitle: 'F5 งบทดลองระดับบริษัท',
    thaiTitle: 'งบทดลองรวมระดับบริษัท',
    engTitle: 'F5 - Trial Balance By Company',
    subtitle: 'แสดงงบทดลองเรียงตามรหัสบัญชีและรหัสส่วนงาน พร้อมยอดประจำงวดและยอดสะสมต้นปีถึงงวดปัจจุบัน',
  },
};

function formatAccountInputDisplay(raw: string): string {
  const s = (raw || '').trim();
  if (!s) return '';
  if (s.includes('-')) return s;
  if (s.length >= 6) {
    return `${s.slice(0, 1)}-${s.slice(1, 2)}-${s.slice(2, 4)}-${s.slice(4)}`;
  }
  return s;
}

function formatPrefixDisplay(raw: string): string {
  const s = (raw || '').replace(/-/g, '').trim();
  if (!s) return '';
  if (s.length <= 2) return s;
  if (s.length <= 4) return `${s.slice(0, 2)}-${s.slice(2, 4)}`;
  return `${s.slice(0, 2)}-${s.slice(2, 4)}-${s.slice(4)}`;
}

function formatSignedAmount(val: number | undefined | null, blankIfZero = false): string {
  const num = Number(val || 0);
  if (blankIfZero && Math.abs(num) < 0.0001) return '';
  const absStr = Math.abs(num).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return num < 0 ? `${absStr}-` : absStr;
}

export default function GLQ110InquiryPage() {
  // ─── Active Inquiry Mode (F1..F5) & Navigation History (F12) ─────────────────
  const [mode, setMode] = useState<GLQMode>('F1');
  const [navHistory, setNavHistory] = useState<NavSnapshot[]>([]);

  // ─── Top Header & Driver Criteria States ─────────────────────────────────────
  const [companyCode, setCompanyCode] = useState('99');
  const [branchCode, setBranchCode] = useState('00');
  const [year, setYear] = useState('2026');
  const [period, setPeriod] = useState<number>(10);

  // Driver prompts (SCRN04 / SCRN05)
  const [accountCode, setAccountCode] = useState('072101');
  const [prefixCode, setPrefixCode] = useState('0000');
  const [docCode, setDocCode] = useState('405');
  const [docNo, setDocNo] = useState('');
  const [docDate, setDocDate] = useState('09/11/26');
  const [searchInput, setSearchInput] = useState('');

  // ─── Metadata Lookups ────────────────────────────────────────────────────────
  const [companies, setCompanies] = useState<CompanyOption[]>([
    { code: '99', thai_name: 'บริษัท ระยองอีซูซุเซลส์ จำกัด' },
  ]);
  const [branches, setBranches] = useState<BranchOption[]>([
    { code: '00', thai_name: 'สำนักงานใหญ่' },
  ]);
  const [prefixes, setPrefixes] = useState<PrefixOption[]>([]);
  const [docCodes, setDocCodes] = useState<DocCodeOption[]>([]);
  const [accountLookupCache, setAccountLookupCache] = useState<any[]>([]);

  // ─── Data & Pagination States ────────────────────────────────────────────────
  const [items, setItems] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const limit = 100;

  // Mode-specific summary metadata returned from API
  const [summaryMeta, setSummaryMeta] = useState<{
    docCodeName?: string;
    distinctVouchers?: number;
    totalDebit?: number;
    totalCredit?: number;
    accountThaiName?: string;
    accountEngName?: string;
    formattedAccountCode?: string;
    balanceForward?: number;
    balanceLeft?: number;
    prefixName?: string;
    totalCurrentDebit?: number;
    totalCurrentCredit?: number;
    totalYtdDebit?: number;
    totalYtdCredit?: number;
    periodFallbackUsed?: boolean;
  }>({});

  // ─── UI Modals & Panels ──────────────────────────────────────────────────────
  const [showChart, setShowChart] = useState(false);
  const [showAccountLookupModal, setShowAccountLookupModal] = useState(false);
  const [accountModalSearch, setAccountModalSearch] = useState('');
  const [showPrefixLookupModal, setShowPrefixLookupModal] = useState(false);
  const [prefixModalSearch, setPrefixModalSearch] = useState('');
  const [showDocCodeLookupModal, setShowDocCodeLookupModal] = useState(false);
  const [docCodeModalSearch, setDocCodeModalSearch] = useState('');

  // Voucher Detail Modal & 12-Month Account Card Modal
  const [selectedVoucher, setSelectedVoucher] = useState<any | null>(null);
  const [loadingVoucher, setLoadingVoucher] = useState(false);
  const [selectedAccountCard, setSelectedAccountCard] = useState<any | null>(null);
  const [loadingAccountCard, setLoadingAccountCard] = useState(false);

  // ─── Load Metadata on Company Change ─────────────────────────────────────────
  useEffect(() => {
    let active = true;
    async function loadMeta() {
      try {
        const [metaRes, accRes] = await Promise.all([
          fetch(`/api/gl/glq110/metadata?company_code=${encodeURIComponent(companyCode)}`),
          fetch(`/api/gl/accounts?company_code=${encodeURIComponent(companyCode)}&limit=1500`),
        ]);
        if (metaRes.ok && active) {
          const meta = await metaRes.json();
          if (Array.isArray(meta.companies) && meta.companies.length > 0) {
            setCompanies(meta.companies);
          }
          if (Array.isArray(meta.branches) && meta.branches.length > 0) {
            setBranches(meta.branches);
          }
          if (Array.isArray(meta.prefixes)) {
            setPrefixes(meta.prefixes);
          }
          if (Array.isArray(meta.doc_codes)) {
            setDocCodes(meta.doc_codes);
          }
        }
        if (accRes.ok && active) {
          const accData = await accRes.json();
          setAccountLookupCache(accData.items || []);
        }
      } catch (err) {
        console.error('Failed to load GLQ110 metadata:', err);
      }
    }
    loadMeta();
    return () => {
      active = false;
    };
  }, [companyCode]);

  // ─── Resolved Display Names for Driver Prompts ───────────────────────────────
  const resolvedCompanyName = useMemo(() => {
    const found = companies.find((c) => c.code === companyCode);
    return found?.thai_name || 'บริษัท ระยองอีซูซุเซลส์ จำกัด';
  }, [companies, companyCode]);

  const resolvedBranchName = useMemo(() => {
    const found = branches.find((b) => b.code === branchCode);
    return found?.thai_name || 'สำนักงานใหญ่';
  }, [branches, branchCode]);

  const resolvedAccountInfo = useMemo(() => {
    const clean = (accountCode || '').replace(/-/g, '').trim();
    if (!clean) return null;
    return (
      accountLookupCache.find(
        (a) =>
          a.compact_account_code === clean ||
          a.full_account_code === accountCode.trim()
      ) || null
    );
  }, [accountLookupCache, accountCode]);

  const resolvedPrefixInfo = useMemo(() => {
    const clean = (prefixCode || '').replace(/-/g, '').trim();
    if (!clean) return null;
    return (
      prefixes.find(
        (p) => p.raw_code === clean || p.formatted_code === prefixCode.trim()
      ) || null
    );
  }, [prefixes, prefixCode]);

  const resolvedDocCodeInfo = useMemo(() => {
    const clean = (docCode || '').trim().toUpperCase();
    if (!clean) return null;
    return docCodes.find((d) => d.doc_code.toUpperCase() === clean) || null;
  }, [docCodes, docCode]);

  // ─── Fetch Data for Active Mode (F1..F5) ─────────────────────────────────────
  const fetchData = useCallback(async () => {
    setLoading(true);
    setFormError(null);
    try {
      const offset = page * limit;
      if (mode === 'F1') {
        const params = new URLSearchParams({
          company_code: companyCode,
          limit: String(limit),
          offset: String(offset),
        });
        if (searchInput.trim()) {
          params.set('search', searchInput.trim());
        } else if (accountCode.trim() && accountCode.trim() !== '072101') {
          params.set('start_account', accountCode.trim());
        }
        const res = await fetch(`/api/gl/accounts?${params.toString()}`);
        if (!res.ok) throw new Error('ไม่สามารถดึงข้อมูลผังบัญชีได้');
        const json = await res.json();
        setItems(json.items || []);
        setTotal(json.total || 0);
        setSummaryMeta({});
      } else if (mode === 'F2') {
        const dcd = docCode.trim() || '405';
        const params = new URLSearchParams({
          company_code: companyCode,
          branch_code: branchCode,
          year: year,
          period: String(period),
          doc_code: dcd,
          limit: String(limit),
          offset: String(offset),
        });
        if (docNo.trim()) params.set('doc_no', docNo.trim());
        if (searchInput.trim()) params.set('search', searchInput.trim());
        const res = await fetch(`/api/gl/glq110/f2-by-doc?${params.toString()}`);
        if (!res.ok) throw new Error('ไม่สามารถดึงข้อมูลสมุดรายวันแยกตามรหัสเอกสารได้');
        const json = await res.json();
        setItems(json.items || []);
        setTotal(json.total || 0);
        setSummaryMeta({
          docCodeName: json.doc_code_name,
          distinctVouchers: json.distinct_vouchers,
          totalDebit: json.total_debit,
          totalCredit: json.total_credit,
          periodFallbackUsed: json.period_fallback_used,
        });
      } else if (mode === 'F3') {
        const acc = accountCode.trim() || '072101';
        const params = new URLSearchParams({
          company_code: companyCode,
          branch_code: branchCode,
          year: year,
          period: String(period),
          account_code: acc,
          limit: String(limit),
          offset: String(offset),
        });
        if (prefixCode.trim() && prefixCode.trim() !== '0000') {
          params.set('prefix_code', prefixCode.trim());
        }
        if (docNo.trim()) params.set('doc_no', docNo.trim());
        if (searchInput.trim()) params.set('search', searchInput.trim());
        const res = await fetch(`/api/gl/glq110/f3-by-account?${params.toString()}`);
        if (!res.ok) throw new Error('ไม่สามารถดึงข้อมูลบัญชีแยกประเภทตามรหัสบัญชีได้');
        const json = await res.json();
        setItems(json.items || []);
        setTotal(json.total || 0);
        setSummaryMeta({
          formattedAccountCode: json.account_code,
          accountThaiName: json.account_thai_name,
          accountEngName: json.account_eng_name,
          balanceForward: json.balance_forward,
          totalDebit: json.total_debit,
          totalCredit: json.total_credit,
          balanceLeft: json.balance_left,
          periodFallbackUsed: json.period_fallback_used,
        });
      } else if (mode === 'F4') {
        const pfx = prefixCode.trim() || '0000';
        const params = new URLSearchParams({
          mode: 'F4',
          company_code: companyCode,
          year: year,
          period: String(period),
          prefix_code: pfx,
          limit: String(limit),
          offset: String(offset),
        });
        if (searchInput.trim()) params.set('search', searchInput.trim());
        const res = await fetch(`/api/gl/glq110/trial-balance?${params.toString()}`);
        if (!res.ok) throw new Error('ไม่สามารถดึงข้อมูลงบทดลองตามรหัสส่วนงานได้');
        const json = await res.json();
        setItems(json.items || []);
        setTotal(json.total || 0);
        setSummaryMeta({
          prefixName: json.prefix_name,
          totalCurrentDebit: json.total_current_debit,
          totalCurrentCredit: json.total_current_credit,
          totalYtdDebit: json.total_ytd_debit,
          totalYtdCredit: json.total_ytd_credit,
        });
      } else if (mode === 'F5') {
        const params = new URLSearchParams({
          mode: 'F5',
          company_code: companyCode,
          year: year,
          period: String(period),
          limit: String(limit),
          offset: String(offset),
        });
        if (searchInput.trim()) params.set('search', searchInput.trim());
        const res = await fetch(`/api/gl/glq110/trial-balance?${params.toString()}`);
        if (!res.ok) throw new Error('ไม่สามารถดึงข้อมูลงบทดลองระดับบริษัทได้');
        const json = await res.json();
        setItems(json.items || []);
        setTotal(json.total || 0);
        setSummaryMeta({
          totalCurrentDebit: json.total_current_debit,
          totalCurrentCredit: json.total_current_credit,
          totalYtdDebit: json.total_ytd_debit,
          totalYtdCredit: json.total_ytd_credit,
        });
      }
    } catch (err: any) {
      setFormError(err?.message || 'เกิดข้อผิดพลาดในการโหลดข้อมูลระบบบัญชีแยกประเภท');
    } finally {
      setLoading(false);
    }
  }, [
    mode,
    companyCode,
    branchCode,
    year,
    period,
    accountCode,
    prefixCode,
    docCode,
    docNo,
    searchInput,
    page,
  ]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // ─── Navigation & Cross-Mode Drill-Down Handlers ─────────────────────────────
  const pushCurrentSnapshot = useCallback(
    (label: string) => {
      setNavHistory((prev) => [
        ...prev,
        {
          mode,
          companyCode,
          branchCode,
          year,
          period,
          accountCode,
          prefixCode,
          docCode,
          docNo,
          docDate,
          searchInput,
          label,
        },
      ]);
    },
    [
      mode,
      companyCode,
      branchCode,
      year,
      period,
      accountCode,
      prefixCode,
      docCode,
      docNo,
      docDate,
      searchInput,
    ]
  );

  const handlePopHistory = useCallback(() => {
    setNavHistory((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      setMode(last.mode);
      setCompanyCode(last.companyCode);
      setBranchCode(last.branchCode);
      setYear(last.year);
      setPeriod(last.period);
      setAccountCode(last.accountCode);
      setPrefixCode(last.prefixCode);
      setDocCode(last.docCode);
      setDocNo(last.docNo);
      setDocDate(last.docDate);
      setSearchInput(last.searchInput);
      setPage(0);
      return prev.slice(0, -1);
    });
  }, []);

  const handleDrillToF3Account = (targetAccCode: string, targetPrefix?: string) => {
    if (!targetAccCode || targetAccCode === '-') return;
    pushCurrentSnapshot(`${MODE_CONFIG[mode].shortTitle}`);
    setAccountCode(targetAccCode);
    if (targetPrefix !== undefined) {
      setPrefixCode(targetPrefix.replace(/-/g, ''));
    }
    setSearchInput('');
    setPage(0);
    setMode('F3');
  };

  const handleDrillToF4Prefix = (targetPrefix: string) => {
    if (!targetPrefix) return;
    pushCurrentSnapshot(`${MODE_CONFIG[mode].shortTitle}`);
    setPrefixCode(targetPrefix.replace(/-/g, ''));
    setSearchInput('');
    setPage(0);
    setMode('F4');
  };

  const handleDrillToF2Doc = (targetDocCode: string, targetDocNo?: number | string) => {
    if (!targetDocCode) return;
    pushCurrentSnapshot(`${MODE_CONFIG[mode].shortTitle}`);
    setDocCode(targetDocCode);
    if (targetDocNo) {
      setDocNo(String(targetDocNo));
    } else {
      setDocNo('');
    }
    setSearchInput('');
    setPage(0);
    setMode('F2');
  };

  // ─── Keyboard Shortcuts (F1-F5, F6 Refresh, F12 Back) ────────────────────────
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        showAccountLookupModal ||
        showPrefixLookupModal ||
        showDocCodeLookupModal ||
        selectedVoucher ||
        selectedAccountCard
      ) {
        if (e.key === 'Escape' || e.key === 'F12') {
          e.preventDefault();
          setShowAccountLookupModal(false);
          setShowPrefixLookupModal(false);
          setShowDocCodeLookupModal(false);
          setSelectedVoucher(null);
          setSelectedAccountCard(null);
        }
        return;
      }

      if (e.key === 'F1') {
        e.preventDefault();
        setPage(0);
        setMode('F1');
      } else if (e.key === 'F2') {
        e.preventDefault();
        setPage(0);
        setMode('F2');
      } else if (e.key === 'F3') {
        e.preventDefault();
        setPage(0);
        setMode('F3');
      } else if (e.key === 'F4') {
        e.preventDefault();
        setPage(0);
        setMode('F4');
      } else if (e.key === 'F5') {
        e.preventDefault();
        setPage(0);
        setMode('F5');
      } else if (e.key === 'F6') {
        e.preventDefault();
        fetchData();
      } else if (e.key === 'F12') {
        e.preventDefault();
        if (navHistory.length > 0) {
          handlePopHistory();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    showAccountLookupModal,
    showPrefixLookupModal,
    showDocCodeLookupModal,
    selectedVoucher,
    selectedAccountCard,
    navHistory.length,
    fetchData,
    handlePopHistory,
  ]);

  // ─── Open Journal Voucher Modal & Account Card Modal ─────────────────────────
  const openVoucherModal = async (dcd: string, dno: number | string) => {
    if (!dno) return;
    setLoadingVoucher(true);
    setSelectedVoucher({ doc_code: dcd, doc_no: dno, loading: true });
    try {
      const codeParam = dcd && dcd.trim() ? dcd.trim() : 'ALL';
      const res = await fetch(`/api/gl/vouchers/${encodeURIComponent(codeParam)}/${encodeURIComponent(String(dno))}`);
      if (res.ok) {
        const data = await res.json();
        setSelectedVoucher(data);
      } else {
        setSelectedVoucher({ doc_code: dcd, doc_no: dno, error: 'ไม่พบรายละเอียดใบสำคัญในระบบ' });
      }
    } catch {
      setSelectedVoucher({ doc_code: dcd, doc_no: dno, error: 'เกิดข้อผิดพลาดในการดึงข้อมูลใบสำคัญ' });
    } finally {
      setLoadingVoucher(false);
    }
  };

  const openAccountCardModal = async (accCode: string) => {
    if (!accCode || accCode === '-') return;
    setLoadingAccountCard(true);
    setSelectedAccountCard({ account_code: accCode, loading: true });
    try {
      const res = await fetch(
        `/api/gl/accounts/${encodeURIComponent(accCode)}/detail?company_code=${encodeURIComponent(companyCode)}`
      );
      if (res.ok) {
        const data = await res.json();
        setSelectedAccountCard(data);
      } else {
        setSelectedAccountCard({ account_code: accCode, error: 'ไม่พบข้อมูลบัตรบัญชี 12 งวด' });
      }
    } catch {
      setSelectedAccountCard({ account_code: accCode, error: 'เกิดข้อผิดพลาดในการดึงข้อมูลบัตรบัญชี' });
    } finally {
      setLoadingAccountCard(false);
    }
  };

  // ─── Export Excel (.xls) for Active Mode ─────────────────────────────────────
  const handleExportExcel = () => {
    if (!items || items.length === 0) {
      setFormError('ไม่มีรายการข้อมูลในตารางสำหรับส่งออกไฟล์ Excel');
      return;
    }
    let headers: string[] = [];
    let rowsHtml = '';

    if (mode === 'F1') {
      headers = ['#', 'สถานะ', 'รหัสบัญชี (Account Code)', 'ชื่อบัญชีภาษาอังกฤษ (English Name)', 'ชื่อบัญชีภาษาไทย (Thai Name)', 'AC', 'ST'];
      rowsHtml = items
        .map(
          (r, i) => `<tr>
            <td>${page * limit + i + 1}</td>
            <td>${r.status === 'I' ? 'ยกเลิก' : 'ปกติ'}</td>
            <td style="mso-number-format:'\\@'">${r.full_account_code || ''}</td>
            <td>${r.eng_name || ''}</td>
            <td>${r.thai_name || ''}</td>
            <td>${r.ac_code || 'R'}</td>
            <td>${r.st_code || 'B'}</td>
          </tr>`
        )
        .join('');
    } else if (mode === 'F2') {
      headers = ['#', 'สถานะ', 'เลขที่เอกสาร (No.)', 'วันที่ (Date)', 'รหัสส่วนงาน (Prefix)', 'รหัสบัญชี (Account Code)', 'ชื่อบัญชี / คำอธิบาย (Description)', 'เดบิต (Debit)', 'เครดิต (Credit)'];
      rowsHtml = items
        .map(
          (r, i) => `<tr>
            <td>${page * limit + i + 1}</td>
            <td>${r.status === 'I' ? 'ยกเลิก' : 'ปกติ'}</td>
            <td>${r.display_doc_no || ''}</td>
            <td style="mso-number-format:'\\@'">${r.display_doc_date || ''}</td>
            <td style="mso-number-format:'\\@'">${r.prefix_code || ''}</td>
            <td style="mso-number-format:'\\@'">${r.account_code || ''}</td>
            <td>${r.description || ''} ${r.narration ? `(${r.narration})` : ''}</td>
            <td>${r.debit ? r.debit.toFixed(2) : ''}</td>
            <td>${r.credit ? r.credit.toFixed(2) : ''}</td>
          </tr>`
        )
        .join('');
    } else if (mode === 'F3') {
      headers = ['#', 'สถานะ', 'วันที่ (Date)', 'รหัสเอกสาร (Cde)', 'เลขที่เอกสาร (No.)', 'รหัสส่วนงาน (Prefix)', 'รายการ (Narration)', 'เดบิต (Debit)', 'เครดิต (Credit)', 'ยอดคงเหลือสะสม'];
      rowsHtml = items
        .map(
          (r, i) => `<tr>
            <td>${i + 1}</td>
            <td>${r.status === 'I' ? 'ยกเลิก' : 'ปกติ'}</td>
            <td style="mso-number-format:'\\@'">${r.display_date || ''}</td>
            <td>${r.doc_code || ''}</td>
            <td>${r.display_doc_no || ''}</td>
            <td style="mso-number-format:'\\@'">${r.prefix_code || ''}</td>
            <td>${r.narration || ''}</td>
            <td>${r.debit ? r.debit.toFixed(2) : ''}</td>
            <td>${r.credit ? r.credit.toFixed(2) : ''}</td>
            <td>${r.running_balance !== undefined ? r.running_balance.toFixed(2) : ''}</td>
          </tr>`
        )
        .join('');
    } else if (mode === 'F4') {
      headers = ['#', 'สถานะ', 'ยอดประจำงวด (Current Month)', 'รหัสบัญชี (Account Code)', 'ชื่อบัญชี (Account Description)', 'AC', 'SC', 'ยอดสะสมต้นปี (Year To Date)'];
      rowsHtml = items
        .map(
          (r, i) => `<tr>
            <td>${page * limit + i + 1}</td>
            <td>${r.status === 'I' ? 'ยกเลิก' : 'ปกติ'}</td>
            <td>${r.current_month_amount ? r.current_month_amount.toFixed(2) : '0.00'}</td>
            <td style="mso-number-format:'\\@'">${r.account_code || ''}</td>
            <td>${r.account_name || ''}</td>
            <td>${r.ac_code || 'R'}</td>
            <td>${r.sc_code || 'B'}</td>
            <td>${r.ytd_amount ? r.ytd_amount.toFixed(2) : '0.00'}</td>
          </tr>`
        )
        .join('');
    } else {
      headers = ['#', 'สถานะ', 'ยอดประจำงวด (Current Month)', 'รหัสบัญชี (Account Code)', 'รหัสส่วนงาน (Prefix Code)', 'ชื่อบัญชี (Account Description)', 'ยอดสะสมต้นปี (Year To Date)'];
      rowsHtml = items
        .map(
          (r, i) => `<tr>
            <td>${page * limit + i + 1}</td>
            <td>${r.status === 'I' ? 'ยกเลิก' : 'ปกติ'}</td>
            <td>${r.current_month_amount ? r.current_month_amount.toFixed(2) : '0.00'}</td>
            <td style="mso-number-format:'\\@'">${r.account_code || ''}</td>
            <td style="mso-number-format:'\\@'">${r.prefix_code || ''}</td>
            <td>${r.account_name || ''}</td>
            <td>${r.ytd_amount ? r.ytd_amount.toFixed(2) : '0.00'}</td>
          </tr>`
        )
        .join('');
    }

    const html = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel">
      <head><meta charset="UTF-8"></head>
      <body>
        <h3>GLQ110 — ${MODE_CONFIG[mode].thaiTitle} (${MODE_CONFIG[mode].engTitle})</h3>
        <p>บริษัท: ${companyCode} ${resolvedCompanyName} | สาขา: ${branchCode} ${resolvedBranchName} | ปี: ${year} | งวดที่: ${period}</p>
        <table border="1">
          <thead><tr>${headers.map((h) => `<th style="background:#e2e8f0;font-weight:bold">${h}</th>`).join('')}</tr></thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </body>
      </html>
    `;
    const blob = new Blob([html], { type: 'application/vnd.ms-excel;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `GLQ110_${mode}_Y${year}_P${String(period).padStart(2, '0')}.xls`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // ─── Filtered Lookup Lists for Modals ────────────────────────────────────────
  const filteredAccountsModal = useMemo(() => {
    const q = accountModalSearch.trim().toLowerCase();
    if (!q) return accountLookupCache.slice(0, 200);
    const qCompact = q.replace(/-/g, '');
    return accountLookupCache
      .filter(
        (a) =>
          (a.full_account_code || '').toLowerCase().includes(q) ||
          (a.compact_account_code || '').toLowerCase().includes(qCompact) ||
          (a.thai_name || '').toLowerCase().includes(q) ||
          (a.eng_name || '').toLowerCase().includes(q)
      )
      .slice(0, 200);
  }, [accountLookupCache, accountModalSearch]);

  const filteredPrefixesModal = useMemo(() => {
    const q = prefixModalSearch.trim().toLowerCase();
    if (!q) return prefixes;
    const qCompact = q.replace(/-/g, '');
    return prefixes.filter(
      (p) =>
        p.raw_code.toLowerCase().includes(qCompact) ||
        p.formatted_code.toLowerCase().includes(q) ||
        (p.thai_name || '').toLowerCase().includes(q)
    );
  }, [prefixes, prefixModalSearch]);

  const filteredDocCodesModal = useMemo(() => {
    const q = docCodeModalSearch.trim().toLowerCase();
    if (!q) return docCodes;
    return docCodes.filter(
      (d) =>
        d.doc_code.toLowerCase().includes(q) ||
        (d.thai_name || '').toLowerCase().includes(q) ||
        (d.eng_name || '').toLowerCase().includes(q)
    );
  }, [docCodes, docCodeModalSearch]);

  const totalPages = Math.max(1, Math.ceil(total / limit));

  return (
    <div className="space-y-4 pb-10">
      {/* ─── 1. Top Header Bar (ICQ110C Style) ────────────────────────────────── */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-sm shrink-0 mt-0.5">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2 py-0.5 rounded bg-emerald-600 text-white text-xs font-bold tracking-wider">
                  GLQ110
                </span>
                <h1 className="text-lg font-bold text-slate-900 dark:text-white">
                  สอบถามข้อมูลระบบบัญชีแยกประเภท (Inquiry Monthly G/L Information)
                </h1>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-xs font-semibold">
                  5 ฟังก์ชันสอบถาม
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {MODE_CONFIG[mode].thaiTitle} — {MODE_CONFIG[mode].subtitle}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowChart((v) => !v)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border flex items-center gap-1.5 transition-all cursor-pointer ${
                showChart
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                  : 'bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              กราฟผู้บริหาร
            </button>

            <button
              type="button"
              onClick={fetchData}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer"
              title="รีเฟรชข้อมูล (F6)"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-emerald-600' : ''}`} />
              รีเฟรชข้อมูล (F6)
            </button>

            <button
              type="button"
              onClick={handleExportExcel}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              ส่งออก Excel
            </button>

            {navHistory.length > 0 ? (
              <button
                type="button"
                onClick={handlePopHistory}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700 hover:bg-amber-100 flex items-center gap-1.5 cursor-pointer"
                title="ย้อนกลับหน้าก่อนหน้า (F12)"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                ย้อนกลับ {navHistory[navHistory.length - 1].label} (F12)
              </button>
            ) : (
              <Link
                href="/gl"
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 flex items-center gap-1.5"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                ออก (F12)
              </Link>
            )}
          </div>
        </div>

        {/* ─── 2. 5 Function Key Cards (F1 - F5) ─────────────────────────────── */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 mt-4 pt-3 border-t border-slate-100 dark:border-slate-800">
          {(['F1', 'F2', 'F3', 'F4', 'F5'] as GLQMode[]).map((fKey) => {
            const cfg = MODE_CONFIG[fKey];
            const isActive = mode === fKey;
            return (
              <button
                key={fKey}
                type="button"
                onClick={() => {
                  setPage(0);
                  setMode(fKey);
                }}
                className={`text-left p-2.5 rounded-xl border transition-all cursor-pointer relative ${
                  isActive
                    ? 'bg-emerald-50/90 dark:bg-emerald-950/40 border-emerald-500 ring-1 ring-emerald-500/40 shadow-sm'
                    : 'bg-slate-50/60 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700 hover:bg-slate-100/80 dark:hover:bg-slate-800'
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span
                    className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                      isActive
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {fKey}
                  </span>
                  {isActive && (
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  )}
                </div>
                <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                  {cfg.thaiTitle}
                </div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                  {cfg.engTitle}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* ─── 3. Executive Analytics Dashboard (Collapsible) ──────────────────── */}
      {showChart && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-indigo-200 dark:border-indigo-900/60 shadow-sm p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-indigo-600" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                แผงวิเคราะห์ข้อมูลผู้บริหาร — {MODE_CONFIG[mode].thaiTitle} (ปี {year} งวดที่ {period})
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setShowChart(false)}
              className="text-xs text-slate-500 hover:text-slate-700 cursor-pointer"
            >
              ซ่อนกราฟ
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
              <div className="text-[11px] text-slate-500">จำนวนรายการทั้งหมดในโหมดนี้</div>
              <div className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                {total.toLocaleString()} รายการ
              </div>
              <div className="text-[11px] text-emerald-600 font-medium mt-0.5">
                {MODE_CONFIG[mode].engTitle}
              </div>
            </div>

            {mode === 'F2' && (
              <>
                <div className="p-3 rounded-lg bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800">
                  <div className="text-[11px] text-emerald-700 dark:text-emerald-300">รวมยอดเดบิต (Debit)</div>
                  <div className="text-lg font-bold text-emerald-700 dark:text-emerald-400 font-mono mt-0.5">
                    {formatSignedAmount(summaryMeta.totalDebit)}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    จำนวนใบสำคัญ: {summaryMeta.distinctVouchers || 0} ใบ
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-rose-50/60 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800">
                  <div className="text-[11px] text-rose-700 dark:text-rose-300">รวมยอดเครดิต (Credit)</div>
                  <div className="text-lg font-bold text-rose-700 dark:text-rose-400 font-mono mt-0.5">
                    {formatSignedAmount(summaryMeta.totalCredit)}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    รหัสเอกสาร: {docCode} ({summaryMeta.docCodeName})
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-blue-50/60 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800">
                  <div className="text-[11px] text-blue-700 dark:text-blue-300">สถานะดุลบัญชี (Balance Check)</div>
                  <div className="text-sm font-bold text-blue-700 dark:text-blue-300 mt-1 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    {Math.abs((summaryMeta.totalDebit || 0) - (summaryMeta.totalCredit || 0)) < 0.01
                      ? 'สมดุล (Debit = Credit)'
                      : `ผลต่าง ${formatSignedAmount((summaryMeta.totalDebit || 0) - (summaryMeta.totalCredit || 0))}`}
                  </div>
                </div>
              </>
            )}

            {mode === 'F3' && (
              <>
                <div className="p-3 rounded-lg bg-amber-50/60 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800">
                  <div className="text-[11px] text-amber-800 dark:text-amber-300">ยอดยกมาต้นงวด (BALANCE FORWARD)</div>
                  <div className="text-lg font-bold text-amber-800 dark:text-amber-300 font-mono mt-0.5">
                    {formatSignedAmount(summaryMeta.balanceForward)}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800">
                  <div className="text-[11px] text-emerald-700 dark:text-emerald-300">เคลื่อนไหวในงวด (Dr / Cr)</div>
                  <div className="text-xs font-bold text-emerald-700 dark:text-emerald-400 font-mono mt-1">
                    Dr: {formatSignedAmount(summaryMeta.totalDebit)} | Cr: {formatSignedAmount(summaryMeta.totalCredit)}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-indigo-50/60 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800">
                  <div className="text-[11px] text-indigo-700 dark:text-indigo-300">ยอดคงเหลือยกไป (BALANCE LEFT)</div>
                  <div className="text-lg font-bold text-indigo-700 dark:text-indigo-300 font-mono mt-0.5">
                    {formatSignedAmount(summaryMeta.balanceLeft)}
                  </div>
                </div>
              </>
            )}

            {(mode === 'F4' || mode === 'F5') && (
              <>
                <div className="p-3 rounded-lg bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800">
                  <div className="text-[11px] text-emerald-700 dark:text-emerald-300">ยอดประจำงวดสุทธิ (Current Month)</div>
                  <div className="text-sm font-bold text-emerald-700 dark:text-emerald-400 font-mono mt-1">
                    +{formatSignedAmount(summaryMeta.totalCurrentDebit)} / -{formatSignedAmount(summaryMeta.totalCurrentCredit)}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-indigo-50/60 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800">
                  <div className="text-[11px] text-indigo-700 dark:text-indigo-300">ยอดสะสมต้นปีฝั่งบวก (YTD +)</div>
                  <div className="text-lg font-bold text-indigo-700 dark:text-indigo-300 font-mono mt-0.5">
                    {formatSignedAmount(summaryMeta.totalYtdDebit)}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-rose-50/60 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800">
                  <div className="text-[11px] text-rose-700 dark:text-rose-300">ยอดสะสมต้นปีฝั่งลบ (YTD -)</div>
                  <div className="text-lg font-bold text-rose-700 dark:text-rose-300 font-mono mt-0.5">
                    {formatSignedAmount(summaryMeta.totalYtdCredit)}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ─── 4. 3-Row Filter & Driver Criteria Panel (ICQ110C Style) ──────────── */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-4 space-y-3">
        {/* Row 1: Company, Branch, Year, Period */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
              บริษัท (Company Code)
            </label>
            <select
              value={companyCode}
              onChange={(e) => {
                setCompanyCode(e.target.value);
                setPage(0);
              }}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-900 dark:text-white"
            >
              {companies.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} — {c.thai_name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
              สาขา (Branch Code)
            </label>
            <select
              value={branchCode}
              onChange={(e) => {
                setBranchCode(e.target.value);
                setPage(0);
              }}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-900 dark:text-white"
            >
              {branches.map((b) => (
                <option key={b.code} value={b.code}>
                  {b.code} — {b.thai_name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
              ปีบัญชี (Year)
            </label>
            <select
              value={year}
              onChange={(e) => {
                setYear(e.target.value);
                setPage(0);
              }}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white"
            >
              <option value="2026">2026 (2569)</option>
              <option value="2025">2025 (2568)</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
              งวดบัญชี (Period)
            </label>
            <select
              value={period}
              onChange={(e) => {
                setPeriod(Number(e.target.value));
                setPage(0);
              }}
              className="w-full h-9 px-2.5 rounded-lg border border-emerald-400 dark:border-emerald-700 bg-emerald-50/40 dark:bg-emerald-950/30 text-xs font-bold text-emerald-800 dark:text-emerald-300"
            >
              {Array.from({ length: 12 }, (_, idx) => idx + 1).map((m) => (
                <option key={m} value={m}>
                  งวดที่ {String(m).padStart(2, '0')} (Period {m})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Row 2: Document Date, Document No., Free-text Search */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="sm:col-span-3">
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
              วันที่เอกสาร (Date)
            </label>
            <AS400DatePicker
              value={docDate}
              onChange={(val: string) => setDocDate(val)}
              className="w-full h-9 text-xs"
            />
          </div>

          <div className="sm:col-span-3">
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
              เลขที่ใบสำคัญ (Doc No.)
            </label>
            <input
              type="text"
              maxLength={6}
              value={docNo}
              onChange={(e) => {
                setDocNo(e.target.value);
                setPage(0);
              }}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono text-slate-900 dark:text-white"
            />
          </div>

          <div className="sm:col-span-6">
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
              ค้นหาคำอธิบายรายการ / ชื่อบัญชี / รหัส
            </label>
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  maxLength={50}
                  value={searchInput}
                  onChange={(e) => {
                    setSearchInput(e.target.value);
                    setPage(0);
                  }}
                  className="w-full h-9 pl-8 pr-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  setPage(0);
                  fetchData();
                }}
                className="h-9 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <Search className="w-3.5 h-3.5" />
                ค้นหา
              </button>
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  setDocNo('');
                  setPage(0);
                }}
                className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 text-xs font-medium cursor-pointer shrink-0"
              >
                ล้าง
              </button>
            </div>
          </div>
        </div>

        {/* Row 3: 3 Driver Prompts (Acct.Code, Prefix Code, Doc.Code) with F2/F4 Lookup Modals */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          {/* 1. Account Code Driver (F1 / F3) */}
          <div
            className={`p-2.5 rounded-lg border transition-all ${
              mode === 'F3' || mode === 'F1'
                ? 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-400 dark:border-emerald-700'
                : 'bg-slate-50/60 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700'
            }`}
          >
            <div className="flex items-center justify-between mb-1">
              <label className="text-[11px] font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                รหัสบัญชี (Acct.Code — F1 / F3)
              </label>
              <div className="flex items-center gap-1">
                {['072101', '010000', '020110', '530100'].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setAccountCode(preset);
                      setPage(0);
                    }}
                    className={`px-1.5 py-0.5 rounded text-[10px] font-mono border cursor-pointer ${
                      accountCode.replace(/-/g, '') === preset
                        ? 'bg-emerald-600 text-white border-emerald-600 font-bold'
                        : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-600 hover:bg-emerald-50'
                    }`}
                  >
                    {formatAccountInputDisplay(preset)}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                maxLength={10}
                value={accountCode}
                onChange={(e) => {
                  setAccountCode(e.target.value);
                  setPage(0);
                }}
                className="w-28 h-8 px-2 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs font-mono font-bold text-emerald-800 dark:text-emerald-300"
              />
              <button
                type="button"
                onClick={() => {
                  setAccountModalSearch('');
                  setShowAccountLookupModal(true);
                }}
                className="h-8 px-2.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer shrink-0"
                title="ค้นหารหัสบัญชี (F2/F4)"
              >
                <Search className="w-3.5 h-3.5" />
                F4
              </button>
              <div className="flex-1 min-w-0 px-2 py-1 rounded bg-white/80 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 text-xs truncate text-slate-700 dark:text-slate-300 font-medium">
                {resolvedAccountInfo
                  ? `${resolvedAccountInfo.full_account_code} — ${resolvedAccountInfo.thai_name}`
                  : summaryMeta.accountThaiName
                  ? `${summaryMeta.formattedAccountCode} — ${summaryMeta.accountThaiName}`
                  : formatAccountInputDisplay(accountCode)}
              </div>
            </div>
          </div>

          {/* 2. Prefix Code Driver (F4 / F5 / F3) */}
          <div
            className={`p-2.5 rounded-lg border transition-all ${
              mode === 'F4'
                ? 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-400 dark:border-emerald-700'
                : 'bg-slate-50/60 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700'
            }`}
          >
            <div className="flex items-center justify-between mb-1">
              <label className="text-[11px] font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-indigo-500" />
                รหัสส่วนงาน/แผนก (Prefix Code — F4)
              </label>
              <div className="flex items-center gap-1">
                {['0000', '0001', '0002', '0003'].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setPrefixCode(preset);
                      setPage(0);
                    }}
                    className={`px-1.5 py-0.5 rounded text-[10px] font-mono border cursor-pointer ${
                      prefixCode.replace(/-/g, '') === preset
                        ? 'bg-indigo-600 text-white border-indigo-600 font-bold'
                        : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-600 hover:bg-indigo-50'
                    }`}
                  >
                    {formatPrefixDisplay(preset)}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                maxLength={6}
                value={prefixCode}
                onChange={(e) => {
                  setPrefixCode(e.target.value);
                  setPage(0);
                }}
                className="w-24 h-8 px-2 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs font-mono font-bold text-indigo-800 dark:text-indigo-300"
              />
              <button
                type="button"
                onClick={() => {
                  setPrefixModalSearch('');
                  setShowPrefixLookupModal(true);
                }}
                className="h-8 px-2.5 rounded bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer shrink-0"
                title="ค้นหารหัสส่วนงาน/แผนก (F2/F4)"
              >
                <Search className="w-3.5 h-3.5" />
                F4
              </button>
              <div className="flex-1 min-w-0 px-2 py-1 rounded bg-white/80 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 text-xs truncate text-slate-700 dark:text-slate-300 font-medium">
                {resolvedPrefixInfo
                  ? `${resolvedPrefixInfo.formatted_code} — ${resolvedPrefixInfo.thai_name}`
                  : prefixCode.replace(/-/g, '') === '0000'
                  ? '00-00 — ส่วนกลาง'
                  : formatPrefixDisplay(prefixCode)}
              </div>
            </div>
          </div>

          {/* 3. Document Code Driver (F2) */}
          <div
            className={`p-2.5 rounded-lg border transition-all ${
              mode === 'F2'
                ? 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-400 dark:border-emerald-700'
                : 'bg-slate-50/60 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700'
            }`}
          >
            <div className="flex items-center justify-between mb-1">
              <label className="text-[11px] font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-amber-500" />
                รหัสเอกสาร (Doc.Code — F2)
              </label>
              <div className="flex items-center gap-1">
                {['405', 'C00', '401', '421', 'A00'].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setDocCode(preset);
                      setPage(0);
                    }}
                    className={`px-1.5 py-0.5 rounded text-[10px] font-mono border cursor-pointer ${
                      docCode.toUpperCase() === preset
                        ? 'bg-amber-600 text-white border-amber-600 font-bold'
                        : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-600 hover:bg-amber-50'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                maxLength={3}
                value={docCode}
                onChange={(e) => {
                  setDocCode(e.target.value.toUpperCase());
                  setPage(0);
                }}
                className="w-20 h-8 px-2 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs font-mono font-bold text-amber-800 dark:text-amber-300 uppercase"
              />
              <button
                type="button"
                onClick={() => {
                  setDocCodeModalSearch('');
                  setShowDocCodeLookupModal(true);
                }}
                className="h-8 px-2.5 rounded bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer shrink-0"
                title="ค้นหารหัสเอกสาร (F2/F4)"
              >
                <Search className="w-3.5 h-3.5" />
                F4
              </button>
              <div className="flex-1 min-w-0 px-2 py-1 rounded bg-white/80 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 text-xs truncate text-slate-700 dark:text-slate-300 font-medium">
                {resolvedDocCodeInfo
                  ? `${resolvedDocCodeInfo.doc_code} — ${resolvedDocCodeInfo.thai_name}`
                  : summaryMeta.docCodeName
                  ? `${docCode} — ${summaryMeta.docCodeName}`
                  : docCode}
              </div>
            </div>
          </div>
        </div>

        {/* Inline Soft-Red Alert Banner (Rule 5 Standard) */}
        {formError && (
          <div className="mt-1.5 rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{formError}</span>
            </div>
            <button
              type="button"
              onClick={() => setFormError(null)}
              className="text-rose-600 hover:text-rose-800 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* ─── 5. Main Inquiry Subfile Card (Photos 1-5 Exact Screen Structures) ── */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        {/* Context Subheader Bar matching Photos 1-5 */}
        <div className="px-4 py-3 bg-slate-900 text-white flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-800">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
            <span className="text-emerald-400 font-bold font-mono">
              Year: {year}
            </span>
            <span className="text-emerald-400 font-bold font-mono">
              Period: {period}
            </span>
            <span>
              <span className="text-slate-400">Company Code:</span>{' '}
              <strong className="text-white">{companyCode}</strong> {resolvedCompanyName}
            </span>
            <span>
              <span className="text-slate-400">Branch Code:</span>{' '}
              <strong className="text-white">{branchCode}</strong> {resolvedBranchName}
            </span>

            {mode === 'F2' && (
              <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/40 text-amber-300 font-semibold">
                Document Code: {docCode} — {summaryMeta.docCodeName || resolvedDocCodeInfo?.thai_name || ''}
              </span>
            )}
            {mode === 'F3' && (
              <span className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 font-semibold">
                Account Code: {summaryMeta.formattedAccountCode || formatAccountInputDisplay(accountCode)}{' '}
                {summaryMeta.accountThaiName || resolvedAccountInfo?.thai_name || ''}
              </span>
            )}
            {mode === 'F4' && (
              <span className="px-2 py-0.5 rounded bg-indigo-500/20 border border-indigo-400/40 text-indigo-300 font-semibold">
                Prefix Code: {formatPrefixDisplay(prefixCode)}{' '}
                {summaryMeta.prefixName || resolvedPrefixInfo?.thai_name || 'ส่วนกลาง'}
              </span>
            )}
          </div>

          <div className="text-xs font-bold text-emerald-400 tracking-wide shrink-0">
            {MODE_CONFIG[mode].engTitle}
          </div>
        </div>

        {/* Table Content */}
        <div className="overflow-x-auto">
          {/* ─── MODE F1: Account Code Description (Photo 2) ─────────────────── */}
          {mode === 'F1' && (
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 border-b border-slate-200 dark:border-slate-700">
                  <th className="py-2.5 px-3 text-center w-12 font-bold">#</th>
                  <th className="py-2.5 px-3 text-center w-20 font-bold">สถานะ</th>
                  <th className="py-2.5 px-3 text-left font-bold">รหัสบัญชี (Account Code)</th>
                  <th className="py-2.5 px-3 text-left font-bold">ชื่อบัญชีภาษาอังกฤษ (Account English Name)</th>
                  <th className="py-2.5 px-3 text-left font-bold">ชื่อบัญชีภาษาไทย (Account Thai Name)</th>
                  <th className="py-2.5 px-3 text-center w-14 font-bold">AC</th>
                  <th className="py-2.5 px-3 text-center w-14 font-bold">ST</th>
                  <th className="py-2.5 px-3 text-center w-28 font-bold">เจาะลึก</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {loading ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-400">
                      กำลังโหลดข้อมูลผังบัญชี...
                    </td>
                  </tr>
                ) : items.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-400">
                      ไม่พบข้อมูลผังบัญชีตามเงื่อนไขที่ระบุ
                    </td>
                  </tr>
                ) : (
                  items.map((row, idx) => {
                    const isHeaderLevel = !row.is_posting_account;
                    return (
                      <tr
                        key={`${row.full_account_code}-${idx}`}
                        onDoubleClick={() => {
                          if (row.is_posting_account) {
                            handleDrillToF3Account(row.full_account_code);
                          }
                        }}
                        className={`hover:bg-emerald-50/50 dark:hover:bg-slate-800/60 transition-colors ${
                          isHeaderLevel ? 'bg-slate-50/70 dark:bg-slate-900/40 font-semibold' : ''
                        }`}
                      >
                        <td className="py-2 px-3 text-center text-slate-400 font-mono">
                          {page * limit + idx + 1}
                        </td>
                        <td className="py-2 px-3 text-center">
                          {row.status === 'I' ? (
                            <span className="bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-400 font-medium px-2 py-0.5 rounded-full border text-[11px]">
                              ยกเลิก
                            </span>
                          ) : (
                            <span className="bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400 font-medium px-2 py-0.5 rounded-full border text-[11px]">
                              ปกติ
                            </span>
                          )}
                        </td>
                        <td className="py-2 px-3 font-mono font-bold text-emerald-700 dark:text-emerald-400">
                          <button
                            type="button"
                            onClick={() => handleDrillToF3Account(row.full_account_code)}
                            className="hover:underline flex items-center gap-1 cursor-pointer"
                            title="คลิกเพื่อดูบัญชีแยกประเภทตามรหัสบัญชี (F3)"
                          >
                            {row.full_account_code}
                            {row.is_posting_account && (
                              <ArrowUpRight className="w-3 h-3 text-emerald-500 opacity-70" />
                            )}
                          </button>
                        </td>
                        <td className="py-2 px-3 text-slate-700 dark:text-slate-300 font-mono">
                          {row.eng_name}
                        </td>
                        <td className="py-2 px-3 text-slate-900 dark:text-white font-medium">
                          {row.thai_name}
                        </td>
                        <td className="py-2 px-3 text-center font-mono font-bold text-slate-700 dark:text-slate-300">
                          {row.ac_code || 'R'}
                        </td>
                        <td className="py-2 px-3 text-center font-mono font-bold text-slate-700 dark:text-slate-300">
                          {row.st_code || 'B'}
                        </td>
                        <td className="py-2 px-3 text-center">
                          <div className="flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleDrillToF3Account(row.full_account_code)}
                              className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 text-[11px] font-semibold cursor-pointer"
                              title="ดูรายการเคลื่อนไหวใน F3"
                            >
                              F3 แยกประเภท
                            </button>
                            <button
                              type="button"
                              onClick={() => openAccountCardModal(row.full_account_code)}
                              className="p-1 rounded text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 cursor-pointer"
                              title="ดูบัตรบัญชี 12 งวด"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          )}

          {/* ─── MODE F2: G/L By Document Code (Photo 5) ─────────────────────── */}
          {mode === 'F2' && (
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 border-b border-slate-200 dark:border-slate-700">
                  <th className="py-2.5 px-3 text-center w-12 font-bold">#</th>
                  <th className="py-2.5 px-3 text-center w-20 font-bold">สถานะ</th>
                  <th className="py-2.5 px-3 text-left w-24 font-bold">เลขที่เอกสาร (No.)</th>
                  <th className="py-2.5 px-3 text-center w-24 font-bold">วันที่ (Date)</th>
                  <th className="py-2.5 px-3 text-center w-24 font-bold">Prefix Code</th>
                  <th className="py-2.5 px-3 text-left w-28 font-bold">Account Code</th>
                  <th className="py-2.5 px-3 text-left font-bold">Description (ชื่อบัญชี / คำอธิบาย)</th>
                  <th className="py-2.5 px-3 text-right w-36 font-bold">เดบิต (Debit)</th>
                  <th className="py-2.5 px-3 text-right w-36 font-bold">เครดิต (Credit)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {loading ? (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-slate-400">
                      กำลังโหลดข้อมูลสมุดรายวันตามรหัสเอกสาร...
                    </td>
                  </tr>
                ) : items.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-slate-400">
                      ไม่พบรายการบันทึกบัญชีสำหรับรหัสเอกสาร {docCode}
                    </td>
                  </tr>
                ) : (
                  items.map((row, idx) => (
                    <tr
                      key={`${row.doc_no}-${row.seq_no}-${idx}`}
                      className={`hover:bg-emerald-50/40 dark:hover:bg-slate-800/60 transition-colors ${
                        row.is_first_in_voucher && idx > 0
                          ? 'border-t-2 border-slate-200 dark:border-slate-700'
                          : ''
                      }`}
                    >
                      <td className="py-2 px-3 text-center text-slate-400 font-mono">
                        {page * limit + idx + 1}
                      </td>
                      <td className="py-2 px-3 text-center">
                        {row.status === 'I' ? (
                          <span className="bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-400 font-medium px-2 py-0.5 rounded-full border text-[11px]">
                            ยกเลิก
                          </span>
                        ) : (
                          <span className="bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400 font-medium px-2 py-0.5 rounded-full border text-[11px]">
                            ปกติ
                          </span>
                        )}
                      </td>
                      <td className="py-2 px-3 font-mono font-bold text-amber-700 dark:text-amber-400">
                        {row.display_doc_no ? (
                          <button
                            type="button"
                            onClick={() => openVoucherModal(row.doc_code || docCode, row.doc_no)}
                            className="hover:underline flex items-center gap-1 cursor-pointer"
                            title="คลิกเพื่อเปิดดูใบสำคัญคู่บัญชีทั้งใบ"
                          >
                            {row.display_doc_no}
                            <Eye className="w-3 h-3 opacity-70" />
                          </button>
                        ) : (
                          ''
                        )}
                      </td>
                      <td className="py-2 px-3 text-center font-mono text-slate-700 dark:text-slate-300">
                        {row.display_doc_date}
                      </td>
                      <td className="py-2 px-3 text-center font-mono text-indigo-700 dark:text-indigo-400">
                        <button
                          type="button"
                          onClick={() => handleDrillToF4Prefix(row.prefix_code)}
                          className="hover:underline cursor-pointer"
                          title="คลิกเพื่อดูงบทดลองตามแผนก (F4)"
                        >
                          {row.prefix_code}
                        </button>
                      </td>
                      <td className="py-2 px-3 font-mono font-bold text-emerald-700 dark:text-emerald-400">
                        <button
                          type="button"
                          onClick={() => handleDrillToF3Account(row.account_code)}
                          className="hover:underline cursor-pointer"
                          title="คลิกเพื่อดูบัญชีแยกประเภทตามรหัสบัญชี (F3)"
                        >
                          {row.account_code}
                        </button>
                      </td>
                      <td className="py-2 px-3">
                        <div className="font-medium text-slate-900 dark:text-white">
                          {row.description}
                        </div>
                        {row.narration && (
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                            {row.narration}
                          </div>
                        )}
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                        {row.debit > 0 ? formatSignedAmount(row.debit) : ''}
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-semibold text-rose-700 dark:text-rose-400">
                        {row.credit > 0 ? formatSignedAmount(row.credit) : ''}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {items.length > 0 && (
                <tfoot>
                  <tr className="bg-slate-100 dark:bg-slate-800 font-bold border-t-2 border-slate-300 dark:border-slate-700">
                    <td colSpan={7} className="py-2.5 px-3 text-right text-slate-700 dark:text-slate-200">
                      รวมทั้งสิ้น ({summaryMeta.distinctVouchers || 0} ใบสำคัญ):
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-emerald-700 dark:text-emerald-400">
                      {formatSignedAmount(summaryMeta.totalDebit)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-rose-700 dark:text-rose-400">
                      {formatSignedAmount(summaryMeta.totalCredit)}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          )}

          {/* ─── MODE F3: G/L By Account Code (Photo 4) ──────────────────────── */}
          {mode === 'F3' && (
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 border-b border-slate-200 dark:border-slate-700">
                  <th className="py-2.5 px-3 text-center w-12 font-bold">#</th>
                  <th className="py-2.5 px-3 text-center w-20 font-bold">สถานะ</th>
                  <th className="py-2.5 px-3 text-center w-24 font-bold">วันที่ (Date)</th>
                  <th className="py-2.5 px-3 text-center w-16 font-bold">Cde</th>
                  <th className="py-2.5 px-3 text-left w-24 font-bold">เลขที่ (No.)</th>
                  <th className="py-2.5 px-3 text-center w-24 font-bold">Prefix Code</th>
                  <th className="py-2.5 px-3 text-left font-bold">คำอธิบายรายการ (Narration)</th>
                  <th className="py-2.5 px-3 text-right w-36 font-bold">เดบิต (Debit)</th>
                  <th className="py-2.5 px-3 text-right w-36 font-bold">เครดิต (Credit)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {loading ? (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-slate-400">
                      กำลังโหลดข้อมูลบัญชีแยกประเภทตามรหัสบัญชี...
                    </td>
                  </tr>
                ) : items.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-slate-400">
                      ไม่พบข้อมูลสำหรับรหัสบัญชี {accountCode}
                    </td>
                  </tr>
                ) : (
                  items.map((row, idx) => {
                    const isBF = row.row_type === 'BALANCE_FORWARD';
                    const isBL = row.row_type === 'BALANCE_LEFT';
                    return (
                      <tr
                        key={`${row.row_type}-${idx}`}
                        className={
                          isBF
                            ? 'bg-amber-50/80 dark:bg-amber-950/30 font-bold border-b-2 border-amber-200 dark:border-amber-800'
                            : isBL
                            ? 'bg-emerald-50/90 dark:bg-emerald-950/40 font-bold border-t-2 border-emerald-300 dark:border-emerald-700'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors'
                        }
                      >
                        <td className="py-2 px-3 text-center text-slate-400 font-mono">
                          {idx + 1}
                        </td>
                        <td className="py-2 px-3 text-center">
                          {row.status === 'I' ? (
                            <span className="bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-400 font-medium px-2 py-0.5 rounded-full border text-[11px]">
                              ยกเลิก
                            </span>
                          ) : (
                            <span className="bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400 font-medium px-2 py-0.5 rounded-full border text-[11px]">
                              ปกติ
                            </span>
                          )}
                        </td>
                        <td className="py-2 px-3 text-center font-mono text-slate-700 dark:text-slate-300">
                          {row.display_date}
                        </td>
                        <td className="py-2 px-3 text-center font-mono font-bold text-amber-700 dark:text-amber-400">
                          {row.doc_code ? (
                            <button
                              type="button"
                              onClick={() => handleDrillToF2Doc(row.doc_code)}
                              className="hover:underline cursor-pointer"
                              title="คลิกเพื่อดูสมุดรายวันตามรหัสเอกสารนี้ (F2)"
                            >
                              {row.doc_code}
                            </button>
                          ) : (
                            ''
                          )}
                        </td>
                        <td className="py-2 px-3 font-mono font-bold text-slate-800 dark:text-slate-200">
                          {row.display_doc_no ? (
                            <button
                              type="button"
                              onClick={() => openVoucherModal(row.doc_code, row.doc_no)}
                              className="hover:underline text-indigo-700 dark:text-indigo-400 flex items-center gap-1 cursor-pointer"
                              title="คลิกเพื่อดูรายละเอียดใบสำคัญคู่บัญชี"
                            >
                              {row.display_doc_no}
                              <Eye className="w-3 h-3 opacity-70" />
                            </button>
                          ) : (
                            ''
                          )}
                        </td>
                        <td className="py-2 px-3 text-center font-mono text-indigo-700 dark:text-indigo-400">
                          {row.prefix_code ? (
                            <button
                              type="button"
                              onClick={() => handleDrillToF4Prefix(row.prefix_code)}
                              className="hover:underline cursor-pointer"
                            >
                              {row.prefix_code}
                            </button>
                          ) : (
                            ''
                          )}
                        </td>
                        <td
                          className={`py-2 px-3 font-mono ${
                            isBF
                              ? 'text-amber-900 dark:text-amber-300 font-bold tracking-wide'
                              : isBL
                              ? 'text-emerald-900 dark:text-emerald-300 font-bold tracking-wide'
                              : 'text-slate-800 dark:text-slate-200'
                          }`}
                        >
                          {row.narration}
                        </td>
                        <td className="py-2 px-3 text-right font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                          {row.debit > 0 || (isBF && row.debit === 0 && row.credit === 0)
                            ? formatSignedAmount(row.debit)
                            : ''}
                        </td>
                        <td className="py-2 px-3 text-right font-mono font-semibold text-rose-700 dark:text-rose-400">
                          {row.credit > 0 ? formatSignedAmount(row.credit) : ''}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          )}

          {/* ─── MODE F4: Trial Balance By Prefix (Photo 3) ──────────────────── */}
          {mode === 'F4' && (
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 border-b border-slate-200 dark:border-slate-700">
                  <th className="py-2.5 px-3 text-center w-12 font-bold">#</th>
                  <th className="py-2.5 px-3 text-center w-20 font-bold">สถานะ</th>
                  <th className="py-2.5 px-3 text-right w-40 font-bold">Current Month Amount</th>
                  <th className="py-2.5 px-3 text-left w-32 font-bold">Account Code</th>
                  <th className="py-2.5 px-3 text-left font-bold">Account Description</th>
                  <th className="py-2.5 px-3 text-center w-14 font-bold">AC</th>
                  <th className="py-2.5 px-3 text-center w-14 font-bold">SC</th>
                  <th className="py-2.5 px-3 text-right w-44 font-bold">Year To Date Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {loading ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-400">
                      กำลังโหลดงบทดลองตามรหัสส่วนงาน/แผนก...
                    </td>
                  </tr>
                ) : items.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-400">
                      ไม่พบข้อมูลงบทดลองสำหรับรหัสส่วนงาน {formatPrefixDisplay(prefixCode)}
                    </td>
                  </tr>
                ) : (
                  items.map((row, idx) => {
                    const curAmt = Number(row.current_month_amount || 0);
                    const ytdAmt = Number(row.ytd_amount || 0);
                    return (
                      <tr
                        key={`${row.account_code}-${row.prefix_code}-${idx}`}
                        onDoubleClick={() => handleDrillToF3Account(row.account_code, row.prefix_code)}
                        className="hover:bg-emerald-50/40 dark:hover:bg-slate-800/60 transition-colors"
                      >
                        <td className="py-2 px-3 text-center text-slate-400 font-mono">
                          {page * limit + idx + 1}
                        </td>
                        <td className="py-2 px-3 text-center">
                          {row.status === 'I' ? (
                            <span className="bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-400 font-medium px-2 py-0.5 rounded-full border text-[11px]">
                              ยกเลิก
                            </span>
                          ) : (
                            <span className="bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400 font-medium px-2 py-0.5 rounded-full border text-[11px]">
                              ปกติ
                            </span>
                          )}
                        </td>
                        <td
                          className={`py-2 px-3 text-right font-mono font-semibold ${
                            curAmt < 0
                              ? 'text-rose-700 dark:text-rose-400'
                              : curAmt > 0
                              ? 'text-slate-900 dark:text-white'
                              : 'text-slate-300 dark:text-slate-600'
                          }`}
                        >
                          {formatSignedAmount(curAmt, true)}
                        </td>
                        <td className="py-2 px-3 font-mono font-bold text-emerald-700 dark:text-emerald-400">
                          <button
                            type="button"
                            onClick={() => handleDrillToF3Account(row.account_code, row.prefix_code)}
                            className="hover:underline flex items-center gap-1 cursor-pointer"
                            title="คลิกเพื่อดูบัญชีแยกประเภทของรหัสบัญชีนี้ (F3)"
                          >
                            {row.account_code}
                            <ArrowUpRight className="w-3 h-3 opacity-70" />
                          </button>
                        </td>
                        <td className="py-2 px-3 font-medium text-slate-900 dark:text-white">
                          {row.account_name}
                        </td>
                        <td className="py-2 px-3 text-center font-mono font-bold text-slate-700 dark:text-slate-300">
                          {row.ac_code || 'R'}
                        </td>
                        <td className="py-2 px-3 text-center font-mono font-bold text-slate-700 dark:text-slate-300">
                          {row.sc_code || 'B'}
                        </td>
                        <td
                          className={`py-2 px-3 text-right font-mono font-bold ${
                            ytdAmt < 0
                              ? 'text-rose-700 dark:text-rose-400'
                              : ytdAmt > 0
                              ? 'text-indigo-700 dark:text-indigo-300'
                              : 'text-slate-300 dark:text-slate-600'
                          }`}
                        >
                          {formatSignedAmount(ytdAmt, true)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          )}

          {/* ─── MODE F5: Trial Balance By Company (Photo 1) ─────────────────── */}
          {mode === 'F5' && (
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 border-b border-slate-200 dark:border-slate-700">
                  <th className="py-2.5 px-3 text-center w-12 font-bold">#</th>
                  <th className="py-2.5 px-3 text-center w-20 font-bold">สถานะ</th>
                  <th className="py-2.5 px-3 text-right w-40 font-bold">Current Month Amount</th>
                  <th className="py-2.5 px-3 text-left w-32 font-bold">Account Code</th>
                  <th className="py-2.5 px-3 text-center w-28 font-bold">Prefix Code</th>
                  <th className="py-2.5 px-3 text-left font-bold">Account Description</th>
                  <th className="py-2.5 px-3 text-right w-44 font-bold">Year To Date Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-400">
                      กำลังโหลดงบทดลองระดับบริษัท...
                    </td>
                  </tr>
                ) : items.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-400">
                      ไม่พบข้อมูลงบทดลองระดับบริษัท
                    </td>
                  </tr>
                ) : (
                  items.map((row, idx) => {
                    const curAmt = Number(row.current_month_amount || 0);
                    const ytdAmt = Number(row.ytd_amount || 0);
                    return (
                      <tr
                        key={`${row.account_code}-${row.prefix_code}-${idx}`}
                        onDoubleClick={() => handleDrillToF3Account(row.account_code, row.prefix_code)}
                        className="hover:bg-emerald-50/40 dark:hover:bg-slate-800/60 transition-colors"
                      >
                        <td className="py-2 px-3 text-center text-slate-400 font-mono">
                          {page * limit + idx + 1}
                        </td>
                        <td className="py-2 px-3 text-center">
                          {row.status === 'I' ? (
                            <span className="bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-400 font-medium px-2 py-0.5 rounded-full border text-[11px]">
                              ยกเลิก
                            </span>
                          ) : (
                            <span className="bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400 font-medium px-2 py-0.5 rounded-full border text-[11px]">
                              ปกติ
                            </span>
                          )}
                        </td>
                        <td
                          className={`py-2 px-3 text-right font-mono font-semibold ${
                            curAmt < 0
                              ? 'text-rose-700 dark:text-rose-400'
                              : curAmt > 0
                              ? 'text-slate-900 dark:text-white'
                              : 'text-slate-300 dark:text-slate-600'
                          }`}
                        >
                          {formatSignedAmount(curAmt, true)}
                        </td>
                        <td className="py-2 px-3 font-mono font-bold text-emerald-700 dark:text-emerald-400">
                          <button
                            type="button"
                            onClick={() => handleDrillToF3Account(row.account_code, row.prefix_code)}
                            className="hover:underline flex items-center gap-1 cursor-pointer"
                            title="คลิกเพื่อดูบัญชีแยกประเภทตามรหัสบัญชี (F3)"
                          >
                            {row.account_code}
                            <ArrowUpRight className="w-3 h-3 opacity-70" />
                          </button>
                        </td>
                        <td className="py-2 px-3 text-center font-mono font-bold text-indigo-700 dark:text-indigo-400">
                          <button
                            type="button"
                            onClick={() => handleDrillToF4Prefix(row.prefix_code)}
                            className="hover:underline cursor-pointer"
                            title={
                              row.prefix_name
                                ? `${row.prefix_code} — ${row.prefix_name} (คลิกเพื่อดู F4)`
                                : 'คลิกเพื่อดูงบทดลองตามรหัสส่วนงานนี้ (F4)'
                            }
                          >
                            {row.prefix_code}
                          </button>
                        </td>
                        <td className="py-2 px-3 font-medium text-slate-900 dark:text-white">
                          <span>{row.account_name}</span>
                          {row.prefix_name && (
                            <span className="ml-2 text-[11px] text-slate-400">
                              ({row.prefix_name})
                            </span>
                          )}
                        </td>
                        <td
                          className={`py-2 px-3 text-right font-mono font-bold ${
                            ytdAmt < 0
                              ? 'text-rose-700 dark:text-rose-400'
                              : ytdAmt > 0
                              ? 'text-indigo-700 dark:text-indigo-300'
                              : 'text-slate-300 dark:text-slate-600'
                          }`}
                        >
                          {formatSignedAmount(ytdAmt, true)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          )}
        </div>

        {/* Bottom Pagination & Function Key Legend Bar */}
        <div className="px-4 py-3 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="text-xs text-slate-600 dark:text-slate-400">
            แสดงรายการที่{' '}
            <strong className="text-slate-900 dark:text-white">
              {total === 0 ? 0 : page * limit + 1}
            </strong>{' '}
            –{' '}
            <strong className="text-slate-900 dark:text-white">
              {Math.min(total, (page + 1) * limit)}
            </strong>{' '}
            จากทั้งหมด{' '}
            <strong className="text-emerald-700 dark:text-emerald-400">
              {total.toLocaleString()}
            </strong>{' '}
            รายการ
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page === 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium disabled:opacity-40 cursor-pointer flex items-center gap-1"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              หน้าก่อนหน้า (PgUp)
            </button>
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 px-2">
              หน้า {page + 1} / {totalPages}
            </span>
            <button
              type="button"
              disabled={page + 1 >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium disabled:opacity-40 cursor-pointer flex items-center gap-1"
            >
              หน้าถัดไป (PgDn)
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* ─── Modal 1: Account Code Lookup (F4 on Acct.Code) ──────────────────── */}
      {showAccountLookupModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-3xl overflow-hidden flex flex-col max-h-[85vh]">
            <div className="px-4 py-3 bg-emerald-700 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4" />
                <h3 className="text-sm font-bold">
                  ค้นหารหัสบัญชีแยกประเภท (Account Code Lookup)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAccountLookupModal(false)}
                className="text-white/80 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 border-b border-slate-200 dark:border-slate-800">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  autoFocus
                  maxLength={40}
                  value={accountModalSearch}
                  onChange={(e) => setAccountModalSearch(e.target.value)}
                  className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="overflow-y-auto flex-1">
              <table className="w-full text-xs border-collapse">
                <thead className="bg-slate-100 dark:bg-slate-800 sticky top-0">
                  <tr>
                    <th className="py-2 px-3 text-left font-bold">รหัสบัญชี</th>
                    <th className="py-2 px-3 text-left font-bold">ชื่อบัญชีภาษาไทย</th>
                    <th className="py-2 px-3 text-left font-bold">ชื่อบัญชีภาษาอังกฤษ</th>
                    <th className="py-2 px-3 text-center font-bold">AC / ST</th>
                    <th className="py-2 px-3 text-center font-bold">เลือก</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredAccountsModal.map((acc, i) => (
                    <tr
                      key={`${acc.full_account_code}-${i}`}
                      onClick={() => {
                        setAccountCode(acc.compact_account_code || acc.full_account_code);
                        setPage(0);
                        setShowAccountLookupModal(false);
                      }}
                      className="hover:bg-emerald-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <td className="py-2 px-3 font-mono font-bold text-emerald-700 dark:text-emerald-400">
                        {acc.full_account_code}
                      </td>
                      <td className="py-2 px-3 font-medium text-slate-900 dark:text-white">
                        {acc.thai_name}
                      </td>
                      <td className="py-2 px-3 font-mono text-slate-500">
                        {acc.eng_name}
                      </td>
                      <td className="py-2 px-3 text-center font-mono">
                        {acc.ac_code || 'R'} / {acc.st_code || 'B'}
                      </td>
                      <td className="py-2 px-3 text-center">
                        <span className="px-2 py-0.5 rounded bg-emerald-600 text-white text-[11px] font-semibold">
                          เลือก
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ─── Modal 2: Prefix Code Lookup (F4 on Prefix Code) ─────────────────── */}
      {showPrefixLookupModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[80vh]">
            <div className="px-4 py-3 bg-indigo-700 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FolderTree className="w-4 h-4" />
                <h3 className="text-sm font-bold">
                  ค้นหารหัสส่วนงาน / แผนก (Prefix Code Lookup)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowPrefixLookupModal(false)}
                className="text-white/80 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 border-b border-slate-200 dark:border-slate-800">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  autoFocus
                  maxLength={30}
                  value={prefixModalSearch}
                  onChange={(e) => setPrefixModalSearch(e.target.value)}
                  className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="overflow-y-auto flex-1">
              <table className="w-full text-xs border-collapse">
                <thead className="bg-slate-100 dark:bg-slate-800 sticky top-0">
                  <tr>
                    <th className="py-2 px-3 text-left font-bold">รหัสส่วนงาน (Prefix)</th>
                    <th className="py-2 px-3 text-left font-bold">ชื่อส่วนงาน / แผนก</th>
                    <th className="py-2 px-3 text-center font-bold">เลือก</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredPrefixesModal.map((p, i) => (
                    <tr
                      key={`${p.raw_code}-${i}`}
                      onClick={() => {
                        setPrefixCode(p.raw_code);
                        setPage(0);
                        setShowPrefixLookupModal(false);
                      }}
                      className="hover:bg-indigo-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <td className="py-2 px-3 font-mono font-bold text-indigo-700 dark:text-indigo-400">
                        {p.formatted_code}
                      </td>
                      <td className="py-2 px-3 font-medium text-slate-900 dark:text-white">
                        {p.thai_name}
                      </td>
                      <td className="py-2 px-3 text-center">
                        <span className="px-2 py-0.5 rounded bg-indigo-600 text-white text-[11px] font-semibold">
                          เลือก
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ─── Modal 3: Document Code Lookup (F4 on Doc.Code) ──────────────────── */}
      {showDocCodeLookupModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[80vh]">
            <div className="px-4 py-3 bg-amber-600 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4" />
                <h3 className="text-sm font-bold">
                  ค้นหารหัสเอกสาร (Document Code Lookup)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowDocCodeLookupModal(false)}
                className="text-white/80 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 border-b border-slate-200 dark:border-slate-800">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  autoFocus
                  maxLength={30}
                  value={docCodeModalSearch}
                  onChange={(e) => setDocCodeModalSearch(e.target.value)}
                  className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="overflow-y-auto flex-1">
              <table className="w-full text-xs border-collapse">
                <thead className="bg-slate-100 dark:bg-slate-800 sticky top-0">
                  <tr>
                    <th className="py-2 px-3 text-left font-bold">รหัสเอกสาร</th>
                    <th className="py-2 px-3 text-left font-bold">ชื่อประเภทเอกสารภาษาไทย</th>
                    <th className="py-2 px-3 text-right font-bold">จำนวนใบสำคัญ</th>
                    <th className="py-2 px-3 text-center font-bold">เลือก</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredDocCodesModal.map((d, i) => (
                    <tr
                      key={`${d.doc_code}-${i}`}
                      onClick={() => {
                        setDocCode(d.doc_code);
                        setPage(0);
                        setShowDocCodeLookupModal(false);
                      }}
                      className="hover:bg-amber-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <td className="py-2 px-3 font-mono font-bold text-amber-700 dark:text-amber-400">
                        {d.doc_code}
                      </td>
                      <td className="py-2 px-3 font-medium text-slate-900 dark:text-white">
                        {d.thai_name}
                      </td>
                      <td className="py-2 px-3 text-right font-mono">
                        {d.voucher_count > 0 ? (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-bold text-[11px]">
                            {d.voucher_count} ใบ ({d.tx_count} บรรทัด)
                          </span>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                      <td className="py-2 px-3 text-center">
                        <span className="px-2 py-0.5 rounded bg-amber-600 text-white text-[11px] font-semibold">
                          เลือก
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ─── Modal 4: Journal Voucher Detail Modal ───────────────────────────── */}
      {selectedVoucher && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-4xl overflow-hidden flex flex-col max-h-[85vh]">
            <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-emerald-400" />
                <h3 className="text-sm font-bold">
                  รายละเอียดใบสำคัญคู่บัญชี — รหัสเอกสาร {selectedVoucher.doc_code} เลขที่ #{selectedVoucher.doc_no}
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  พิมพ์ใบสำคัญ
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedVoucher(null)}
                  className="text-white/80 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-4 overflow-y-auto space-y-4">
              {loadingVoucher || selectedVoucher.loading ? (
                <div className="py-12 text-center text-slate-400 text-xs">
                  กำลังดึงข้อมูลรายการเดบิต/เครดิตของใบสำคัญ...
                </div>
              ) : selectedVoucher.error ? (
                <div className="p-4 rounded-lg bg-rose-50 text-rose-700 text-xs font-semibold">
                  {selectedVoucher.error}
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs">
                    <div>
                      <span className="text-slate-400 block text-[11px]">รหัส / เลขที่ใบสำคัญ</span>
                      <strong className="font-mono text-slate-900 dark:text-white">
                        {selectedVoucher.doc_code} #{selectedVoucher.doc_no}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[11px]">วันที่เอกสาร</span>
                      <strong className="font-mono text-slate-900 dark:text-white">
                        {selectedVoucher.doc_date_formatted}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[11px]">รหัสส่วนงาน (Prefix)</span>
                      <strong className="font-mono text-indigo-700 dark:text-indigo-400">
                        {formatPrefixDisplay(selectedVoucher.prefix_code)}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[11px]">สถานะดุลบัญชี</span>
                      <strong className="text-emerald-600 flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {selectedVoucher.is_balanced ? 'สมดุล (Balanced)' : 'ไม่สมดุล'}
                      </strong>
                    </div>
                  </div>

                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-b border-slate-200 dark:border-slate-700">
                        <th className="py-2 px-3 text-center w-12">#</th>
                        <th className="py-2 px-3 text-center w-24">Prefix</th>
                        <th className="py-2 px-3 text-left w-32">Account Code</th>
                        <th className="py-2 px-3 text-left">ชื่อบัญชี / คำอธิบาย</th>
                        <th className="py-2 px-3 text-right w-32">เดบิต (Debit)</th>
                        <th className="py-2 px-3 text-right w-32">เครดิต (Credit)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {(selectedVoucher.lines || []).map((ln: any, i: number) => (
                        <tr key={i} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                          <td className="py-2 px-3 text-center font-mono text-slate-400">
                            {ln.seq_no || i + 1}
                          </td>
                          <td className="py-2 px-3 text-center font-mono text-indigo-700 dark:text-indigo-400">
                            {formatPrefixDisplay(ln.prefix_code)}
                          </td>
                          <td className="py-2 px-3 font-mono font-bold text-emerald-700 dark:text-emerald-400">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedVoucher(null);
                                handleDrillToF3Account(ln.account_code);
                              }}
                              className="hover:underline cursor-pointer"
                            >
                              {ln.account_code}
                            </button>
                          </td>
                          <td className="py-2 px-3">
                            <div className="font-medium text-slate-900 dark:text-white">
                              {ln.account_name}
                            </div>
                            {ln.narration && (
                              <div className="text-[11px] text-slate-500 font-mono">
                                {ln.narration}
                              </div>
                            )}
                          </td>
                          <td className="py-2 px-3 text-right font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                            {ln.debit > 0 ? formatSignedAmount(ln.debit) : ''}
                          </td>
                          <td className="py-2 px-3 text-right font-mono font-semibold text-rose-700 dark:text-rose-400">
                            {ln.credit > 0 ? formatSignedAmount(ln.credit) : ''}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="bg-slate-100 dark:bg-slate-800 font-bold border-t-2 border-slate-300 dark:border-slate-700">
                        <td colSpan={4} className="py-2 px-3 text-right">
                          รวมยอดใบสำคัญทั้งสิ้น:
                        </td>
                        <td className="py-2 px-3 text-right font-mono text-emerald-700 dark:text-emerald-400">
                          {formatSignedAmount(selectedVoucher.total_debit)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono text-rose-700 dark:text-rose-400">
                          {formatSignedAmount(selectedVoucher.total_credit)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ─── Modal 5: 12-Month Account Card Modal ────────────────────────────── */}
      {selectedAccountCard && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-3xl overflow-hidden flex flex-col max-h-[85vh]">
            <div className="px-4 py-3 bg-emerald-700 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4" />
                <h3 className="text-sm font-bold">
                  บัตรบัญชี 12 งวด — รหัสบัญชี {selectedAccountCard.account_code}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedAccountCard(null)}
                className="text-white/80 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-4 text-xs">
              {loadingAccountCard || selectedAccountCard.loading ? (
                <div className="py-12 text-center text-slate-400">
                  กำลังโหลดข้อมูลบัตรบัญชี 12 งวด...
                </div>
              ) : selectedAccountCard.error ? (
                <div className="p-4 rounded bg-rose-50 text-rose-700 font-semibold">
                  {selectedAccountCard.error}
                </div>
              ) : (
                <>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold text-slate-900 dark:text-white">
                        {selectedAccountCard.account_code} — {selectedAccountCard.thai_name}
                      </div>
                      <div className="text-xs text-slate-500 font-mono">
                        {selectedAccountCard.eng_name}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const code = selectedAccountCard.account_code;
                        setSelectedAccountCard(null);
                        handleDrillToF3Account(code);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer"
                    >
                      เปิดดูรายการเคลื่อนไหวใน F3
                    </button>
                  </div>

                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                    {(selectedAccountCard.monthly_turnover || []).map((m: any) => (
                      <div
                        key={m.period}
                        className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/50"
                      >
                        <div className="text-[11px] text-slate-500">งวดที่ {m.period}</div>
                        <div className="font-mono font-bold text-slate-900 dark:text-white mt-0.5">
                          {formatSignedAmount(m.amount)}
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
