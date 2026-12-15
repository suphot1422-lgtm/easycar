"use client"

import React, { useEffect, useMemo, useState } from "react"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { AlertCircle, CheckCircle2, FolderPlus, Layers, List, Search } from "lucide-react"
import { cn, as400SortCompare } from "@/lib/utils"
import {
  ERROR_INPUT_CLASS,
  extractApiError,
  GL_API_BASE,
} from "../_shared/glUtils"
import { GlStatusBadge } from "../_shared/GlStatusBadge"
import {
  Glm110CategoryForm,
  Glm110CategoryItem,
  Glm110CodeItem,
  Glm110DetailForm,
  Glm110ModalTab,
} from "./types"

const LBL =
  "text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap"
const LOCKED_INPUT_CLASS =
  "text-red-700 dark:text-red-400 font-bold bg-slate-50 dark:bg-slate-800/60 opacity-100 disabled:opacity-100 disabled:text-red-700 dark:disabled:text-red-400 [&:disabled]:[-webkit-text-fill-color:currentColor]"

function formatVal1(raw: unknown): string {
  if (raw === null || raw === undefined || String(raw).trim() === "") return "0"
  const n = Number(raw)
  return Number.isNaN(n) ? "0" : String(Math.trunc(n))
}

function formatVal2(raw: unknown): string {
  if (raw === null || raw === undefined || String(raw).trim() === "") return "0.0000"
  const n = Number(raw)
  return Number.isNaN(n) ? "0.0000" : n.toFixed(4)
}

interface Glm110FormModalProps {
  open: boolean
  onOpenChange: (o: boolean) => void
  initialTab: Glm110ModalTab
  editItem: Glm110CodeItem | null
  defaultCodeId: string
  categories: Glm110CategoryItem[]
  onSavedDetail: (savedKey: string, isEdit: boolean, msg: string) => void
  onSavedCategory: (savedCodeId: string, msg: string) => void
}

