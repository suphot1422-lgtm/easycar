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
      // ตรวจสอบว่าเป็น ISO (YYYY-MM-DD) หรือ DMY (DD/MM/YY)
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
  id?: string
  name?: string
  ref?: React.Ref<HTMLInputElement>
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
      maxLength = 8,
      id,
      name,
    },
    forwardedRef
  ) => {
    const [open, setOpen] = React.useState(false)
    const containerRef = React.useRef<HTMLDivElement>(null)
    const internalInputRef = React.useRef<HTMLInputElement>(null)
    const inputRef = (forwardedRef || internalInputRef) as React.RefObject<HTMLInputElement | null>

    // เดือนและปีปัจจุบันที่เปิดดูในปฏิทิน
    const initialDate = React.useMemo(() => {
      const parsed = parseAS400Date(value)
      if (parsed) {
        return new Date(parsed.year, parsed.month - 1, parsed.day)
      }
      return new Date()
    }, [value])

    const [viewYear, setViewYear] = React.useState(initialDate.getFullYear())
    const [viewMonth, setViewMonth] = React.useState(initialDate.getMonth())

    // ซิงค์ปฏิทินเมื่อ value เปลี่ยนแปลง
    React.useEffect(() => {
      const parsed = parseAS400Date(value)
      if (parsed) {
        setViewYear(parsed.year)
        setViewMonth(parsed.month - 1)
      }
    }, [value])

    // ปิด Popover เมื่อคลิกด้านนอก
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
      const formatted = formatAS400Date2Digit(day, viewMonth + 1, viewYear)
      onChange(formatted)
      setOpen(false)
      inputRef.current?.focus()
    }

    const handleSelectToday = () => {
      const today = new Date()
      const formatted = formatAS400Date2Digit(today.getDate(), today.getMonth() + 1, today.getFullYear())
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
          maxLength={maxLength}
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

        {/* Popover ปฏิทิน */}
        {open && (
          <div className="absolute top-full left-0 z-50 mt-1 w-64 rounded-md border bg-popover p-2 text-popover-foreground shadow-lg animate-in fade-in-0 zoom-in-95">
            {/* Calendar Header: เดือน/ปี 2 หลัก */}
            <div className="flex items-center justify-between pb-2 border-b mb-1">
              <button
                type="button"
                onClick={prevMonth}
                className="h-6 w-6 inline-flex items-center justify-center rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                title="เดือนก่อนหน้า"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>

              <div className="text-xs font-semibold font-mono flex items-center gap-1">
                <span>{THAI_MONTHS[viewMonth]}</span>
                {/* แสดงปีเป็น 2 หลักตามมาตรฐาน AS/400 พร้อมวงเล็บปี 4 หลัก */}
                <span className="text-primary font-bold">'{String(viewYear).slice(-2)}</span>
                <span className="text-[10px] text-muted-foreground">({viewYear})</span>
              </div>

              <button
                type="button"
                onClick={nextMonth}
                className="h-6 w-6 inline-flex items-center justify-center rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                title="เดือนถัดไป"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Calendar Days Header */}
            <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-medium text-muted-foreground py-1">
              {DAYS_HEADER.map((d, i) => (
                <div key={d} className={cn(i === 0 ? "text-rose-500 font-bold" : "")}>
                  {d}
                </div>
              ))}
            </div>

            {/* Calendar Days Grid */}
            <div className="grid grid-cols-7 gap-1 text-center text-xs font-mono">
              {/* ช่องว่างก่อนวันแรกของเดือน */}
              {Array.from({ length: firstDayOfWeek }).map((_, i) => (
                <div key={`empty-${i}`} className="h-6 w-6" />
              ))}

              {/* วันที่ 1 ถึงวันสิ้นเดือน */}
              {Array.from({ length: daysInMonth }).map((_, i) => {
                const dayNum = i + 1
                const isSelected =
                  parsedCurrent !== null &&
                  parsedCurrent.day === dayNum &&
                  parsedCurrent.month === viewMonth + 1 &&
                  parsedCurrent.year === viewYear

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
                      "h-6 w-6 mx-auto flex items-center justify-center rounded text-[11px] font-mono transition-colors",
                      isSelected
                        ? "bg-primary text-primary-foreground font-bold"
                        : isToday
                        ? "border border-primary text-primary font-bold hover:bg-primary/10"
                        : "hover:bg-muted text-foreground"
                    )}
                  >
                    {dayNum}
                  </button>
                )
              })}
            </div>

            {/* Calendar Footer: ปุ่มเลือกวันนี้ และ ปิด */}
            <div className="flex items-center justify-between pt-2 border-t mt-2 text-[10px]">
              <button
                type="button"
                onClick={handleSelectToday}
                className="px-2 py-0.5 rounded bg-primary/10 text-primary font-medium hover:bg-primary/20 transition-colors"
              >
                วันนี้ ('{String(new Date().getFullYear()).slice(-2)})
              </button>

              <button
                type="button"
                onClick={() => setOpen(false)}
                className="px-2 py-0.5 rounded text-muted-foreground hover:bg-muted transition-colors"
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
