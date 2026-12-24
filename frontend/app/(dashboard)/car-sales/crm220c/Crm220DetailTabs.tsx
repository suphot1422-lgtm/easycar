"use client"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { AS400AmountInput } from "@/components/ui/as400-amount-input"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Plus, Trash2, Search, ShoppingCart, Layers, FileSpreadsheet, RotateCcw } from "lucide-react"
import { formatCurrency, thaiBahtText } from "@/lib/utils"
import { DepositGlEntry, DepositLineItem, InitLookups, ReceivableAllocationRow, SalesTaxState, WhtState } from "./types"
import { Crm220TabTaxWht } from "./Crm220TabTaxWht"
import { Crm220ReceivableTable } from "./Crm220ReceivableTable"

interface Crm220DetailTabsProps {
  activeTab: "items" | "gl" | "tax"
  setActiveTab: (t: "items" | "gl" | "tax") => void
  lookups: InitLookups | null
  allocations: ReceivableAllocationRow[]
  loadingReceivables: boolean
  isAdvanceMode: boolean
  onToggleAdvanceMode: (val: boolean) => void
  defaultReceiptType: string
  onDefaultReceiptTypeChange: (code: string) => void
  deptFilter: string
  onDeptFilterChange: (code: string) => void
  onRefreshReceivables: () => void
  onPullCampaigns?: () => void
  onToggleReceivableRow: (key: string) => void
  onUpdateReceivableAmount: (key: string, amountPaid: number) => void
  onUpdateReceivableReceiptType: (key: string, receiptType: string) => void
  onSelectAllReceivables: () => void
  onDeselectAllReceivables: () => void
  items: DepositLineItem[]
  setItems: (items: DepositLineItem[]) => void
  glEntries: DepositGlEntry[]
  setGlEntries: (gl: DepositGlEntry[]) => void
  onResetAutoGl: () => void
  salesTax: SalesTaxState
  setSalesTax: (st: SalesTaxState) => void
  wht: WhtState
  setWht: (w: WhtState) => void
  isReadOnly: boolean
  hasCustomer: boolean
  onOpenGlAccountModal: (rowIdx: number) => void
  headerAmount: number
}

