"use client"

import { useState, useEffect, useCallback, useRef } from "react"
import { useRouter } from "next/navigation"
import { Target, Plus, Search, ChevronLeft, ChevronRight, X, Save, Loader2 } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { cn } from "@/lib/utils"

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"

interface ProductTarget {
  company: string
  branch: string
  year: number
  product_type: string
  product_name?: string | null
  description: string | null
  qty01: number; qty02: number; qty03: number; qty04: number
  qty05: number; qty06: number; qty07: number; qty08: number
  qty09: number; qty10: number; qty11: number; qty12: number
  amt01: number; amt02: number; amt03: number; amt04: number
  amt05: number; amt06: number; amt07: number; amt08: number
  amt09: number; amt10: number; amt11: number; amt12: number
  status: string
}

interface CustomerTarget {
  company: string
  branch: string
  year: number
  product_type: string
  product_name?: string | null
  customer_no: string
  customer_name?: string | null
  description: string | null
  qty01: number; qty02: number; qty03: number; qty04: number
  qty05: number; qty06: number; qty07: number; qty08: number
  qty09: number; qty10: number; qty11: number; qty12: number
  amt01: number; amt02: number; amt03: number; amt04: number
  amt05: number; amt06: number; amt07: number; amt08: number
  amt09: number; amt10: number; amt11: number; amt12: number
  status: string
}

interface CustomerFormState extends Partial<CustomerTarget> {
  customer_name?: string
  product_name?: string
}

const MONTHS_TH = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."]

const emptyProductForm = (): Partial<ProductTarget> => ({
  company: "99", branch: "01", year: 2568, product_type: "", description: "",
  qty01: 0, qty02: 0, qty03: 0, qty04: 0, qty05: 0, qty06: 0,
  qty07: 0, qty08: 0, qty09: 0, qty10: 0, qty11: 0, qty12: 0,
  amt01: 0, amt02: 0, amt03: 0, amt04: 0, amt05: 0, amt06: 0,
  amt07: 0, amt08: 0, amt09: 0, amt10: 0, amt11: 0, amt12: 0,
  status: "A",
})

const emptyCustomerForm = (): CustomerFormState => ({
  company: "99", branch: "01", year: 2568, product_type: "", customer_no: "", customer_name: "", product_name: "", description: "",
  qty01: 0, qty02: 0, qty03: 0, qty04: 0, qty05: 0, qty06: 0,
  qty07: 0, qty08: 0, qty09: 0, qty10: 0, qty11: 0, qty12: 0,
  amt01: 0, amt02: 0, amt03: 0, amt04: 0, amt05: 0, amt06: 0,
  amt07: 0, amt08: 0, amt09: 0, amt10: 0, amt11: 0, amt12: 0,
  status: "A",
})

const fmt = (n: number) => (n ?? 0).toLocaleString("th-TH", { minimumFractionDigits: 0 })
const fmtAmt = (n: number) => (n ?? 0).toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })

const sumQty = (t: any) =>
  [t?.qty01, t?.qty02, t?.qty03, t?.qty04, t?.qty05, t?.qty06, t?.qty07, t?.qty08, t?.qty09, t?.qty10, t?.qty11, t?.qty12].reduce((a, b) => (a || 0) + (b || 0), 0)

const sumAmt = (t: any) =>
  [t?.amt01, t?.amt02, t?.amt03, t?.amt04, t?.amt05, t?.amt06, t?.amt07, t?.amt08, t?.amt09, t?.amt10, t?.amt11, t?.amt12].reduce((a, b) => (a || 0) + (b || 0), 0)

// ── Searchable Lookup Combobox Component ─────────────────────────────────────

interface LookupItem {
  code: string
  name: string
}

interface SearchableLookupInputProps {
  value: string
  onChange: (value: string) => void
  onSelect: (item: LookupItem) => void
  lookupUrl: string
  disabled?: boolean
  maxLength?: number
  className?: string
}

