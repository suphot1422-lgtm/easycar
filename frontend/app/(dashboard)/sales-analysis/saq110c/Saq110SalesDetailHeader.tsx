"use client"

import React from "react"
import { TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { cn } from "@/lib/utils"

interface Saq110SalesDetailHeaderProps {
  activeTab?: "F3" | "F4"
}

export function Saq110SalesDetailColGroup({ activeTab = "F3" }: Saq110SalesDetailHeaderProps) {
  return (
    <colgroup>
      <col className="w-[26px]" />
      {activeTab === "F4" ? (
        <>
          <col className="w-[124px]" />
          <col className="w-[62px]" />
          <col className="w-[78px]" />
          <col className="w-[58px]" />
          <col className="w-[68px]" />
          <col className="w-auto" />
        </>
      ) : (
        <>
          <col className="w-[68px]" />
          <col className="w-auto" />
          <col className="w-[62px]" />
          <col className="w-[78px]" />
          <col className="w-[58px]" />
          <col className="w-[124px]" />
        </>
      )}
      <col className="w-[36px]" />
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

export function Saq110SalesDetailHeader({ activeTab = "F3" }: Saq110SalesDetailHeaderProps) {
  const headCls =
    "h-auto px-1 py-0.5 text-[10px] xl:text-[11px] leading-tight text-center font-semibold whitespace-nowrap"
  const metaCls = cn(
    headCls,
    "align-middle bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-l border-slate-200 dark:border-slate-700"
  )
  const saleBg = "bg-blue-50/70 dark:bg-blue-950/30 text-slate-700 dark:text-slate-200"
  const retBg = "bg-rose-50/80 dark:bg-rose-950/30 text-rose-800 dark:text-rose-300"
  const netBg =
    "bg-emerald-50/80 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200 font-bold"

  return (
    <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700 shadow-sm">
      <TableRow className="border-b border-slate-300/80 dark:border-slate-700">
        <TableHead
          rowSpan={3}
          className={cn(
            headCls,
            "align-middle bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
          )}
        >
          #
        </TableHead>
        {activeTab === "F4" ? (
          <>
            <TableHead rowSpan={3} className={cn(metaCls, "px-1.5")}>
              เลขคัสซี / ตัวถัง
            </TableHead>
            <TableHead rowSpan={3} className={metaCls}>
              วันที่ขาย
            </TableHead>
            <TableHead rowSpan={3} className={metaCls}>
              ประเภทการขาย
            </TableHead>
            <TableHead rowSpan={3} className={metaCls}>
              เลขที่เอกสาร
            </TableHead>
            <TableHead rowSpan={3} className={metaCls}>
              รหัสลูกหนี้
            </TableHead>
            <TableHead rowSpan={3} className={cn(metaCls, "px-1.5")}>
              รหัสสินค้า - ชื่อสินค้า
            </TableHead>
          </>
        ) : (
          <>
            <TableHead rowSpan={3} className={metaCls}>
              รหัสลูกหนี้
            </TableHead>
            <TableHead rowSpan={3} className={cn(metaCls, "px-1.5")}>
              รหัสสินค้า - ชื่อสินค้า
            </TableHead>
            <TableHead rowSpan={3} className={metaCls}>
              วันที่ขาย
            </TableHead>
            <TableHead rowSpan={3} className={metaCls}>
              ประเภทการขาย
            </TableHead>
            <TableHead rowSpan={3} className={metaCls}>
              เลขที่เอกสาร
            </TableHead>
            <TableHead rowSpan={3} className={cn(metaCls, "px-1.5")}>
              เลขคัสซี / ตัวถัง
            </TableHead>
          </>
        )}
        <TableHead rowSpan={3} className={metaCls}>
          สี
        </TableHead>
        <TableHead
          colSpan={3}
          className={cn(headCls, saleBg, "border-l-2 border-slate-300 dark:border-slate-600")}
        >
          ขายสินค้า
        </TableHead>
        <TableHead
          colSpan={3}
          className={cn(headCls, retBg, "border-l border-slate-300 dark:border-slate-600")}
        >
          รับคืนสินค้า
        </TableHead>
        <TableHead
          rowSpan={3}
          className={cn(
            headCls,
            netBg,
            "align-middle border-l border-slate-300 dark:border-slate-600"
          )}
        >
          สุทธิ
        </TableHead>
      </TableRow>
      <TableRow className="border-b border-slate-300/80 dark:border-slate-700">
        <TableHead
          colSpan={2}
          className={cn(headCls, saleBg, "border-l-2 border-slate-300 dark:border-slate-600")}
        >
          ปริมาณ
        </TableHead>
        <TableHead
          rowSpan={2}
          className={cn(headCls, saleBg, "align-middle border-l border-slate-200 dark:border-slate-700")}
        >
          มูลค่า
        </TableHead>
        <TableHead
          colSpan={2}
          className={cn(headCls, retBg, "border-l border-slate-300 dark:border-slate-600")}
        >
          ปริมาณ
        </TableHead>
        <TableHead
          rowSpan={2}
          className={cn(headCls, retBg, "align-middle border-l border-slate-200 dark:border-slate-700")}
        >
          มูลค่า
        </TableHead>
      </TableRow>
      <TableRow className="border-b border-slate-300/80 dark:border-slate-700">
        <TableHead className={cn(headCls, saleBg, "border-l-2 border-slate-300 dark:border-slate-600")}>
          #1
        </TableHead>
        <TableHead className={cn(headCls, saleBg, "border-l border-slate-200 dark:border-slate-700")}>
          #2
        </TableHead>
        <TableHead className={cn(headCls, retBg, "border-l border-slate-300 dark:border-slate-600")}>
          #1
        </TableHead>
        <TableHead className={cn(headCls, retBg, "border-l border-slate-200 dark:border-slate-700")}>
          #2
        </TableHead>
      </TableRow>
    </TableHeader>
  )
}
