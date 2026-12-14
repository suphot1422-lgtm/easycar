"use client"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import { LookupItem, AssetTypeItem } from "./types"

interface LookupModalListProps {
  open: boolean
  onOpenChange: (v: boolean) => void
  title: string
  search: string
  onSearchChange: (v: string) => void
  searchLabel: string
  items: { code: string; name: string; extra?: string }[]
  onSelect: (item: { code: string; name: string; extra?: string }) => void
}

function GenericLookupDialog({
  open,
  onOpenChange,
  title,
  search,
  onSearchChange,
  searchLabel,
  items,
  onSelect,
}: LookupModalListProps) {
  const q = search.trim().toLowerCase()
  const filtered = items.filter(
    (it) => it.code.toLowerCase().includes(q) || it.name.toLowerCase().includes(q)
  )
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showClose={false}
        className="max-w-lg bg-white dark:bg-slate-900 p-0 overflow-hidden shadow-2xl flex flex-col max-h-[85vh]"
      >
        <DialogHeader className="bg-slate-900 text-white p-3 px-4 flex flex-row items-center justify-between shrink-0">
          <DialogTitle className="text-xs font-bold text-white tracking-wide">{title}</DialogTitle>
        </DialogHeader>
        <div className="p-3 space-y-2 text-xs flex-1 overflow-hidden flex flex-col">
          <Input
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            aria-label={searchLabel}
            className="h-8 text-xs shrink-0"
            autoFocus
          />
          <div className="flex-1 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded divide-y divide-slate-100 dark:divide-slate-800 max-h-64">
            {filtered.length === 0 ? (
              <div className="p-4 text-center text-xs text-slate-400">ไม่พบรายการที่ค้นหา</div>
            ) : (
              filtered.map((it) => (
                <div
                  key={it.code}
                  onClick={() => {
                    onSelect(it)
                    onOpenChange(false)
                  }}
                  className="p-2 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer flex items-center justify-between text-xs gap-2"
                >
                  <span className="font-mono font-bold text-rose-700 dark:text-rose-400 shrink-0">
                    {it.code}
                  </span>
                  <span className="font-medium text-slate-800 dark:text-slate-200 truncate flex-1 text-right">
                    {it.name}
                  </span>
                  {it.extra && (
                    <span className="text-[10px] font-mono text-slate-400 shrink-0">{it.extra}</span>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
        <DialogFooter className="p-2.5 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 shrink-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            className="h-7.5 px-3 text-xs"
          >
            ปิดหน้าต่าง (F12)
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

interface Glm190LookupModalsProps {
  branches: LookupItem[]
  departments: LookupItem[]
  accounts: LookupItem[]
  assetTypes: AssetTypeItem[]
  vendors: LookupItem[]
  groupCode: string
  expectedPrefix: string | null
  isBranchOpen: boolean
  setIsBranchOpen: (v: boolean) => void
  branchSearch: string
  setBranchSearch: (v: string) => void
  onSelectBranch: (item: LookupItem) => void
  isDeptOpen: boolean
  setIsDeptOpen: (v: boolean) => void
  deptSearch: string
  setDeptSearch: (v: string) => void
  onSelectDept: (item: LookupItem) => void
  isAccOpen: boolean
  setIsAccOpen: (v: boolean) => void
  accSearch: string
  setAccSearch: (v: string) => void
  onSelectAcc: (item: LookupItem) => void
  isTypeOpen: boolean
  setIsTypeOpen: (v: boolean) => void
  typeSearch: string
  setTypeSearch: (v: string) => void
  onSelectType: (item: AssetTypeItem) => void
  isVendorOpen: boolean
  setIsVendorOpen: (v: boolean) => void
  vendorSearch: string
  setVendorSearch: (v: string) => void
  onSelectVendor: (item: LookupItem) => void
}

export function Glm190LookupModals(props: Glm190LookupModalsProps) {
  const matchingTypes = props.assetTypes.filter((t) => {
    if (t.group_code !== props.groupCode) return false
    if (props.expectedPrefix && t.type_code.slice(0, 2) !== props.expectedPrefix) return false
    return true
  })

  return (
    <>
      <GenericLookupDialog
        open={props.isBranchOpen}
        onOpenChange={props.setIsBranchOpen}
        title="ค้นหาสาขา (F4)"
        search={props.branchSearch}
        onSearchChange={props.setBranchSearch}
        searchLabel="ค้นหารหัสหรือชื่อสาขา"
        items={props.branches}
        onSelect={(it) => props.onSelectBranch({ code: it.code, name: it.name })}
      />
      <GenericLookupDialog
        open={props.isDeptOpen}
        onOpenChange={props.setIsDeptOpen}
        title="ค้นหาแผนกรับผิดชอบ (F4)"
        search={props.deptSearch}
        onSearchChange={props.setDeptSearch}
        searchLabel="ค้นหารหัสหรือชื่อแผนก"
        items={props.departments}
        onSelect={(it) => props.onSelectDept({ code: it.code, name: it.name })}
      />
      <GenericLookupDialog
        open={props.isAccOpen}
        onOpenChange={props.setIsAccOpen}
        title="ค้นหาผังบัญชีแยกประเภท (F4)"
        search={props.accSearch}
        onSearchChange={props.setAccSearch}
        searchLabel="ค้นหารหัสบัญชีหรือชื่อบัญชี"
        items={props.accounts}
        onSelect={(it) => props.onSelectAcc({ code: it.code, name: it.name })}
      />
      <GenericLookupDialog
        open={props.isTypeOpen}
        onOpenChange={props.setIsTypeOpen}
        title={`ค้นหารหัสประเภทย่อยทรัพย์สิน (F4)${props.expectedPrefix ? ` — รหัสสาขา ${props.expectedPrefix}` : ""}`}
        search={props.typeSearch}
        onSearchChange={props.setTypeSearch}
        searchLabel="ค้นหารหัสหรือชื่อประเภทย่อย"
        items={matchingTypes.map((t) => ({
          code: t.type_code,
          name: t.name,
          extra: `ล่าสุด: ${t.next_serial}`,
        }))}
        onSelect={(it) => {
          const found = matchingTypes.find((t) => t.type_code === it.code)
          if (found) props.onSelectType(found)
        }}
      />
      <GenericLookupDialog
        open={props.isVendorOpen}
        onOpenChange={props.setIsVendorOpen}
        title="ค้นหาเจ้าหนี้ / ผู้ขาย (F4)"
        search={props.vendorSearch}
        onSearchChange={props.setVendorSearch}
        searchLabel="ค้นหารหัสหรือชื่อผู้ขาย"
        items={props.vendors}
        onSelect={(it) => props.onSelectVendor({ code: it.code, name: it.name })}
      />
    </>
  )
}