function SearchableLookupInput({
  value,
  onChange,
  onSelect,
  lookupUrl,
  disabled = false,
  maxLength,
  className,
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
      const url = new URL(lookupUrl)
      if (query.trim()) {
        url.searchParams.set("search", query.trim())
      }
      url.searchParams.set("limit", "25")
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
    onChange(item.code)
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
              fetchOptions(value)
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
              setOpen(prev => !prev)
              if (!open) {
                fetchOptions(value)
              }
              inputRef.current?.focus()
            }}
            className="absolute right-1 text-muted-foreground hover:text-foreground p-0.5"
          >
            {loading ? <Loader2 className="h-3 w-3 animate-spin text-purple-600" /> : <Search className="h-3 w-3" />}
          </button>
        )}
      </div>

      {open && !disabled && (
        <div className="absolute left-0 top-full mt-1 w-80 sm:w-96 max-w-[90vw] z-[100] rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden animate-in fade-in-50 zoom-in-95">
          <div className="max-h-60 overflow-y-auto p-1 divide-y divide-slate-100 dark:divide-slate-800 text-xs bg-white dark:bg-slate-900">
            {loading && items.length === 0 ? (
              <div className="flex items-center justify-center p-3 text-slate-500 text-xs">
                <Loader2 className="h-3.5 w-3.5 animate-spin mr-2 text-purple-600" />
                กำลังค้นหา...
              </div>
            ) : items.length === 0 ? (
              <div className="p-3 text-center text-slate-500 text-xs">
                ไม่พบข้อมูล
              </div>
            ) : (
              items.map((item, idx) => {
                const isFocused = idx === focusedIndex
                return (
                  <button
                    key={`${item.code}-${idx}`}
                    type="button"
                    onClick={() => handleSelect(item)}
                    className={cn(
                      "w-full text-left px-2.5 py-1.5 flex flex-col gap-0.5 rounded transition-colors",
                      isFocused
                        ? "bg-purple-100 dark:bg-purple-950/80 text-purple-900 dark:text-purple-100"
                        : "hover:bg-slate-100 dark:hover:bg-slate-800/80 text-slate-900 dark:text-slate-100"
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold text-xs text-slate-900 dark:text-slate-100">
                        {item.code}
                      </span>
                    </div>
                    {item.name && (
                      <span className="text-[11px] text-slate-600 dark:text-slate-400 truncate">
                        {item.name}
                      </span>
                    )}
                  </button>
                )
              })
            )}
          </div>
        </div>
      )}
    </div>
  )
}

// ── Main Page Component ──────────────────────────────────────────────────────

