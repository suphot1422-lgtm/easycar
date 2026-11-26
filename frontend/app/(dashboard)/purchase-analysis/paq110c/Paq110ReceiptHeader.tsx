"use client"

import React from "react"
import { TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { cn } from "@/lib/utils"

interface Paq110ReceiptHeaderProps {
  activeTab: "F3" | "F4"
}

export function Paq110ReceiptColGroup({ activeTab }: Paq110ReceiptHeaderProps) {
  return (
    <colgroup>
      <col className="w-[26px]" />
      {activeTab === "F4" ? (
        <>
          <col className="w-[124px]" />
          <col className="w-[62px]" />
          <col className="w-[72px]" />
          <col className="w-[54px]" />
          <col className="w-[52px]" />
          <col className="w-auto" />
        </>
      ) : (
        <>
          <col className="w-[52px]" />
          <col className="w-auto" />
          <col className="w-[62px]" />
          <col className="w-[72px]" />
          <col className="w-[54px]" />
          <col className="w-[124px]" />
        </>
      )}
      <col className="w-[34px]" />
      <col className="w-[42px]" />
      <col className="w-[38px]" />
      <col className="w-[102px]" />
      <col className="w-[42px]" />
      <col className="w-[38px]" />
      <col className="w-[100px]" />
      <col className="w-[104px]" />
    </colgroup>
  )
}

export function Paq110ReceiptHeader({ activeTab }: Paq110ReceiptHeaderProps) {
  const headCls =
    "h-auto px-1 py-0.5 text-[10px] xl:text-[11px] leading-tight text-center font-semibold whitespace-nowrap"
  const metaCls = cn(
    headCls,
    "align-middle bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-l border-slate-200 dark:border-slate-700"
  )
  const recvBg = "bg-blue-50/70 dark:bg-blue-950/30 text-slate-700 dark:text-slate-200"
  const retBg = "bg-rose-50/80 dark:bg-rose-950/30 text-rose-800 dark:text-rose-300"
  const netBg =
    "bg-emerald-50/80 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200 font-bold"

  return (
    <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700 shadow-sm">
      <TableRow className="border-b border-slate-300/80 dark:border-slate-700">
        <TableHead rowSpan={3} className={cn(headCls, "align-middle bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300")}>
          #
        </TableHead>
        {activeTab === "F4" ? (
          <>
            <TableHead rowSpan={3} className={cn(metaCls, "text-left px-1.5")}>เลขคัสซี / ตัวถัง</TableHead>
            <TableHead rowSpan={3} className={metaCls}>วันที่รับ</TableHead>
            <TableHead rowSpan={3} className={metaCls}>ประเภทการรับ</TableHead>
            <TableHead rowSpan={3} className={metaCls}>เลขที่ใบรับ</TableHead>
            <TableHead rowSpan={3} className={metaCls}>รหัสเจ้าหนี้</TableHead>
            <TableHead rowSpan={3} className={cn(metaCls, "text-left px-1.5")}>รหัสสินค้า - ชื่อสินค้า</TableHead>
          </>
        ) : (
          <>
            <TableHead rowSpan={3} className={metaCls}>รหัสเจ้าหนี้</TableHead>
            <TableHead rowSpan={3} className={cn(metaCls, "text-left px-1.5")}>รหัสสินค้า - ชื่อสินค้า</TableHead>
            <TableHead rowSpan={3} className={metaCls}>วันที่รับ</TableHead>
            <TableHead rowSpan={3} className={metaCls}>ประเภทการรับ</TableHead>
            <TableHead rowSpan={3} className={metaCls}>เลขที่ใบรับ</TableHead>
            <TableHead rowSpan={3} className={cn(metaCls, "text-left px-1.5")}>เลขคัสซี / ตัวถัง</TableHead>
          </>
        )}
        <TableHead rowSpan={3} className={metaCls}>สี</TableHead>
        <TableHead colSpan={3} className={cn(headCls, recvBg, "border-l-2 border-slate-300 dark:border-slate-600")}>
          รับสินค้า
        </TableHead>
        <TableHead colSpan={3} className={cn(headCls, retBg, "border-l border-slate-300 dark:border-slate-600")}>
          คืนสินค้า
        </TableHead>
        <TableHead rowSpan={3} className={cn(headCls, netBg, "align-middle border-l border-slate-300 dark:border-slate-600")}>
          สุทธิ
        </TableHead>
      </TableRow>
      <TableRow className="border-b border-slate-300/80 dark:border-slate-700">
        <TableHead colSpan={2} className={cn(headCls, recvBg, "border-l-2 border-slate-300 dark:border-slate-600")}>
          ปริมาณ
        </TableHead>
        <TableHead rowSpan={2} className={cn(headCls, recvBg, "align-middle border-l border-slate-200 dark:border-slate-700")}>
          มูลค่า
        </TableHead>
        <TableHead colSpan={2} className={cn(headCls, retBg, "border-l border-slate-300 dark:border-slate-600")}>
          ปริมาณ
        </TableHead>
        <TableHead rowSpan={2} className={cn(headCls, retBg, "align-middle border-l border-slate-200 dark:border-slate-700")}>
          มูลค่า
        </TableHead>
      </TableRow>
      <TableRow className="border-b border-slate-300/80 dark:border-slate-700">
        <TableHead className={cn(headCls, recvBg, "border-l-2 border-slate-300 dark:border-slate-600")}>#1</TableHead>
        <TableHead className={cn(headCls, recvBg, "border-l border-slate-200 dark:border-slate-700")}>#2</TableHead>
        <TableHead className={cn(headCls, retBg, "border-l border-slate-300 dark:border-slate-600")}>#1</TableHead>
        <TableHead className={cn(headCls, retBg, "border-l border-slate-200 dark:border-slate-700")}>#2</TableHead>
      </TableRow>
    </TableHeader>
  )
}
