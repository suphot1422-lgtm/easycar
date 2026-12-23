"use client"

import * as React from "react"
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight } from "lucide-react"
import { cn } from "@/lib/utils"

export interface AS400DateParts {
  day: number
  month: number
  year: number // Full year (e.g. 2026)
  yy: string   // 2-digit year string (e.g. "26")
}

/**
 * แปลงข้อความวันที่ทุกรูปแบบ (DD/MM/YY, DDMMYY, YYYY-MM-DD) เป็น AS400DateParts
 * โดยยึดมาตรฐานปี 2 หลัก (AS/400 EBCDIC Standard)
 */
export function parseAS400Date(str: string): AS400DateParts | null {
  if (!str) return null
  const clean = str.trim().replace(/\s+/g, "")
  if (!clean) return null

  // รูปแบบมีเครื่องหมายคั่น เช่น DD/MM/YY หรือ DD/MM/YYYY หรือ DD-MM-YY
  if (clean.includes("/") || clean.includes("-")) {
    const sep = clean.includes("/") ? "/" : "-"
    const parts = clean.split(sep)
    if (parts.length === 3) {
      if (parts[0].length === 4) {
        // YYYY-MM-DD
        const y = parseInt(parts[0], 10)
        const m = parseInt(parts[1], 10)
        const d = parseInt(parts[2], 10)
        if (!isNaN(y) && !isNaN(m) && !isNaN(d)) {
          return { day: d, month: m, year: y, yy: String(y).slice(-2) }
        }
      } else {
        // DD/MM/YY or DD/MM/YYYY
        const d = parseInt(parts[0], 10)
        const m = parseInt(parts[1], 10)
        let y = parseInt(parts[2], 10)
        if (!isNaN(d) && !isNaN(m) && !isNaN(y)) {
          if (y < 100) {
            y = y >= 50 ? 1900 + y : 2000 + y
          }
          return { day: d, month: m, year: y, yy: String(y).slice(-2) }
        }
      }
    }
  }

  // รูปแบบตัวเลขติดกัน 6 หลัก (DDMMYY) ตามมาตรฐาน AS/400
  if (/^\d{6}$/.test(clean)) {
    const d = parseInt(clean.slice(0, 2), 10)
    const m = parseInt(clean.slice(2, 4), 10)
    let y = parseInt(clean.slice(4, 6), 10)
    y = y >= 50 ? 1900 + y : 2000 + y
    return { day: d, month: m, year: y, yy: String(y).slice(-2) }
  }

  // รูปแบบตัวเลขติดกัน 8 หลัก (DDMMYYYY)
  if (/^\d{8}$/.test(clean)) {
    const d = parseInt(clean.slice(0, 2), 10)
    const m = parseInt(clean.slice(2, 4), 10)
    const y = parseInt(clean.slice(4, 8), 10)
    return { day: d, month: m, year: y, yy: String(y).slice(-2) }
  }

  return null
}

/**
 * จัดรูปแบบวันที่เป็น DD/MM/YY (ปี 2 หลักตามมาตรฐาน AS/400)
 */
export function formatAS400Date2Digit(day: number, month: number, year: number): string {
  const dd = String(day).padStart(2, "0")
  const mm = String(month).padStart(2, "0")
  const yy = String(year).slice(-2)
  return `${dd}/${mm}/${yy}`
}

const THAI_MONTHS = [
  "ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.",
  "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."
]

const DAYS_HEADER = ["อา", "จ", "อ", "พ", "พฤ", "ศ", "ส"]

export interface AS400DatePickerProps {
  value: string
  onChange: (value: string) => void
  onKeyDown?: (e: React.KeyboardEvent<HTMLInputElement>) => void
  disabled?: boolean
  className?: string
  inputClassName?: string
  placeholder?: string
  maxLength?: number
  yearFormat?: "2digit" | "4digit-be"
  id?: string
  name?: string
  ref?: React.Ref<HTMLInputElement>
}

function toGregorianYear(year: number): number {
  return year > 2400 ? year - 543 : year
}

function formatBE4Digit(day: number, month: number, gregorianYear: number): string {
  const dd = String(day).padStart(2, "0")
  const mm = String(month).padStart(2, "0")
  const yyyy = String(gregorianYear + 543).padStart(4, "0")
  return `${dd}/${mm}/${yyyy}`
}