export default function SSM160Page() {
  const router = useRouter()
  const [activeTab, setActiveTab] = useState<"product" | "customer">("product")

  // Data state
  const [productItems, setProductItems] = useState<ProductTarget[]>([])
  const [customerItems, setCustomerItems] = useState<CustomerTarget[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState("")
  const [yearFilter, setYearFilter] = useState("")
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)

  // Selection state
  const [selectedProduct, setSelectedProduct] = useState<ProductTarget | null>(null)
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerTarget | null>(null)

  // Dialog state
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editProductTarget, setEditProductTarget] = useState<ProductTarget | null>(null)
  const [editCustomerTarget, setEditCustomerTarget] = useState<CustomerTarget | null>(null)

  // Form states
  const [productForm, setProductForm] = useState<Partial<ProductTarget>>(emptyProductForm())
  const [customerForm, setCustomerForm] = useState<CustomerFormState>(emptyCustomerForm())
  const [error, setError] = useState("")

  const PAGE_SIZE = 12

  const fetchData = useCallback(async () => {
    setLoading(true)
    setError("")
    try {
      const params = new URLSearchParams({ page: String(page), page_size: String(PAGE_SIZE) })
      if (search) params.set("search", search)
      if (yearFilter) params.set("year", yearFilter)

      if (activeTab === "product") {
        const res = await fetch(`${API}/api/v1/setup1/sales-targets?${params}`)
        if (!res.ok) throw new Error()
        const data = await res.json()
        setProductItems(data.items)
        setTotal(data.total)
      } else {
        const res = await fetch(`${API}/api/v1/setup1/customer-sales-targets?${params}`)
        if (!res.ok) throw new Error()
        const data = await res.json()
        setCustomerItems(data.items)
        setTotal(data.total)
      }
    } catch {
      setError("โหลดข้อมูลล้มเหลว")
    } finally {
      setLoading(false)
    }
  }, [page, search, yearFilter, activeTab])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  const handleTabChange = (tab: "product" | "customer") => {
    setActiveTab(tab)
    setPage(1)
    setSearch("")
    setYearFilter("")
    setSelectedProduct(null)
    setSelectedCustomer(null)
  }

  // Add/Edit trigger handlers
  const openAdd = useCallback(() => {
    setError("")
    if (activeTab === "product") {
      setEditProductTarget(null)
      setProductForm(emptyProductForm())
    } else {
      setEditCustomerTarget(null)
      setCustomerForm(emptyCustomerForm())
    }
    setDialogOpen(true)
  }, [activeTab])

  const openEditProduct = useCallback((target: ProductTarget) => {
    setError("")
    setEditProductTarget(target)
    setProductForm({
      ...target,
      description: target.description || target.product_name || "",
    })
    setDialogOpen(true)
  }, [])

  const openEditCustomer = useCallback((target: CustomerTarget) => {
    setError("")
    setEditCustomerTarget(target)
    setCustomerForm({
      ...target,
      customer_name: target.customer_name || target.description || "",
      product_name: target.product_name || "",
    })
    setDialogOpen(true)
  }, [])

  // Keyboard shortcut listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // F1 = Add
      if (e.key === "F1") {
        e.preventDefault()
        openAdd()
      }
      // F3 = Exit
      if (e.key === "F3") {
        e.preventDefault()
        if (dialogOpen) {
          setDialogOpen(false)
        } else {
          router.push("/setup1")
        }
      }
      // F12 = Cancel
      if (e.key === "F12") {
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
  }, [dialogOpen, openAdd, router])

  const setProductF = (k: keyof ProductTarget, v: any) => setProductForm(f => ({ ...f, [k]: v }))
  const setCustomerF = (k: keyof CustomerFormState, v: any) => setCustomerForm(f => ({ ...f, [k]: v }))

  // Save handler
  const handleSave = async () => {
    setSaving(true)
    setError("")
    try {
      if (activeTab === "product") {
        const url = editProductTarget
          ? `${API}/api/v1/setup1/sales-targets/${editProductTarget.company}/${editProductTarget.branch}/${editProductTarget.year}/${editProductTarget.product_type}`
          : `${API}/api/v1/setup1/sales-targets`
        const method = editProductTarget ? "PUT" : "POST"
        const res = await fetch(url, {
          method,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(productForm),
        })
        if (!res.ok) {
          const err = await res.json()
          throw new Error(err.detail || "บันทึกล้มเหลว")
        }
      } else {
        const url = editCustomerTarget
          ? `${API}/api/v1/setup1/customer-sales-targets/${editCustomerTarget.company}/${editCustomerTarget.branch}/${editCustomerTarget.year}/${editCustomerTarget.product_type}/${editCustomerTarget.customer_no}`
          : `${API}/api/v1/setup1/customer-sales-targets`
        const method = editCustomerTarget ? "PUT" : "POST"
        const payload = {
          ...customerForm,
          description: customerForm.customer_name || customerForm.description || "",
        }
        const res = await fetch(url, {
          method,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        })
        if (!res.ok) {
          const err = await res.json()
          throw new Error(err.detail || "บันทึกล้มเหลว")
        }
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
          <span className="text-xs font-bold text-foreground tracking-wide">SSM160</span>
          <div className="h-4 w-px bg-border" />
          <span className="text-xs font-semibold text-foreground">
            {activeTab === "product" ? "กำหนดเป้าหมายขายสินค้า" : "กำหนดเป้าหมายยอดขายรายลูกค้า"}
          </span>
          <span className="text-[10px] text-muted-foreground hidden sm:inline">
            (Maintain Sales Target Master)
          </span>
        </div>
      </div>

      <div className="flex gap-2 px-3 py-1.5 bg-muted/10 border-b shrink-0">
        <button
          onClick={() => handleTabChange("product")}
          className={cn(
            "px-4 py-1.5 text-xs font-semibold rounded-md transition-all",
            activeTab === "product"
              ? "bg-purple-600 text-white shadow-sm"
              : "bg-white text-muted-foreground hover:text-foreground border"
          )}
        >
          เป้าหมายตามประเภทสินค้า
        </button>
        <button
          onClick={() => handleTabChange("customer")}
          className={cn(
            "px-4 py-1.5 text-xs font-semibold rounded-md transition-all",
            activeTab === "customer"
              ? "bg-purple-600 text-white shadow-sm"
              : "bg-white text-muted-foreground hover:text-foreground border"
          )}
        >
          เป้าหมายตามรายลูกค้า
        </button>
      </div>

      <Card className="border shadow-sm bg-white flex-1 flex flex-col overflow-hidden">
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3 border-b p-4 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-purple-500/10 border border-purple-500/20 flex items-center justify-center">
              <Target className="h-4 w-4 text-purple-600" />
            </div>
            <div>
              <CardTitle className="text-sm font-bold tracking-tight">
                {activeTab === "product" ? "กำหนดเป้าหมายขายสินค้า" : "กำหนดเป้าหมายยอดขายรายลูกค้า"}
              </CardTitle>
              <p className="text-[10px] text-muted-foreground mt-0.5">
                โปรแกรม SSM160 · กำหนดตัวเลขเป้าหมายขายรายปี/รายเดือน · {total} รายการ
                <span className="text-amber-600 dark:text-amber-400 font-medium ml-1.5">(ดับเบิลคลิกที่แถวเพื่อแก้ไขข้อมูล)</span>
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative w-64">
              <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                placeholder={activeTab === "product" ? "ค้นหารหัสสินค้า / คำอธิบาย..." : "ค้นหารหัสลูกค้า / สินค้า..."}
                value={search}
                onChange={e => { setSearch(e.target.value); setPage(1) }}
                className="pl-8 h-7 text-xs bg-slate-50/50"
              />
            </div>
            <Button
              variant="outline"
              size="sm"
              className="h-7 text-xs font-semibold bg-purple-600 hover:bg-purple-700 text-white"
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
            {activeTab === "product" ? (
              <Table className="text-xs">
                <TableHeader className="bg-muted/40 sticky top-0">
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="font-semibold text-foreground w-24">บ./สาขา</TableHead>
                    <TableHead className="font-semibold text-foreground w-20">ปี พ.ศ.</TableHead>
                    <TableHead className="font-semibold text-foreground w-40">รหัสประเภทสินค้า/รุ่น</TableHead>
                    <TableHead className="font-semibold text-foreground">ชื่อสินค้า</TableHead>
                    <TableHead className="font-semibold text-foreground text-right w-28">รวมเป้า (คัน)</TableHead>
                    <TableHead className="font-semibold text-foreground text-right w-36">รวมเป้า (บาท)</TableHead>
                    <TableHead className="font-semibold text-foreground text-center w-20">สถานะ</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableRow><TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                      <Loader2 className="h-4 w-4 animate-spin inline mr-2" />กำลังโหลด...
                    </TableCell></TableRow>
                  ) : productItems.length === 0 ? (
                    <TableRow><TableCell colSpan={7} className="text-center py-8 text-muted-foreground">ไม่พบข้อมูล</TableCell></TableRow>
                  ) : productItems.map((t, idx) => {
                    const isSelected = selectedProduct?.company === t.company && selectedProduct?.branch === t.branch && selectedProduct?.product_type === t.product_type
                    return (
                      <TableRow
                        key={`${t.company}-${t.branch}-${t.year}-${t.product_type}-${idx}`}
                        onClick={() => setSelectedProduct(isSelected ? null : t)}
                        onDoubleClick={() => openEditProduct(t)}
                        className={cn(
                          "cursor-pointer transition-colors border-b",
                          isSelected
                            ? "bg-purple-500/5 hover:bg-purple-500/10 border-l-2 border-l-purple-600"
                            : "hover:bg-muted/20"
                        )}
                      >
                        <TableCell className="font-mono font-medium">{t.company}/{t.branch}</TableCell>
                        <TableCell className="font-mono">{t.year}</TableCell>
                        <TableCell className="font-mono font-bold text-slate-800">{t.product_type}</TableCell>
                        <TableCell className="text-slate-700 dark:text-slate-300">{t.description || t.product_name || "—"}</TableCell>
                        <TableCell className="text-right font-mono font-semibold">{fmt(sumQty(t))}</TableCell>
                        <TableCell className="text-right font-mono font-semibold">{fmtAmt(sumAmt(t))}</TableCell>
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
            ) : (
              <Table className="text-xs">
                <TableHeader className="bg-muted/40 sticky top-0">
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="font-semibold text-foreground w-20">บ./สาขา</TableHead>
                    <TableHead className="font-semibold text-foreground w-20">ปี พ.ศ.</TableHead>
                    <TableHead className="font-semibold text-foreground w-24">รหัสลูกค้า</TableHead>
                    <TableHead className="font-semibold text-foreground min-w-[150px]">ชื่อลูกค้า</TableHead>
                    <TableHead className="font-semibold text-foreground w-32">ประเภทสินค้า/รุ่น</TableHead>
                    <TableHead className="font-semibold text-foreground min-w-[150px]">ชื่อสินค้า</TableHead>
                    <TableHead className="font-semibold text-foreground text-right w-28">รวมเป้า (คัน)</TableHead>
                    <TableHead className="font-semibold text-foreground text-right w-36">รวมเป้า (บาท)</TableHead>
                    <TableHead className="font-semibold text-foreground text-center w-20">สถานะ</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableRow><TableCell colSpan={9} className="text-center py-8 text-muted-foreground">
                      <Loader2 className="h-4 w-4 animate-spin inline mr-2" />กำลังโหลด...
                    </TableCell></TableRow>
                  ) : customerItems.length === 0 ? (
                    <TableRow><TableCell colSpan={9} className="text-center py-8 text-muted-foreground">ไม่พบข้อมูล</TableCell></TableRow>
                  ) : customerItems.map((t, idx) => {
                    const isSelected = selectedCustomer?.company === t.company && selectedCustomer?.branch === t.branch && selectedCustomer?.product_type === t.product_type && selectedCustomer?.customer_no === t.customer_no
                    return (
                      <TableRow
                        key={`${t.company}-${t.branch}-${t.year}-${t.product_type}-${t.customer_no}-${idx}`}
                        onClick={() => setSelectedCustomer(isSelected ? null : t)}
                        onDoubleClick={() => openEditCustomer(t)}
                        className={cn(
                          "cursor-pointer transition-colors border-b",
                          isSelected
                            ? "bg-purple-500/5 hover:bg-purple-500/10 border-l-2 border-l-purple-600"
                            : "hover:bg-muted/20"
                        )}
                      >
                        <TableCell className="font-mono font-medium">{t.company}/{t.branch}</TableCell>
                        <TableCell className="font-mono">{t.year}</TableCell>
                        <TableCell className="font-mono font-bold text-slate-800">{t.customer_no}</TableCell>
                        <TableCell className="text-slate-700 dark:text-slate-300 truncate max-w-[200px]" title={t.customer_name || t.description || ""}>
                          {t.customer_name || t.description || "—"}
                        </TableCell>
                        <TableCell className="font-mono">{t.product_type}</TableCell>
                        <TableCell className="text-slate-700 dark:text-slate-300 truncate max-w-[200px]" title={t.product_name || ""}>
                          {t.product_name || "—"}
                        </TableCell>
                        <TableCell className="text-right font-mono font-semibold">{fmt(sumQty(t))}</TableCell>
                        <TableCell className="text-right font-mono font-semibold">{fmtAmt(sumAmt(t))}</TableCell>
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
            )}
          </div>

          {/* Table Footer with Pagination & Exit Button */}
          <div className="p-3 border-t bg-muted/10 shrink-0 flex justify-between items-center">
            {/* Left: เพิ่มข้อมูล (F1) button */}
            <div>
              <Button
                variant="outline"
                size="sm"
                className="h-7 text-xs font-semibold bg-purple-600 hover:bg-purple-700 text-white"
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

      {/* Add/Edit Dialog — Fixed Header & Footer, Scrollable Content */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-4xl max-h-[90vh] flex flex-col p-0 overflow-hidden">
          <DialogHeader className="p-4 pb-2 border-b shrink-0">
            <DialogTitle className="text-sm font-bold flex items-center gap-2">
              <span className="p-1 rounded-md bg-purple-600 text-white">
                <Target className="h-3.5 w-3.5" />
              </span>
              {activeTab === "product"
                ? (editProductTarget ? "แก้ไขข้อมูลเป้าหมายสินค้า" : "เพิ่มข้อมูลเป้าหมายสินค้าใหม่")
                : (editCustomerTarget ? "แก้ไขข้อมูลเป้าหมายรายลูกค้า" : "เพิ่มข้อมูลเป้าหมายรายลูกค้าใหม่")
              }
            </DialogTitle>
            <DialogDescription className="text-[10px]">
              ป้อนรายละเอียดเป้าหมายยอดขายเป็นรายเดือน เพื่อใช้ประเมินสถิติและเปรียบเทียบยอดขายจริง
            </DialogDescription>
          </DialogHeader>

          {/* Scrollable Form Body */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {error && (
              <div className="p-2 text-xs bg-red-50 text-red-600 border border-red-200 rounded">
                {error}
              </div>
            )}

            {activeTab === "product" ? (
              <div className="grid grid-cols-12 gap-3 text-xs">
                <div className="space-y-1 col-span-3">
                  <Label className="text-[10px] font-semibold text-muted-foreground">บริษัท</Label>
                  <Input
                    className={cn("h-7 text-xs font-mono", editProductTarget && "text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]")}
                    value={productForm.company || ""}
                    onChange={e => setProductF("company", e.target.value)}
                    disabled={!!editProductTarget}
                    maxLength={2}
                  />
                </div>
                <div className="space-y-1 col-span-3">
                  <Label className="text-[10px] font-semibold text-muted-foreground">สาขา</Label>
                  <Input
                    className={cn("h-7 text-xs font-mono", editProductTarget && "text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]")}
                    value={productForm.branch || ""}
                    onChange={e => setProductF("branch", e.target.value)}
                    disabled={!!editProductTarget}
                    maxLength={2}
                  />
                </div>
                <div className="space-y-1 col-span-3">
                  <Label className="text-[10px] font-semibold text-muted-foreground">ปี พ.ศ.</Label>
                  <Input
                    className={cn("h-7 text-xs font-mono", editProductTarget && "text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]")}
                    type="number"
                    value={productForm.year || 2568}
                    onChange={e => setProductF("year", Number(e.target.value))}
                    disabled={!!editProductTarget}
                  />
                </div>
                <div className="space-y-1 col-span-3">
                  <Label className="text-[10px] font-semibold text-muted-foreground">ประเภทสินค้า/รุ่น</Label>
                  <SearchableLookupInput
                    value={productForm.product_type || ""}
                    onChange={val => setProductF("product_type", val)}
                    onSelect={item => {
                      setProductF("product_type", item.code)
                      setProductF("description", item.name)
                    }}
                    lookupUrl={`${API}/api/v1/setup1/lookup/products`}
                    disabled={!!editProductTarget}
                    maxLength={20}
                  />
                </div>
                <div className="space-y-1 col-span-8">
                  <Label className="text-[10px] font-semibold text-muted-foreground">ชื่อสินค้า</Label>
                  <Input
                    className="h-7 text-xs"
                    value={productForm.description || ""}
                    onChange={e => setProductF("description", e.target.value)}
                    maxLength={100}
                  />
                </div>
                <div className="space-y-1 col-span-4">
                  <Label className="text-[10px] font-semibold text-muted-foreground">สถานะ</Label>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setProductF("status", "A")}
                      className={cn(
                        "flex-1 h-7 text-xs font-medium rounded border transition-colors",
                        productForm.status === "A"
                          ? "bg-emerald-600 text-white border-emerald-600"
                          : "bg-white text-muted-foreground hover:bg-slate-50 border-slate-200"
                      )}
                    >
                      Active (ใช้งาน)
                    </button>
                    <button
                      type="button"
                      onClick={() => setProductF("status", "I")}
                      className={cn(
                        "flex-1 h-7 text-xs font-medium rounded border transition-colors",
                        productForm.status === "I"
                          ? "bg-rose-600 text-white border-rose-600"
                          : "bg-white text-muted-foreground hover:bg-slate-50 border-slate-200"
                      )}
                    >
                      Inactive (ปิดใช้งาน)
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-12 gap-3 text-xs">
                <div className="space-y-1 col-span-2">
                  <Label className="text-[10px] font-semibold text-muted-foreground">บริษัท</Label>
                  <Input
                    className={cn("h-7 text-xs font-mono", editCustomerTarget && "text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]")}
                    value={customerForm.company || ""}
                    onChange={e => setCustomerF("company", e.target.value)}
                    disabled={!!editCustomerTarget}
                    maxLength={2}
                  />
                </div>
                <div className="space-y-1 col-span-2">
                  <Label className="text-[10px] font-semibold text-muted-foreground">สาขา</Label>
                  <Input
                    className={cn("h-7 text-xs font-mono", editCustomerTarget && "text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]")}
                    value={customerForm.branch || ""}
                    onChange={e => setCustomerF("branch", e.target.value)}
                    disabled={!!editCustomerTarget}
                    maxLength={2}
                  />
                </div>
                <div className="space-y-1 col-span-2">
                  <Label className="text-[10px] font-semibold text-muted-foreground">ปี พ.ศ.</Label>
                  <Input
                    className={cn("h-7 text-xs font-mono", editCustomerTarget && "text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]")}
                    type="number"
                    value={customerForm.year || 2568}
                    onChange={e => setCustomerF("year", Number(e.target.value))}
                    disabled={!!editCustomerTarget}
                  />
                </div>
                <div className="space-y-1 col-span-3">
                  <Label className="text-[10px] font-semibold text-muted-foreground">รหัสลูกค้า</Label>
                  <SearchableLookupInput
                    value={customerForm.customer_no || ""}
                    onChange={val => setCustomerF("customer_no", val)}
                    onSelect={item => {
                      setCustomerF("customer_no", item.code)
                      setCustomerF("customer_name", item.name)
                    }}
                    lookupUrl={`${API}/api/v1/setup1/lookup/customers`}
                    disabled={!!editCustomerTarget}
                    maxLength={7}
                  />
                </div>
                <div className="space-y-1 col-span-3">
                  <Label className="text-[10px] font-semibold text-muted-foreground">ประเภทสินค้า/รุ่น</Label>
                  <SearchableLookupInput
                    value={customerForm.product_type || ""}
                    onChange={val => setCustomerF("product_type", val)}
                    onSelect={item => {
                      setCustomerF("product_type", item.code)
                      setCustomerF("product_name", item.name)
                    }}
                    lookupUrl={`${API}/api/v1/setup1/lookup/products`}
                    disabled={!!editCustomerTarget}
                    maxLength={20}
                  />
                </div>
                <div className="space-y-1 col-span-4">
                  <Label className="text-[10px] font-semibold text-muted-foreground">ชื่อลูกค้า</Label>
                  <Input
                    className="h-7 text-xs"
                    value={customerForm.customer_name || ""}
                    onChange={e => setCustomerF("customer_name", e.target.value)}
                    maxLength={100}
                  />
                </div>
                <div className="space-y-1 col-span-4">
                  <Label className="text-[10px] font-semibold text-muted-foreground">ชื่อสินค้า</Label>
                  <Input
                    className="h-7 text-xs"
                    value={customerForm.product_name || ""}
                    onChange={e => setCustomerF("product_name", e.target.value)}
                    maxLength={100}
                  />
                </div>
                <div className="space-y-1 col-span-4">
                  <Label className="text-[10px] font-semibold text-muted-foreground">สถานะ</Label>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setCustomerF("status", "A")}
                      className={cn(
                        "flex-1 h-7 text-xs font-medium rounded border transition-colors",
                        customerForm.status === "A"
                          ? "bg-emerald-600 text-white border-emerald-600"
                          : "bg-white text-muted-foreground hover:bg-slate-50 border-slate-200"
                      )}
                    >
                      Active (ใช้งาน)
                    </button>
                    <button
                      type="button"
                      onClick={() => setCustomerF("status", "I")}
                      className={cn(
                        "flex-1 h-7 text-xs font-medium rounded border transition-colors",
                        customerForm.status === "I"
                          ? "bg-rose-600 text-white border-rose-600"
                          : "bg-white text-muted-foreground hover:bg-slate-50 border-slate-200"
                      )}
                    >
                      Inactive (ปิดใช้งาน)
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Monthly inputs table */}
            <div className="space-y-1.5 mt-4">
              <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">
                เป้าหมายจำนวน (คัน) & มูลค่า (บาท) รายเดือน
              </p>
              <div className="rounded border overflow-x-auto bg-white">
                <Table className="text-xs">
                  <TableHeader className="bg-muted/30">
                    <TableRow className="hover:bg-transparent">
                      <TableHead className="font-bold text-slate-800 w-16 text-center">หัวข้อ</TableHead>
                      {MONTHS_TH.map(m => (
                        <TableHead key={m} className="font-bold text-slate-800 text-center w-[68px]">{m}</TableHead>
                      ))}
                      <TableHead className="font-bold text-slate-800 text-right w-20">รวม</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {/* Quantity row */}
                    <TableRow className="hover:bg-transparent">
                      <TableCell className="font-bold text-slate-500 text-center bg-slate-50/50">คัน</TableCell>
                      {Array.from({ length: 12 }, (_, i) => {
                        const k = `qty${String(i + 1).padStart(2, "0")}`
                        const val = activeTab === "product" ? (productForm as any)[k] : (customerForm as any)[k]
                        return (
                          <TableCell key={i} className="p-1">
                            <Input
                              className="h-7 text-xs text-right font-mono w-full p-1"
                              type="number"
                              min={0}
                              value={val === undefined ? 0 : val}
                              onFocus={e => e.target.select()}
                              onChange={e => {
                                const v = Number(e.target.value) || 0
                                if (activeTab === "product") {
                                  setProductF(k as any, v)
                                } else {
                                  setCustomerF(k as any, v)
                                }
                              }}
                            />
                          </TableCell>
                        )
                      })}
                      <TableCell className="text-right font-mono font-bold text-purple-600 bg-slate-50/30">
                        {fmt(activeTab === "product" ? sumQty(productForm) : sumQty(customerForm))}
                      </TableCell>
                    </TableRow>

                    {/* Amount row */}
                    <TableRow className="hover:bg-transparent">
                      <TableCell className="font-bold text-slate-500 text-center bg-slate-50/50">บาท (฿)</TableCell>
                      {Array.from({ length: 12 }, (_, i) => {
                        const k = `amt${String(i + 1).padStart(2, "0")}`
                        const val = activeTab === "product" ? (productForm as any)[k] : (customerForm as any)[k]
                        return (
                          <TableCell key={i} className="p-1">
                            <Input
                              className="h-7 text-xs text-right font-mono w-full p-1"
                              type="number"
                              min={0}
                              value={val === undefined ? 0 : val}
                              onFocus={e => e.target.select()}
                              onChange={e => {
                                const v = Number(e.target.value) || 0
                                if (activeTab === "product") {
                                  setProductF(k as any, v)
                                } else {
                                  setCustomerF(k as any, v)
                                }
                              }}
                            />
                          </TableCell>
                        )
                      })}
                      <TableCell className="text-right font-mono font-bold text-purple-600 bg-slate-50/30">
                        {fmtAmt(activeTab === "product" ? sumAmt(productForm) : sumAmt(customerForm))}
                      </TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </div>
            </div>
          </div>

          {/* Fixed Modal Footer */}
          <DialogFooter className="p-3 border-t bg-muted/10 shrink-0 flex justify-between items-center sm:justify-between">
            <Button variant="outline" size="sm" className="h-7 text-xs font-semibold" onClick={() => setDialogOpen(false)} disabled={saving}>
              <X className="mr-1 h-3 w-3" />ยกเลิก (F12)
            </Button>
            <Button size="sm" className="h-7 text-xs font-semibold bg-purple-600 hover:bg-purple-700 text-white" onClick={handleSave} disabled={saving}>
              {saving ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <Save className="mr-1 h-3 w-3" />}
              บันทึกเป้าหมาย
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
