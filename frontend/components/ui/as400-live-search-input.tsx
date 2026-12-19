'use client'

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Loader2, Search } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

export interface AS400LiveSearchOption<T = unknown> {
  key: string
  code: string
  label: string
  sublabel?: string
  raw: T
}

export interface AS400LiveSearchInputProps<T = unknown> {
  value: string
  displayValue?: string
  onChange: (value: string) => void
  onSelect: (option: AS400LiveSearchOption<T>) => void
  fetchOptions: (query: string) => Promise<AS400LiveSearchOption<T>[]>
  onOpenLookup?: () => void
  onBlurCustom?: () => void
  onFocusCustom?: () => void
  disabled?: boolean
  maxLength?: number
  placeholder?: string
  title?: string
  ariaLabel?: string
  uppercase?: boolean
  stripDashes?: boolean
  minChars?: number
  debounceMs?: number
  minDropdownWidth?: number
  maxResults?: number
  buttonStyle?: 'inline-icon' | 'button' | 'none'
  buttonClassName?: string
  buttonLabel?: string
  buttonTitle?: string
  wrapperClassName?: string
  inputClassName?: string
  id?: string
  autoFocus?: boolean
}

interface DropdownCoords {
  top?: number
  bottom?: number
  left: number
  width: number
  maxHeight: number
}