export const AS400DatePicker = React.forwardRef<HTMLInputElement, AS400DatePickerProps>(
  (
    {
      value,
      onChange,
      onKeyDown,
      disabled = false,
      className,
      inputClassName,
      placeholder,
      maxLength,
      yearFormat = "2digit",
      id,
      name,
    },
    forwardedRef
  ) => {
    const isBE4 = yearFormat === "4digit-be"
    const effectiveMaxLength = maxLength ?? (isBE4 ? 10 : 8)
    const [open, setOpen] = React.useState(false)
    const [placement, setPlacement] = React.useState<"top" | "bottom">("top")
    const containerRef = React.useRef<HTMLDivElement>(null)
    const internalInputRef = React.useRef<HTMLInputElement>(null)
    const inputRef = (forwardedRef || internalInputRef) as React.RefObject<HTMLInputElement | null>

    // เดือนและปีปัจจุบันที่เปิดดูในปฏิทิน (เก็บเป็น ค.ศ. ภายในเพื่อให้ตรงกับ Date())
    const initialDate = React.useMemo(() => {
      const parsed = parseAS400Date(value)
      if (parsed) {
        return new Date(toGregorianYear(parsed.year), parsed.month - 1, parsed.day)
      }
      return new Date()
    }, [value])

    const [viewYear, setViewYear] = React.useState(initialDate.getFullYear())
    const [viewMonth, setViewMonth] = React.useState(initialDate.getMonth())

    // ซิงค์ปฏิทินเมื่อ value เปลี่ยนแปลง
    React.useEffect(() => {
      const parsed = parseAS400Date(value)
      if (parsed) {
        setViewYear(toGregorianYear(parsed.year))
        setViewMonth(parsed.month - 1)
      }
    }, [value])

    // ตรวจสอบตำแหน่งความสูงหน้าจอ ป้องกันปฏิทินหลุดขอบล่างของจอ (Auto Top/Bottom Placement)
    React.useLayoutEffect(() => {
      if (!open) return
      if (containerRef.current) {
        const rect = containerRef.current.getBoundingClientRect()
        const spaceBelow = window.innerHeight - rect.bottom
        const spaceAbove = rect.top
        // ปฏิทินมีความสูงประมาณ 280px หากพื้นที่ด้านล่างไม่พอ ให้เปิดด้านบน
        if (spaceBelow < 290 && spaceAbove > spaceBelow) {
          setPlacement("top")
        } else {
          setPlacement("bottom")
        }
      }
    }, [open])

    // ปิด Popover เมื่อคลิกด้านนอก หรือกด Escape
    React.useEffect(() => {
      if (!open) return
      function handleClickOutside(e: MouseEvent) {
        if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
          setOpen(false)
        }
      }
      function handleKeyDown(e: KeyboardEvent) {
        if (e.key === "Escape") {
          setOpen(false)
          inputRef.current?.focus()
        }
      }
      document.addEventListener("mousedown", handleClickOutside)
      document.addEventListener("keydown", handleKeyDown)
      return () => {
        document.removeEventListener("mousedown", handleClickOutside)
        document.removeEventListener("keydown", handleKeyDown)
      }
    }, [open, inputRef])

    // คำนวณวันในเดือนที่กำลังดู
    const daysInMonth = React.useMemo(() => {
      return new Date(viewYear, viewMonth + 1, 0).getDate()
    }, [viewYear, viewMonth])

    const firstDayOfWeek = React.useMemo(() => {
      return new Date(viewYear, viewMonth, 1).getDay()
    }, [viewYear, viewMonth])

    const prevMonth = () => {
      if (viewMonth === 0) {
        setViewMonth(11)
        setViewYear(y => y - 1)
      } else {
        setViewMonth(m => m - 1)
      }
    }

    const nextMonth = () => {
      if (viewMonth === 11) {
        setViewMonth(0)
        setViewYear(y => y + 1)
      } else {
        setViewMonth(m => m + 1)
      }
    }

    const handleSelectDay = (day: number) => {
      const formatted = isBE4
        ? formatBE4Digit(day, viewMonth + 1, viewYear)
        : formatAS400Date2Digit(day, viewMonth + 1, viewYear)
      onChange(formatted)
      setOpen(false)
      inputRef.current?.focus()
    }

    const handleSelectToday = () => {
      const today = new Date()
      const formatted = isBE4
        ? formatBE4Digit(today.getDate(), today.getMonth() + 1, today.getFullYear())
        : formatAS400Date2Digit(today.getDate(), today.getMonth() + 1, today.getFullYear())
      onChange(formatted)
      setOpen(false)
      inputRef.current?.focus()
    }

    const parsedCurrent = React.useMemo(() => parseAS400Date(value), [value])

    return (
      <div ref={containerRef} className={cn("relative flex items-center w-full", className)}>
        <input
          ref={inputRef}
          id={id}
          name={name}
          type="text"
          disabled={disabled}
          maxLength={effectiveMaxLength}
          placeholder={placeholder}
          className={cn(
            "flex h-7 w-full rounded border bg-background px-2 pr-7 text-xs font-mono shadow-sm transition-colors",
            "focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
            "disabled:cursor-not-allowed disabled:opacity-50",
            inputClassName
          )}
          value={value}
          onChange={e => onChange(e.target.value)}
          onKeyDown={onKeyDown}
        />

        {/* ปุ่มไอคอนปฏิทิน */}
        <button
          type="button"
          disabled={disabled}
          onClick={() => {
            if (!disabled) {
              setOpen(prev => !prev)
            }
          }}
          tabIndex={-1}
          aria-label="เลือกวันที่จากปฏิทิน"
          className={cn(
            "absolute right-1 flex items-center justify-center p-1 rounded transition-colors text-muted-foreground hover:text-foreground",
            disabled ? "opacity-30 cursor-not-allowed" : "hover:bg-muted cursor-pointer"
          )}
        >
          <CalendarIcon className="h-3.5 w-3.5 text-primary" />
        </button>

        {/* Popover ปฏิทิน: พื้นหลังขาวทึบ 100% ลอยอยู่ด้านบน/ล่างตามพื้นที่จอ ไม่หลุดจอ */}
        {open && (
          <div
            className={cn(
              "absolute left-0 z-[9999] w-68 rounded-lg border border-slate-300 !bg-white p-3 !text-slate-900 shadow-2xl ring-1 ring-black/10 select-none animate-in fade-in-0 zoom-in-95",
              placement === "top" ? "bottom-full mb-1.5" : "top-full mt-1.5"
            )}
          >
            {/* Calendar Header: เดือน/ปี 2 หลัก */}
            <div className="flex items-center justify-between pb-2 border-b border-slate-200 mb-2">
              <button
                type="button"
                onClick={prevMonth}
                className="h-7 w-7 inline-flex items-center justify-center rounded-md hover:bg-slate-100 text-slate-700 transition-colors cursor-pointer"
                title="เดือนก่อนหน้า"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>

              <div className="text-xs font-semibold font-mono flex items-center gap-1.5 text-slate-900">
                <span className="font-bold text-sm">{THAI_MONTHS[viewMonth]}</span>
                {isBE4 ? (
                  <>
                    <span className="text-blue-600 font-bold text-sm">{viewYear + 543}</span>
                    <span className="text-[11px] text-slate-500 font-normal">({viewYear})</span>
                  </>
                ) : (
                  <>
                    <span className="text-blue-600 font-bold text-sm">&apos;{String(viewYear).slice(-2)}</span>
                    <span className="text-[11px] text-slate-500 font-normal">({viewYear})</span>
                  </>
                )}
              </div>

              <button
                type="button"
                onClick={nextMonth}
                className="h-7 w-7 inline-flex items-center justify-center rounded-md hover:bg-slate-100 text-slate-700 transition-colors cursor-pointer"
                title="เดือนถัดไป"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            {/* Calendar Days Header */}
            <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-slate-600 py-1">
              {DAYS_HEADER.map((d, i) => (
                <div key={d} className={cn(i === 0 ? "text-red-600 font-bold" : "")}>
                  {d}
                </div>
              ))}
            </div>

            {/* Calendar Days Grid */}
            <div className="grid grid-cols-7 gap-1 text-center text-xs font-mono">
              {/* ช่องว่างก่อนวันแรกของเดือน */}
              {Array.from({ length: firstDayOfWeek }).map((_, i) => (
                <div key={`empty-${i}`} className="h-7 w-7" />
              ))}

              {/* วันที่ 1 ถึงวันสิ้นเดือน */}
              {Array.from({ length: daysInMonth }).map((_, i) => {
                const dayNum = i + 1
                const isSelected =
                  parsedCurrent !== null &&
                  parsedCurrent.day === dayNum &&
                  parsedCurrent.month === viewMonth + 1 &&
                  toGregorianYear(parsedCurrent.year) === viewYear

                const today = new Date()
                const isToday =
                  today.getDate() === dayNum &&
                  today.getMonth() === viewMonth &&
                  today.getFullYear() === viewYear

                return (
                  <button
                    key={`day-${dayNum}`}
                    type="button"
                    onClick={() => handleSelectDay(dayNum)}
                    className={cn(
                      "h-7 w-7 mx-auto flex items-center justify-center rounded-md text-xs font-mono transition-colors font-medium cursor-pointer",
                      isSelected
                        ? "bg-blue-600 !text-white font-bold shadow-sm"
                        : isToday
                        ? "border-2 border-blue-500 text-blue-700 font-bold hover:bg-blue-50"
                        : "hover:bg-slate-100 text-slate-800"
                    )}
                  >
                    {dayNum}
                  </button>
                )
              })}
            </div>

            {/* Calendar Footer: ปุ่มเลือกวันนี้ และ ปิด */}
            <div className="flex items-center justify-between pt-2 border-t border-slate-200 mt-2 text-xs">
              <button
                type="button"
                onClick={handleSelectToday}
                className="px-2.5 py-1 rounded-md bg-blue-50 text-blue-700 font-semibold hover:bg-blue-100 transition-colors cursor-pointer"
              >
                {isBE4
                  ? `วันนี้ (${new Date().getFullYear() + 543})`
                  : `วันนี้ ('${String(new Date().getFullYear()).slice(-2)})`}
              </button>

              <button
                type="button"
                onClick={() => setOpen(false)}
                className="px-2.5 py-1 rounded-md bg-slate-100 text-slate-700 font-medium hover:bg-slate-200 transition-colors cursor-pointer"
              >
                ปิด
              </button>
            </div>
          </div>
        )}
      </div>
    )
  }
)

AS400DatePicker.displayName = "AS400DatePicker"