export function Crm220DetailTabs({
  activeTab,
  setActiveTab,
  lookups,
  allocations,
  loadingReceivables,
  isAdvanceMode,
  onToggleAdvanceMode,
  defaultReceiptType,
  onDefaultReceiptTypeChange,
  deptFilter,
  onDeptFilterChange,
  onRefreshReceivables,
  onPullCampaigns,
  onToggleReceivableRow,
  onUpdateReceivableAmount,
  onUpdateReceivableReceiptType,
  onSelectAllReceivables,
  onDeselectAllReceivables,
  items,
  setItems,
  glEntries,
  setGlEntries,
  onResetAutoGl,
  salesTax,
  setSalesTax,
  wht,
  setWht,
  isReadOnly,
  hasCustomer,
  onOpenGlAccountModal,
  headerAmount,
}: Crm220DetailTabsProps) {
  const receiptMap = new Map((lookups?.receipt_types || []).map((r) => [r.code, r]))
  const selectedAllocs = allocations.filter((a) => a.selected)

  const netAllocated = isAdvanceMode
    ? items.reduce((sum, it) => {
        const rt = receiptMap.get(it.receipt_type)
        const isCpn = rt?.is_coupon || it.is_coupon
        return sum + (isCpn ? -Number(it.amount || 0) : Number(it.amount || 0))
      }, 0)
    : selectedAllocs.reduce((sum, a) => sum + (a.is_coupon ? -Number(a.amount_paid || 0) : Number(a.amount_paid || 0)), 0)

  const whtAmt = wht.enabled ? Number(wht.wht_amount || 0) : 0
  const netReceipt = Math.max(0, Number((headerAmount || (netAllocated - whtAmt)).toFixed(2)))
  const taxCount = (salesTax.enabled ? 1 : 0) + (wht.enabled ? 1 : 0)

  const totalDebit = glEntries.reduce((s, g) => s + Number(g.debit_amount || 0), 0)
  const totalCredit = glEntries.reduce((s, g) => s + Number(g.credit_amount || 0), 0)

  const addEmptyItem = () => {
    setItems([
      ...items,
      {
        seq: items.length + 1,
        dept_code: "01",
        ref_year: 0,
        ref_doc_code: "",
        ref_doc_no: 0,
        ref_seq: 0,
        receipt_type: "01",
        is_coupon: false,
        amount: 0,
      },
    ])
  }

  const updateItem = (idx: number, patch: Partial<DepositLineItem>) => {
    const next = [...items]
    const updated = { ...next[idx], ...patch }
    if (patch.receipt_type !== undefined) {
      const rt = receiptMap.get(patch.receipt_type)
      updated.is_coupon = Boolean(rt?.is_coupon)
    }
    next[idx] = updated
    setItems(next)
  }

  const removeItem = (idx: number) => {
    if (items.length <= 1) return
    const next = items.filter((_, i) => i !== idx).map((it, i) => ({ ...it, seq: i + 1 }))
    setItems(next)
  }

  const addEmptyGl = () => {
    setGlEntries([
      ...glEntries,
      { seq: glEntries.length + 1, prefix: "0000", account_code: "", debit_amount: 0, credit_amount: 0, cheque_no: "", status: "A", narration: "" },
    ])
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden shadow-xs">
      {/* Toolbar (สไตล์เดียวกับ ARM210C) */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 shrink-0">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveTab("items")}
            className={`px-3 py-1.5 rounded-md text-xs font-bold flex items-center gap-1.5 transition-colors border ${
              activeTab === "items"
                ? "bg-blue-50/70 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800"
                : "text-slate-600 dark:text-slate-300 border-transparent hover:bg-slate-100 dark:hover:bg-slate-800"
            }`}
          >
            <ShoppingCart className="w-3.5 h-3.5" />
            <span>รายการค้างชำระ</span>
            <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-blue-100 text-blue-700 font-mono">
              {isAdvanceMode ? items.length : `${selectedAllocs.length}/${allocations.length}`}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("gl")}
            className={`px-3 py-1.5 rounded-md text-xs font-bold flex items-center gap-1.5 transition-colors border ${
              activeTab === "gl"
                ? "bg-blue-50/70 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800"
                : "text-slate-600 dark:text-slate-300 border-transparent hover:bg-slate-100 dark:hover:bg-slate-800"
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>การลงบัญชีแยกประเภท</span>
            <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-emerald-100 text-emerald-700 font-mono">
              {glEntries.length}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("tax")}
            className={`px-3 py-1.5 rounded-md text-xs font-bold flex items-center gap-1.5 transition-colors border ${
              activeTab === "tax"
                ? "bg-blue-50/70 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800"
                : "text-slate-600 dark:text-slate-300 border-transparent hover:bg-slate-100 dark:hover:bg-slate-800"
            }`}
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>ภาษีขายและหัก ณ ที่จ่าย</span>
            {taxCount > 0 && (
              <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-amber-100 text-amber-800 font-mono">
                {taxCount}
              </span>
            )}
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          {!isReadOnly && activeTab === "items" && !isAdvanceMode && (
            <>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={allocations.length === 0}
                onClick={onSelectAllReceivables}
                className="h-7 px-2.5 text-xs"
              >
                เลือกทั้งหมด
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={selectedAllocs.length === 0}
                onClick={onDeselectAllReceivables}
                className="h-7 px-2.5 text-xs"
              >
                ยกเลิกการเลือก
              </Button>
            </>
          )}
          {!isReadOnly && activeTab === "items" && isAdvanceMode && (
            <Button
              type="button"
              size="sm"
              onClick={addEmptyItem}
              className="h-7 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              <Plus className="w-3.5 h-3.5 mr-1" /> เพิ่มรายการ
            </Button>
          )}
          {!isReadOnly && activeTab === "gl" && (
            <>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={onResetAutoGl}
                className="h-7 px-2.5 text-xs"
              >
                <RotateCcw className="w-3.5 h-3.5 mr-1" /> คำนวณบัญชีอัตโนมัติ
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={addEmptyGl}
                className="h-7 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                <Plus className="w-3.5 h-3.5 mr-1" /> เพิ่มบรรทัดบัญชี
              </Button>
            </>
          )}
          <div className="px-2.5 py-1 rounded-md bg-fuchsia-50 dark:bg-fuchsia-950/40 border border-fuchsia-200 dark:border-fuchsia-800 text-fuchsia-700 dark:text-fuchsia-300 font-bold text-xs font-mono">
            ยอดรวมรับสุทธิ: {formatCurrency(netReceipt)} บาท
          </div>
        </div>
      </div>

      {/* Table Content */}
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
        {activeTab === "items" && !isAdvanceMode ? (
          <Crm220ReceivableTable
            lookups={lookups}
            allocations={allocations}
            loadingReceivables={loadingReceivables}
            isReadOnly={isReadOnly}
            hasCustomer={hasCustomer}
            defaultReceiptType={defaultReceiptType}
            onDefaultReceiptTypeChange={onDefaultReceiptTypeChange}
            deptFilter={deptFilter}
            onDeptFilterChange={onDeptFilterChange}
            isAdvanceMode={isAdvanceMode}
            onToggleAdvanceMode={onToggleAdvanceMode}
            onRefreshReceivables={onRefreshReceivables}
            onPullCampaigns={onPullCampaigns}
            onToggleRow={onToggleReceivableRow}
            onUpdateRowAmount={onUpdateReceivableAmount}
            onUpdateRowReceiptType={onUpdateReceivableReceiptType}
          />
        ) : activeTab === "items" && isAdvanceMode ? (
          <div className="flex-1 min-h-0 flex flex-col">
            <div className="shrink-0 px-3 py-1.5 bg-slate-50/80 dark:bg-slate-800/40 border-b border-slate-200 dark:border-slate-700 flex items-center gap-3 text-xs">
              <label className="inline-flex items-center gap-1.5 cursor-pointer font-semibold text-blue-700 dark:text-blue-300">
                <input
                  type="checkbox"
                  disabled={isReadOnly}
                  checked={isAdvanceMode}
                  onChange={(e) => onToggleAdvanceMode(e.target.checked)}
                  className="w-3.5 h-3.5 rounded border-slate-300 text-blue-600"
                />
                <span>รับเงินล่วงหน้า (ไม่อ้างเอกสารค้างชำระ)</span>
              </label>
            </div>
            <div className="flex-1 min-h-0 overflow-auto">
              <Table className="w-full text-xs border-collapse">
            <TableHeader className="bg-slate-100 dark:bg-slate-800 sticky top-0 z-10">
              <TableRow className="divide-x divide-slate-200/70 dark:divide-slate-700/70">
                <TableHead className="w-8 px-1 h-auto py-1 font-bold text-center">#</TableHead>
                <TableHead className="h-auto py-1 px-1.5 font-bold w-40">แผนก</TableHead>
                <TableHead className="h-auto py-1 px-1.5 font-bold w-60">ประเภทรายการรับเงิน</TableHead>
                <TableHead className="h-auto py-1 px-1.5 font-bold w-36">อ้างอิงเอกสาร</TableHead>
                <TableHead className="h-auto py-1 px-1.5 font-bold w-24 text-center">รูปแบบ</TableHead>
                <TableHead className="h-auto py-1 px-1.5 font-bold w-36 text-right">จำนวนเงิน (บาท)</TableHead>
                {!isReadOnly && <TableHead className="w-8 px-1 h-auto py-1 font-bold text-center">ลบ</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((it, idx) => (
                <TableRow key={idx} className="divide-x divide-slate-200/70 dark:divide-slate-700/70">
                  <TableCell className="p-0.5 text-center font-mono text-slate-500">{idx + 1}</TableCell>
                  <TableCell className="p-0.5">
                    <select
                      value={it.dept_code}
                      disabled={isReadOnly}
                      onChange={(e) => updateItem(idx, { dept_code: e.target.value })}
                      className="h-7 w-full rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-1.5 text-xs"
                    >
                      {(lookups?.departments || []).map((d) => (
                        <option key={d.code} value={d.code}>{d.code} — {d.name}</option>
                      ))}
                    </select>
                  </TableCell>
                  <TableCell className="p-0.5">
                    <select
                      value={it.receipt_type}
                      disabled={isReadOnly}
                      onChange={(e) => updateItem(idx, { receipt_type: e.target.value })}
                      className="h-7 w-full rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-1.5 text-xs"
                    >
                      {(lookups?.receipt_types || []).map((r) => (
                        <option key={r.code} value={r.code}>
                          {r.code} — {r.name} {r.is_coupon ? "(หักส่วนลด)" : ""}
                        </option>
                      ))}
                    </select>
                  </TableCell>
                  <TableCell className="p-0.5">
                    <div className="flex items-center gap-1">
                      <Input
                        disabled={isReadOnly}
                        value={it.ref_doc_no ? String(it.ref_doc_no) : ""}
                        onChange={(e) =>
                          updateItem(idx, {
                            ref_doc_no: Number(e.target.value.replace(/\D/g, "")) || 0,
                            ref_doc_code: it.ref_doc_code || "102",
                          })
                        }
                        placeholder="เลขที่อ้างอิง"
                        className="h-7 flex-1 text-xs font-mono"
                      />
                      <Input
                        disabled={isReadOnly}
                        value={it.ref_year ? String(it.ref_year) : ""}
                        onChange={(e) =>
                          updateItem(idx, {
                            ref_year: Number(e.target.value.replace(/\D/g, "").slice(0, 2)) || 0,
                          })
                        }
                        placeholder="ปี"
                        className="h-7 w-11 text-xs font-mono text-center"
                      />
                    </div>
                  </TableCell>
                  <TableCell className="p-0.5 text-center">
                    {it.is_coupon ? (
                      <span className="text-rose-600 font-semibold">หักส่วนลด</span>
                    ) : (
                      <span className="text-emerald-700 font-semibold">รับเงิน</span>
                    )}
                  </TableCell>
                  <TableCell className="p-0.5">
                    <AS400AmountInput
                      value={it.amount || 0}
                      disabled={isReadOnly}
                      onChange={(v) => updateItem(idx, { amount: v })}
                      className="h-7 text-xs text-right font-mono w-full px-1.5 border border-slate-200 dark:border-slate-700 rounded"
                    />
                  </TableCell>
                  {!isReadOnly && (
                    <TableCell className="p-0.5 text-center">
                      <button
                        type="button"
                        onClick={() => removeItem(idx)}
                        disabled={items.length <= 1}
                        className="p-1 text-rose-500 hover:text-rose-700 disabled:opacity-30"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
            </div>
          </div>
        ) : activeTab === "gl" ? (
          <div className="flex-1 min-h-0 overflow-auto">
          <Table className="w-full text-xs border-collapse">
            <TableHeader className="bg-slate-100 dark:bg-slate-800 sticky top-0 z-10">
              <TableRow className="divide-x divide-slate-200/70 dark:divide-slate-700/70">
                <TableHead className="w-8 px-1 h-auto py-1 font-bold text-center">#</TableHead>
                <TableHead className="h-auto py-1 px-1.5 font-bold w-20">คำนำหน้า</TableHead>
                <TableHead className="h-auto py-1 px-1.5 font-bold w-40">รหัสบัญชี</TableHead>
                <TableHead className="h-auto py-1 px-1.5 font-bold">คำอธิบาย</TableHead>
                <TableHead className="h-auto py-1 px-1.5 font-bold w-24">เลขที่เช็ค</TableHead>
                <TableHead className="h-auto py-1 px-1.5 font-bold w-28 text-right">เดบิต</TableHead>
                <TableHead className="h-auto py-1 px-1.5 font-bold w-28 text-right">เครดิต</TableHead>
                <TableHead className="h-auto py-1 px-1 font-bold w-16 text-center">สถานะ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {glEntries.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="text-center py-6 text-slate-400">
                    ระบบจะสร้างรายการลงบัญชีให้อัตโนมัติเมื่อบันทึก (หรือกดเพิ่มบรรทัดบัญชีเองได้)
                  </TableCell>
                </TableRow>
              ) : (
                glEntries.map((g, idx) => (
                  <TableRow
                    key={idx}
                    className={`divide-x divide-slate-200/70 dark:divide-slate-700/70 ${
                      g.status === "I" ? "opacity-55 bg-slate-50 dark:bg-slate-900/40" : ""
                    }`}
                  >
                    <TableCell className="p-0.5 text-center font-mono text-slate-500">{idx + 1}</TableCell>
                    <TableCell className="p-0.5">
                      <Input
                        readOnly={isReadOnly}
                        value={g.prefix}
                        onChange={(e) => {
                          const next = [...glEntries]
                          next[idx] = { ...g, prefix: e.target.value }
                          setGlEntries(next)
                        }}
                        className="h-7 text-xs font-mono"
                      />
                    </TableCell>
                    <TableCell className="p-0.5">
                      <div className="flex items-center gap-1">
                        <Input
                          readOnly={isReadOnly}
                          value={g.account_code}
                          onChange={(e) => {
                            const next = [...glEntries]
                            next[idx] = { ...g, account_code: e.target.value }
                            setGlEntries(next)
                          }}
                          placeholder="รหัสบัญชี..."
                          className="h-7 text-xs font-mono flex-1 min-w-0"
                        />
                        {!isReadOnly && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => onOpenGlAccountModal(idx)}
                            className="h-7 px-1.5 shrink-0"
                            title="ค้นหารหัสบัญชี"
                          >
                            <Search className="w-3 h-3" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="p-0.5">
                      <Input
                        readOnly={isReadOnly}
                        value={g.narration || g.account_name || ""}
                        onChange={(e) => {
                          const next = [...glEntries]
                          next[idx] = { ...g, narration: e.target.value }
                          setGlEntries(next)
                        }}
                        className="h-7 text-xs"
                      />
                    </TableCell>
                    <TableCell className="p-0.5">
                      <Input
                        readOnly={isReadOnly}
                        value={g.cheque_no || ""}
                        onChange={(e) => {
                          const next = [...glEntries]
                          next[idx] = { ...g, cheque_no: e.target.value }
                          setGlEntries(next)
                        }}
                        className="h-7 text-xs font-mono"
                      />
                    </TableCell>
                    <TableCell className="p-0.5">
                      <AS400AmountInput
                        value={g.debit_amount || 0}
                        disabled={isReadOnly}
                        onChange={(v) => {
                          const next = [...glEntries]
                          next[idx] = { ...g, debit_amount: v }
                          setGlEntries(next)
                        }}
                        className="h-7 text-xs text-right font-mono w-full px-1.5 border border-slate-200 dark:border-slate-700 rounded"
                      />
                    </TableCell>
                    <TableCell className="p-0.5">
                      <AS400AmountInput
                        value={g.credit_amount || 0}
                        disabled={isReadOnly}
                        onChange={(v) => {
                          const next = [...glEntries]
                          next[idx] = { ...g, credit_amount: v }
                          setGlEntries(next)
                        }}
                        className="h-7 text-xs text-right font-mono w-full px-1.5 border border-slate-200 dark:border-slate-700 rounded"
                      />
                    </TableCell>
                    <TableCell className="p-0.5 text-center">
                      <button
                        type="button"
                        disabled={isReadOnly}
                        onClick={() => {
                          const next = [...glEntries]
                          next[idx] = { ...g, status: g.status === "I" ? "A" : "I" }
                          setGlEntries(next)
                        }}
                        className={`px-1.5 py-0.5 rounded text-[11px] font-semibold ${
                          g.status === "I"
                            ? "bg-rose-100 text-rose-700"
                            : "bg-emerald-100 text-emerald-700"
                        }`}
                      >
                        {g.status === "I" ? "ยกเลิก" : "ปกติ"}
                      </button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
          </div>
        ) : (
          <div className="flex-1 min-h-0 overflow-auto">
          <Crm220TabTaxWht
            salesTax={salesTax}
            onChangeSalesTax={setSalesTax}
            wht={wht}
            onChangeWht={setWht}
            headerAmount={headerAmount}
            isReadOnly={isReadOnly}
          />
          </div>
        )}
      </div>

      {/* Summary Bar (สไตล์เดียวกับ ARM210C) */}
      <div className="px-3.5 py-2 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">จำนวนเงินตัวอักษร:</span>
          <span className="px-2.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 font-bold text-emerald-700 dark:text-emerald-300">
            ({thaiBahtText(netReceipt)})
          </span>
        </div>
        {activeTab === "items" ? (
          <div className="flex items-center gap-5">
            <div className="text-right">
              <div className="text-[10px] text-slate-500">ยอดรวมรับตัดหนี้</div>
              <div className="font-mono font-bold text-slate-800 dark:text-slate-100">{formatCurrency(netAllocated)}</div>
            </div>
            <div className="text-right">
              <div className="text-[10px] text-slate-500">หัก ณ ที่จ่าย</div>
              <div className="font-mono font-bold text-amber-600">{formatCurrency(whtAmt)}</div>
            </div>
            <div className="text-right">
              <div className="text-[10px] text-slate-500">ยอดรับสุทธิ</div>
              <div className="font-mono font-bold text-base text-blue-700 dark:text-blue-400 leading-tight">
                {formatCurrency(netReceipt)} บาท
              </div>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-4">
            <span>รวมเดบิต: <strong className="font-mono text-blue-700">{formatCurrency(totalDebit)}</strong></span>
            <span>รวมเครดิต: <strong className="font-mono text-emerald-700">{formatCurrency(totalCredit)}</strong></span>
          </div>
        )}
      </div>
    </div>
  )
}
