"use client"

import * as React from "react"
import { cn } from "@/lib/utils"

export interface AS400AmountInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange"> {
  value: number
  onChange?: (val: number) => void
  decimals?: number
}

/**
 * Standard AS/400 Amount Input Component
 * - Displays formatted number with commas and specified decimals (default 2)
 * - Auto-selects all text on focus for easy overwrite
 * - Formats on blur and syncs numeric value
 */
export const AS400AmountInput = React.forwardRef<HTMLInputElement, AS400AmountInputProps>(
  ({ value, onChange, decimals = 2, className, onFocus, onBlur, disabled, ...props }, ref) => {
    const normalize = (v: unknown) => {
      const n = typeof v === "number" ? v : parseFloat(String(v ?? "0").replace(/,/g, ""))
      return isNaN(n) || !isFinite(n) ? 0 : n
    }

    const formatValue = (num: number) => {
      const safe = normalize(num)
      return safe.toLocaleString("en-US", {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      })
    }

    const [displayVal, setDisplayVal] = React.useState<string>(() => formatValue(value))
    const [isFocused, setIsFocused] = React.useState<boolean>(false)

    // Sync when external value changes and not actively typing
    React.useEffect(() => {
      if (!isFocused) {
        setDisplayVal(formatValue(value))
      }
    }, [value, isFocused, decimals])

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const val = e.target.value
      // Allow digits, single decimal point, and optional negative sign
      const cleanVal = val.replace(/[^0-9.-]/g, "")
      // Prevent multiple decimal points
      const parts = cleanVal.split(".")
      const sanitized = parts.length > 2 ? `${parts[0]}.${parts.slice(1).join("")}` : cleanVal

      setDisplayVal(sanitized)
      const parsed = parseFloat(sanitized)
      onChange?.(isNaN(parsed) ? 0 : parsed)
    }

    const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
      setIsFocused(true)
      const rawNum = formatValue(value)
      setDisplayVal(rawNum)
      setTimeout(() => {
        e.target.select()
      }, 0)
      onFocus?.(e)
    }

    const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
      setIsFocused(false)
      const parsed = parseFloat(displayVal.replace(/,/g, ""))
      const finalNum = isNaN(parsed) ? 0 : parsed
      setDisplayVal(formatValue(finalNum))
      if (finalNum !== normalize(value)) {
        onChange?.(finalNum)
      }
      onBlur?.(e)
    }

    return (
      <input
        ref={ref}
        type="text"
        inputMode="decimal"
        value={displayVal}
        onChange={handleChange}
        onFocus={handleFocus}
        onBlur={handleBlur}
        disabled={disabled}
        className={cn(
          "flex h-7 w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs text-right font-mono text-slate-800 dark:text-slate-100 transition-colors",
          "focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-blue-500 focus-visible:border-blue-500",
          "disabled:cursor-not-allowed disabled:bg-slate-100 dark:disabled:bg-slate-800/70 disabled:text-slate-500",
          className
        )}
        {...props}
      />
    )
  }
)

AS400AmountInput.displayName = "AS400AmountInput"
