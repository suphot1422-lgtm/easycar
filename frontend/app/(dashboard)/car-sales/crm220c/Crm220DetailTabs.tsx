"use client"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Plus, Trash2, FileSearch } from "lucide-react"
import { formatCurrency, thaiBahtText } from "@/lib/utils"
import { DepositGlEntry, DepositLineItem, InitLookups } from "./types"

interface Crm220DetailTabsProps {
  activeTab: "items" | "gl"
  setActiveTab: (t: "items" | "gl") => void
  lookups: InitLookups | null
  items: DepositLineItem[]
  setItems: (items: DepositLineItem[]) => void
  glEntries: DepositGlEntry[]
  setGlEntries: (gl: DepositGlEntry[]) => void
  isReadOnly: boolean
  hasCustomer: boolean
  onOpenReceivableModal: () => void
  headerAmount: number
}

export function Crm220DetailTabs({
  activeTab,
  setActiveTab,
  lookups,
  items,
  setItems,
  glEntries,
  setGlEntries,
  isReadOnly,
  hasCustomer,
  onOpenReceivableModal,
  headerAmount,
}: Crm220DetailTabsProps) {
  const receiptMap = new Map((lookups?.receipt_types || []).map((r) => [r.code, r]))

  const netAllocated = items.reduce((sum, it) => {
    const rt = receiptMap.get(it.receipt_type)
    const isCpn = rt?.is_coupon || it.is_coupon
    return sum + (isCpn ? -Number(it.amount || 0) : Number(it.amount || 0))
  }, 0)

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
      { seq: glEntries.length + 1, prefix: "0000", account_code: "", debit_amount: 0, credit_amount: 0, narration: "" },
    ])
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden shadow-xs">
      {/* Toolbar */}
      <div className="flex items-center justify-between px-3 py-1.5 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 shrink-0">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveTab("items")}
            className={`px-3 py-1 rounded text-xs font-bold transition-colors ${
              activeTab === "items"
                ? "bg-blue-600 text-white"
                : "text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800"
            }`}
          >
            2. รายการตัดรับเงิน ({items.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("gl")}
            className={`px-3 py-1 rounded text-xs font-bold transition-colors ${
              activeTab === "gl"
                ? "bg-blue-600 text-white"
                : "text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800"
            }`}
          >
            รายการลงบัญชี ({glEntries.length})
          </button>
        </div>

        {!isReadOnly && activeTab === "items" && (
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!hasCustomer}
              onClick={onOpenReceivableModal}
              className="h-7 px-2.5 text-xs border-blue-300 text-blue-700 hover:bg-blue-50"
            >
              <FileSearch className="w-3.5 h-3.5 mr-1" /> ดึงยอดค้างชำระ
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={addEmptyItem}
              className="h-7 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              <Plus className="w-3.5 h-3.5 mr-1" /> เพิ่มรายการ
            </Button>
          </div>
        )}

        {!isReadOnly && activeTab === "gl" && (
          <Button
            type="button"
            size="sm"
            onClick={addEmptyGl}
            className="h-7 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
          >
            <Plus className="w-3.5 h-3.5 mr-1" /> เพิ่มบรรทัดบัญชี
          </Button>
        )}
      </div>

      {/* Table Content */}
      <div className="flex-1 min-h-0 overflow-auto">
        {activeTab === "items" ? (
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
                  <TableCell className="p-0.5 font-mono text-slate-600 px-1.5">
                    {it.ref_doc_no > 0 ? `${it.ref_doc_code}-${it.ref_doc_no}/${it.ref_year}` : "-"}
                  </TableCell>
                  <TableCell className="p-0.5 text-center">
                    {it.is_coupon ? (
                      <span className="text-rose-600 font-semibold">หักส่วนลด</span>
                    ) : (
                      <span className="text-emerald-700 font-semibold">รับเงิน</span>
                    )}
                  </TableCell>
                  <TableCell className="p-0.5">
                    <Input
                      type="number"
                      step="0.01"
                      readOnly={isReadOnly}
                      value={it.amount || ""}
                      onChange={(e) => updateItem(idx, { amount: parseFloat(e.target.value) || 0 })}
                      className="h-7 text-xs text-right font-mono"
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
        ) : (
          <Table className="w-full text-xs border-collapse">
            <TableHeader className="bg-slate-100 dark:bg-slate-800 sticky top-0 z-10">
              <TableRow className="divide-x divide-slate-200/70 dark:divide-slate-700/70">
                <TableHead className="w-8 px-1 h-auto py-1 font-bold text-center">#</TableHead>
                <TableHead className="h-auto py-1 px-1.5 font-bold w-24">คำนำหน้า</TableHead>
                <TableHead className="h-auto py-1 px-1.5 font-bold w-32">รหัสบัญชี</TableHead>
                <TableHead className="h-auto py-1 px-1.5 font-bold">คำอธิบาย</TableHead>
                <TableHead className="h-auto py-1 px-1.5 font-bold w-32 text-right">เดบิต</TableHead>
                <TableHead className="h-auto py-1 px-1.5 font-bold w-32 text-right">เครดิต</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {glEntries.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-6 text-slate-400">
                    ระบบจะสร้างรายการลงบัญชีให้อัตโนมัติเมื่อบันทึก (หรือกดเพิ่มบรรทัดบัญชีเองได้)
                  </TableCell>
                </TableRow>
              ) : (
                glEntries.map((g, idx) => (
                  <TableRow key={idx} className="divide-x divide-slate-200/70 dark:divide-slate-700/70">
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
                      <Input
                        readOnly={isReadOnly}
                        value={g.account_code}
                        onChange={(e) => {
                          const next = [...glEntries]
                          next[idx] = { ...g, account_code: e.target.value }
                          setGlEntries(next)
                        }}
                        className="h-7 text-xs font-mono"
                      />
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
                        type="number"
                        step="0.01"
                        readOnly={isReadOnly}
                        value={g.debit_amount || ""}
                        onChange={(e) => {
                          const next = [...glEntries]
                          next[idx] = { ...g, debit_amount: parseFloat(e.target.value) || 0 }
                          setGlEntries(next)
                        }}
                        className="h-7 text-xs text-right font-mono"
                      />
                    </TableCell>
                    <TableCell className="p-0.5">
                      <Input
                        type="number"
                        step="0.01"
                        readOnly={isReadOnly}
                        value={g.credit_amount || ""}
                        onChange={(e) => {
                          const next = [...glEntries]
                          next[idx] = { ...g, credit_amount: parseFloat(e.target.value) || 0 }
                          setGlEntries(next)
                        }}
                        className="h-7 text-xs text-right font-mono"
                      />
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        )}
      </div>

      {/* Summary Bar */}
      <div className="px-3.5 py-2 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
        <div className="text-slate-600 dark:text-slate-300 font-medium">
          ตัวอักษร: <span className="font-bold text-slate-800 dark:text-slate-100">({thaiBahtText(headerAmount || netAllocated)})</span>
        </div>
        {activeTab === "items" ? (
          <div className="flex items-center gap-4">
            <span>ยอดจัดสรรสุทธิ: <strong className="font-mono text-blue-700">{formatCurrency(netAllocated)}</strong> บาท</span>
            <span>ยอดรับหัวเอกสาร: <strong className="font-mono text-emerald-700">{formatCurrency(headerAmount)}</strong> บาท</span>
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