export function Glm110FormModal({
  open,
  onOpenChange,
  initialTab,
  editItem,
  defaultCodeId,
  categories,
  onSavedDetail,
  onSavedCategory,
}: Glm110FormModalProps) {
  const [activeTab, setActiveTab] = useState<Glm110ModalTab>(initialTab)
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [catSuccess, setCatSuccess] = useState<string | null>(null)
  const [errorFields, setErrorFields] = useState<Record<string, boolean>>({})

  const isEditDetail = Boolean(editItem)

  const [detailForm, setDetailForm] = useState<Glm110DetailForm>({
    code_id: "",
    code_no: "",
    thai_name: "",
    eng_name: "",
    short_name: "",
    val1: "0",
    val2: "0.0000",
    status: "A",
  })

  const [catSearch, setCatSearch] = useState("")
  const [isEditCat, setIsEditCat] = useState(false)
  const [catForm, setCatForm] = useState<Glm110CategoryForm>({
    code_id: "",
    thai_name: "",
    eng_name: "",
    short_name: "",
    status: "A",
  })

  useEffect(() => {
    if (!open) return
    setActiveTab(initialTab)
    setFormError(null)
    setCatSuccess(null)
    setErrorFields({})
    setCatSearch("")

    if (editItem) {
      setDetailForm({
        code_id: (editItem.code_id || "").trim(),
        code_no: (editItem.code_no || "").trim(),
        thai_name: editItem.thai_name || "",
        eng_name: editItem.eng_name || "",
        short_name: editItem.short_name || "",
        val1: formatVal1(editItem.val1),
        val2: formatVal2(editItem.val2),
        status: (editItem.status || "A").trim().toUpperCase() === "I" ? "I" : "A",
      })
    } else {
      setDetailForm({
        code_id: defaultCodeId || categories[0]?.code_id || "",
        code_no: "",
        thai_name: "",
        eng_name: "",
        short_name: "",
        val1: "0",
        val2: "0.0000",
        status: "A",
      })
    }

    setIsEditCat(false)
    setCatForm({
      code_id: "",
      thai_name: "",
      eng_name: "",
      short_name: "",
      status: "A",
    })
  }, [open, initialTab, editItem, defaultCodeId, categories])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F12" || e.key === "Escape") {
        e.preventDefault()
        onOpenChange(false)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open, onOpenChange])

  const clearFieldError = (field: string) => {
    setErrorFields((prev) => {
      if (!prev[field]) return prev
      const next = { ...prev }
      delete next[field]
      return next
    })
    if (formError) setFormError(null)
  }

  const sortedCategories = useMemo(() => {
    const q = catSearch.trim().toLowerCase()
    return [...categories]
      .filter((c) => {
        if (!q) return true
        return (
          c.code_id.toLowerCase().includes(q) ||
          (c.thai_name || "").toLowerCase().includes(q) ||
          (c.eng_name || "").toLowerCase().includes(q)
        )
      })
      .sort((a, b) => as400SortCompare(a.code_id, b.code_id))
  }, [categories, catSearch])

  const handleSelectCat = (cat: Glm110CategoryItem) => {
    setIsEditCat(true)
    setFormError(null)
    setCatSuccess(null)
    setErrorFields({})
    setCatForm({
      code_id: cat.code_id.trim(),
      thai_name: cat.thai_name || "",
      eng_name: cat.eng_name || "",
      short_name: cat.short_name || "",
      status: (cat.status || "A").trim().toUpperCase() === "I" ? "I" : "A",
    })
  }

  const handleNewCat = () => {
    setIsEditCat(false)
    setFormError(null)
    setCatSuccess(null)
    setErrorFields({})
    setCatForm({
      code_id: "",
      thai_name: "",
      eng_name: "",
      short_name: "",
      status: "A",
    })
  }

  const handleSaveDetail = async (e: React.FormEvent) => {
    e.preventDefault()
    const errs: Record<string, boolean> = {}
    const cid = detailForm.code_id.trim().toUpperCase()
    const cno = detailForm.code_no.trim().toUpperCase()
    const thName = detailForm.thai_name.trim()

    if (!cid || cid.length > 2) errs.code_id = true
    if (!cno || cno.length > 5) errs.code_no = true
    if (!thName) errs.thai_name = true

    const v1Str = detailForm.val1.trim() || "0"
    const v2Str = detailForm.val2.trim() || "0.0000"
    if (!/^-?\d+$/.test(v1Str)) errs.val1 = true
    if (Number.isNaN(Number(v2Str))) errs.val2 = true

    if (Object.keys(errs).length > 0) {
      setErrorFields(errs)
      if (errs.code_id) setFormError("กรุณาเลือกหรือกรอกหมวดรหัสหลัก (ไม่เกิน 2 ตัวอักษร)")
      else if (errs.code_no) setFormError("กรุณากรอกรหัสย่อย (ไม่เกิน 5 ตัวอักษร)")
      else if (errs.thai_name) setFormError("กรุณากรอกชื่อภาษาไทย")
      else if (errs.val1) setFormError("ค่าตัวเลข 1 ต้องเป็นจำนวนเต็มเท่านั้น")
      else if (errs.val2) setFormError("ค่าตัวเลข 2 ต้องเป็นตัวเลขที่ถูกต้อง")
      return
    }

    setSubmitting(true)
    setFormError(null)
    try {
      const endpoint = isEditDetail
        ? `${GL_API_BASE}/codes/${encodeURIComponent(cid)}/${encodeURIComponent(cno)}`
        : `${GL_API_BASE}/codes`
      const payload = {
        code_id: cid,
        code_no: cno,
        thai_name: thName,
        eng_name: detailForm.eng_name.trim(),
        short_name: detailForm.short_name.trim().toUpperCase(),
        val1: Number(v1Str),
        val2: Number(v2Str),
        status: detailForm.status,
      }
      const res = await fetch(endpoint, {
        method: isEditDetail ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        const msg = extractApiError(json, "ไม่สามารถบันทึกรหัสย่อยได้")
        setFormError(msg)
        if (msg.includes("ซ้ำ") || msg.includes("รหัส")) {
          setErrorFields({ code_no: true })
        }
        return
      }
      const savedKey = `${cid}::${cno}`
      onSavedDetail(
        savedKey,
        isEditDetail,
        isEditDetail
          ? `แก้ไขรหัสย่อย ${cid} / ${cno} เรียบร้อยแล้ว`
          : `เพิ่มรหัสย่อย ${cid} / ${cno} เรียบร้อยแล้ว`
      )
      onOpenChange(false)
    } catch (err) {
      setFormError(extractApiError(err, "เกิดข้อผิดพลาดในการเชื่อมต่อระบบ"))
    } finally {
      setSubmitting(false)
    }
  }

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault()
    const errs: Record<string, boolean> = {}
    const cid = catForm.code_id.trim().toUpperCase()
    const thName = catForm.thai_name.trim()

    if (!cid || cid.length > 2) errs.cat_code_id = true
    if (!thName) errs.cat_thai_name = true

    if (Object.keys(errs).length > 0) {
      setErrorFields(errs)
      setFormError(
        errs.cat_code_id
          ? "กรุณากรอกรหัสหมวดหลัก (1–2 ตัวอักษร)"
          : "กรุณากรอกชื่อหมวดภาษาไทย"
      )
      return
    }

    setSubmitting(true)
    setFormError(null)
    setCatSuccess(null)
    try {
      const endpoint = isEditCat
        ? `${GL_API_BASE}/codes/categories/${encodeURIComponent(cid)}`
        : `${GL_API_BASE}/codes/categories`
      const payload = {
        code_id: cid,
        thai_name: thName,
        eng_name: catForm.eng_name.trim(),
        short_name: catForm.short_name.trim().toUpperCase(),
        status: catForm.status,
      }
      const res = await fetch(endpoint, {
        method: isEditCat ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        const msg = extractApiError(json, "ไม่สามารถบันทึกหมวดรหัสหลักได้")
        setFormError(msg)
        if (msg.includes("ซ้ำ")) setErrorFields({ cat_code_id: true })
        return
      }
      const msg = isEditCat
        ? `แก้ไขหมวดรหัสหลัก ${cid} เรียบร้อยแล้ว`
        : `เพิ่มหมวดรหัสหลัก ${cid} เรียบร้อยแล้ว`
      setCatSuccess(msg)
      setIsEditCat(true)
      onSavedCategory(cid, msg)
    } catch (err) {
      setFormError(extractApiError(err, "เกิดข้อผิดพลาดในการเชื่อมต่อระบบ"))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showClose={false}
        className="max-w-2xl w-[95vw] max-h-[90vh] flex flex-col overflow-hidden p-0 gap-0"
      >
        <DialogHeader className="shrink-0 px-4 pt-3 pb-0 border-b bg-slate-50 dark:bg-slate-900">
          <DialogTitle className="text-sm font-bold text-slate-900 dark:text-slate-100">
            {activeTab === "category"
              ? "จัดการหมวดรหัสหลักของระบบ"
              : isEditDetail
                ? "แก้ไขข้อมูลรหัสย่อย"
                : "เพิ่มข้อมูลรหัสย่อยใหม่"}
          </DialogTitle>
          <p className="text-xs text-slate-500">
            บันทึกข้อมูลหมวดรหัสหลักและรหัสย่อยสำหรับอ้างอิงในระบบบัญชีแยกประเภท
          </p>

          <div className="flex items-center gap-1 pt-2">
            <button
              type="button"
              onClick={() => {
                setActiveTab("detail")
                setFormError(null)
                setErrorFields({})
              }}
              className={cn(
                "px-3 py-1.5 text-xs font-semibold rounded-t-md border border-b-0 flex items-center gap-1.5 transition-colors",
                activeTab === "detail"
                  ? "bg-white dark:bg-background text-emerald-700 dark:text-emerald-400 border-slate-200 dark:border-border"
                  : "bg-transparent text-slate-500 border-transparent hover:text-slate-700"
              )}
            >
              <List className="w-3.5 h-3.5" />
              ข้อมูลรหัสย่อย
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab("category")
                setFormError(null)
                setCatSuccess(null)
                setErrorFields({})
              }}
              className={cn(
                "px-3 py-1.5 text-xs font-semibold rounded-t-md border border-b-0 flex items-center gap-1.5 transition-colors",
                activeTab === "category"
                  ? "bg-white dark:bg-background text-emerald-700 dark:text-emerald-400 border-slate-200 dark:border-border"
                  : "bg-transparent text-slate-500 border-transparent hover:text-slate-700"
              )}
            >
              <Layers className="w-3.5 h-3.5" />
              หมวดรหัสหลัก
              <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-4 font-mono">
                {categories.length}
              </Badge>
            </button>
          </div>
        </DialogHeader>

        {activeTab === "detail" ? (
          <form onSubmit={handleSaveDetail} className="flex flex-col flex-1 min-h-0">
            <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2.5 text-xs">
              {formError && (
                <div className="rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
                <div className="md:col-span-7 flex items-center gap-2 min-w-0">
                  <label className={LBL}>
                    หมวดรหัสหลัก <span className="text-rose-600">*</span>
                  </label>
                  <select
                    value={detailForm.code_id}
                    disabled={isEditDetail}
                    onChange={(e) => {
                      clearFieldError("code_id")
                      setDetailForm((p) => ({ ...p, code_id: e.target.value.toUpperCase() }))
                    }}
                    className={cn(
                      "h-7 flex-1 min-w-0 px-2 rounded-md border border-slate-300 dark:border-border bg-white dark:bg-background text-xs font-medium",
                      isEditDetail && cn("font-mono cursor-not-allowed", LOCKED_INPUT_CLASS),
                      errorFields.code_id && ERROR_INPUT_CLASS
                    )}
                  >
                    <option value="">-- เลือกหมวดรหัสหลัก --</option>
                    {categories.map((c) => (
                      <option key={c.code_id} value={c.code_id}>
                        {c.code_id} — {c.thai_name || c.eng_name || c.code_id}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-5 flex items-center gap-2 min-w-0">
                  <label className={LBL}>
                    รหัสย่อย <span className="text-rose-600">*</span>
                  </label>
                  <Input
                    value={detailForm.code_no}
                    maxLength={5}
                    disabled={isEditDetail}
                    onChange={(e) => {
                      clearFieldError("code_no")
                      setDetailForm((p) => ({ ...p, code_no: e.target.value.toUpperCase() }))
                    }}
                    className={cn(
                      "h-7 flex-1 min-w-0 text-xs font-mono font-bold",
                      isEditDetail && LOCKED_INPUT_CLASS,
                      errorFields.code_no && ERROR_INPUT_CLASS
                    )}
                  />
                </div>

                <div className="md:col-span-12 flex items-center gap-2 min-w-0">
                  <label className={LBL}>
                    ชื่อภาษาไทย <span className="text-rose-600">*</span>
                  </label>
                  <Input
                    value={detailForm.thai_name}
                    maxLength={30}
                    onChange={(e) => {
                      clearFieldError("thai_name")
                      setDetailForm((p) => ({ ...p, thai_name: e.target.value }))
                    }}
                    className={cn(
                      "h-7 flex-1 min-w-0 text-xs",
                      errorFields.thai_name && ERROR_INPUT_CLASS
                    )}
                  />
                </div>

                <div className="md:col-span-8 flex items-center gap-2 min-w-0">
                  <label className={LBL}>ชื่อภาษาอังกฤษ</label>
                  <Input
                    value={detailForm.eng_name}
                    maxLength={25}
                    onChange={(e) => {
                      clearFieldError("eng_name")
                      setDetailForm((p) => ({ ...p, eng_name: e.target.value }))
                    }}
                    className="h-7 flex-1 min-w-0 text-xs"
                  />
                </div>

                <div className="md:col-span-4 flex items-center gap-2 min-w-0">
                  <label className={LBL}>ชื่อย่อ</label>
                  <Input
                    value={detailForm.short_name}
                    maxLength={3}
                    onChange={(e) =>
                      setDetailForm((p) => ({ ...p, short_name: e.target.value.toUpperCase() }))
                    }
                    className="h-7 flex-1 min-w-0 text-xs font-mono"
                  />
                </div>

                <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                  <label className={LBL}>ค่าตัวเลข 1</label>
                  <Input
                    value={detailForm.val1}
                    maxLength={7}
                    onFocus={(e) => e.target.select()}
                    onBlur={() =>
                      setDetailForm((p) => ({
                        ...p,
                        val1: p.val1.trim() === "" ? "0" : p.val1.trim(),
                      }))
                    }
                    onChange={(e) => {
                      clearFieldError("val1")
                      setDetailForm((p) => ({ ...p, val1: e.target.value }))
                    }}
                    className={cn(
                      "h-7 flex-1 min-w-0 text-xs font-mono text-right",
                      errorFields.val1 && ERROR_INPUT_CLASS
                    )}
                  />
                </div>

                <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                  <label className={LBL}>ค่าตัวเลข 2</label>
                  <Input
                    value={detailForm.val2}
                    maxLength={10}
                    onFocus={(e) => e.target.select()}
                    onBlur={() =>
                      setDetailForm((p) => {
                        const raw = p.val2.trim()
                        if (!raw) return { ...p, val2: "0.0000" }
                        const num = Number(raw)
                        return { ...p, val2: Number.isNaN(num) ? raw : num.toFixed(4) }
                      })
                    }
                    onChange={(e) => {
                      clearFieldError("val2")
                      setDetailForm((p) => ({ ...p, val2: e.target.value }))
                    }}
                    className={cn(
                      "h-7 flex-1 min-w-0 text-xs font-mono text-right",
                      errorFields.val2 && ERROR_INPUT_CLASS
                    )}
                  />
                </div>

                <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                  <label className={LBL}>
                    สถานะ <span className="text-rose-600">*</span>
                  </label>
                  <div className="flex flex-1 min-w-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setDetailForm((p) => ({ ...p, status: "A" }))}
                      className={cn(
                        "h-7 flex-1 px-2 rounded text-xs font-semibold border transition-colors whitespace-nowrap",
                        detailForm.status === "A"
                          ? "bg-emerald-600 text-white border-emerald-600"
                          : "bg-muted/40 text-muted-foreground border-border hover:bg-muted"
                      )}
                    >
                      ปกติ
                    </button>
                    <button
                      type="button"
                      onClick={() => setDetailForm((p) => ({ ...p, status: "I" }))}
                      className={cn(
                        "h-7 flex-1 px-2 rounded text-xs font-semibold border transition-colors whitespace-nowrap",
                        detailForm.status === "I"
                          ? "bg-rose-600 text-white border-rose-600"
                          : "bg-muted/40 text-muted-foreground border-border hover:bg-muted"
                      )}
                    >
                      ยกเลิก
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <DialogFooter className="shrink-0 px-4 py-2.5 border-t bg-slate-50 dark:bg-slate-900 flex flex-row justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 px-3 text-xs"
                onClick={() => onOpenChange(false)}
              >
                ยกเลิก (F12)
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={submitting}
                className="h-7 px-4 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                {submitting
                  ? "กำลังบันทึก..."
                  : isEditDetail
                    ? "บันทึกการแก้ไข (Enter)"
                    : "บันทึกรหัสย่อย (Enter)"}
              </Button>
            </DialogFooter>
          </form>
        ) : (
          <form onSubmit={handleSaveCategory} className="flex flex-col flex-1 min-h-0">
            <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2.5 text-xs">
              {formError && (
                <div className="rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}
              {catSuccess && (
                <div className="rounded border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs text-emerald-800 font-semibold flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{catSuccess}</span>
                </div>
              )}

              <div className="flex items-center justify-between gap-2">
                <div className="relative flex-1 min-w-0">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <Input
                    value={catSearch}
                    onChange={(e) => setCatSearch(e.target.value)}
                    placeholder="ค้นหา..."
                    className="h-7 w-full pl-8 text-xs"
                  />
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleNewCat}
                  className="h-7 px-2.5 text-xs border-emerald-300 text-emerald-700 hover:bg-emerald-50 shrink-0"
                >
                  <FolderPlus className="w-3.5 h-3.5 mr-1" />
                  เพิ่มหมวดใหม่
                </Button>
              </div>

              <div className="border rounded-md overflow-auto max-h-[190px] bg-white dark:bg-background">
                <Table>
                  <TableHeader className="sticky top-0 bg-slate-100 dark:bg-slate-900 z-10">
                    <TableRow className="h-7">
                      <TableHead className="w-10 text-center text-[11px] font-semibold">#</TableHead>
                      <TableHead className="w-20 text-center text-[11px] font-semibold">สถานะ</TableHead>
                      <TableHead className="w-20 text-center text-[11px] font-semibold">รหัสหมวด</TableHead>
                      <TableHead className="text-[11px] font-semibold">ชื่อหมวดภาษาไทย</TableHead>
                      <TableHead className="w-24 text-right text-[11px] font-semibold">รหัสย่อย</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {sortedCategories.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={5} className="h-20 text-center text-xs text-slate-400">
                          ไม่พบหมวดรหัสหลัก
                        </TableCell>
                      </TableRow>
                    ) : (
                      sortedCategories.map((c, idx) => {
                        const selected = isEditCat && catForm.code_id === c.code_id.trim()
                        return (
                          <TableRow
                            key={c.code_id}
                            onClick={() => handleSelectCat(c)}
                            className={cn(
                              "h-7 cursor-pointer text-xs border-b",
                              selected
                                ? "bg-emerald-50 dark:bg-emerald-950/30 font-semibold"
                                : "hover:bg-slate-50 dark:hover:bg-slate-900/50"
                            )}
                          >
                            <TableCell className="text-center font-mono text-[11px] text-slate-500 py-0.5">
                              {idx + 1}
                            </TableCell>
                            <TableCell className="text-center py-0.5">
                              <GlStatusBadge status={c.status} statusText={c.status_text} />
                            </TableCell>
                            <TableCell className="text-center font-mono font-bold text-emerald-700 py-0.5">
                              {c.code_id}
                            </TableCell>
                            <TableCell className="py-0.5 truncate max-w-[240px]">
                              {c.thai_name || c.eng_name || "-"}
                            </TableCell>
                            <TableCell className="text-right font-mono text-slate-600 py-0.5">
                              {(c.detail_count ?? 0).toLocaleString()}
                            </TableCell>
                          </TableRow>
                        )
                      })
                    )}
                  </TableBody>
                </Table>
              </div>

              <div className="pt-2 border-t space-y-2">
                <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  {isEditCat
                    ? `แก้ไขหมวดรหัสหลัก: ${catForm.code_id}`
                    : "เพิ่มหมวดรหัสหลักใหม่"}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
                  <div className="md:col-span-4 flex items-center gap-2 min-w-0">
                    <label className={LBL}>
                      รหัสหมวด <span className="text-rose-600">*</span>
                    </label>
                    <Input
                      value={catForm.code_id}
                      maxLength={2}
                      disabled={isEditCat}
                      onChange={(e) => {
                        clearFieldError("cat_code_id")
                        setCatForm((p) => ({ ...p, code_id: e.target.value.toUpperCase() }))
                      }}
                      className={cn(
                        "h-7 flex-1 min-w-0 text-xs font-mono font-bold",
                        isEditCat && LOCKED_INPUT_CLASS,
                        errorFields.cat_code_id && ERROR_INPUT_CLASS
                      )}
                    />
                  </div>

                  <div className="md:col-span-8 flex items-center gap-2 min-w-0">
                    <label className={LBL}>
                      ชื่อภาษาไทย <span className="text-rose-600">*</span>
                    </label>
                    <Input
                      value={catForm.thai_name}
                      maxLength={30}
                      onChange={(e) => {
                        clearFieldError("cat_thai_name")
                        setCatForm((p) => ({ ...p, thai_name: e.target.value }))
                      }}
                      className={cn(
                        "h-7 flex-1 min-w-0 text-xs",
                        errorFields.cat_thai_name && ERROR_INPUT_CLASS
                      )}
                    />
                  </div>

                  <div className="md:col-span-8 flex items-center gap-2 min-w-0">
                    <label className={LBL}>ชื่อภาษาอังกฤษ</label>
                    <Input
                      value={catForm.eng_name}
                      maxLength={25}
                      onChange={(e) => setCatForm((p) => ({ ...p, eng_name: e.target.value }))}
                      className="h-7 flex-1 min-w-0 text-xs"
                    />
                  </div>

                  <div className="md:col-span-4 flex items-center gap-2 min-w-0">
                    <label className={LBL}>ชื่อย่อ</label>
                    <Input
                      value={catForm.short_name}
                      maxLength={3}
                      onChange={(e) =>
                        setCatForm((p) => ({ ...p, short_name: e.target.value.toUpperCase() }))
                      }
                      className="h-7 flex-1 min-w-0 text-xs font-mono"
                    />
                  </div>

                  <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                    <label className={LBL}>
                      สถานะ <span className="text-rose-600">*</span>
                    </label>
                    <div className="flex flex-1 min-w-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setCatForm((p) => ({ ...p, status: "A" }))}
                        className={cn(
                          "h-7 flex-1 px-2 rounded text-xs font-semibold border transition-colors whitespace-nowrap",
                          catForm.status === "A"
                            ? "bg-emerald-600 text-white border-emerald-600"
                            : "bg-muted/40 text-muted-foreground border-border hover:bg-muted"
                        )}
                      >
                        ปกติ
                      </button>
                      <button
                        type="button"
                        onClick={() => setCatForm((p) => ({ ...p, status: "I" }))}
                        className={cn(
                          "h-7 flex-1 px-2 rounded text-xs font-semibold border transition-colors whitespace-nowrap",
                          catForm.status === "I"
                            ? "bg-rose-600 text-white border-rose-600"
                            : "bg-muted/40 text-muted-foreground border-border hover:bg-muted"
                        )}
                      >
                        ยกเลิก
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <DialogFooter className="shrink-0 px-4 py-2.5 border-t bg-slate-50 dark:bg-slate-900 flex flex-row justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 px-3 text-xs"
                onClick={() => onOpenChange(false)}
              >
                ปิด (F12)
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={submitting}
                className="h-7 px-4 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                {submitting
                  ? "กำลังบันทึก..."
                  : isEditCat
                    ? "บันทึกการแก้ไขหมวด (Enter)"
                    : "เพิ่มหมวดรหัสหลัก (Enter)"}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
