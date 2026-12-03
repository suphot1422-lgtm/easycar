"use client"

import React from "react"
import { Car, Check, Search } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { StandardGlTabButton, StandardGlTabEntry, StandardGlTabView } from "@/components/StandardGlTabView"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { cn, formatCurrency } from "@/lib/utils"
import { GlEntryLine, Icm270DetailLine, PendingVehicleItem, RustproofPoInfo } from "./types"

interface Icm270DetailTableProps {
  mode: "CREATE" | "EDIT" | "VIEW"
  pendingVehicles: PendingVehicleItem[]
  loadingPending: boolean
  selectedChassisSet: Set<string>
  onToggleChassis: (chassisNo: string) => void
  pendingSearch: string
  onPendingSearchChange: (v: string) => void
  onOpenVehicleModal: () => void
  toWarehouse: string
  detailItems: Icm270DetailLine[]
  glEntries: GlEntryLine[]
  rustproofPos: RustproofPoInfo[]
  hasItemsError: boolean
}

export function Icm270DetailTable(p: Icm270DetailTableProps) {
  const [activeTab, setActiveTab] = React.useState<"VEHICLES" | "GL">("VEHICLES")

  const filteredPending = React.useMemo(() => {
    const q = p.pendingSearch.trim().toLowerCase()
    if (!q) return p.pendingVehicles
    return p.pendingVehicles.filter((v) =>
      `${v.engine_no} ${v.item_code} ${v.item_name} ${v.chassis_no} ${v.color_code} ${v.color_name} ${v.ref_po_no_formatted}`
        .toLowerCase()
        .includes(q)
    )
  }, [p.pendingVehicles, p.pendingSearch])

  const createPreviewGlEntries: StandardGlTabEntry[] = React.useMemo(() => {
    const selected = p.pendingVehicles.filter((v) => p.selectedChassisSet.has(v.chassis_no))
    const totalSelectedCost =
      Math.round(selected.reduce((sum, v) => sum + (Number(v.unit_cost) || 0), 0) * 100) / 100
    if (totalSelectedCost <= 0) return []
    const twh = (p.toWarehouse || "W00").trim()
    const twhBrn = twh.replace(/^W/i, "").slice(-2).padStart(2, "0")
    const twhPfx = `${twhBrn}-01`
    const lastEng = (selected[selected.length - 1]?.engine_no || "").trim()
    const nar = lastEng ? `รับรถจากขนส่ง,${lastEng}` : "รับรถจากขนส่ง"
    return [
      { seq_no: 1, status: "A", prefix_code: twhPfx, account_code: "0-7-21-00", account_name: "สินค้า-รถยนต์", dcr: "D", amount: totalSelectedCost, narration: nar },
      { seq_no: 2, status: "A", prefix_code: twhPfx, account_code: "9-1-21-00", account_name: "สินค้าคงเหลือ*รถยนต์*", dcr: "C", amount: totalSelectedCost, narration: nar },
      { seq_no: 3, status: "A", prefix_code: twhPfx, account_code: "9-1-11-00", account_name: "ต้นทุนหลัก *รถยนต์*", dcr: "D", amount: totalSelectedCost, narration: nar },
      { seq_no: 4, status: "A", prefix_code: "00-01", account_code: "9-1-21-01", account_name: "ส/ค ระหว่างขนส่ง(จากตรีเพชรฯ)-รถยนต์", dcr: "D", amount: totalSelectedCost, narration: nar },
      { seq_no: 5, status: "A", prefix_code: "00-01", account_code: "0-7-21-01", account_name: "สินค้าระหว่างขนส่ง(จากตรีเพชรฯ)-รถยนต์", dcr: "C", amount: totalSelectedCost, narration: nar },
      { seq_no: 6, status: "A", prefix_code: "00-01", account_code: "9-1-11-01", account_name: "ต/ทหลัก ระหว่างขนส่ง(จากตรีเพชรฯ)-รถยนต์", dcr: "C", amount: totalSelectedCost, narration: nar },
    ]
  }, [p.pendingVehicles, p.selectedChassisSet, p.toWarehouse])

  if (p.mode === "CREATE") {
    return (
      <div
        className={cn(
          "flex-1 min-h-0 flex flex-col rounded-md border bg-card shadow-xs overflow-hidden",
          p.hasItemsError && "border-rose-400 ring-1 ring-rose-300"
        )}
      >
        <div className="shrink-0 px-3 py-1.5 border-b bg-slate-50/70 dark:bg-slate-900/50 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setActiveTab("VEHICLES")}
              className={cn(
                "px-3 py-1 rounded font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer",
                activeTab === "VEHICLES"
                  ? "bg-blue-600 text-white"
                  : "bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100"
              )}
            >
              <Car className="w-3.5 h-3.5" />
              <span>2. เลือกรถยนต์ค้างรับจากคลังขนส่ง ({p.pendingVehicles.length} คัน)</span>
              <Badge
                variant="secondary"
                className={cn(
                  "text-[10px] ml-0.5",
                  activeTab === "VEHICLES" ? "bg-blue-500 text-white hover:bg-blue-500" : ""
                )}
              >
                เลือกแล้ว {p.selectedChassisSet.size}
              </Badge>
            </button>
            <StandardGlTabButton
              active={activeTab === "GL"}
              count={createPreviewGlEntries.length}
              onClick={() => setActiveTab("GL")}
            />
          </div>
          {activeTab === "VEHICLES" && (
            <div className="flex items-center gap-2">
              <div className="relative w-64">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <Input
                  maxLength={30}
                  value={p.pendingSearch}
                  onChange={(e) => p.onPendingSearchChange(e.target.value)}
                  aria-label="กรองเลขคัสซี เลขเครื่อง รุ่นรถ สี"
                  className="h-7 pl-8 text-xs"
                />
              </div>
              <Button
                type="button"
                size="sm"
                onClick={p.onOpenVehicleModal}
                className="h-7 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold gap-1"
              >
                <Search className="w-3.5 h-3.5" />
                ค้นหารถค้างรับ (F4)
              </Button>
            </div>
          )}
        </div>

        {activeTab === "GL" ? (
          <StandardGlTabView entries={createPreviewGlEntries} isPreview />
        ) : (
          <div className="flex-1 min-h-0 overflow-auto">
          <Table className="text-xs">
            <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 shadow-xs">
              <TableRow>
                <TableHead className="w-12 text-center font-bold">เลือก</TableHead>
                <TableHead className="w-28 font-bold">เลขเครื่องยนต์</TableHead>
                <TableHead className="min-w-[160px] font-bold">รหัสสินค้า / รุ่นรถ</TableHead>
                <TableHead className="w-44 font-bold">เลขคัสซี / ตัวถัง</TableHead>
                <TableHead className="w-28 font-bold">สี</TableHead>
                <TableHead className="w-28 text-right font-bold">มูลค่าทุน (บาท)</TableHead>
                <TableHead className="w-20 text-center font-bold">ต้นทาง</TableHead>
                <TableHead className="w-20 text-center font-bold">ปลายทาง</TableHead>
                <TableHead className="w-24 text-center font-bold">เลขที่ใบรับ</TableHead>
                <TableHead className="w-24 text-center font-bold">วันที่รับ</TableHead>
                <TableHead className="w-36 text-center font-bold">พ่นกันสนิม</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {p.loadingPending ? (
                <TableRow>
                  <TableCell colSpan={11} className="h-28 text-center text-muted-foreground">
                    กำลังตรวจสอบรถยนต์ค้างรับจากคลังขนส่ง...
                  </TableCell>
                </TableRow>
              ) : filteredPending.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={11} className="h-28 text-center text-muted-foreground">
                    ไม่พบรถยนต์ค้างรับในคลังขนส่ง
                  </TableCell>
                </TableRow>
              ) : (
                filteredPending.map((v) => {
                  const checked = p.selectedChassisSet.has(v.chassis_no)
                  return (
                    <TableRow
                      key={`${v.item_code}-${v.color_code}-${v.chassis_no}`}
                      onClick={() => p.onToggleChassis(v.chassis_no)}
                      className={cn(
                        "cursor-pointer transition-colors",
                        checked ? "bg-blue-50/90 dark:bg-blue-950/40" : "hover:bg-slate-50 dark:hover:bg-slate-900/40"
                      )}
                    >
                      <TableCell className="text-center" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => p.onToggleChassis(v.chassis_no)}
                          className={cn(
                            "w-5 h-5 rounded border inline-flex items-center justify-center transition-colors",
                            checked
                              ? "bg-blue-600 border-blue-600 text-white"
                              : "bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-600"
                          )}
                        >
                          {checked && <Check className="w-3.5 h-3.5" />}
                        </button>
                      </TableCell>
                      <TableCell className="font-mono">{v.engine_no || "-"}</TableCell>
                      <TableCell>
                        <div className="font-mono font-bold text-slate-900 dark:text-slate-100">{v.item_code}</div>
                        <div className="text-[11px] text-muted-foreground">{v.item_name}</div>
                      </TableCell>
                      <TableCell className="font-mono font-semibold text-blue-700 dark:text-blue-400">
                        {v.chassis_no}
                      </TableCell>
                      <TableCell>
                        <span className="font-mono font-semibold mr-1">{v.color_code}</span>
                        <span className="text-[11px] text-muted-foreground">{v.color_name !== v.color_code ? v.color_name : ""}</span>
                      </TableCell>
                      <TableCell className="text-right font-mono font-semibold">{formatCurrency(v.unit_cost)}</TableCell>
                      <TableCell className="text-center font-mono">{v.from_warehouse}</TableCell>
                      <TableCell className="text-center font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                        {p.toWarehouse || v.to_warehouse}
                      </TableCell>
                      <TableCell className="text-center font-mono">{v.ref_po_no_formatted || "-"}</TableCell>
                      <TableCell className="text-center font-mono">{v.ref_po_date_formatted || "-"}</TableCell>
                      <TableCell className="text-center">
                        {v.will_create_rustproof_po ? (
                          <Badge className="bg-amber-100 text-amber-800 hover:bg-amber-100 text-[10px]">
                            ออกใบอนุมัติพ่นกันสนิม
                          </Badge>
                        ) : (
                          <span className="text-[11px] text-muted-foreground">ไม่ต้องพ่นกันสนิม</span>
                        )}
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>
        )}
      </div>
    )
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col rounded-md border bg-card shadow-xs overflow-hidden">
      <div className="shrink-0 px-3 py-1.5 border-b bg-slate-50/70 dark:bg-slate-900/50 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveTab("VEHICLES")}
            className={cn(
              "px-3 py-1 rounded font-semibold inline-flex items-center gap-1.5 transition-colors",
              activeTab === "VEHICLES"
                ? "bg-blue-600 text-white"
                : "bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100"
            )}
          >
            <Car className="w-3.5 h-3.5" />
            รายการรถยนต์ในเอกสาร ({p.detailItems.length})
          </button>
          <StandardGlTabButton
            active={activeTab === "GL"}
            count={p.glEntries.length}
            onClick={() => setActiveTab("GL")}
          />
        </div>

        {p.rustproofPos.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {p.rustproofPos.map((po) => (
              <Badge
                key={`${po.po_doc_code}-${po.po_no}`}
                className="bg-amber-100 text-amber-800 hover:bg-amber-100 text-[11px] font-mono"
              >
                ใบสั่งซื้อพ่นกันสนิมเลขที่ {po.po_no_formatted} ({po.status === "I" ? "ยกเลิก" : "ปกติ"})
              </Badge>
            ))}
          </div>
        )}
      </div>

      {activeTab === "VEHICLES" ? (
        <div className="flex-1 min-h-0 overflow-auto">
          <Table className="text-xs">
            <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 shadow-xs">
              <TableRow>
                <TableHead className="w-12 text-center font-bold">#</TableHead>
                <TableHead className="w-36 font-bold">รหัสสินค้า</TableHead>
                <TableHead className="min-w-[180px] font-bold">รุ่นรถยนต์</TableHead>
                <TableHead className="w-32 font-bold">เลขเครื่อง</TableHead>
                <TableHead className="w-44 font-bold">เลขคัสซี / ตัวถัง</TableHead>
                <TableHead className="w-28 font-bold">สี</TableHead>
                <TableHead className="w-20 text-right font-bold">จำนวน</TableHead>
                <TableHead className="w-20 text-center font-bold">หน่วย</TableHead>
                <TableHead className="w-32 text-right font-bold">มูลค่าทุน (บาท)</TableHead>
                <TableHead className="w-24 text-center font-bold">คลังปลายทาง</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {p.detailItems.map((it, i) => (
                <TableRow key={`${it.seq_no}-${it.chassis_no}`} className="hover:bg-slate-50 dark:hover:bg-slate-900/40">
                  <TableCell className="text-center font-mono text-muted-foreground">{i + 1}</TableCell>
                  <TableCell className="font-mono font-bold text-red-700 dark:text-red-400">{it.item_code}</TableCell>
                  <TableCell className="font-medium">{it.item_name}</TableCell>
                  <TableCell className="font-mono">{it.engine_no || "-"}</TableCell>
                  <TableCell className="font-mono font-bold text-red-700 dark:text-red-400">{it.chassis_no}</TableCell>
                  <TableCell>
                    <span className="font-mono font-semibold mr-1">{it.color_code}</span>
                    <span className="text-[11px] text-muted-foreground">{it.color_name !== it.color_code ? it.color_name : ""}</span>
                  </TableCell>
                  <TableCell className="text-right font-mono font-bold text-red-700 dark:text-red-400">
                    {it.qty.toLocaleString("th-TH")}
                  </TableCell>
                  <TableCell className="text-center">{it.unit_name || "คัน"}</TableCell>
                  <TableCell className="text-right font-mono font-bold text-red-700 dark:text-red-400">
                    {formatCurrency(it.unit_cost)}
                  </TableCell>
                  <TableCell className="text-center font-mono font-semibold">{it.to_warehouse}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : (
        <StandardGlTabView
          entries={p.glEntries}
          emptyMessage="ไม่พบรายการลงบัญชีแยกประเภทของเอกสารนี้"
        />
      )}
    </div>
  )
}
