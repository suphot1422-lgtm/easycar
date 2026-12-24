"use client"

import React, { useCallback } from "react"
import { Plus, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { AS400AmountInput } from "@/components/ui/as400-amount-input"
import { AS400LiveSearchInput, AS400LiveSearchOption } from "@/components/ui/as400-live-search-input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { fmtMoney, Rgm260GlLine } from "./types"

interface Props {
  companyCode: string
  branchCode: string
  notes: string
  chequeNo: string
  glLines: Rgm260GlLine[]
  setGlLines: React.Dispatch<React.SetStateAction<Rgm260GlLine[]>>
  onOpenGlModal: (idx: number, initialQ: string) => void
}

export function Rgm260Step3Gl({
  companyCode, branchCode, notes, chequeNo, glLines, setGlLines, onOpenGlModal,
}: Props) {
  const fetchAccounts = useCallback(async (q: string): Promise<AS400LiveSearchOption<{ acct_code: string; acct_name: string }>[]> => {
    const res = await fetch(
      `/api/v1/registration/rgm260c/gl-accounts?company_code=${companyCode}&q=${encodeURIComponent(q)}&limit=25`
    )
    const d = await res.json()
    return (d.items || []).map((a: { acct_code: string; acct_name: string }) => ({
      key: a.acct_code,
      code: a.acct_code,
      label: a.acct_name,
      raw: a,
    }))
  }, [companyCode])

  const activeLines = glLines.filter((g) => (g.sts || "A") !== "I")
  const glDr = activeLines.filter((g) => g.dcr === "D").reduce((s, g) => s + Number(g.amount || 0), 0)
  const glCr = activeLines.filter((g) => g.dcr === "C").reduce((s, g) => s + Number(g.amount || 0), 0)
  const glDiff = Math.round((glDr - glCr) * 100) / 100

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-sm flex flex-col flex-1 min-h-0 gap-2 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2">
          <h3 className="font-bold text-slate-800">ตรวจสอบและยืนยันการลงบัญชีแยกประเภท</h3>
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs"
            onClick={() =>
              setGlLines((p) => [
                ...p,
                {
                  prefix: `${branchCode}01`,
                  acct_code: "",
                  acct_name: "",
                  dcr: "D",
                  amount: 0,
                  narration: notes,
                  cheque_no: chequeNo,
                  sts: "A",
                  link: "N",
                },
              ])
            }
          >
            <Plus className="w-3.5 h-3.5 mr-1" /> เพิ่มแถวบัญชี
          </Button>
        </div>
        <div className="flex items-center gap-4 font-mono">
          <span>เดบิต: <strong>{fmtMoney(glDr)}</strong></span>
          <span>เครดิต: <strong>{fmtMoney(glCr)}</strong></span>
          <span className={Math.abs(glDiff) < 0.01 ? "text-emerald-700 font-bold" : "text-rose-600 font-bold"}>
            ผลต่าง: {fmtMoney(glDiff)}
          </span>
        </div>
      </div>

      <div className="border border-slate-200 rounded-lg flex-1 min-h-0 overflow-auto">
        <Table className="w-full text-xs border-collapse">
          <TableHeader className="bg-slate-100 sticky top-0 z-10">
            <TableRow className="divide-x divide-slate-200/70">
              <TableHead className="w-8 px-1 py-1 h-auto font-bold text-center">#</TableHead>
              <TableHead className="w-24 px-1.5 py-1 h-auto font-bold">หน่วยงาน</TableHead>
              <TableHead className="w-40 px-1.5 py-1 h-auto font-bold">รหัสบัญชี</TableHead>
              <TableHead className="px-1.5 py-1 h-auto font-bold">ชื่อบัญชี</TableHead>
              <TableHead className="w-28 px-1.5 py-1 h-auto font-bold">เลขที่เช็ค</TableHead>
              <TableHead className="w-20 px-1.5 py-1 h-auto font-bold">ฝั่ง</TableHead>
              <TableHead className="w-32 px-1.5 py-1 h-auto font-bold text-right">จำนวนเงิน</TableHead>
              <TableHead className="px-1.5 py-1 h-auto font-bold">คำอธิบาย</TableHead>
              <TableHead className="w-20 px-1.5 py-1 h-auto font-bold">สถานะ</TableHead>
              <TableHead className="w-8 px-1 py-1 h-auto font-bold text-center">ลบ</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {glLines.map((g, idx) => (
              <TableRow key={idx} className={`divide-x divide-slate-200/70 ${(g.sts || "A") === "I" ? "bg-rose-50/40 opacity-65" : ""}`}>
                <TableCell className="p-0.5 text-center font-mono text-slate-500">{idx + 1}</TableCell>
                <TableCell className="p-0.5">
                  <Input
                    value={g.prefix}
                    maxLength={6}
                    onChange={(e) => setGlLines((p) => p.map((x, i) => (i === idx ? { ...x, prefix: e.target.value } : x)))}
                    className="h-7 text-xs font-mono"
                  />
                </TableCell>
                <TableCell className="p-0.5">
                  <AS400LiveSearchInput<{ acct_code: string; acct_name: string }>
                    value={g.acct_code}
                    onChange={(val) => setGlLines((p) => p.map((x, i) => (i === idx ? { ...x, acct_code: val } : x)))}
                    onSelect={(opt) => setGlLines((p) => p.map((x, i) => (i === idx ? { ...x, acct_code: opt.raw.acct_code, acct_name: opt.raw.acct_name } : x)))}
                    fetchOptions={fetchAccounts}
                    onOpenLookup={() => onOpenGlModal(idx, g.acct_code || "")}
                    maxLength={7}
                    placeholder="รหัสบัญชี"
                    inputClassName="h-7 text-xs font-mono"
                  />
                </TableCell>
                <TableCell className="px-1.5 py-0.5 text-slate-600 truncate max-w-[180px]" title={g.acct_name || ""}>
                  {g.acct_name || "-"}
                </TableCell>
                <TableCell className="p-0.5">
                  <Input
                    value={g.cheque_no || ""}
                    maxLength={12}
                    onChange={(e) => setGlLines((p) => p.map((x, i) => (i === idx ? { ...x, cheque_no: e.target.value } : x)))}
                    className="h-7 text-xs font-mono"
                  />
                </TableCell>
                <TableCell className="p-0.5">
                  <select
                    value={g.dcr}
                    onChange={(e) => setGlLines((p) => p.map((x, i) => (i === idx ? { ...x, dcr: e.target.value } : x)))}
                    className="h-7 w-full border border-slate-300 rounded px-1 bg-white text-xs"
                  >
                    <option value="D">เดบิต</option>
                    <option value="C">เครดิต</option>
                  </select>
                </TableCell>
                <TableCell className="p-0.5">
                  <AS400AmountInput
                    value={g.amount}
                    onChange={(val) => setGlLines((p) => p.map((x, i) => (i === idx ? { ...x, amount: val } : x)))}
                    className="h-7 text-xs text-right font-mono font-semibold"
                  />
                </TableCell>
                <TableCell className="p-0.5">
                  <Input
                    value={g.narration}
                    maxLength={60}
                    onChange={(e) => setGlLines((p) => p.map((x, i) => (i === idx ? { ...x, narration: e.target.value } : x)))}
                    className="h-7 text-xs"
                  />
                </TableCell>
                <TableCell className="p-0.5">
                  <select
                    value={g.sts || "A"}
                    onChange={(e) => setGlLines((p) => p.map((x, i) => (i === idx ? { ...x, sts: e.target.value } : x)))}
                    className="h-7 w-full border border-slate-300 rounded px-1 bg-white text-xs"
                  >
                    <option value="A">ปกติ</option>
                    <option value="I">ยกเลิก</option>
                  </select>
                </TableCell>
                <TableCell className="p-0.5 text-center">
                  <button type="button" onClick={() => setGlLines((p) => p.filter((_, i) => i !== idx))} className="text-rose-500 hover:text-rose-700 p-1">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}
