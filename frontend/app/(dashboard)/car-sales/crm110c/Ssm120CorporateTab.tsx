'use client'

import React, { useState, useEffect, useCallback, useRef } from 'react'
import { Loader2, ChevronLeft, ChevronRight, UserPlus, LogOut } from 'lucide-react'
import { Ssm120CustomerDialog } from '@/components/ssm120/Ssm120CustomerDialog'
import {
  EMPTY_SSM120_LOOKUPS,
  type CustomerRow,
  type ListResponse,
  type LookupsData,
} from '@/components/ssm120/types'

interface Ssm120CorporateTabProps {
  search: string
  statusFilter: string
  onTotalChange: (total: number) => void
  onExit: () => void
  onNotify: (type: 'success' | 'error', text: string) => void
}

const ITEMS_PER_PAGE = 10

export function Ssm120CorporateTab({
  search,
  statusFilter,
  onTotalChange,
  onExit,
  onNotify,
}: Ssm120CorporateTabProps) {
  const [lookups, setLookups] = useState<LookupsData>(EMPTY_SSM120_LOOKUPS)
  const [rows, setRows] = useState<CustomerRow[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [selectedIndex, setSelectedIndex] = useState(0)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editTarget, setEditTarget] = useState<CustomerRow | null>(null)

  const abortRef = useRef<AbortController | null>(null)
  const seqRef = useRef(0)

  useEffect(() => {
    fetch('/api/v1/ssm120/lookups')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setLookups(data)
      })
      .catch(() => {})
  }, [])

  // Reset to page 1 when parent search or status changes
  useEffect(() => {
    setPage(1)
    setSelectedIndex(0)
  }, [search, statusFilter])

  const fetchCorporate = useCallback(async (highlightCustNo?: string) => {
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller
    const seq = ++seqRef.current

    setLoading(true)
    try {
      const params = new URLSearchParams({
        page: String(page),
        page_size: String(ITEMS_PER_PAGE),
        sort: 'desc',
      })
      if (search.trim()) params.set('search', search.trim())
      if (statusFilter !== 'ALL') params.set('status', statusFilter)

      const res = await fetch(`/api/v1/ssm120/customers?${params.toString()}`, {
        signal: controller.signal,
      })
      if (!res.ok) throw new Error('โหลดข้อมูลลูกค้านิติบุคคลไม่สำเร็จ')
      const data: ListResponse<CustomerRow> = await res.json()
      if (seq !== seqRef.current) return
      const items = data.items || []
      setRows(items)
      setTotal(data.total || 0)
      onTotalChange(data.total || 0)
      if (highlightCustNo) {
        const idx = items.findIndex((r) => r.cust_no === highlightCustNo)
        setSelectedIndex(idx >= 0 ? idx : 0)
      } else {
        setSelectedIndex(0)
      }
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === 'AbortError') return
      onNotify('error', 'ไม่สามารถโหลดข้อมูลลูกค้านิติบุคคลได้')
    } finally {
      if (seq === seqRef.current) setLoading(false)
    }
  }, [page, search, statusFilter, onTotalChange, onNotify])

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchCorporate()
    }, 200)
    return () => {
      clearTimeout(timer)
      abortRef.current?.abort()
    }
  }, [fetchCorporate])

  const totalPages = Math.max(1, Math.ceil(total / ITEMS_PER_PAGE))

  const openAdd = useCallback(() => {
    setEditTarget(null)
    setDialogOpen(true)
  }, [])

  const openEdit = useCallback((row: CustomerRow) => {
    setEditTarget(row)
    setDialogOpen(true)
  }, [])

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (dialogOpen) return
      const target = e.target as HTMLElement | null
      const isTyping =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT'

      if (e.key === 'F1') {
        e.preventDefault()
        openAdd()
        return
      }
      if (e.key === 'F3') {
        e.preventDefault()
        onExit()
        return
      }
      if (isTyping) return

      if (e.key === 'ArrowDown') {
        e.preventDefault()
        setSelectedIndex((prev) => Math.min(Math.max(rows.length - 1, 0), prev + 1))
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        setSelectedIndex((prev) => Math.max(0, prev - 1))
      } else if (e.key === 'Enter' && rows[selectedIndex]) {
        e.preventDefault()
        openEdit(rows[selectedIndex])
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [dialogOpen, rows, selectedIndex, openAdd, openEdit, onExit])

  const handleSaved = (savedCode: string) => {
    onNotify('success', `บันทึกข้อมูลลูกค้านิติบุคคลรหัส ${savedCode} เรียบร้อย`)
    fetchCorporate(savedCode)
  }

  return (
    <>
      <div className="flex-1 min-h-0 overflow-auto bg-white dark:bg-slate-900">
        <table className="w-full text-left border-collapse">
          <thead className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800/95 border-b border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
            <tr>
              <th className="py-2 px-3 w-10 text-center">#</th>
              <th className="py-2 px-3 w-20 text-center">สถานะ</th>
              <th className="py-2 px-3 w-28">รหัสลูกค้า</th>
              <th className="py-2 px-3 min-w-[200px]">ชื่อลูกค้าภาษาไทย</th>
              <th className="py-2 px-3 min-w-[160px]">ชื่อภาษาอังกฤษ</th>
              <th className="py-2 px-3 w-36">เลขผู้เสียภาษี</th>
              <th className="py-2 px-3 w-20 text-center">สาขาที่</th>
              <th className="py-2 px-3 w-36">ประเภทลูกค้า</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {loading ? (
              <tr>
                <td colSpan={8} className="py-12 text-center text-slate-400">
                  <Loader2 className="w-5 h-5 animate-spin mx-auto mb-1.5 text-red-600" />
                  กำลังโหลดข้อมูลลูกค้านิติบุคคล...
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-12 text-center text-slate-400">
                  ไม่พบข้อมูลลูกค้านิติบุคคลตามเงื่อนไขที่ค้นหา
                </td>
              </tr>
            ) : (
              rows.map((c, idx) => {
                const isSelected = idx === selectedIndex
                const isActive = (c.status || 'A') === 'A'
                return (
                  <tr
                    key={c.cust_no}
                    onClick={() => setSelectedIndex(idx)}
                    onDoubleClick={() => openEdit(c)}
                    title="ดับเบิลคลิกเพื่อดูหรือแก้ไขข้อมูล"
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
                        (page - 1) * ITEMS_PER_PAGE + idx + 1
                      )}
                    </td>
                    <td className="py-2 px-3 text-center">
                      {isActive ? (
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
                      {c.cust_no}
                    </td>
                    <td className="py-2 px-3 font-semibold text-slate-900 dark:text-white">
                      {c.cust_name_th || '-'}
                    </td>
                    <td className="py-2 px-3 text-slate-600 dark:text-slate-400">
                      {c.cust_name_en || '-'}
                    </td>
                    <td className="py-2 px-3 font-mono text-slate-600 dark:text-slate-300">
                      {c.tax_id || '-'}
                    </td>
                    <td className="py-2 px-3 text-center font-mono text-slate-600 dark:text-slate-400">
                      {c.branch_no || '00000'}
                    </td>
                    <td className="py-2 px-3 text-slate-600 dark:text-slate-400">
                      {c.cust_type_name
                        ? `${c.cust_type} — ${c.cust_type_name}`
                        : c.cust_type || '-'}
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>

      <div className="shrink-0 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60">
        <div className="px-4 py-1.5 flex items-center justify-between text-[11px] text-slate-500 border-b border-slate-200/70 dark:border-slate-800">
          <div>
            ทั้งหมด <strong className="text-slate-700 dark:text-slate-200">{total.toLocaleString()}</strong> รายการ (แสดงหน้าละ {ITEMS_PER_PAGE} แถว)
          </div>
          <div className="flex items-center gap-1.5">
            <span>
              หน้า <strong className="text-slate-700 dark:text-slate-200">{page}</strong> / {totalPages}
            </span>
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => {
                setPage((p) => Math.max(1, p - 1))
                setSelectedIndex(0)
              }}
              className="h-6 w-6 inline-flex items-center justify-center rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => {
                setPage((p) => Math.min(totalPages, p + 1))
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
              onClick={openAdd}
              className="h-7 px-3 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded shadow-xs flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>+ เพิ่มลูกค้านิติบุคคล (F1)</span>
            </button>
            <button
              type="button"
              onClick={onExit}
              className="h-7 px-3 bg-white hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded border border-slate-300 dark:border-slate-700 flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>ออก (F3)</span>
            </button>
          </div>
        </div>
      </div>

      <Ssm120CustomerDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        editTarget={editTarget}
        lookups={lookups}
        onSuccess={handleSaved}
      />
    </>
  )
}
