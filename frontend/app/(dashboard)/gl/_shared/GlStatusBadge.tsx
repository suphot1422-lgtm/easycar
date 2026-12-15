"use client"

import React from "react"
import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"

interface GlStatusBadgeProps {
  status?: string | null
  statusText?: string
  className?: string
}

export function GlStatusBadge({
  status,
  statusText,
  className,
}: GlStatusBadgeProps) {
  const normalized = String(status ?? "")
    .trim()
    .toUpperCase()
  const isCancelled = normalized === "I"
  const label =
    statusText && (statusText === "ปกติ" || statusText === "ยกเลิก")
      ? statusText
      : isCancelled
        ? "ยกเลิก"
        : "ปกติ"

  return (
    <Badge
      variant="outline"
      className={cn(
        "text-[11px] font-semibold px-2 py-0 h-5",
        isCancelled
          ? "bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800"
          : "bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800",
        className
      )}
    >
      {label}
    </Badge>
  )
}
