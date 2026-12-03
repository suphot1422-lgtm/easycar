"use client"

import { AlertCircle, Search, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"
import type { CouponItem } from "./types"

interface Crm200HeaderCardProps {
  selectedItem: CouponItem | null
  isNewMode: boolean
  formError: string
  orderError: boolean
  onOpenOrderSearch: () => void
  onClearOrder: () => void
}

export function Crm200HeaderCard({
  selectedItem,
  isNewMode,
  formError,
  orderError,
  onOpenOrderSearch,
  onClearOrder,
}: Crm200HeaderCardProps) {
  return (
    <div className="mx-3.5 mt-2.5 rounded-lg border border-border bg-card px-3.5 py-2.5 space-y-2 shrink-0 text-xs shadow-2xs">
      <div className="flex items-center justify-between border-b border-border/50 pb-1.5">
        <span className="font-bold text-slate-800 dark:text-slate-200">
          1. ข้อมูลหัวเอกสารใบขอซื้อรถยนต์
        </span>
        {selectedItem && (
          <span className="text-[11px] font-medium text-muted-foreground">
            {selectedItem.company_code} — {selectedItem.company_name} · สาขา {selectedItem.branch_code} — {selectedItem.branch_name}
          </span>
        )}
      </div>

      {/* แถวที่ 1: เลขที่ใบขอซื้อ + ปุ่มค้นหา + วันที่ใบขอซื้อ + เลขที่ใบกำกับ */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
        <div className="md:col-span-5 flex items-center gap-2">
          <span className="text-muted-foreground font-medium whitespace-nowrap w-24 shrink-0">
            ใบขอซื้อรถยนต์ *
          </span>
          <Input
            readOnly
            value={
              selectedItem
                ? `${selectedItem.order_no} — ${selectedItem.customer_name}`
                : ""
            }
            placeholder="กดค้นหาเพื่อเลือกใบขอซื้อที่รอตัดคูปอง..."
            className={cn(
              "h-7 text-xs bg-muted/30 font-medium flex-1",
              orderError &&
                "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"
            )}
          />
          {isNewMode && (
            <>
              <Button
                type="button"
                size="sm"
                onClick={onOpenOrderSearch}
                className="h-7 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white shrink-0 cursor-pointer"
              >
                <Search className="h-3.5 w-3.5 mr-1" />
                ค้นหา
              </Button>
              {selectedItem && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={onClearOrder}
                  className="h-7 px-2 text-xs shrink-0 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </Button>
              )}
            </>
          )}
        </div>

        <div className="md:col-span-3 flex items-center gap-2">
          <span className="text-muted-foreground font-medium whitespace-nowrap">วันที่ขอซื้อ:</span>
          <Input
            readOnly
            value={selectedItem?.order_date || "-"}
            className="h-7 text-xs bg-muted/30 font-mono text-center"
          />
        </div>

        <div className="md:col-span-4 flex items-center gap-2">
          <span className="text-muted-foreground font-medium whitespace-nowrap">แผนก:</span>
          <Input
            readOnly
            value={
              selectedItem?.department_code
                ? `${selectedItem.department_code} — ${selectedItem.department_name || ""}`
                : "-"
            }
            className="h-7 text-xs bg-muted/30"
          />
        </div>
      </div>

      {/* แถวที่ 2: ข้อมูลลูกค้า + รุ่นรถ + เลขคัสซี + เลขเครื่อง */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
        <div className="md:col-span-5 flex items-center gap-2">
          <span className="text-muted-foreground font-medium whitespace-nowrap w-24 shrink-0">
            ลูกค้า:
          </span>
          <Input
            readOnly
            value={
              selectedItem
                ? `${selectedItem.customer_code} — ${selectedItem.customer_name}`
                : "-"
            }
            className="h-7 text-xs bg-muted/30 font-medium"
          />
        </div>

        <div className="md:col-span-3 flex items-center gap-2">
          <span className="text-muted-foreground font-medium whitespace-nowrap">เลขคัสซี:</span>
          <Input
            readOnly
            value={selectedItem?.chassis_no || "-"}
            className="h-7 text-xs bg-muted/30 font-mono"
          />
        </div>

        <div className="md:col-span-4 flex items-center gap-2">
          <span className="text-muted-foreground font-medium whitespace-nowrap">เลขเครื่อง / รุ่น:</span>
          <Input
            readOnly
            value={
              selectedItem
                ? `${selectedItem.engine_no || "-"} ${selectedItem.model_name ? `(${selectedItem.model_name})` : ""}`
                : "-"
            }
            className="h-7 text-xs bg-muted/30 font-mono"
          />
        </div>
      </div>

      {/* Inline Soft-Red Alert Banner */}
      {formError && (
        <div className="mt-1.5 rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{formError}</span>
        </div>
      )}
    </div>
  )
}
