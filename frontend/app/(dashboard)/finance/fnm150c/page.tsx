"use client"

import { useState, useEffect, useCallback, useMemo } from "react"
import { useRouter } from "next/navigation"
import { useNavigationGuard } from "@/lib/navigation-guard"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  Plus,
  Edit2,
  Trash2,
  RefreshCw,
  LogOut,
  Search,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  PieChart,
  Save,
} from "lucide-react"
import { FnConfirmModal } from "../components/FnConfirmModal"
import { AccountLookupModal, AccountLookupItem } from "../components/AccountLookupModal"
import { OrgLookupModal, OrgLookupItem } from "../components/OrgLookupModal"

interface AllocationItem {
  account_code: string
  account_name: string
  from_org: string
  from_org_name: string
  to_org: string
  to_org_name: string
  dept_code: string
  dept_name: string
  percent: number
  status: string
}

interface CompanyItem {
  code: string
  name: string
}

const PAGE_SIZE = 10

export default function FNM150CPage() {
  const router = useRouter()
  const { clearGuard } = useNavigationGuard()
  const [companies, setCompanies] = useState<CompanyItem[]>([])
  const [companyCode, setCompanyCode] = useState("99")
  const [allocations, setAllocations] = useState<AllocationItem[]>([])
  const [totalPercent, setTotalPercent] = useState<number>(0)
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)

  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [warnMsg, setWarnMsg] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  const [modalOpen, setModalOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<AllocationItem | null>(null)
  const [accountCode, setAccountCode] = useState("")
  const [accountName, setAccountName] = useState("")
  const [fromOrg, setFromOrg] = useState("")
  const [fromOrgName, setFromOrgName] = useState("")
  const [toOrg, setToOrg] = useState("")
  const [toOrgName, setToOrgName] = useState("")
  const [percent, setPercent] = useState<number>(0)
  const [status, setStatus] = useState("A")
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const [accLookupOpen, setAccLookupOpen] = useState(false)
  const [orgLookupOpen, setOrgLookupOpen] = useState(false)
  const [orgLookupTarget, setOrgLookupTarget] = useState<"FROM" | "TO">("TO")

  const [deleteTarget, setDeleteTarget] = useState<AllocationItem | null>(null)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    const loadCompanies = async () => {
      try {
        const res = await fetch("/api/v1/finance/companies")
        if (res.ok) {
          const list = await res.json()
          if (Array.isArray(list) && list.length > 0) setCompanies(list)
        }
      } catch {
        // handled downstream
      }
    }
    loadCompanies()
  }, [])

  const fetchData = useCallback(async () => {
    setLoading(true)
    setErrorMsg(null)
    try {
      const res = await fetch(`/api/v1/finance/setup/allocations?company_code=${encodeURIComponent(companyCode)}`)
      if (!res.ok) throw new Error("ไม่สามารถโหลดข้อมูลสัดส่วนปันส่วนได้")
      const json = await res.json()
      setAllocations(json.allocations || [])
      setTotalPercent(json.total_percent ?? 0)
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการโหลดข้อมูล")
      setAllocations([])
    } finally {
      setLoading(false)
    }
  }, [companyCode])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  const filteredAllocations = useMemo(() => {
    if (!search.trim()) return allocations
    const q = search.toLowerCase().trim()
    return allocations.filter(
      (it) =>
        (it.account_code || "").toLowerCase().includes(q) ||
        (it.account_name || "").toLowerCase().includes(q) ||
        (it.from_org || "").toLowerCase().includes(q) ||
        (it.to_org || "").toLowerCase().includes(q) ||
        (it.to_org_name || "").toLowerCase().includes(q)
    )
  }, [allocations, search])

  const totalPages = Math.max(1, Math.ceil(filteredAllocations.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const paginatedItems = useMemo(
    () => filteredAllocations.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filteredAllocations, safePage]
  )

  const handleOpenAdd = useCallback(() => {
    setEditingItem(null)
    setAccountCode("")
    setAccountName("")
    setFromOrg(`${companyCode}0000`)
    setFromOrgName("สำนักงานใหญ่ / ส่วนกลาง")
    setToOrg("")
    setToOrgName("")
    setPercent(0)
    setStatus("A")
    setFormError(null)
    setModalOpen(true)
  }, [companyCode])

  const handleOpenEdit = useCallback((item: AllocationItem) => {
    setEditingItem(item)
    setAccountCode(item.account_code || "")
    setAccountName(item.account_name || "")
    setFromOrg(item.from_org || "")
    setFromOrgName(item.from_org_name || "")
    setToOrg(item.to_org || item.dept_code || "")
    setToOrgName(item.to_org_name || item.dept_name || "")
    setPercent(item.percent ?? 0)
    setStatus(item.status || "A")
    setFormError(null)
    setModalOpen(true)
  }, [])

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (modalOpen || accLookupOpen || orgLookupOpen || deleteTarget) return
      if (e.key === "F3") {
        e.preventDefault()
        clearGuard()
        router.push("/finance")
      } else if (e.key === "F1") {
        e.preventDefault()
        handleOpenAdd()
      } else if (e.key === "F5") {
        e.preventDefault()
        fetchData()
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [router, modalOpen, accLookupOpen, orgLookupOpen, deleteTarget, handleOpenAdd, fetchData])

  const handleSelectAccount = (acc: AccountLookupItem) => {
    setAccountCode(acc.account_code)
    setAccountName(acc.account_name)
  }

  const handleSelectOrg = (org: OrgLookupItem) => {
    const cleanPfx = (org.prefix_code || "").padEnd(6, "0").slice(0, 6)
    const cmp = (org.company_code || companyCode || "99").padStart(2, "0").slice(0, 2)
    const org8 = `${cmp}${cleanPfx}`
    const orgLabel = org.name_th || org.name_en || ""
    if (orgLookupTarget === "FROM") {
      setFromOrg(org8)
      setFromOrgName(orgLabel)
    } else {
      setToOrg(org8)
      setToOrgName(orgLabel)
    }
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!accountCode.trim()) {
      setFormError("กรุณาระบุรหัสบัญชีที่ต้องการปันส่วน")
      return
    }
    if (!toOrg.trim()) {
      setFormError("กรุณาระบุรหัสหน่วยงานปลายทาง")
      return
    }
    if (percent < 0 || percent > 100) {
      setFormError("สัดส่วนปันส่วน (%) ต้องอยู่ระหว่าง 0.00 ถึง 100.00")
      return
    }
    setSaving(true)
    setFormError(null)
    setWarnMsg(null)
    try {
      const res = await fetch(`/api/v1/finance/setup/allocations?company_code=${encodeURIComponent(companyCode)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company_code: companyCode,
          account_code: accountCode.trim(),
          from_org: fromOrg.trim() || `${companyCode}0000`,
          to_org: toOrg.trim(),
          dept_code: toOrg.trim(),
          percent: Number(percent),
          status,
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json.detail || json.message || "ไม่สามารถบันทึกข้อมูลการปันส่วนได้")
      setSuccessMsg(json.message || "บันทึกสัดส่วนปันส่วนเรียบร้อยแล้ว")
      setTimeout(() => setSuccessMsg(null), 3500)
      if (json.warning) setWarnMsg(json.warning)
      setModalOpen(false)
      fetchData()
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการบันทึก")
    } finally {
      setSaving(false)
    }
  }

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    setErrorMsg(null)
    try {
      const params = new URLSearchParams({
        to_org: deleteTarget.to_org || deleteTarget.dept_code,
        account_code: deleteTarget.account_code,
        from_org: deleteTarget.from_org,
      })
      const res = await fetch(`/api/v1/finance/setup/allocations?${params.toString()}`, {
        method: "DELETE",
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json.detail || "ไม่สามารถลบรายการปันส่วนได้")
      setSuccessMsg(json.message || "ลบรายการปันส่วนเรียบร้อยแล้ว")
      setTimeout(() => setSuccessMsg(null), 3500)
      setDeleteTarget(null)
      fetchData()
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการลบรายการ")
      setDeleteTarget(null)
    } finally {
      setDeleting(false)
    }
  }

  const isBalanced = Math.abs(totalPercent - 100.0) < 0.01

  return (
    <div className="flex flex-col h-[calc(100vh-4rem)] overflow-hidden bg-slate-50 dark:bg-slate-950">
      {/* Clean Thai Header */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2.5 shrink-0 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h1 className="text-sm font-bold text-slate-900 dark:text-slate-100 leading-tight">
              บันทึก % การปันส่วนของรายได้และค่าใช้จ่าย
            </h1>
            <p className="text-[11px] text-slate-500 mt-0.5">
              กำหนดสัดส่วนการปันส่วนบัญชีระหว่างหน่วยงานต้นทางและหน่วยงานปลายทาง
            </p>
          </div>
          <div className="flex items-center gap-2">
            {successMsg && (
              <Badge className="bg-emerald-50 text-emerald-700 border border-emerald-300 text-xs font-medium">
                <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
                {successMsg}
              </Badge>
            )}
            <Badge
              className={`text-xs font-mono font-bold ${
                isBalanced
                  ? "bg-emerald-100 text-emerald-800 border-emerald-300"
                  : "bg-amber-100 text-amber-800 border-amber-300"
              }`}
            >
              สัดส่วนรวม: {totalPercent.toFixed(2)}%
            </Badge>
          </div>
        </div>
      </div>

      {/* Inline Horizontal Filter Bar */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2 shrink-0 space-y-1.5">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
          <div className="md:col-span-5 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
              บริษัท
            </label>
            <select
              value={companyCode}
              onChange={(e) => {
                setCompanyCode(e.target.value)
                setPage(1)
              }}
              className="h-7 flex-1 min-w-0 text-xs border border-slate-300 dark:border-slate-700 rounded px-2 bg-white dark:bg-slate-950 font-medium"
            >
              {companies.length === 0 ? (
                <option value="99">99 — บริษัท ระยองอีซูซุเซลส์ จำกัด</option>
              ) : (
                companies.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} — {c.name}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="md:col-span-4 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
              ค้นหารายการ
            </label>
            <div className="relative flex-1 min-w-0">
              <Search className="absolute left-2.5 top-1.5 h-3.5 w-3.5 text-slate-400" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setPage(1)
                }}
                placeholder="รหัสบัญชี หรือรหัส/ชื่อหน่วยงาน..."
                className="h-7 pl-8 text-xs bg-white dark:bg-slate-950"
              />
            </div>
          </div>

          <div className="md:col-span-3 flex items-center justify-end text-xs">
            {isBalanced ? (
              <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                <CheckCircle2 className="h-3.5 w-3.5" /> ครบถ้วน 100.00%
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-amber-700 font-semibold">
                <AlertTriangle className="h-3.5 w-3.5" /> ต่างจาก 100% อยู่ {(100.0 - totalPercent).toFixed(2)}%
              </span>
            )}
          </div>
        </div>

        {errorMsg && (
          <div className="rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs text-rose-700 font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {warnMsg && (
          <div className="rounded border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs text-amber-800 font-semibold flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>{warnMsg}</span>
          </div>
        )}
      </div>

      {/* Table & Pagination Area */}
      <div className="flex-1 min-h-0 flex flex-col p-3 gap-2">
        <div className="flex items-center justify-between text-[11px] text-slate-500 px-1 shrink-0">
          <span>รายการกำหนดสัดส่วนปันส่วน (ดับเบิลคลิกที่แถวเพื่อแก้ไขข้อมูล)</span>
          <span className="font-mono">ทั้งหมด {filteredAllocations.length} รายการ</span>
        </div>

        <div className="flex-1 min-h-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md overflow-auto shadow-sm">
          <Table className="w-full text-xs border-collapse">
            <TableHeader className="bg-slate-100 dark:bg-slate-800 sticky top-0 z-10">
              <TableRow className="h-8 border-b border-slate-200 dark:border-slate-700">
                <TableHead className="w-32 text-[11px] font-bold text-slate-700 dark:text-slate-200 py-1">รหัสบัญชี</TableHead>
                <TableHead className="text-[11px] font-bold text-slate-700 dark:text-slate-200 py-1">ชื่อบัญชี</TableHead>
                <TableHead className="w-36 text-[11px] font-bold text-slate-700 dark:text-slate-200 py-1">หน่วยงานต้นทาง</TableHead>
                <TableHead className="w-40 text-[11px] font-bold text-slate-700 dark:text-slate-200 py-1">หน่วยงานปลายทาง</TableHead>
                <TableHead className="w-24 text-right text-[11px] font-bold text-slate-700 dark:text-slate-200 py-1">สัดส่วน %</TableHead>
                <TableHead className="w-20 text-center text-[11px] font-bold text-slate-700 dark:text-slate-200 py-1">สถานะ</TableHead>
                <TableHead className="w-20 text-center text-[11px] font-bold text-slate-700 dark:text-slate-200 py-1">จัดการ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={7} className="h-40 text-center text-xs text-slate-400">
                    <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-blue-500" />
                    กำลังโหลดข้อมูลปันส่วน...
                  </TableCell>
                </TableRow>
              ) : paginatedItems.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="h-32 text-center text-xs text-slate-400">
                    ไม่พบข้อมูลรายการปันส่วน กดปุ่ม &quot;เพิ่มรายการปันส่วน (F1)&quot; ด้านล่าง
                  </TableCell>
                </TableRow>
              ) : (
                paginatedItems.map((item, idx) => (
                  <TableRow
                    key={`${item.account_code}-${item.from_org}-${item.to_org}-${idx}`}
                    onDoubleClick={() => handleOpenEdit(item)}
                    className="h-8 cursor-pointer text-xs border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900"
                  >
                    <TableCell className="font-mono font-bold text-red-700 py-1">{item.account_code}</TableCell>
                    <TableCell className="py-1 text-slate-700 dark:text-slate-300 truncate max-w-[180px]">
                      {item.account_name || "-"}
                    </TableCell>
                    <TableCell className="py-1">
                      <div className="font-mono text-[11px] font-semibold text-slate-700">{item.from_org}</div>
                      <div className="text-[10px] text-slate-500 truncate max-w-[130px]">{item.from_org_name || ""}</div>
                    </TableCell>
                    <TableCell className="py-1">
                      <div className="font-mono text-[11px] font-bold text-blue-700">{item.to_org || item.dept_code}</div>
                      <div className="text-[10px] text-slate-500 truncate max-w-[150px]">{item.to_org_name || item.dept_name || ""}</div>
                    </TableCell>
                    <TableCell className="text-right font-mono font-bold text-slate-900 dark:text-slate-100 py-1">
                      {(item.percent ?? 0).toFixed(2)}%
                    </TableCell>
                    <TableCell className="text-center py-1">
                      <Badge className={`text-[10px] ${item.status === "A" ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600"}`}>
                        {item.status === "A" ? "ใช้งาน" : "ยกเลิก"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-center py-1">
                      <div className="flex items-center justify-center gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation()
                            handleOpenEdit(item)
                          }}
                          className="h-6 w-6 p-0 text-slate-600 hover:text-blue-600"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation()
                            setDeleteTarget(item)
                          }}
                          className="h-6 w-6 p-0 text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        {/* Pagination Bar */}
        <div className="flex items-center justify-between px-2 py-1 text-xs text-slate-600 dark:text-slate-400 shrink-0">
          <span>
            แสดง {filteredAllocations.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1} ถึง{" "}
            {Math.min(safePage * PAGE_SIZE, filteredAllocations.length)} จากทั้งหมด {filteredAllocations.length} รายการ
          </span>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="h-7 px-2 text-xs"
            >
              <ChevronLeft className="h-3.5 w-3.5 mr-0.5" /> ก่อนหน้า
            </Button>
            <span className="font-mono text-[11px] px-1">
              หน้า {safePage} / {totalPages}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="h-7 px-2 text-xs"
            >
              ถัดไป <ChevronRight className="h-3.5 w-3.5 ml-0.5" />
            </Button>
          </div>
        </div>
      </div>

      {/* Single-Row Sticky Footer */}
      <div className="bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 px-3 py-1.5 overflow-x-auto whitespace-nowrap shrink-0 shadow-md">
        <div className="flex items-center gap-1.5 shrink-0">
          <Button
            type="button"
            size="sm"
            onClick={handleOpenAdd}
            className="h-7 px-3 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white"
          >
            <Plus className="h-3.5 w-3.5 mr-1" />
            เพิ่มรายการปันส่วน (F1)
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={fetchData}
            disabled={loading}
            className="h-7 px-2.5 text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 mr-1 ${loading ? "animate-spin" : ""}`} />
            รีเฟรช (F5)
          </Button>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => { clearGuard(); router.push("/finance") }}
          className="h-7 px-3 text-xs font-semibold bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100 shrink-0"
        >
          <LogOut className="h-3.5 w-3.5 mr-1" />
          ออก (F3)
        </Button>
      </div>

      {/* Add/Edit Dialog */}
      <Dialog open={modalOpen} onOpenChange={(next) => !saving && setModalOpen(next)}>
        <DialogContent
          showClose={false}
          className="max-w-2xl max-h-[90vh] flex flex-col p-0 gap-0 overflow-hidden bg-white dark:bg-slate-950"
        >
          <DialogHeader className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-900 text-white shrink-0">
            <DialogTitle className="text-sm font-bold text-white flex items-center gap-2">
              <PieChart className="h-4 w-4 text-blue-400" />
              <span>{editingItem ? "แก้ไขสัดส่วนปันส่วน" : "เพิ่มรายการปันส่วนใหม่"}</span>
            </DialogTitle>
            <DialogDescription className="text-[11px] text-slate-300 mt-0.5">
              กำหนดรหัสบัญชี หน่วยงานต้นทาง หน่วยงานปลายทาง และสัดส่วน (%)
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSave} className="flex flex-col flex-1 min-h-0">
            <div className="flex-1 min-h-0 overflow-auto p-4 space-y-2.5">
              {formError && (
                <div className="rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs text-rose-700 font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
                <div className="md:col-span-7 flex items-center gap-2 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap w-28">
                    รหัสบัญชี
                  </label>
                  <Input
                    value={accountCode}
                    disabled={!!editingItem}
                    onChange={(e) => setAccountCode(e.target.value)}
                    placeholder="เช่น 9-1-01-001"
                    className="h-7 flex-1 min-w-0 text-xs font-mono font-bold text-red-700"
                  />
                  {!editingItem && (
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => setAccLookupOpen(true)}
                      className="h-7 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white shrink-0"
                    >
                      <Search className="h-3.5 w-3.5 mr-1" />
                      ค้นหา
                    </Button>
                  )}
                </div>
                <div className="md:col-span-5 text-xs text-slate-600 truncate px-2 py-1 bg-slate-50 rounded border border-slate-200 h-7 flex items-center">
                  {accountName || "—"}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
                <div className="md:col-span-7 flex items-center gap-2 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap w-28">
                    หน่วยงานต้นทาง
                  </label>
                  <Input
                    value={fromOrg}
                    disabled={!!editingItem}
                    onChange={(e) => setFromOrg(e.target.value)}
                    maxLength={8}
                    placeholder={`${companyCode}0000`}
                    className="h-7 flex-1 min-w-0 text-xs font-mono"
                  />
                  {!editingItem && (
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => {
                        setOrgLookupTarget("FROM")
                        setOrgLookupOpen(true)
                      }}
                      className="h-7 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white shrink-0"
                    >
                      <Search className="h-3.5 w-3.5 mr-1" />
                      ค้นหา
                    </Button>
                  )}
                </div>
                <div className="md:col-span-5 text-xs text-slate-600 truncate px-2 py-1 bg-slate-50 rounded border border-slate-200 h-7 flex items-center">
                  {fromOrgName || "—"}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
                <div className="md:col-span-7 flex items-center gap-2 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap w-28">
                    หน่วยงานปลายทาง
                  </label>
                  <Input
                    value={toOrg}
                    disabled={!!editingItem}
                    onChange={(e) => setToOrg(e.target.value)}
                    maxLength={8}
                    placeholder="รหัสหน่วยงานปลายทาง"
                    className="h-7 flex-1 min-w-0 text-xs font-mono font-bold text-blue-700"
                  />
                  {!editingItem && (
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => {
                        setOrgLookupTarget("TO")
                        setOrgLookupOpen(true)
                      }}
                      className="h-7 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white shrink-0"
                    >
                      <Search className="h-3.5 w-3.5 mr-1" />
                      ค้นหา
                    </Button>
                  )}
                </div>
                <div className="md:col-span-5 text-xs text-slate-600 truncate px-2 py-1 bg-slate-50 rounded border border-slate-200 h-7 flex items-center">
                  {toOrgName || "—"}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
                <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap w-28">
                    สัดส่วนปันส่วน (%)
                  </label>
                  <Input
                    type="number"
                    step="0.01"
                    min={0}
                    max={100}
                    value={percent}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => setPercent(parseFloat(e.target.value) || 0)}
                    className="h-7 flex-1 min-w-0 text-xs font-mono font-bold text-right"
                  />
                </div>

                <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">
                    สถานะ
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                    className="h-7 flex-1 min-w-0 text-xs border border-slate-300 rounded px-2 bg-white"
                  >
                    <option value="A">A — ใช้งาน (นำไปคำนวณ)</option>
                    <option value="I">I — ยกเลิก (ระงับชั่วคราว)</option>
                  </select>
                </div>
              </div>
            </div>

            <DialogFooter className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex flex-row items-center justify-end gap-2 shrink-0">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={saving}
                onClick={() => setModalOpen(false)}
                className="h-7 px-3 text-xs font-semibold"
              >
                ยกเลิก (Esc)
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={saving}
                className="h-7 px-4 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white"
              >
                {saving ? <RefreshCw className="h-3.5 w-3.5 mr-1 animate-spin" /> : <Save className="h-3.5 w-3.5 mr-1" />}
                บันทึกข้อมูล
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AccountLookupModal
        open={accLookupOpen}
        onOpenChange={setAccLookupOpen}
        onSelect={handleSelectAccount}
        companyCode={companyCode}
      />

      <OrgLookupModal
        open={orgLookupOpen}
        onOpenChange={setOrgLookupOpen}
        onSelect={handleSelectOrg}
        companyCode={companyCode}
      />

      <FnConfirmModal
        open={!!deleteTarget}
        onOpenChange={(next) => !next && setDeleteTarget(null)}
        title="ยืนยันการลบรายการปันส่วน"
        description={`ต้องการลบรายการปันส่วนบัญชี ${deleteTarget?.account_code ?? ""} ไปยังหน่วยงาน ${deleteTarget?.to_org || deleteTarget?.dept_code || ""} (${deleteTarget?.percent ?? 0}%) ใช่หรือไม่?`}
        confirmLabel="ยืนยันการลบ"
        loading={deleting}
        onConfirm={handleConfirmDelete}
      />
    </div>
  )
}
