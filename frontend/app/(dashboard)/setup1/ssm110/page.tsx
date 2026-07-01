"use client"

import { useState, useEffect, useCallback } from "react"
import Link from "next/link"
import { ArrowLeft, Search, Tag, ChevronRight, RefreshCw } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000"

interface CodingId {
  cid: string
  eng_name: string
  thai_name: string
  abbreviation: string
  status: string
}

interface SubCode {
  status: string
  cid: string
  code_no: string
  eng_name: string
  thai_name: string
  value1: number
  value2: number
  abbreviation: string
}

export default function SSM110Page() {
  // ─── State ────────────────────────────────────────────────────────────────
  const [groups, setGroups]         = useState<CodingId[]>([])
  const [subCodes, setSubCodes]     = useState<SubCode[]>([])
  const [selectedCid, setSelectedCid] = useState<CodingId | null>(null)
  const [loadingG, setLoadingG]     = useState(false)
  const [loadingS, setLoadingS]     = useState(false)
  const [searchG, setSearchG]       = useState("")
  const [searchS, setSearchS]       = useState("")
  const [errorG, setErrorG]         = useState("")
  const [errorS, setErrorS]         = useState("")

  // ─── Fetch groups (SCRSD1 — รายการ Coding I.D.) ──────────────────────────
  const fetchGroups = useCallback(async () => {
    setLoadingG(true); setErrorG("")
    try {
      const params = searchG ? `?search=${encodeURIComponent(searchG)}` : ""
      const res = await fetch(`${API}/iszdta/codes/groups${params}`)
      if (!res.ok) throw new Error(await res.text())
      const data = await res.json()
      setGroups(data.items ?? [])
    } catch (e: unknown) {
      setErrorG(e instanceof Error ? e.message : "โหลดรหัสหลักล้มเหลว")
    } finally {
      setLoadingG(false)
    }
  }, [searchG])

  // ─── Fetch sub codes (SCRRCD — รายการรหัสย่อย) ───────────────────────────
  const fetchSubCodes = useCallback(async (cid: string) => {
    setLoadingS(true); setErrorS(""); setSubCodes([])
    try {
      const params = searchS ? `?search=${encodeURIComponent(searchS)}` : ""
      const res = await fetch(`${API}/iszdta/codes/groups/${cid}${params}`)
      if (!res.ok) throw new Error(await res.text())
      const data = await res.json()
      setSubCodes(data.items ?? [])
    } catch (e: unknown) {
      setErrorS(e instanceof Error ? e.message : "โหลดรหัสย่อยล้มเหลว")
    } finally {
      setLoadingS(false)
    }
  }, [searchS])

  useEffect(() => { fetchGroups() }, [fetchGroups])

  useEffect(() => {
    if (selectedCid) fetchSubCodes(selectedCid.cid)
  }, [selectedCid, fetchSubCodes])

  // Filtered
  const filteredGroups = searchG
    ? groups.filter(g =>
        g.cid.toUpperCase().includes(searchG.toUpperCase()) ||
        g.eng_name.toUpperCase().includes(searchG.toUpperCase()) ||
        g.thai_name.toUpperCase().includes(searchG.toUpperCase())
      )
    : groups

  const filteredSub = searchS
    ? subCodes.filter(s =>
        s.code_no.toUpperCase().includes(searchS.toUpperCase()) ||
        s.eng_name.toUpperCase().includes(searchS.toUpperCase()) ||
        s.thai_name.toUpperCase().includes(searchS.toUpperCase())
      )
    : subCodes

  return (
    <div className="flex flex-col h-full gap-0">

      {/* ── Header ───────────────────────────────────────────────────────── */}
      <div className="flex items-center gap-3 px-4 py-3 border-b bg-background shrink-0">
        <Link href="/setup1" className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors">
          <ArrowLeft className="h-3.5 w-3.5" /> กลับ
        </Link>
        <span className="text-muted-foreground/40">/</span>
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded bg-rose-500/10 border border-rose-500/20 flex items-center justify-center">
            <Tag className="h-3.5 w-3.5 text-rose-500" />
          </div>
          <span className="text-sm font-semibold text-foreground">กำหนดข้อมูลรหัสพื้นฐานระบบ</span>
          <Badge variant="outline" className="font-mono text-[10px] bg-rose-500/5 text-rose-600 border-rose-500/20">SSM110</Badge>
        </div>
      </div>

      {/* ── Split layout: Left = CIDCDE list, Right = CNOCDE sub codes ─── */}
      <div className="flex flex-1 min-h-0">

        {/* ─── Left panel: รายการ Coding I.D. (SCRSD1) ─────────────────── */}
        <div className="w-[340px] border-r flex flex-col shrink-0">
          {/* Search bar */}
          <div className="px-3 py-2 border-b bg-muted/30 flex items-center gap-2">
            <Search className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
            <Input
              className="h-7 text-xs border-0 bg-transparent p-0 focus-visible:ring-0 placeholder:text-muted-foreground/60"
              placeholder="ค้นหารหัสหลัก (Coding I.D.)…"
              value={searchG}
              onChange={e => setSearchG(e.target.value)}
            />
            <Button variant="ghost" size="icon" className="h-6 w-6 shrink-0" onClick={fetchGroups}>
              <RefreshCw className="h-3 w-3" />
            </Button>
          </div>

          {/* Column header */}
          <div className="grid grid-cols-[40px_1fr_28px] px-3 py-1.5 border-b bg-muted/20">
            <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide">ID</span>
            <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide">ชื่อ (English Name)</span>
            <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide">S</span>
          </div>

          {/* List */}
          <div className="flex-1 overflow-y-auto">
            {loadingG ? (
              <div className="flex items-center justify-center h-24 text-xs text-muted-foreground">กำลังโหลด…</div>
            ) : errorG ? (
              <div className="p-3 text-xs text-destructive">{errorG}</div>
            ) : filteredGroups.length === 0 ? (
              <div className="p-3 text-xs text-muted-foreground">ไม่พบข้อมูล</div>
            ) : (
              filteredGroups.map((g) => (
                <button
                  key={g.cid}
                  onClick={() => setSelectedCid(g)}
                  className={`w-full grid grid-cols-[40px_1fr_28px] px-3 py-1.5 text-left border-b transition-colors hover:bg-muted/40
                    ${selectedCid?.cid === g.cid ? "bg-rose-50 border-l-2 border-l-rose-500" : ""}`}
                >
                  <span className="font-mono text-xs font-semibold text-rose-600">{g.cid}</span>
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-foreground truncate">{g.eng_name || "—"}</div>
                    <div className="text-[10px] text-muted-foreground truncate">{g.thai_name || ""}</div>
                  </div>
                  <div className="flex items-center justify-end">
                    {selectedCid?.cid === g.cid
                      ? <ChevronRight className="h-3.5 w-3.5 text-rose-500" />
                      : <Badge variant={g.status === "A" ? "default" : "secondary"} className="text-[9px] h-4 px-1">{g.status}</Badge>
                    }
                  </div>
                </button>
              ))
            )}
          </div>

          {/* Footer */}
          <div className="px-3 py-1.5 border-t bg-muted/20 text-[10px] text-muted-foreground">
            {filteredGroups.length} รายการ
          </div>
        </div>

        {/* ─── Right panel: Sub Codes (SCRRCD subfile) ─────────────────── */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* Panel header */}
          <div className="px-4 py-2 border-b bg-muted/20 flex items-center gap-3">
            {selectedCid ? (
              <>
                <span className="font-mono text-sm font-bold text-rose-600">{selectedCid.cid}</span>
                <span className="text-xs font-medium text-foreground">{selectedCid.eng_name}</span>
                {selectedCid.thai_name && (
                  <span className="text-xs text-muted-foreground">({selectedCid.thai_name})</span>
                )}
                <div className="ml-auto flex items-center gap-2">
                  <Search className="h-3.5 w-3.5 text-muted-foreground" />
                  <Input
                    className="h-7 text-xs w-40 border-muted"
                    placeholder="ค้นหารหัสย่อย…"
                    value={searchS}
                    onChange={e => setSearchS(e.target.value)}
                  />
                </div>
              </>
            ) : (
              <span className="text-xs text-muted-foreground italic">← เลือก Coding I.D. ทางซ้ายเพื่อดูรหัสย่อย</span>
            )}
          </div>

          {/* Sub codes table */}
          {selectedCid ? (
            <div className="flex-1 overflow-auto">
              <Table>
                <TableHeader className="sticky top-0 bg-muted/80 backdrop-blur-sm z-10">
                  <TableRow>
                    {/* Rc# */}
                    <TableHead className="w-10 text-center font-semibold text-[11px] py-2">Rc#</TableHead>
                    {/* SNO2 = CNOCDE */}
                    <TableHead className="w-20 font-semibold text-[11px] py-2">Code No</TableHead>
                    {/* SENM2 = ENMCDE */}
                    <TableHead className="font-semibold text-[11px] py-2">English Name</TableHead>
                    {/* STNM2 = TNMCDE */}
                    <TableHead className="font-semibold text-[11px] py-2">Thai Name</TableHead>
                    {/* SVAL12 */}
                    <TableHead className="w-20 text-right font-semibold text-[11px] py-2">Value-1</TableHead>
                    {/* SVAL22 */}
                    <TableHead className="w-20 text-right font-semibold text-[11px] py-2">Value-2</TableHead>
                    {/* SABB2 */}
                    <TableHead className="w-12 font-semibold text-[11px] py-2">Name</TableHead>
                    {/* SSTAT2 */}
                    <TableHead className="w-10 text-center font-semibold text-[11px] py-2">T</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loadingS ? (
                    <TableRow>
                      <TableCell colSpan={8} className="text-center py-6 text-xs text-muted-foreground">กำลังโหลด…</TableCell>
                    </TableRow>
                  ) : errorS ? (
                    <TableRow>
                      <TableCell colSpan={8} className="text-center py-6 text-xs text-destructive">{errorS}</TableCell>
                    </TableRow>
                  ) : filteredSub.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} className="text-center py-6 text-xs text-muted-foreground">ไม่พบรหัสย่อย</TableCell>
                    </TableRow>
                  ) : (
                    filteredSub.map((s, idx) => (
                      <TableRow key={`${s.cid}-${s.code_no}`} className="hover:bg-muted/30 transition-colors border-b">
                        {/* Rc# */}
                        <TableCell className="font-mono text-xs text-center py-1.5 text-muted-foreground">
                          {String(idx + 1).padStart(3, "0")}
                        </TableCell>
                        {/* Code No */}
                        <TableCell className="font-mono text-xs font-semibold py-1.5 text-foreground">
                          {s.code_no}
                        </TableCell>
                        {/* English Name */}
                        <TableCell className="text-xs py-1.5">{s.eng_name || "—"}</TableCell>
                        {/* Thai Name */}
                        <TableCell className="text-xs py-1.5">{s.thai_name || ""}</TableCell>
                        {/* Value-1 */}
                        <TableCell className="font-mono text-xs text-right py-1.5">
                          {s.value1 !== 0 ? s.value1.toLocaleString() : ""}
                        </TableCell>
                        {/* Value-2 */}
                        <TableCell className="font-mono text-xs text-right py-1.5">
                          {s.value2 !== 0 ? s.value2.toFixed(4) : ""}
                        </TableCell>
                        {/* Abbreviation */}
                        <TableCell className="font-mono text-xs py-1.5 text-muted-foreground">{s.abbreviation}</TableCell>
                        {/* Status */}
                        <TableCell className="text-center py-1.5">
                          <Badge
                            variant={s.status === "A" ? "default" : "secondary"}
                            className="text-[9px] h-4 px-1"
                          >
                            {s.status}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          ) : (
            /* Empty state */
            <div className="flex-1 flex items-center justify-center">
              <div className="text-center space-y-3">
                <div className="w-12 h-12 rounded-full bg-rose-500/10 flex items-center justify-center mx-auto">
                  <Tag className="h-6 w-6 text-rose-400" />
                </div>
                <div>
                  <p className="text-sm font-medium text-foreground">Maintain Coding Table File</p>
                  <p className="text-xs text-muted-foreground mt-1">เลือก Coding I.D. ทางซ้ายเพื่อดูรายการรหัสย่อย</p>
                </div>
              </div>
            </div>
          )}

          {/* Footer: record count */}
          {selectedCid && (
            <div className="px-4 py-1.5 border-t bg-muted/20 flex items-center gap-4 text-[10px] text-muted-foreground">
              <span>Coding I.D.: <strong className="font-mono text-foreground">{selectedCid.cid}</strong></span>
              <span>{filteredSub.length} รายการ</span>
              <span className="ml-auto">F3 - กลับเมนู &nbsp; F12 - ออก</span>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