export function AS400LiveSearchInput<T = unknown>({
  value,
  displayValue,
  onChange,
  onSelect,
  fetchOptions,
  onOpenLookup,
  onBlurCustom,
  onFocusCustom,
  disabled = false,
  maxLength,
  placeholder,
  title,
  ariaLabel,
  uppercase = false,
  stripDashes = false,
  minChars = 1,
  debounceMs = 150,
  minDropdownWidth = 300,
  maxResults = 20,
  buttonStyle = 'inline-icon',
  buttonClassName,
  buttonLabel,
  buttonTitle = 'ค้นหา (F4)',
  wrapperClassName,
  inputClassName,
  id,
  autoFocus,
}: AS400LiveSearchInputProps<T>) {
  const containerRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const reqIdRef = useRef(0)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const suppressOpenRef = useRef(false)

  const [mounted, setMounted] = useState(false)
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [options, setOptions] = useState<AS400LiveSearchOption<T>[]>([])
  const [highlightIdx, setHighlightIdx] = useState(0)
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null)
  const [coords, setCoords] = useState<DropdownCoords>({ left: 0, width: minDropdownWidth, maxHeight: 240 })

  useEffect(() => {
    setMounted(true)
  }, [])

  const updatePosition = useCallback(() => {
    const anchor = containerRef.current
    if (!anchor) return
    const dialogEl = anchor.closest('[role="dialog"]') as HTMLElement | null
    setPortalTarget(dialogEl || document.body)

    const rect = anchor.getBoundingClientRect()
    const viewportW = window.innerWidth
    const viewportH = window.innerHeight
    const width = Math.max(rect.width, minDropdownWidth)

    if (dialogEl) {
      const dRect = dialogEl.getBoundingClientRect()
      const spaceBelow = Math.min(viewportH, dRect.bottom) - rect.bottom - 10
      const spaceAbove = rect.top - Math.max(0, dRect.top) - 10
      const flipUp = spaceBelow < 180 && spaceAbove > spaceBelow
      const maxWidthInView = dRect.width - 16
      const clampedWidth = Math.min(width, Math.max(rect.width, maxWidthInView))
      const relLeftRaw = rect.left - dRect.left
      const maxRelLeft = dRect.width - 8 - clampedWidth
      const left = Math.min(Math.max(relLeftRaw, 8), Math.max(8, maxRelLeft))

      if (flipUp) {
        setCoords({
          bottom: dRect.bottom - rect.top + 4,
          left,
          width: clampedWidth,
          maxHeight: Math.min(240, Math.max(110, spaceAbove - 26)),
        })
      } else {
        setCoords({
          top: rect.bottom - dRect.top + 4,
          left,
          width: clampedWidth,
          maxHeight: Math.min(240, Math.max(110, spaceBelow - 26)),
        })
      }
      return
    }

    const spaceBelow = viewportH - rect.bottom - 12
    const spaceAbove = rect.top - 12
    const flipUp = spaceBelow < 220 && spaceAbove > 220
    const clampedWidth = Math.min(width, viewportW - 16)
    const left = Math.min(Math.max(rect.left, 8), Math.max(8, viewportW - clampedWidth - 8))

    if (flipUp) {
      setCoords({
        bottom: viewportH - rect.top + 4,
        left,
        width: clampedWidth,
        maxHeight: Math.min(260, Math.max(120, spaceAbove - 28)),
      })
    } else {
      setCoords({
        top: rect.bottom + 4,
        left,
        width: clampedWidth,
        maxHeight: Math.min(260, Math.max(120, spaceBelow - 28)),
      })
    }
  }, [minDropdownWidth])

  useLayoutEffect(() => {
    if (!open) return
    updatePosition()
    const onScrollOrResize = () => updatePosition()
    window.addEventListener('scroll', onScrollOrResize, true)
    window.addEventListener('resize', onScrollOrResize)
    return () => {
      window.removeEventListener('scroll', onScrollOrResize, true)
      window.removeEventListener('resize', onScrollOrResize)
    }
  }, [open, updatePosition])

  useEffect(() => {
    if (!open || !listRef.current) return
    const active = listRef.current.querySelector<HTMLElement>(`[data-ls-idx="${highlightIdx}"]`)
    if (active) active.scrollIntoView({ block: 'nearest' })
  }, [highlightIdx, open])

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [])

  const runSearch = useCallback(
    (rawQuery: string) => {
      if (timerRef.current) clearTimeout(timerRef.current)
      const q = rawQuery.trim()
      if (q.length < minChars) {
        setOptions([])
        setLoading(false)
        setOpen(false)
        return
      }
      const myReq = ++reqIdRef.current
      setLoading(true)
      setOpen(true)
      timerRef.current = setTimeout(async () => {
        try {
          const items = await fetchOptions(q)
          if (myReq !== reqIdRef.current) return
          const sliced = maxResults > 0 ? items.slice(0, maxResults) : items
          setOptions(sliced)
          setHighlightIdx(0)
        } catch {
          if (myReq !== reqIdRef.current) return
          setOptions([])
        } finally {
          if (myReq === reqIdRef.current) setLoading(false)
        }
      }, debounceMs)
    },
    [debounceMs, fetchOptions, maxResults, minChars],
  )

  const handlePick = useCallback(
    (opt: AS400LiveSearchOption<T>) => {
      if (timerRef.current) clearTimeout(timerRef.current)
      reqIdRef.current++
      suppressOpenRef.current = true
      setOpen(false)
      setOptions([])
      setLoading(false)
      onSelect(opt)
      setTimeout(() => {
        suppressOpenRef.current = false
      }, 80)
    },
    [onSelect],
  )

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let next = e.target.value
    if (uppercase) next = next.toUpperCase()
    if (stripDashes) next = next.replace(/-/g, '')
    onChange(next)
    if (!suppressOpenRef.current) {
      runSearch(next)
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'F4' && onOpenLookup) {
      e.preventDefault()
      setOpen(false)
      onOpenLookup()
      return
    }
    if (e.key === 'Escape') {
      if (open) {
        e.preventDefault()
        e.stopPropagation()
        setOpen(false)
      }
      return
    }
    if (e.key === 'ArrowDown') {
      if (!open) {
        if (value.trim().length >= minChars) {
          e.preventDefault()
          runSearch(value)
        }
        return
      }
      e.preventDefault()
      setHighlightIdx((prev) => (options.length === 0 ? 0 : (prev + 1) % options.length))
      return
    }
    if (e.key === 'ArrowUp') {
      if (!open) return
      e.preventDefault()
      setHighlightIdx((prev) => (options.length === 0 ? 0 : (prev - 1 + options.length) % options.length))
      return
    }
    if (e.key === 'Enter' && open && options.length > 0 && !loading) {
      e.preventDefault()
      e.stopPropagation()
      const picked = options[Math.min(highlightIdx, options.length - 1)]
      if (picked) handlePick(picked)
    }
  }

  const handleFocus = () => {
    onFocusCustom?.()
    if (!disabled && !suppressOpenRef.current && value.trim().length >= minChars && options.length > 0) {
      setOpen(true)
    }
  }

  const handleBlur = () => {
    if (timerRef.current) clearTimeout(timerRef.current)
    reqIdRef.current++
    setOpen(false)
    setLoading(false)
    onBlurCustom?.()
  }

  const inputValue = displayValue !== undefined ? displayValue : value

  const dropdownEl =
    mounted && open && portalTarget
      ? createPortal(
          <div
            ref={listRef}
            role="listbox"
            style={{
              position: 'fixed',
              top: coords.top,
              bottom: coords.bottom,
              left: coords.left,
              width: coords.width,
              zIndex: 120,
            }}
            className="rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl overflow-hidden"
          >
            <div style={{ maxHeight: coords.maxHeight }} className="overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
              {loading && (
                <div className="px-3 py-2 text-[11px] text-slate-500 flex items-center gap-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-600" />
                  <span>กำลังค้นหา...</span>
                </div>
              )}
              {!loading && options.length === 0 && (
                <div className="px-3 py-2 text-[11px] text-slate-400">ไม่พบข้อมูลที่ตรงกัน</div>
              )}
              {!loading &&
                options.map((opt, idx) => {
                  const active = idx === highlightIdx
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      data-ls-idx={idx}
                      role="option"
                      aria-selected={active}
                      onMouseEnter={() => setHighlightIdx(idx)}
                      onMouseDown={(e) => {
                        e.preventDefault()
                        handlePick(opt)
                      }}
                      className={cn(
                        'w-full text-left px-2.5 py-1.5 text-[11px] flex items-center gap-2 transition-colors',
                        active
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-100'
                          : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/70',
                      )}
                    >
                      <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                        {opt.code}
                      </span>
                      <span className="truncate flex-1">{opt.label}</span>
                      {opt.sublabel && (
                        <span className="text-[10px] text-slate-400 shrink-0 max-w-[140px] truncate">
                          {opt.sublabel}
                        </span>
                      )}
                    </button>
                  )
                })}
            </div>
            <div className="px-2.5 py-1 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 text-[10px] text-slate-500 flex items-center justify-between gap-2">
              <span>↑↓ เลือก · Enter ตกลง{onOpenLookup ? ' · F4 ค้นหาแบบเต็ม' : ''}</span>
              {options.length > 0 && <span className="font-mono">{options.length} รายการ</span>}
            </div>
          </div>,
          portalTarget,
        )
      : null

  return (
    <div ref={containerRef} className={cn('relative flex items-center gap-1 min-w-0', wrapperClassName)}>
      <div className="relative flex-1 min-w-0">
        <Input
          ref={inputRef}
          id={id}
          autoFocus={autoFocus}
          autoComplete="off"
          value={inputValue}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          onFocus={handleFocus}
          onBlur={handleBlur}
          disabled={disabled}
          maxLength={maxLength}
          placeholder={placeholder}
          title={title}
          aria-label={ariaLabel}
          className={cn('h-7 text-xs', buttonStyle === 'inline-icon' && 'pr-6', inputClassName)}
        />
        {buttonStyle === 'inline-icon' && (
          <button
            type="button"
            tabIndex={-1}
            disabled={disabled || !onOpenLookup}
            onMouseDown={(e) => e.preventDefault()}
            onClick={onOpenLookup}
            title={buttonTitle}
            className="absolute right-1 top-1/2 -translate-y-1/2 text-slate-400 hover:text-emerald-600 disabled:opacity-40"
          >
            <Search className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
      {buttonStyle === 'button' && onOpenLookup && (
        <button
          type="button"
          tabIndex={-1}
          disabled={disabled}
          onMouseDown={(e) => e.preventDefault()}
          onClick={onOpenLookup}
          title={buttonTitle}
          className={cn(
            'h-7 px-2 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold shrink-0 flex items-center gap-1 disabled:opacity-50',
            buttonClassName,
          )}
        >
          <Search className="w-3 h-3" />
          {buttonLabel && <span>{buttonLabel}</span>}
        </button>
      )}
      {dropdownEl}
    </div>
  )
}
