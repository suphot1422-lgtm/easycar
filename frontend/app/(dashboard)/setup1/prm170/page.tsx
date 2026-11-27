"use client"

import React, { useCallback, useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import {
  ChevronLeft, ChevronRight, LogOut, Pencil, Plus, RefreshCw, Search, UserCheck,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { useNavigationGuard } from "@/lib/navigation-guard"
import { cn } from "@/lib/utils"
import { INITIAL_LOOKUPS, Prm170EmployeeRow, Prm170Lookups } from "./types"
import { Prm170FormModal } from "./Prm170FormModal"

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"
const PAGE_SIZE = 18

export default function PRM170Page() {
  const router = useRouter()
  const { clearGuard } = useNavigationGuard()

  const [lookups, setLookups] = useState<Prm170Lookups>(INITIAL_LOOKUPS)
  const [items, setItems] = useState<Prm170EmployeeRow[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [companyFilter, setCompanyFilter] = useState("99")
  const [deptFilter, setDeptFilter] = useState("ALL")
  const [statusFilter, setStatusFilter] = useState<"ALL" | "A" | "I">("ALL")
  const [page, setPage] = useState(1)
  const [selectedEmpNo, setSelectedEmpNo] = useState<number | null>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [editEmpNo, setEditEmpNo] = useState<number | null>(null)

  useEffect(() => {
    fetch(`${API}/api/v1/prm170/lookups`)
      .then((r) => r.json())
      .then((d) => { if (d && Array.isArray(d.companies)) setLookups(d) })
      .catch(() => {})
  }, [])

  const fetchEmployees = useCallback(async () => {
    setLoading(true)
    try {
      const p = new URLSearchParams({
        page: String(page),
        page_size: String(PAGE_SIZE),
        company_code: companyFilter,
        dept_code: deptFilter,
        status_filter: statusFilter,
      })
      if (search.trim()) p.set("search", search.trim())
      const res = await fetch(`${API}/api/v1/prm170/employees?${p.toString()}`)
      const data = await res.json().catch(() => ({}))
      if (res.ok) {
        setItems(data.items || [])
        setTotal(Number(data.total || 0))
      }
    } catch {
      // ignore network error
    } finally {
      setLoading(false)
    }
  }, [page, companyFilter, deptFilter, statusFilter, search])

  useEffect(() => {
    fetchEmployees()
  }, [fetchEmployees])

  const handleOpenNew = useCallback(() => {
    setEditEmpNo(null)
    setModalOpen(true)
  }, [])

  const handleOpenEdit = useCallback((empNo: number) => {
    setSelectedEmpNo(empNo)
    setEditEmpNo(empNo)
    setModalOpen(true)
  }, [])

  const handleExit = useCallback(() => {
    clearGuard()
    router.replace("/setup1")
  }, [clearGuard, router])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (modalOpen) return
      if (e.key === "F1") {
        e.preventDefault()
        handleOpenNew()
      } else if (e.key === "F3") {
        e.preventDefault()
        handleExit()
      } else if (e.key === "F5") {
        e.preventDefault()
        if (selectedEmpNo !== null) handleOpenEdit(selectedEmpNo)
        else fetchEmployees()
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [modalOpen, selectedEmpNo, handleOpenNew, handleOpenEdit, handleExit, fetchEmployees])

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden text-xs rounded-lg border border-border shadow-xs">
      {/* หัวหน้าจอ (ห้ามวางปุ่มบนหัวหน้าจอด้านบน) */}
      <div className="bg-card border-b border-border px-4 py-2.5 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
            <UserCheck className="w-4 h-4" />
          </div>
          <div>
            <h1 className="text-sm font-bold text-slate-900 dark:text-white leading-tight">
              รหัสและข้อมูลพนักงานขาย
            </h1>
            <p className="text-[11px] text-slate-500">
              จัดการทะเบียนประวัติพนักงานขาย สังกัดแผนก ตำแหน่ง บัญชีธนาคาร บัตรประจำตัว และเงื่อนไขการทำงาน
            </p>
          </div>
        </div>
        <span className="text-[11px] text-slate-500">
          ดับเบิลคลิกที่แถวเพื่อแก้ไข · ทั้งหมด <strong className="font-mono text-slate-800 dark:text-slate-200">{total}</strong> รายการ
        </span>
      </div>

      {/* แถบค้นหาและตัวกรอง */}
      <div className="bg-slate-50/70 dark:bg-slate-900/40 border-b border-border px-4 py-2 flex flex-wrap items-center gap-2 shrink-0">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <Input
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1) }}
            placeholder="ค้นหารหัสพนักงาน, ชื่อ-นามสกุล, เบอร์โทร..."
            className="h-7 pl-8 text-xs bg-white dark:bg-slate-900"
          />
        </div>

        <select
          value={companyFilter}
          onChange={(e) => { setCompanyFilter(e.target.value); setPage(1) }}
          className="h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
        >
          <option value="ALL">ทุกบริษัท</option>
          {lookups.companies.map((c) => (
            <option key={c.code} value={c.code}>{c.code} — {c.name}</option>
          ))}
        </select>

        <select
          value={deptFilter}
          onChange={(e) => { setDeptFilter(e.target.value); setPage(1) }}
          className="h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
        >
          <option value="ALL">ทุกแผนก</option>
          {lookups.departments.map((d) => (
            <option key={d.code} value={d.code}>{d.code} — {d.name}</option>
          ))}
        </select>

        <div className="flex items-center gap-1 bg-white dark:bg-slate-900 p-0.5 rounded border border-slate-200 dark:border-slate-700">
          {([["ALL", "ทั้งหมด"], ["A", "ปกติ"], ["I", "ยกเลิก"]] as const).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => { setStatusFilter(val); setPage(1) }}
              className={cn(
                "px-2.5 py-0.5 rounded text-[11px] font-semibold transition-colors cursor-pointer",
                statusFilter === val
                  ? "bg-indigo-600 text-white"
                  : "text-slate-600 dark:text-slate-400 hover:bg-slate-100"
              )}
            >
              {label}
            </button>
          ))}
        </div>

        <Button type="button" size="sm" variant="outline" onClick={fetchEmployees} className="h-7 px-2.5 text-xs gap-1 bg-white dark:bg-slate-900">
          <RefreshCw className={cn("w-3 h-3", loading && "animate-spin")} /> รีเฟรช
        </Button>
      </div>

      {/* ตารางรายชื่อพนักงาน */}
      <div className="flex-1 min-h-0 overflow-auto bg-card">
        <Table>
          <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700">
            <TableRow className="text-[11px] text-slate-700 dark:text-slate-300 font-semibold divide-x divide-slate-200 dark:divide-slate-700">
              <TableHead className="w-12 text-center px-1.5 py-1.5">#</TableHead>
              <TableHead className="w-24 text-center px-2 py-1.5">สถานะ</TableHead>
              <TableHead className="w-28 text-center px-2 py-1.5">รหัสพนักงาน</TableHead>
              <TableHead className="min-w-[200px] px-2 py-1.5">ชื่อ - นามสกุล</TableHead>
              <TableHead className="w-20 text-center px-2 py-1.5">แผนก</TableHead>
              <TableHead className="min-w-[160px] px-2 py-1.5">ตำแหน่ง</TableHead>
              <TableHead className="w-32 text-center px-2 py-1.5">เบอร์โทรศัพท์</TableHead>
              <TableHead className="w-28 text-center px-2 py-1.5">วันที่เริ่มงาน</TableHead>
              <TableHead className="w-20 text-center px-2 py-1.5">จัดการ</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className="text-xs divide-y divide-slate-200 dark:divide-slate-800">
            {loading ? (
              <TableRow>
                <TableCell colSpan={9} className="text-center py-12 text-slate-400">
                  กำลังโหลดรายชื่อพนักงาน...
                </TableCell>
              </TableRow>
            ) : items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={9} className="text-center py-12 text-slate-400">
                  ไม่พบข้อมูลพนักงานตามเงื่อนไขที่ค้นหา
                </TableCell>
              </TableRow>
            ) : (
              items.map((emp, idx) => {
                const isInactive = emp.status === "I"
                const isSelected = selectedEmpNo === emp.emp_no
                return (
                  <TableRow
                    key={emp.emp_no}
                    onClick={() => setSelectedEmpNo(emp.emp_no)}
                    onDoubleClick={() => handleOpenEdit(emp.emp_no)}
                    className={cn(
                      "divide-x divide-slate-100 dark:divide-slate-800/60 cursor-pointer transition-colors",
                      isSelected ? "bg-indigo-50/70 dark:bg-indigo-950/40" : "hover:bg-slate-50/70 dark:hover:bg-slate-900/50"
                    )}
                  >
                    <TableCell className="text-center font-mono text-slate-500 py-1.5 px-1.5">
                      {(page - 1) * PAGE_SIZE + idx + 1}
                    </TableCell>
                    <TableCell className="text-center py-1.5 px-2">
                      {isInactive ? (
                        <span className="bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-400 font-medium px-2 py-0.5 rounded-full border text-[11px]">
                          ยกเลิก
                        </span>
                      ) : (
                        <span className="bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400 font-medium px-2 py-0.5 rounded-full border text-[11px]">
                          ปกติ
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="text-center font-mono font-bold text-indigo-700 dark:text-indigo-400 py-1.5 px-2">
                      {emp.emp_code}
                    </TableCell>
                    <TableCell className="font-semibold text-slate-900 dark:text-slate-100 py-1.5 px-2">
                      {emp.full_name}
                    </TableCell>
                    <TableCell className="text-center font-mono py-1.5 px-2">{emp.dept_code || "—"}</TableCell>
                    <TableCell className="text-slate-700 dark:text-slate-300 py-1.5 px-2">
                      {emp.position_code ? `${emp.position_code} — ${emp.position_name}` : "—"}
                    </TableCell>
                    <TableCell className="text-center font-mono py-1.5 px-2">{emp.phone || "—"}</TableCell>
                    <TableCell className="text-center font-mono py-1.5 px-2">{emp.hire_date || "—"}</TableCell>
                    <TableCell className="text-center py-1 px-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={(e) => { e.stopPropagation(); handleOpenEdit(emp.emp_no) }}
                        className="h-6 px-2 text-[11px] text-indigo-600 hover:bg-indigo-50 gap-1"
                      >
                        <Pencil className="w-3 h-3" /> แก้ไข
                      </Button>
                    </TableCell>
                  </TableRow>
                )
              })
            )}
          </TableBody>
        </Table>
      </div>

      {/* แถบด้านล่าง: แบ่งหน้า + ปุ่มเพิ่มพนักงาน (F1) + ออก (F3) */}
      <div className="bg-card border-t border-border px-4 py-2 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
          <span>แสดงหน้า <strong>{page}</strong> / {totalPages} (ทั้งหมด {total} รายการ)</span>
          <div className="flex items-center gap-1">
            <Button type="button" size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="h-7 px-2 text-xs">
              <ChevronLeft className="w-3.5 h-3.5" /> ก่อนหน้า
            </Button>
            <Button type="button" size="sm" variant="outline" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} className="h-7 px-2 text-xs">
              ถัดไป <ChevronRight className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button type="button" size="sm" onClick={handleOpenNew} className="h-8 text-xs bg-indigo-600 hover:bg-indigo-700 text-white gap-1.5 shadow-sm">
            <Plus className="w-3.5 h-3.5" /> เพิ่มพนักงาน (F1)
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={handleExit} className="h-8 text-xs gap-1.5">
            <LogOut className="w-3.5 h-3.5" /> ออก (F3)
          </Button>
        </div>
      </div>

      <Prm170FormModal
        open={modalOpen}
        onOpenChange={setModalOpen}
        editEmpNo={editEmpNo}
        lookups={lookups}
        onSaved={(savedEmpNo) => {
          setSelectedEmpNo(savedEmpNo)
          fetchEmployees()
        }}
      />
    </div>
  )
}
