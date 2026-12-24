"use client"

import React, { useEffect, useState } from "react"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { AS400AmountInput } from "@/components/ui/as400-amount-input"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Gift, Plus, Search, Trash2 } from "lucide-react"
import { formatCurrency } from "@/lib/utils"
import { AccessoryItem, FreeGiftModelOption, createEmptyAccessory } from "./types"

function calcAccTotal(acc: AccessoryItem): number {
  const q1 = Number(acc.quantity) || 0
  const q2 = Number(acc.quantity2) || 0
  const u1 = Number(acc.unit_price) || 0
  const u2 = Number(acc.unit_price2) || 0
  const dp = Number(acc.discount_pct) || 0
  const gross = q1 * u1 + q2 * u2
  const disc = (gross * dp) / 100
  return Math.max(0, Math.round((gross - disc) * 100) / 100)
}

interface Crm210TabAccessoriesProps {
  accessories: AccessoryItem[]
  isReadOnly: boolean
  onChange: (next: AccessoryItem[]) => void
  onOpenAccessoryModal: (idx: number) => void
}

export function Crm210TabAccessories({
  accessories,
  isReadOnly,
  onChange,
  onOpenAccessoryModal,
}: Crm210TabAccessoriesProps) {
  const [giftModels, setGiftModels] = useState<FreeGiftModelOption[]>([])
  const [selectedGiftModel, setSelectedGiftModel] = useState("")
  const [loadingStd, setLoadingStd] = useState(false)
  const [confirmClear, setConfirmClear] = useState(false)

  useEffect(() => {
    if (isReadOnly) return
    fetch("/api/car/free-gifts/models")
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => {
        const list = Array.isArray(data) ? data : []
        setGiftModels(list)
        if (list.length > 0 && !selectedGiftModel) {
          setSelectedGiftModel(list[0].model_code)
        }
      })
      .catch(() => {})
  }, [isReadOnly])

  const updateRow = (idx: number, patch: Partial<AccessoryItem>) => {
    const list = [...accessories]
    const curr = { ...list[idx], ...patch }
    curr.total_amount = calcAccTotal(curr)
    list[idx] = curr
    onChange(list)
  }

  const handleLoadStandardGifts = async () => {
    if (!selectedGiftModel || isReadOnly) return
    setLoadingStd(true)
    try {
      const res = await fetch(`/api/car/free-gifts?model_code=${encodeURIComponent(selectedGiftModel)}`)
      if (!res.ok) return
      const data = await res.json()
      const items = Array.isArray(data?.items) ? data.items : Array.isArray(data) ? data : []
      if (items.length === 0) return
      const mapped: AccessoryItem[] = items
        .filter((it: any) => (it.status || "A") !== "I")
        .map((it: any) => ({
          item_code: it.item_code || "",
          item_name: it.item_name_thai || it.item_code || "",
          color_code: "",
          serial_no: "",
          quantity: Number(it.qty1) || 1,
          quantity2: Number(it.qty2) || 0,
          unit_price: Number(it.unit_price1) || 0,
          unit_price2: Number(it.unit_price2) || 0,
          discount_pct: 0,
          total_amount: Number(it.line_amount) || 0,
          is_free: true,
          warehouse: "GD1",
          status: "A",
        }))
      const existing = accessories.filter((a) => a.item_code || a.item_name)
      onChange([...existing, ...mapped])
    } finally {
      setLoadingStd(false)
    }
  }

  const totalAmount = accessories
    .filter((a) => (a.status || "A") !== "I")
    .reduce((sum, a) => sum + calcAccTotal(a), 0)

  return (
    <div className="space-y-2.5">
      {!isReadOnly && (
        <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800 rounded-md px-2.5 py-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
              ชุดของแถมมาตรฐาน:
            </label>
            <select
              value={selectedGiftModel}
              onChange={(e) => setSelectedGiftModel(e.target.value)}
              className="h-7 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs"
            >
              {giftModels.map((m) => (
                <option key={m.model_code} value={m.model_code}>
                  {m.model_code} — {m.model_name_thai} ({m.items_count} รายการ)
                </option>
              ))}
            </select>
            <Button
              type="button"
              size="sm"
              disabled={!selectedGiftModel || loadingStd}
              onClick={handleLoadStandardGifts}
              className="h-7 px-2.5 text-xs bg-blue-700 hover:bg-blue-800 text-white"
            >
              <Gift className="w-3.5 h-3.5 mr-1" />
              {loadingStd ? "กำลังดึง..." : "ดึงชุดของแถม"}
            </Button>
          </div>
          <div className="flex items-center gap-1.5">
            {confirmClear ? (
              <>
                <span className="text-[11px] text-rose-600 font-semibold">ยืนยันลบทั้งหมด?</span>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    onChange([createEmptyAccessory()])
                    setConfirmClear(false)
                  }}
                  className="h-7 px-2 text-xs bg-rose-600 hover:bg-rose-700 text-white"
                >
                  ยืนยัน
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setConfirmClear(false)}
                  className="h-7 px-2 text-xs"
                >
                  ยกเลิก
                </Button>
              </>
            ) : (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setConfirmClear(true)}
                className="h-7 px-2.5 text-xs text-rose-600 border-rose-200 hover:bg-rose-50"
              >
                <Trash2 className="w-3.5 h-3.5 mr-1" />
                ลบหน้าของแถมทั้งหมด
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              onClick={() => onChange([...accessories, createEmptyAccessory()])}
              className="h-7 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              <Plus className="w-3.5 h-3.5 mr-1" />
              เพิ่มรายการ
            </Button>
          </div>
        </div>
      )}

      <div className="border border-slate-200 dark:border-slate-800 rounded-md overflow-auto">
        <Table className="w-full text-xs border-collapse">
          <TableHeader className="bg-slate-100 dark:bg-slate-800 sticky top-0 z-10">
            <TableRow className="divide-x divide-slate-200/70 dark:divide-slate-700/70">
              <TableHead className="w-9 px-1 py-1 text-center font-bold">ลำดับ</TableHead>
              <TableHead className="w-28 py-1 px-1.5 font-bold">รหัสสินค้า</TableHead>
              <TableHead className="min-w-[160px] py-1 px-1.5 font-bold">ชื่อสินค้า / ของแถม</TableHead>
              <TableHead className="w-16 py-1 px-1 text-center font-bold">คลัง</TableHead>
              <TableHead className="w-16 py-1 px-1 text-right font-bold">ปริมาณ 1</TableHead>
              <TableHead className="w-16 py-1 px-1 text-right font-bold">ปริมาณ 2</TableHead>
              <TableHead className="w-24 py-1 px-1 text-right font-bold">ราคาขาย 1</TableHead>
              <TableHead className="w-24 py-1 px-1 text-right font-bold">ราคาขาย 2</TableHead>
              <TableHead className="w-16 py-1 px-1 text-right font-bold">ส่วนลด%</TableHead>
              <TableHead className="w-24 py-1 px-1.5 text-right font-bold">จำนวนเงิน</TableHead>
              <TableHead className="w-16 py-1 px-1 text-center font-bold">สถานะ</TableHead>
              {!isReadOnly && <TableHead className="w-8 px-1 py-1 text-center font-bold">ลบ</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {accessories.map((acc, idx) => (
              <TableRow
                key={idx}
                className={`divide-x divide-slate-200/70 dark:divide-slate-700/70 ${
                  acc.status === "I" ? "opacity-55 bg-slate-50 dark:bg-slate-900/40" : ""
                }`}
              >
                <TableCell className="p-0.5 text-center font-mono text-slate-500">
                  {String(idx + 1).padStart(2, "0")}
                </TableCell>
                <TableCell className="p-0.5">
                  <div className="flex items-center gap-1">
                    <Input
                      disabled={isReadOnly}
                      value={acc.item_code}
                      onChange={(e) => updateRow(idx, { item_code: e.target.value })}
                      placeholder="รหัส..."
                      className="h-7 text-xs font-mono flex-1 min-w-0"
                    />
                    {!isReadOnly && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => onOpenAccessoryModal(idx)}
                        className="h-7 px-1.5 shrink-0"
                        title="ค้นหารหัสสินค้า/ของแถม"
                      >
                        <Search className="w-3 h-3" />
                      </Button>
                    )}
                  </div>
                </TableCell>
                <TableCell className="p-0.5">
                  <Input
                    disabled={isReadOnly}
                    value={acc.item_name}
                    onChange={(e) =>
                      updateRow(idx, {
                        item_name: e.target.value,
                        item_code: acc.item_code || e.target.value.slice(0, 20),
                      })
                    }
                    placeholder="ระบุชื่อสินค้า / ของแถม..."
                    className="h-7 text-xs w-full"
                  />
                </TableCell>
                <TableCell className="p-0.5">
                  <Input
                    disabled={isReadOnly}
                    value={acc.warehouse}
                    onChange={(e) => updateRow(idx, { warehouse: e.target.value.toUpperCase() })}
                    maxLength={3}
                    className="h-7 text-xs text-center font-mono"
                  />
                </TableCell>
                <TableCell className="p-0.5">
                  <Input
                    type="number"
                    disabled={isReadOnly}
                    value={acc.quantity || ""}
                    onChange={(e) => updateRow(idx, { quantity: Number(e.target.value) || 0 })}
                    className="h-7 text-xs text-right font-mono"
                  />
                </TableCell>
                <TableCell className="p-0.5">
                  <Input
                    type="number"
                    disabled={isReadOnly}
                    value={acc.quantity2 || ""}
                    onChange={(e) => updateRow(idx, { quantity2: Number(e.target.value) || 0 })}
                    className="h-7 text-xs text-right font-mono"
                  />
                </TableCell>
                <TableCell className="p-0.5">
                  <AS400AmountInput
                    disabled={isReadOnly}
                    value={acc.unit_price || 0}
                    onChange={(v) => updateRow(idx, { unit_price: v })}
                    className="h-7 text-xs text-right font-mono px-1.5 dark:bg-slate-950 dark:border-slate-700 dark:text-slate-100"
                  />
                </TableCell>
                <TableCell className="p-0.5">
                  <AS400AmountInput
                    disabled={isReadOnly}
                    value={acc.unit_price2 || 0}
                    onChange={(v) => updateRow(idx, { unit_price2: v })}
                    className="h-7 text-xs text-right font-mono px-1.5 dark:bg-slate-950 dark:border-slate-700 dark:text-slate-100"
                  />
                </TableCell>
                <TableCell className="p-0.5">
                  <AS400AmountInput
                    disabled={isReadOnly}
                    value={acc.discount_pct || 0}
                    onChange={(v) => updateRow(idx, { discount_pct: v })}
                    className="h-7 text-xs text-right font-mono px-1.5 dark:bg-slate-950 dark:border-slate-700 dark:text-slate-100"
                  />
                </TableCell>
                <TableCell className="p-0.5 text-right font-mono font-semibold pr-2">
                  {formatCurrency(calcAccTotal(acc))}
                </TableCell>
                <TableCell className="p-0.5 text-center">
                  <button
                    type="button"
                    disabled={isReadOnly}
                    onClick={() => updateRow(idx, { status: acc.status === "I" ? "A" : "I" })}
                    className={`px-1.5 py-0.5 rounded text-[11px] font-semibold ${
                      acc.status === "I"
                        ? "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300"
                        : "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"
                    }`}
                  >
                    {acc.status === "I" ? "ยกเลิก" : "ปกติ"}
                  </button>
                </TableCell>
                {!isReadOnly && (
                  <TableCell className="p-0.5 text-center">
                    <button
                      type="button"
                      onClick={() => {
                        const next = accessories.filter((_, i) => i !== idx)
                        onChange(next.length > 0 ? next : [createEmptyAccessory()])
                      }}
                      className="p-1 text-rose-500 hover:text-rose-700"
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

      <div className="flex justify-end text-xs text-slate-600 dark:text-slate-300">
        มูลค่าของแถม/อุปกรณ์รวม (สถานะปกติ):{" "}
        <strong className="ml-1.5 font-mono text-emerald-700 dark:text-emerald-400">
          {formatCurrency(totalAmount)} บาท
        </strong>
      </div>
    </div>
  )
}
