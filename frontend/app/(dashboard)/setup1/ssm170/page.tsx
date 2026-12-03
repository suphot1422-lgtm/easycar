"use client"

import { useState, useEffect, useCallback, useRef } from "react"
import { useRouter } from "next/navigation"
import { Warehouse, Plus, Search, ChevronLeft, ChevronRight, X, Save, Loader2, ChevronDown } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { cn } from "@/lib/utils"
import { AS400AmountInput } from "@/components/ui/as400-amount-input"
import { calcLevel2FromLevel1, effectiveCvt, formatDecimal, normalizeDualQty } from "@/lib/unit-conversion"

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"

// ── Searchable Lookup Combobox Component ─────────────────────────────────────

interface LookupItem {
  code: string
  name: string
  unit?: string | null
  unit2?: string | null
  conv_qty?: number | null
  cost1?: number | null
  cost2?: number | null
  price1?: number | null
  price2?: number | null
}

interface SearchableLookupInputProps {
  value: string
  onChange: (value: string) => void
  onSelect: (item: LookupItem) => void
  lookupUrl: string
  disabled?: boolean
  maxLength?: number
  className?: string
  dropdownWidth?: string
  formatSelected?: (item: LookupItem) => string
}

function SearchableLookupInput({
  value,
  onChange,
  onSelect,
  lookupUrl,
  disabled = false,
  maxLength,
  className,
  dropdownWidth = "w-80 sm:w-96",
  formatSelected,
}: SearchableLookupInputProps) {
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState<LookupItem[]>([])
  const [loading, setLoading] = useState(false)
  const [focusedIndex, setFocusedIndex] = useState(-1)
  const wrapperRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const timerRef = useRef<NodeJS.Timeout | null>(null)

  const fetchOptions = useCallback(async (query: string) => {
    setLoading(true)
    try {
      const base = lookupUrl.startsWith("http") ? lookupUrl : `${API}${lookupUrl.startsWith("/") ? "" : "/"}${lookupUrl}`
      const url = new URL(base)
      const cleanQuery = query.includes(" - ") ? query.split(" - ")[0].trim() : query.trim()
      if (cleanQuery) {
        url.searchParams.set("search", cleanQuery)
      }
      url.searchParams.set("limit", "30")
      const res = await fetch(url.toString())
      if (res.ok) {
        const data = await res.json()
        setItems(data.items || [])
      }
    } catch {
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [lookupUrl])

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener("mousedown", handleClickOutside)
    return () => document.removeEventListener("mousedown", handleClickOutside)
  }, [])

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value
    onChange(val)
    if (!open) setOpen(true)
    setFocusedIndex(-1)

    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => {
      fetchOptions(val)
    }, 150)
  }

  const handleSelect = (item: LookupItem) => {
    const display = formatSelected ? formatSelected(item) : item.code
    onChange(display)
    onSelect(item)
    setOpen(false)
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (disabled) return
    if (e.key === "ArrowDown") {
      e.preventDefault()
      if (!open) {
        setOpen(true)
        fetchOptions(value)
      } else {
        setFocusedIndex(i => (i < items.length - 1 ? i + 1 : 0))
      }
    } else if (e.key === "ArrowUp") {
      e.preventDefault()
      setFocusedIndex(i => (i > 0 ? i - 1 : items.length - 1))
    } else if (e.key === "Enter") {
      if (open && focusedIndex >= 0 && items[focusedIndex]) {
        e.preventDefault()
        handleSelect(items[focusedIndex])
      }
    } else if (e.key === "Escape") {
      setOpen(false)
    }
  }

  return (
    <div ref={wrapperRef} className="relative w-full">
      <div className="relative flex items-center">
        <Input
          ref={inputRef}
          value={value}
          onChange={handleInputChange}
          onFocus={() => {
            if (!disabled) {
              setOpen(true)
              fetchOptions("")
            }
          }}
          onKeyDown={handleKeyDown}
          disabled={disabled}
          maxLength={maxLength}
          className={cn(
            "h-7 text-xs font-mono pr-6",
            disabled && "text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]",
            className
          )}
        />
        {!disabled && (
          <button
            type="button"
            tabIndex={-1}
            onClick={() => {
              const nextOpen = !open
              setOpen(nextOpen)
              if (nextOpen) {
                fetchOptions("")
              }
              inputRef.current?.focus()
            }}
            className="absolute right-1 text-muted-foreground hover:text-foreground p-0.5"
          >
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin text-orange-600" /> : <ChevronDown className="h-3.5 w-3.5 text-slate-400" />}
          </button>
        )}
      </div>

      {open && !disabled && (
        <div className={cn("absolute left-0 top-full mt-1 max-w-[90vw] z-[100] rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden animate-in fade-in-50 zoom-in-95", dropdownWidth)}>
          <div className="max-h-60 overflow-y-auto p-1 divide-y divide-slate-100 dark:divide-slate-800 text-xs bg-white dark:bg-slate-900">
            {loading && items.length === 0 ? (
              <div className="flex items-center justify-center p-3 text-slate-500 text-xs">
                <Loader2 className="h-3.5 w-3.5 animate-spin mr-2 text-orange-600" />
                กำลังค้นหา...
              </div>
            ) : items.length === 0 ? (
              <div className="p-3 text-center text-slate-500 text-xs">
                ไม่พบข้อมูล
              </div>
            ) : (
              items.map((item, idx) => (
                <button
                  key={`${item.code}-${idx}`}
                  type="button"
                  onClick={() => handleSelect(item)}
                  className={cn(
                    "w-full text-left px-2.5 py-1.5 rounded transition-colors flex items-center justify-between gap-2 hover:bg-orange-50 dark:hover:bg-slate-800",
                    focusedIndex === idx && "bg-orange-100 dark:bg-slate-800"
                  )}
                >
                  <div className="flex items-center gap-2 truncate">
                    <span className="font-mono font-bold text-slate-900 dark:text-slate-100 text-xs">
                      {item.code}
                    </span>
                    {item.name && (
                      <span className="text-slate-600 dark:text-slate-300 text-xs truncate">
                        - {item.name}
                      </span>
                    )}
                  </div>
                  {item.unit && (
                    <span className="shrink-0 text-[10px] text-muted-foreground bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">
                      {item.unit}
                    </span>
                  )}
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  )
}

// ── Formatted Number Input with Commas and 2 Decimals ────────────────────────

function FormattedNumberInput({
  value,
  onChange,
  onFocus,
  disabled = false,
  className,
}: {
  value: number | undefined
  onChange: (val: number) => void
  onFocus?: (e: React.FocusEvent<HTMLInputElement>) => void
  disabled?: boolean
  className?: string
}) {
  const [isFocused, setIsFocused] = useState(false)
  const [rawText, setRawText] = useState("")

  const formattedValue = (value ?? 0).toLocaleString("th-TH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })

  return (
    <Input
      type="text"
      disabled={disabled}
      className={cn("h-7 text-xs text-right font-mono", className)}
      value={isFocused ? rawText : formattedValue}
      onFocus={e => {
        setIsFocused(true)
        setRawText(value !== undefined && value !== 0 ? String(value) : "")
        e.target.select()
        onFocus?.(e)
      }}
      onChange={e => {
        const textVal = e.target.value.replace(/[^0-9.]/g, "")
        const parts = textVal.split(".")
        const cleanVal = parts.length > 2 ? `${parts[0]}.${parts.slice(1).join("")}` : textVal
        setRawText(cleanVal)
        const num = parseFloat(cleanVal)
        onChange(isNaN(num) ? 0 : num)
      }}
      onBlur={() => {
        setIsFocused(false)
      }}
    />
  )
}

interface OpeningInventory {
  company: string
  branch: string
  year: number
  whs_code: string
  item_no: string
  color_code?: string | null
  color_name?: string | null
  frame_no?: string | null
  engine_no?: string | null
  lot_no?: number | null
  item_name?: string | null
  unit?: string | null
  unit2?: string | null
  qty?: number
  qty1?: number
  qty2?: number
  unit_cost?: number
  cost1?: number
  cost2?: number
  total_amt?: number
  status: string
}

const fmtAmt = (n?: number | null) => (n ?? 0).toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const fmt = (n?: number | null) => (n ?? 0).toLocaleString("th-TH")

const emptyForm = (): Partial<OpeningInventory> => ({
  company: "01 - บริษัท ระยองอีซูซุเซลส์ จำกัด",
  branch: "01",
  year: 2568,
  whs_code: "",
  item_no: "",
  color_code: "",
  frame_no: "",
  engine_no: "",
  item_name: "",
  unit: "",
  unit2: "",
  qty1: 0,
  qty2: 0,
  cost1: 0,
  cost2: 0,
  status: "A",
})

export default function SSM170Page() {
  const router = useRouter()
  const [items, setItems] = useState<OpeningInventory[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState("")
  const [whsFilter, setWhsFilter] = useState("")
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [selected, setSelected] = useState<OpeningInventory | null>(null)

  // Dialog states
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editTarget, setEditTarget] = useState<OpeningInventory | null>(null)
  const [form, setForm] = useState<Partial<OpeningInventory>>(emptyForm())
  const [error, setError] = useState("")

  const PAGE_SIZE = 12

  const fetchData = useCallback(async () => {
    setLoading(true)
    setError("")
    try {
      const params = new URLSearchParams({ page: String(page), page_size: String(PAGE_SIZE) })
      if (search) params.set("search", search)
      if (whsFilter) params.set("whs_code", whsFilter)
      const res = await fetch(`${API}/api/v1/setup1/opening-inventory?${params}`)
      if (!res.ok) throw new Error()
      const data = await res.json()
      setItems(data.items)
      setTotal(data.total)
    } catch {
      setError("โหลดข้อมูลล้มเหลว")
    } finally {
      setLoading(false)
    }
  }, [page, search, whsFilter])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  const [unitCost1, setUnitCost1] = useState(0)
  const [unitCost2, setUnitCost2] = useState(0)
  const [convQty, setConvQty] = useState(1)

  const openAdd = () => {
    setEditTarget(null)
    setForm(emptyForm())
    setUnitCost1(0)
    setUnitCost2(0)
    setConvQty(1)
    setError("")
    setDialogOpen(true)
  }

  const openEdit = (t: OpeningInventory) => {
    setEditTarget(t)
    const q1 = t.qty1 ?? t.qty ?? 0
    const c1 = t.cost1 ?? t.total_amt ?? 0
    const q2 = t.qty2 ?? 0
    const c2 = t.cost2 ?? 0

    const compMap: Record<string, string> = {
      "01": "บริษัท ระยองอีซูซุเซลส์ จำกัด",
      "11": "บริษัท เอ.ที.พร็อพเพอตี้ แลนด์",
      "77": "บ.ระยองอีซูซุ บอดี้แอนด์เพ้นท์",
      "88": "บัญชีผู้บริหาร",
      "99": "บ.ระยองอีซูซุเซลส์ จก.",
    }
    const cCode = (t.company || "").trim()
    const compDisplay = cCode ? (compMap[cCode] ? `${cCode} - ${compMap[cCode]}` : cCode) : "01 - บริษัท ระยองอีซูซุเซลส์ จำกัด"

    setForm({
      ...t,
      company: compDisplay,
      whs_code: t.whs_code ? t.whs_code.trim() : "",
      color_code: t.color_code ? t.color_code.trim() : "",
      qty1: q1,
      cost1: c1,
      qty2: q2,
      cost2: c2,
    })
    const u1 = q1 > 0 && c1 > 0 ? c1 / q1 : (t.unit_cost ?? 0)
    const u2 = q2 > 0 && c2 > 0 ? c2 / q2 : 0
    setUnitCost1(u1)
    setUnitCost2(u2)
    setConvQty(1)

    if (t.item_no) {
      fetch(`${API}/api/v1/setup1/lookup/products?search=${encodeURIComponent(t.item_no.trim())}&limit=5`)
        .then(r => r.json())
        .then(data => {
          const match = data.items?.find((p: LookupItem) => p.code.trim().toUpperCase() === t.item_no.trim().toUpperCase())
          if (match) {
            const cvt = effectiveCvt(match.conv_qty)
            setConvQty(cvt)
            const c1Val = match.cost1 ? Number(match.cost1) : u1
            const c2Val = match.cost2 ? Number(match.cost2) : calcLevel2FromLevel1(c1Val, cvt)
            if (c1Val > 0) setUnitCost1(c1Val)
            if (c2Val > 0) setUnitCost2(c2Val)
            setForm(prev => ({
              ...prev,
              item_name: prev.item_name || match.name,
              unit: prev.unit || match.unit,
              unit2: prev.unit2 || match.unit2,
            }))
          }
        })
        .catch(() => { })
    }
    if (t.whs_code) {
      fetch(`${API}/api/v1/setup1/lookup/warehouses?search=${encodeURIComponent(t.whs_code.trim())}&limit=5`)
        .then(r => r.json())
        .then(data => {
          const match = data.items?.find((w: LookupItem) => w.code.trim().toUpperCase() === t.whs_code.trim().toUpperCase())
          if (match && match.name) {
            setForm(prev => ({ ...prev, whs_code: `${match.code} - ${match.name}` }))
          }
        })
        .catch(() => { })
    }
    if (t.color_code) {
      fetch(`${API}/api/v1/setup1/lookup/colors?search=${encodeURIComponent(t.color_code.trim())}&limit=5`)
        .then(r => r.json())
        .then(data => {
          const match = data.items?.find((c: LookupItem) => c.code.trim().toUpperCase() === t.color_code!.trim().toUpperCase())
          if (match && match.name) {
            setForm(prev => ({ ...prev, color_code: `${match.code} - ${match.name}` }))
          }
        })
        .catch(() => { })
    }
    setError("")
    setDialogOpen(true)
  }

  const handleProductSelect = (item: LookupItem) => {
    const cvt = effectiveCvt(item.conv_qty)
    const c1 = item.cost1 || 0
    const c2 = (item.cost2 && item.cost2 > 0) ? item.cost2 : calcLevel2FromLevel1(c1, cvt)
    setConvQty(cvt)
    setUnitCost1(c1)
    setUnitCost2(c2)
    setForm(prev => {
      const norm = normalizeDualQty(prev.qty1, prev.qty2, cvt)
      const updated: Partial<OpeningInventory> = {
        ...prev,
        item_no: item.code,
        item_name: item.name || prev.item_name || "",
        unit: item.unit || prev.unit || "",
        unit2: item.unit2 || prev.unit2 || "",
        qty1: norm.qty1,
        qty2: norm.qty2,
      }
      if (c1 > 0 && norm.qty1 > 0) {
        updated.cost1 = Number((norm.qty1 * c1).toFixed(2))
      }
      if (cvt > 1 && c2 > 0 && norm.qty2 > 0) {
        updated.cost2 = Number((norm.qty2 * c2).toFixed(2))
      } else if (cvt <= 1) {
        updated.cost2 = 0
      }
      return updated
    })
  }

  const handleQty1Change = (val: number) => {
    const q1 = Math.max(0, Math.round(val || 0))
    setForm(prev => {
      const updated = { ...prev, qty1: q1 }
      if (unitCost1 > 0) {
        updated.cost1 = Number((q1 * unitCost1).toFixed(2))
      }
      return updated
    })
  }

  const handleQty2Change = (val: number) => {
    const q2 = Math.max(0, Math.round(val || 0))
    setForm(prev => {
      const updated = { ...prev, qty2: q2 }
      if (unitCost2 > 0) {
        updated.cost2 = Number((q2 * unitCost2).toFixed(2))
      }
      return updated
    })
  }

  const handleQty2Blur = () => {
    const cvt = effectiveCvt(convQty)
    setForm(prev => {
      const norm = normalizeDualQty(prev.qty1, prev.qty2, cvt)
      if (norm.qty1 === (prev.qty1 ?? 0) && norm.qty2 === (prev.qty2 ?? 0)) return prev
      const updated = { ...prev, qty1: norm.qty1, qty2: norm.qty2 }
      if (unitCost1 > 0) {
        updated.cost1 = Number((norm.qty1 * unitCost1).toFixed(2))
      }
      if (unitCost2 > 0) {
        updated.cost2 = Number((norm.qty2 * unitCost2).toFixed(2))
      }
      return updated
    })
  }

  // Keyboard Shortcuts Listener (F1, F3, F12)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault()
        openAdd()
      } else if (e.key === "F3") {
        e.preventDefault()
        if (dialogOpen) {
          setDialogOpen(false)
        } else {
          router.push("/setup1")
        }
      } else if (e.key === "F12") {
        e.preventDefault()
        if (dialogOpen) {
          setDialogOpen(false)
        } else {
          router.push("/setup1")
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [dialogOpen, router])

  const setF = (k: keyof OpeningInventory, v: any) => {
    setForm(f => ({ ...f, [k]: v }))
  }

  const handleSave = async () => {
    setSaving(true)
    setError("")
    try {
      const cleanCompany = (form.company || "").split(" - ")[0].trim()
      const cleanWhs = (form.whs_code || "").split(" - ")[0].trim()
      const cleanColor = (form.color_code || "").split(" - ")[0].trim()
      const cleanFrame = (form.frame_no || "").split(" - ")[0].trim()
      const cleanItemNo = (form.item_no || "").split(" - ")[0].trim()

      const payload = {
        ...form,
        company: cleanCompany,
        whs_code: cleanWhs,
        color_code: cleanColor,
        frame_no: cleanFrame,
        item_no: cleanItemNo,
        qty1: Number(form.qty1) || 0,
        cost1: Number(form.cost1) || 0,
        qty2: Number(form.qty2) || 0,
        cost2: Number(form.cost2) || 0,
      }

      const editComp = editTarget ? (editTarget.company || "").split(" - ")[0].trim() : ""
      const editWhs = editTarget ? (editTarget.whs_code || "").split(" - ")[0].trim() : ""
      const editItem = editTarget ? (editTarget.item_no || "").split(" - ")[0].trim() : ""

      const url = editTarget
        ? `${API}/api/v1/setup1/opening-inventory/${editComp}/${editTarget.branch || "01"}/${editTarget.year || 2568}/${editWhs}/${editItem}`
        : `${API}/api/v1/setup1/opening-inventory`
      const res = await fetch(url, {
        method: editTarget ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      if (!res.ok) {
        const e = await res.json()
        throw new Error(e.detail || "บันทึกล้มเหลว")
      }
      setDialogOpen(false)
      fetchData()
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "บันทึกล้มเหลว")
    } finally {
      setSaving(false)
    }
  }

  const totalPages = Math.ceil(total / PAGE_SIZE)

  return (
    <div className="flex flex-col h-[calc(100vh-theme(spacing.16))] bg-background overflow-hidden space-y-2 pb-1">
      {/* Header Panel */}
      <div className="flex items-center justify-between px-3 py-2 border-b bg-muted/20 shrink-0">
        <div className="flex items-center gap-3">
          <span className="text-xs font-bold text-foreground tracking-wide">SSM170</span>
          <div className="h-4 w-px bg-border" />
          <span className="text-xs font-semibold text-foreground">
            กำหนดมูลค่าเริ่มต้นของสินค้าคงคลัง (BIKIM1)
          </span>
          <span className="text-[10px] text-muted-foreground hidden sm:inline">
            (Maintain Stock On-Hand Master File)
          </span>
        </div>
      </div>

      <Card className="border shadow-sm bg-white flex-1 flex flex-col overflow-hidden">
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3 border-b p-4 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-orange-500/10 border border-orange-500/20 flex items-center justify-center">
              <Warehouse className="h-4 w-4 text-orange-600" />
            </div>
            <div>
              <CardTitle className="text-sm font-bold tracking-tight">
                กำหนดมูลค่าเริ่มต้นของสินค้าคงคลัง (BIKIM1)
              </CardTitle>
              <p className="text-[10px] text-muted-foreground mt-0.5">
                โปรแกรม SSM170 · ยอดสินค้าคงเหลือเริ่มต้นและต้นทุน · {total} รายการ
                <span className="text-amber-600 dark:text-amber-400 font-medium ml-1.5">(ดับเบิลคลิกที่แถวเพื่อแก้ไขข้อมูล)</span>
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative w-64">
              <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                placeholder="ค้นหารหัสสินค้า / คลัง / เลขตัวถัง..."
                className="pl-8 h-7 text-xs bg-slate-50/50"
                value={search}
                onChange={e => { setSearch(e.target.value); setPage(1) }}
              />
            </div>
            <Input
              placeholder="รหัสคลัง..."
              className="h-7 text-xs w-24 font-mono bg-slate-50/50"
              value={whsFilter}
              onChange={e => { setWhsFilter(e.target.value); setPage(1) }}
            />
            <Button
              variant="outline"
              size="sm"
              className="h-7 text-xs font-semibold bg-orange-600 hover:bg-orange-700 text-white"
              onClick={openAdd}
            >
              <Plus className="mr-1 h-3.5 w-3.5" />
              เพิ่มข้อมูล (F1)
            </Button>
          </div>
        </CardHeader>

        <CardContent className="p-0 flex-1 flex flex-col overflow-hidden">
          {/* Main Table Area */}
          <div className="flex-1 overflow-auto">
            <Table className="text-xs">
              <TableHeader className="bg-muted/40 sticky top-0">
                <TableRow className="hover:bg-transparent">
                  <TableHead className="font-semibold text-foreground w-24">บ./คลัง</TableHead>
                  <TableHead className="font-semibold text-foreground w-36">รหัสสินค้า</TableHead>
                  <TableHead className="font-semibold text-foreground">ชื่อสินค้า</TableHead>
                  <TableHead className="font-semibold text-foreground w-16 text-center">สี</TableHead>
                  <TableHead className="font-semibold text-foreground w-36">หมายเลขตัวถัง</TableHead>
                  <TableHead className="font-semibold text-foreground text-right w-24">จำนวน (1)</TableHead>
                  <TableHead className="font-semibold text-foreground w-16">หน่วย</TableHead>
                  <TableHead className="font-semibold text-foreground text-right w-28">ต้นทุนรวม (1)</TableHead>
                  <TableHead className="font-semibold text-foreground text-right w-24">จำนวน (2)</TableHead>
                  <TableHead className="font-semibold text-foreground w-16">หน่วย</TableHead>
                  <TableHead className="font-semibold text-foreground text-right w-28">ต้นทุนรวม (2)</TableHead>
                  <TableHead className="font-semibold text-foreground text-center w-20">สถานะ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow><TableCell colSpan={12} className="text-center py-8 text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin inline mr-2" />กำลังโหลด...
                  </TableCell></TableRow>
                ) : items.length === 0 ? (
                  <TableRow><TableCell colSpan={12} className="text-center py-8 text-muted-foreground">ไม่พบข้อมูล</TableCell></TableRow>
                ) : items.map((t, i) => {
                  const isSelected = selected?.company === t.company && selected?.whs_code === t.whs_code && selected?.item_no === t.item_no
                  return (
                    <TableRow
                      key={i}
                      onClick={() => setSelected(t)}
                      onDoubleClick={() => openEdit(t)}
                      className={cn(
                        "cursor-pointer border-b transition-colors text-xs",
                        isSelected
                          ? "bg-orange-500/5 hover:bg-orange-500/10 border-l-2 border-l-orange-600"
                          : "hover:bg-muted/20"
                      )}
                    >
                      <TableCell className="font-mono font-medium">{t.company}/{t.whs_code}</TableCell>
                      <TableCell className="font-mono font-bold text-slate-800">{t.item_no}</TableCell>
                      <TableCell className="text-muted-foreground max-w-[200px] truncate">{t.item_name || "—"}</TableCell>
                      <TableCell className="font-mono text-center">{t.color_code || "—"}</TableCell>
                      <TableCell className="font-mono text-xs">{t.frame_no || "—"}</TableCell>
                      <TableCell className="text-right font-mono font-semibold">{fmt(t.qty1 ?? t.qty)}</TableCell>
                      <TableCell className="text-muted-foreground">{t.unit || "—"}</TableCell>
                      <TableCell className="text-right font-mono font-semibold">{fmtAmt(t.cost1 ?? t.total_amt)}</TableCell>
                      <TableCell className="text-right font-mono text-slate-600">{fmt(t.qty2)}</TableCell>
                      <TableCell className="text-muted-foreground">{t.unit2 || "—"}</TableCell>
                      <TableCell className="text-right font-mono text-slate-600">{fmtAmt(t.cost2)}</TableCell>
                      <TableCell className="text-center">
                        <Badge variant="outline" className={cn("text-[9px] px-1.5 py-0.5 font-bold border-none",
                          t.status === "A" ? "bg-emerald-500/10 text-emerald-700" : "bg-rose-500/10 text-rose-700")}>
                          {t.status === "A" ? "Active" : "Inactive"}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>

          {/* Footer Bar */}
          <div className="flex items-center justify-between p-2.5 border-t shrink-0 bg-muted/5">
            <div className="flex items-center gap-1.5">
              <Button
                size="sm"
                className="h-7 text-[11px] font-semibold bg-orange-600 hover:bg-orange-700 text-white"
                onClick={openAdd}
              >
                <Plus className="mr-1 h-3 w-3" />เพิ่มข้อมูล (F1)
              </Button>
            </div>

            {/* Right: Pagination + ออก (F3) pinned to far right */}
            <div className="flex items-center gap-3">
              {totalPages > 1 && (
                <div className="flex items-center gap-1">
                  <span className="text-[10px] text-muted-foreground mr-2">
                    แสดง {Math.min((page - 1) * PAGE_SIZE + 1, total)}–{Math.min(page * PAGE_SIZE, total)} จาก {total}
                  </span>
                  <Button variant="outline" size="icon" className="h-7 w-7" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </Button>
                  <span className="text-xs px-2 font-medium">{page} / {totalPages}</span>
                  <Button variant="outline" size="icon" className="h-7 w-7" disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              )}
              <Button
                variant="outline"
                size="sm"
                className="h-7 text-xs font-medium text-slate-700 dark:text-slate-200"
                onClick={() => router.push("/setup1")}
              >
                ออก (F3)
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Add/Edit Dialog — Fixed Header & Footer, Scrollable Body */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-3xl max-h-[90vh] flex flex-col p-0 overflow-hidden">
          <DialogHeader className="p-4 pb-2 border-b shrink-0">
            <DialogTitle className="text-sm font-bold flex items-center gap-2">
              <span className="p-1 rounded-md bg-orange-600 text-white">
                <Warehouse className="h-3.5 w-3.5" />
              </span>
              {editTarget ? "แก้ไขข้อมูลสินค้าคงคลังต้นงวด (BIKIM1)" : "เพิ่มข้อมูลสินค้าคงคลังต้นงวดใหม่ (BIKIM1)"}
            </DialogTitle>
            <DialogDescription className="text-[10px]">
              ป้อนรายละเอียดสต็อกเริ่มต้น ปริมาณและต้นทุน 2 ระดับตามมาตรฐาน AS/400
            </DialogDescription>
          </DialogHeader>

          {/* Scrollable Form Body */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {error && (
              <div className="p-2 text-xs bg-red-50 text-red-600 border border-red-200 rounded">
                {error}
              </div>
            )}

            <div className="grid grid-cols-4 gap-3 text-xs">
              <div className="space-y-1">
                <Label className="text-[10px] font-semibold text-muted-foreground">บริษัท</Label>
                <SearchableLookupInput
                  value={form.company || ""}
                  onChange={val => setF("company", val)}
                  onSelect={item => setF("company", item.name ? `${item.code} - ${item.name}` : item.code)}
                  formatSelected={item => item.name ? `${item.code} - ${item.name}` : item.code}
                  lookupUrl={`${API}/api/v1/setup1/lookup/companies`}
                  disabled={!!editTarget}
                  maxLength={60}
                  dropdownWidth="w-80 sm:w-96"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[10px] font-semibold text-muted-foreground">รหัสคลังสินค้า</Label>
                <SearchableLookupInput
                  value={form.whs_code || ""}
                  onChange={val => setF("whs_code", val)}
                  onSelect={item => setF("whs_code", item.name ? `${item.code} - ${item.name}` : item.code)}
                  formatSelected={item => item.name ? `${item.code} - ${item.name}` : item.code}
                  lookupUrl={`${API}/api/v1/setup1/lookup/warehouses`}
                  disabled={!!editTarget}
                  maxLength={60}
                  dropdownWidth="w-72 sm:w-80"
                />
              </div>
              <div className="space-y-1 col-span-2">
                <Label className="text-[10px] font-semibold text-muted-foreground">รหัสสินค้า</Label>
                <SearchableLookupInput
                  value={form.item_no || ""}
                  onChange={val => setF("item_no", val)}
                  onSelect={handleProductSelect}
                  lookupUrl={`${API}/api/v1/setup1/lookup/products`}
                  disabled={!!editTarget}
                  maxLength={20}
                  dropdownWidth="w-80 sm:w-[480px]"
                />
              </div>

              <div className="space-y-1 col-span-2">
                <Label className="text-[10px] font-semibold text-muted-foreground">ชื่อสินค้า</Label>
                <Input
                  className="h-7 text-xs"
                  value={form.item_name || ""}
                  onChange={e => setF("item_name", e.target.value)}
                  maxLength={50}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[10px] font-semibold text-muted-foreground">รหัสสี</Label>
                <SearchableLookupInput
                  value={form.color_code || ""}
                  onChange={val => setF("color_code", val)}
                  onSelect={item => setF("color_code", item.name ? `${item.code} - ${item.name}` : item.code)}
                  formatSelected={item => item.name ? `${item.code} - ${item.name}` : item.code}
                  lookupUrl={`${API}/api/v1/setup1/lookup/colors`}
                  disabled={!!editTarget}
                  maxLength={60}
                  dropdownWidth="w-72 sm:w-80"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[10px] font-semibold text-muted-foreground">หมายเลขตัวถัง</Label>
                <SearchableLookupInput
                  value={form.frame_no || ""}
                  onChange={val => setF("frame_no", val)}
                  onSelect={item => setF("frame_no", item.code)}
                  lookupUrl={`${API}/api/v1/setup1/lookup/chassis`}
                  disabled={!!editTarget}
                  maxLength={30}
                  dropdownWidth="w-80 sm:w-96"
                />
              </div>

              {/* Level 1 Quantities & Costs */}
              <div className="col-span-4 grid grid-cols-3 gap-3 p-3 bg-slate-50 dark:bg-slate-900/50 rounded-lg border">
                <div className="col-span-3 flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">ระดับ 1 (Level-1 Units & Stock)</span>
                  {unitCost1 > 0 && (
                    <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium">
                      ต้นทุนต่อหน่วย: {fmtAmt(unitCost1)} บาท
                    </span>
                  )}
                </div>
                <div className="space-y-1">
                  <Label className="text-[10px] font-semibold text-muted-foreground">หน่วยนับระดับ 1</Label>
                  <Input
                    className="h-7 text-xs"
                    value={form.unit || ""}
                    onChange={e => setF("unit", e.target.value)}
                    maxLength={10}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[10px] font-semibold text-muted-foreground">จำนวนระดับ 1</Label>
                  <AS400AmountInput
                    decimals={0}
                    className="h-7 text-xs text-right font-mono"
                    value={form.qty1 ?? 0}
                    onChange={val => handleQty1Change(val)}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[10px] font-semibold text-muted-foreground">ต้นทุนรวมระดับ 1</Label>
                  <AS400AmountInput
                    decimals={2}
                    className="h-7 text-xs text-right font-mono"
                    value={form.cost1 ?? 0}
                    onChange={val => setF("cost1", Math.max(0, Math.round(val * 100) / 100))}
                  />
                </div>
              </div>

              {/* Level 2 Quantities & Costs */}
              <div className="col-span-4 grid grid-cols-3 gap-3 p-3 bg-slate-50 dark:bg-slate-900/50 rounded-lg border">
                <div className="col-span-3 flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                    ระดับ 2 (Level-2 Units & Stock){convQty > 1 ? ` · อัตราแปลง 1:${convQty}` : ""}
                  </span>
                  {unitCost2 > 0 && convQty > 1 && (
                    <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium">
                      ต้นทุนต่อหน่วย: {formatDecimal(unitCost2, 3)} บาท
                    </span>
                  )}
                </div>
                <div className="space-y-1">
                  <Label className="text-[10px] font-semibold text-muted-foreground">หน่วยนับระดับ 2</Label>
                  <Input
                    className="h-7 text-xs"
                    disabled={convQty <= 1}
                    value={form.unit2 || ""}
                    onChange={e => setF("unit2", e.target.value)}
                    maxLength={10}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[10px] font-semibold text-muted-foreground">จำนวนระดับ 2</Label>
                  <AS400AmountInput
                    decimals={0}
                    disabled={convQty <= 1}
                    className={cn("h-7 text-xs text-right font-mono", convQty <= 1 && "bg-slate-100 dark:bg-slate-800 text-slate-400")}
                    value={form.qty2 ?? 0}
                    onChange={val => handleQty2Change(val)}
                    onBlur={handleQty2Blur}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[10px] font-semibold text-muted-foreground">ต้นทุนรวมระดับ 2</Label>
                  <AS400AmountInput
                    decimals={2}
                    disabled={convQty <= 1}
                    className={cn("h-7 text-xs text-right font-mono", convQty <= 1 && "bg-slate-100 dark:bg-slate-800 text-slate-400")}
                    value={form.cost2 ?? 0}
                    onChange={val => setF("cost2", Math.max(0, Math.round(val * 100) / 100))}
                  />
                </div>
              </div>

              {/* Status Toggle */}
              <div className="space-y-1 col-span-4 pt-1">
                <Label className="text-[10px] font-semibold text-muted-foreground">สถานะ</Label>
                <div className="flex gap-2 w-72">
                  <button
                    type="button"
                    onClick={() => setF("status", "A")}
                    className={cn(
                      "flex-1 h-7 text-xs font-medium rounded border transition-colors",
                      form.status === "A"
                        ? "bg-emerald-600 text-white border-emerald-600"
                        : "bg-white text-muted-foreground hover:bg-slate-50 border-slate-200"
                    )}
                  >
                    Active (ใช้งาน)
                  </button>
                  <button
                    type="button"
                    onClick={() => setF("status", "I")}
                    className={cn(
                      "flex-1 h-7 text-xs font-medium rounded border transition-colors",
                      form.status === "I"
                        ? "bg-rose-600 text-white border-rose-600"
                        : "bg-white text-muted-foreground hover:bg-slate-50 border-slate-200"
                    )}
                  >
                    Inactive (ปิดใช้งาน)
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Fixed Modal Footer */}
          <DialogFooter className="p-3 border-t bg-muted/10 shrink-0 flex justify-between items-center sm:justify-between">
            <Button variant="outline" size="sm" className="h-7 text-xs font-semibold" onClick={() => setDialogOpen(false)} disabled={saving}>
              <X className="mr-1 h-3 w-3" />ยกเลิก (F12)
            </Button>
            <Button size="sm" className="h-7 text-xs font-semibold bg-orange-600 hover:bg-orange-700 text-white" onClick={handleSave} disabled={saving}>
              {saving ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <Save className="mr-1 h-3 w-3" />}
              บันทึกข้อมูล
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
