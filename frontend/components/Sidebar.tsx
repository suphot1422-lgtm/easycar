"use client"

import { useState, useMemo, useEffect } from "react"
import Link from "next/link"
import { usePathname, useSearchParams } from "next/navigation"
import {
  ChevronDown,
  ChevronRight,
  Search,
  Layers,
  Settings2,
  ShoppingCart,
  CreditCard,
  Users,
  TrendingUp,
  Package,
  Car,
  ShoppingBag,
  Receipt,
  FileCheck2,
  Tag,
  UserCheck,
  BarChart2,
  BookOpen,
  Landmark,
  Building2,
  Calculator,
  ShieldCheck,
  Folder,
  FileText,
  X,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { MENU_SYSTEMS, SystemSection, MenuCategory, MenuItem } from "@/lib/menu-data"

// Icon resolver
const SYSTEM_ICONS: Record<string, React.ReactNode> = {
  Settings2: <Settings2 className="h-4 w-4 text-rose-500 shrink-0" />,
  ShoppingCart: <ShoppingCart className="h-4 w-4 text-blue-500 shrink-0" />,
  CreditCard: <CreditCard className="h-4 w-4 text-emerald-500 shrink-0" />,
  Users: <Users className="h-4 w-4 text-indigo-500 shrink-0" />,
  TrendingUp: <TrendingUp className="h-4 w-4 text-cyan-500 shrink-0" />,
  Package: <Package className="h-4 w-4 text-amber-500 shrink-0" />,
  Car: <Car className="h-4 w-4 text-red-500 shrink-0" />,
  ShoppingBag: <ShoppingBag className="h-4 w-4 text-orange-500 shrink-0" />,
  Receipt: <Receipt className="h-4 w-4 text-teal-500 shrink-0" />,
  FileCheck2: <FileCheck2 className="h-4 w-4 text-blue-600 shrink-0" />,
  Tag: <Tag className="h-4 w-4 text-rose-600 shrink-0" />,
  UserCheck: <UserCheck className="h-4 w-4 text-purple-500 shrink-0" />,
  BarChart2: <BarChart2 className="h-4 w-4 text-violet-500 shrink-0" />,
  BookOpen: <BookOpen className="h-4 w-4 text-sky-600 shrink-0" />,
  Landmark: <Landmark className="h-4 w-4 text-emerald-600 shrink-0" />,
  Building2: <Building2 className="h-4 w-4 text-slate-600 shrink-0" />,
  Calculator: <Calculator className="h-4 w-4 text-amber-600 shrink-0" />,
  ShieldCheck: <ShieldCheck className="h-4 w-4 text-indigo-600 shrink-0" />,
}

export function Sidebar() {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [searchQuery, setSearchQuery] = useState("")

  // State for expanded systems and categories
  const [expandedSystems, setExpandedSystems] = useState<Record<string, boolean>>({
    setup: true,
  })
  const [expandedCategories, setExpandedCategories] = useState<Record<string, boolean>>({})

  // Automatically expand active system & category based on route
  useEffect(() => {
    for (const sys of MENU_SYSTEMS) {
      if (pathname.startsWith(sys.href)) {
        setExpandedSystems((prev) => ({ ...prev, [sys.id]: true }))
        for (const cat of sys.categories) {
          const match = cat.items.some((item) => {
            const [itemPath] = item.href.split("?")
            return pathname === itemPath || pathname.startsWith(itemPath)
          })
          if (match) {
            setExpandedCategories((prev) => ({ ...prev, [cat.id]: true }))
          }
        }
        break
      }
    }
  }, [pathname])

  const toggleSystem = (sysId: string) => {
    setExpandedSystems((prev) => ({ ...prev, [sysId]: !prev[sysId] }))
  }

  const toggleCategory = (catId: string) => {
    setExpandedCategories((prev) => ({ ...prev, [catId]: !prev[catId] }))
  }

  const isItemActive = (href: string): boolean => {
    const [hPath, hQuery] = href.split("?")
    if (pathname !== hPath) return false

    if (!hQuery) {
      return Array.from(searchParams.keys()).length === 0
    }

    const hParams = new URLSearchParams(hQuery)
    const currentTab = searchParams.get("tab")
    const linkTab = hParams.get("tab")

    if (!currentTab && linkTab) {
      return linkTab === "customer" || linkTab === "vendors" || linkTab === "summary"
    }

    for (const [key, val] of hParams.entries()) {
      if (searchParams.get(key) !== val) return false
    }
    return true
  }

  // Filtered menu tree based on search query
  const filteredSystems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return MENU_SYSTEMS

    return MENU_SYSTEMS.map((sys) => {
      const matchSys =
        sys.name.toLowerCase().includes(q) ||
        sys.number.toString() === q ||
        sys.key.toLowerCase().includes(q)

      const filteredCategories = sys.categories
        .map((cat) => {
          const matchCat = cat.name.toLowerCase().includes(q)
          const filteredItems = cat.items.filter(
            (item) =>
              item.label.toLowerCase().includes(q) ||
              item.fullLabel.toLowerCase().includes(q) ||
              item.code.toLowerCase().includes(q) ||
              item.subitems?.some((sub) => sub.toLowerCase().includes(q))
          )

          if (matchCat || filteredItems.length > 0) {
            return {
              ...cat,
              items: matchCat ? cat.items : filteredItems,
            }
          }
          return null
        })
        .filter(Boolean) as MenuCategory[]

      if (matchSys || filteredCategories.length > 0) {
        return {
          ...sys,
          categories: matchSys ? sys.categories : filteredCategories,
        }
      }
      return null
    }).filter(Boolean) as SystemSection[]
  }, [searchQuery])

  const isSearching = searchQuery.trim().length > 0

  return (
    <aside className="sidebar flex flex-col h-screen sticky top-0 select-none bg-slate-900 border-r border-slate-800 text-slate-200 shadow-xl w-72">
      {/* Brand Header */}
      <div className="flex items-center gap-2.5 px-4 h-[54px] border-b border-slate-800 shrink-0 bg-slate-950/60">
        <Link href="/" className="flex items-center gap-2.5 w-full group">
          <div className="w-7 h-7 rounded-md bg-gradient-to-tr from-red-600 to-rose-500 flex items-center justify-center shadow-lg shadow-red-500/20 group-hover:scale-105 transition-transform">
            <Layers className="h-4 w-4 text-white" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-white text-sm font-semibold leading-tight tracking-wide flex items-center justify-between">
              <span>OpSoft ERP</span>
              <span className="text-[10px] font-mono text-rose-400 bg-rose-950/80 px-1.5 py-0.5 rounded border border-rose-800/40">
                18 ระบบ
              </span>
            </p>
            <p className="text-slate-400 text-[10px] leading-tight mt-0.5 truncate">
              AS/400 Cloud Edition
            </p>
          </div>
        </Link>
      </div>

      {/* Search Bar */}
      <div className="p-2.5 border-b border-slate-800 shrink-0 bg-slate-900/90">
        <div className="relative">
          <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <input
            type="text"
            placeholder="ค้นหาชื่อระบบ / เมนู / รหัส CL (เช่น PUR110)..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-slate-950/80 text-slate-100 placeholder:text-slate-500 border border-slate-700/70 rounded-md px-3 py-1.5 pl-8 pr-7 text-[11px] focus:outline-none focus:border-rose-500 focus:ring-1 focus:ring-rose-500/30 transition-all"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery("")}
              className="absolute right-2 top-2 p-0.5 text-slate-400 hover:text-slate-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        {isSearching && (
          <p className="text-[10px] text-slate-400 mt-1.5 px-1 flex justify-between">
            <span>ผลการค้นหา: {filteredSystems.length} ระบบ</span>
            <button
              onClick={() => setSearchQuery("")}
              className="text-rose-400 hover:underline"
            >
              ล้างคำค้น
            </button>
          </p>
        )}
      </div>

      {/* Navigation Menu List */}
      <nav className="flex-1 overflow-y-auto py-2 px-2 space-y-1 custom-scrollbar text-xs">
        {filteredSystems.length === 0 ? (
          <div className="py-8 text-center text-slate-500 text-[11px]">
            ไม่พบเมนูที่ตรงกับคำค้นหา
          </div>
        ) : (
          filteredSystems.map((sys) => {
            const isSysOpen = isSearching || !!expandedSystems[sys.id]
            const hasSub = sys.categories && sys.categories.length > 0
            const totalItemsCount = sys.categories.reduce(
              (acc, c) => acc + c.items.length,
              0
            )

            return (
              <div key={sys.id} className="rounded-lg overflow-hidden mb-1">
                {/* System Header Accordion Trigger */}
                <button
                  onClick={() => toggleSystem(sys.id)}
                  className={cn(
                    "w-full flex items-center justify-between px-2.5 py-2 rounded-md text-left transition-all duration-150 group",
                    isSysOpen
                      ? "bg-slate-800/80 text-white font-medium shadow-sm"
                      : "text-slate-300 hover:bg-slate-800/50 hover:text-white"
                  )}
                >
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <span className="w-5 h-5 rounded bg-slate-800 text-[10px] font-mono font-bold flex items-center justify-center text-slate-400 group-hover:text-rose-400 group-hover:bg-slate-700/80 border border-slate-700/60 shrink-0">
                      {sys.number}
                    </span>
                    <span className="shrink-0">{SYSTEM_ICONS[sys.iconName] || <Layers className="h-4 w-4 text-slate-400" />}</span>
                    <span className="text-[12px] truncate font-medium">{sys.name}</span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0 ml-1">
                    <span className="text-[9px] font-mono text-slate-500 bg-slate-950 px-1.5 py-0.2 rounded border border-slate-800">
                      {totalItemsCount}
                    </span>
                    {hasSub && (
                      <ChevronDown
                        className={cn(
                          "h-3.5 w-3.5 text-slate-400 transition-transform duration-200",
                          isSysOpen && "transform rotate-180"
                        )}
                      />
                    )}
                  </div>
                </button>

                {/* Categories & Items Accordion Body */}
                {isSysOpen && hasSub && (
                  <div className="pl-3 pr-1 py-1 space-y-1.5 mt-0.5 border-l-2 border-slate-800 ml-3">
                    {sys.categories.map((cat) => {
                      const isCatOpen = isSearching || expandedCategories[cat.id] !== false

                      return (
                        <div key={cat.id} className="space-y-0.5">
                          {/* Category Title Header */}
                          <button
                            onClick={() => toggleCategory(cat.id)}
                            className="w-full flex items-center justify-between px-2 py-1 text-[11px] font-medium text-slate-400 hover:text-slate-200 rounded hover:bg-slate-800/30 transition-colors text-left"
                          >
                            <span className="flex items-center gap-1.5 truncate">
                              <Folder className="h-3 w-3 text-slate-500 shrink-0" />
                              <span className="truncate">{cat.name}</span>
                            </span>
                            <span className="flex items-center gap-1 text-[9px] text-slate-500">
                              <span>({cat.items.length})</span>
                              <ChevronDown
                                className={cn(
                                  "h-3 w-3 text-slate-500 transition-transform duration-150",
                                  !isCatOpen && "-rotate-90"
                                )}
                              />
                            </span>
                          </button>

                          {/* Category Items */}
                          {isCatOpen && (
                            <div className="pl-2 space-y-0.5 border-l border-slate-800/80 ml-1.5">
                              {cat.items.map((item) => {
                                const active = isItemActive(item.href)

                                return (
                                  <Link
                                    key={item.id}
                                    href={item.href}
                                    title={item.fullLabel}
                                    className={cn(
                                      "group flex items-center justify-between px-2 py-1 rounded text-[11px] transition-all",
                                      active
                                        ? "bg-rose-600 text-white font-medium shadow-sm shadow-rose-600/30"
                                        : "text-slate-400 hover:text-slate-100 hover:bg-slate-800/60"
                                    )}
                                  >
                                    <div className="flex items-center gap-1.5 min-w-0 flex-1">
                                      <FileText
                                        className={cn(
                                          "h-3 w-3 shrink-0",
                                          active ? "text-white" : "text-slate-500 group-hover:text-slate-300"
                                        )}
                                      />
                                      <span className="truncate">{item.label}</span>
                                    </div>

                                    {item.code && (
                                      <span
                                        className={cn(
                                          "text-[9px] font-mono px-1 py-0.2 rounded shrink-0 ml-1.5 border transition-colors",
                                          active
                                            ? "bg-rose-700/80 text-white border-rose-500"
                                            : "bg-slate-950 text-slate-400 border-slate-800 group-hover:border-slate-700 group-hover:text-slate-300"
                                        )}
                                      >
                                        {item.code}
                                      </span>
                                    )}
                                  </Link>
                                )
                              })}
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            )
          })
        )}
      </nav>

      {/* Footer Info */}
      <div className="p-3 border-t border-slate-800 bg-slate-950/60 text-[10px] text-slate-500 flex items-center justify-between">
        <span className="font-mono">OpSoft AS/400</span>
        <span className="text-emerald-400 flex items-center gap-1 font-medium">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
          Ready (18 ระบบ)
        </span>
      </div>
    </aside>
  )
}
