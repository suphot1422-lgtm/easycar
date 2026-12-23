"use client"

import { useState, useMemo, useEffect } from "react"
import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useNavigationGuard } from "@/lib/navigation-guard"
import {
  ChevronDown,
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
  Wrench,
  Coins,
  Sparkles,
  Folder,
  FileText,
  X,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { MENU_SYSTEMS, SystemSection, MenuCategory, MenuItem } from "@/lib/menu-data"
import { useVisibleSystems } from "@/lib/system-visibility"

// Icon resolver
const SYSTEM_ICONS: Record<string, React.ReactNode> = {
  Settings2: <Settings2 className="h-4 w-4 text-rose-600 shrink-0" />,
  ShoppingCart: <ShoppingCart className="h-4 w-4 text-blue-600 shrink-0" />,
  CreditCard: <CreditCard className="h-4 w-4 text-emerald-600 shrink-0" />,
  Users: <Users className="h-4 w-4 text-indigo-600 shrink-0" />,
  TrendingUp: <TrendingUp className="h-4 w-4 text-cyan-600 shrink-0" />,
  Package: <Package className="h-4 w-4 text-amber-600 shrink-0" />,
  Car: <Car className="h-4 w-4 text-red-600 shrink-0" />,
  ShoppingBag: <ShoppingBag className="h-4 w-4 text-orange-600 shrink-0" />,
  Receipt: <Receipt className="h-4 w-4 text-teal-600 shrink-0" />,
  FileCheck2: <FileCheck2 className="h-4 w-4 text-blue-700 shrink-0" />,
  Tag: <Tag className="h-4 w-4 text-rose-600 shrink-0" />,
  UserCheck: <UserCheck className="h-4 w-4 text-purple-600 shrink-0" />,
  BarChart2: <BarChart2 className="h-4 w-4 text-violet-600 shrink-0" />,
  BookOpen: <BookOpen className="h-4 w-4 text-sky-700 shrink-0" />,
  Landmark: <Landmark className="h-4 w-4 text-emerald-700 shrink-0" />,
  Building2: <Building2 className="h-4 w-4 text-slate-700 shrink-0" />,
  Calculator: <Calculator className="h-4 w-4 text-amber-700 shrink-0" />,
  ShieldCheck: <ShieldCheck className="h-4 w-4 text-indigo-700 shrink-0" />,
  Wrench: <Wrench className="h-4 w-4 text-orange-600 shrink-0" />,
  Coins: <Coins className="h-4 w-4 text-amber-600 shrink-0" />,
  Sparkles: <Sparkles className="h-4 w-4 text-indigo-600 shrink-0" />,
}

export function Sidebar() {
  const pathname = usePathname()
  const router = useRouter()
  const searchParams = useSearchParams()
  const [searchQuery, setSearchQuery] = useState("")
  const { requestNavigation } = useNavigationGuard()
  const { visibleSystems } = useVisibleSystems()

  // State for expanded system and category - strictly single active system & single active category (Accordion)
  const [expandedSystemId, setExpandedSystemId] = useState<string | null>(null)
  const [expandedCategoryId, setExpandedCategoryId] = useState<string | null>(null)

  const handleSystemClick = (sys: SystemSection) => {
    const isAlreadyOnHub = pathname === sys.href
    if (expandedSystemId === sys.id && isAlreadyOnHub) {
      setExpandedSystemId(null)
      setExpandedCategoryId(null)
      return
    }
    if (sys.href && pathname !== sys.href) {
      if (!requestNavigation(sys.href)) {
        return
      }
      router.replace(sys.href)
    }
    setExpandedSystemId(sys.id)
    setExpandedCategoryId(null)
  }

  const [expandedGroupKey, setExpandedGroupKey] = useState<string | null>(null)

  const toggleCategory = (catId: string) => {
    setExpandedGroupKey(null)
    if (expandedCategoryId === catId) {
      setExpandedCategoryId(null)
    } else {
      setExpandedCategoryId(catId)
    }
  }

  const toggleSubGroup = (key: string) => {
    setExpandedGroupKey((prev) => (prev === key ? null : key))
  }

  const isItemActive = (href: string): boolean => {
    const [hPath, hQuery] = href.split("?")
    if (pathname !== hPath) return false

    if (!hQuery) {
      if (searchParams.has("r") || searchParams.has("action")) return false
      return true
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

  // Auto-expand current active system and category on mount or route change
  useEffect(() => {
    if (!pathname) return
    if (pathname === "/" || pathname === "/dashboard") {
      setExpandedSystemId(null)
      setExpandedCategoryId(null)
      return
    }

    // 1. Try to match exact or query-matching menu item
    for (const sys of MENU_SYSTEMS) {
      for (const cat of sys.categories) {
        for (const item of cat.items) {
          if (isItemActive(item.href)) {
            setExpandedSystemId(sys.id)
            setExpandedCategoryId(cat.id)
            return
          }
        }
      }
    }

    // 2. System hub root (e.g. /setup1, /purchasing): expand system, do NOT auto-open first category
    for (const sys of MENU_SYSTEMS) {
      if (pathname === sys.href) {
        setExpandedSystemId(sys.id)
        setExpandedCategoryId((prevCatId) =>
          prevCatId && sys.categories.some((c) => c.id === prevCatId) ? prevCatId : null
        )
        return
      }
      if (pathname.startsWith(sys.href + "/")) {
        setExpandedSystemId(sys.id)
        const matchedCat = sys.categories.find((c) =>
          c.items.some((it) => {
            const base = it.href.split("?")[0]
            return Boolean(base && base !== sys.href && pathname.startsWith(base + "/"))
          })
        )
        setExpandedCategoryId((prevCatId) => {
          if (matchedCat) return matchedCat.id
          if (prevCatId && sys.categories.some((c) => c.id === prevCatId)) return prevCatId
          return sys.categories[0]?.id ?? null
        })
        return
      }
    }
  }, [pathname, searchParams])

  // Filtered menu tree based on search query
  const filteredSystems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return visibleSystems

    return visibleSystems.map((sys) => {
      const matchSys =
        sys.name.toLowerCase().includes(q) ||
        sys.number.toString() === q ||
        sys.key.toLowerCase().includes(q)

      const filteredCategories = sys.categories
        .map((cat) => {
          const matchCat = cat.name.toLowerCase().includes(q)
          const filteredItems = cat.items.filter(
            (item) =>
              !item.hidden &&
              (item.label.toLowerCase().includes(q) ||
                item.fullLabel.toLowerCase().includes(q) ||
                item.code.toLowerCase().includes(q) ||
                item.subitems?.some((sub) => sub.toLowerCase().includes(q)))
          )

          if (matchCat || filteredItems.length > 0) {
            return {
              ...cat,
              items: matchCat ? cat.items.filter((i) => !i.hidden) : filteredItems,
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
  }, [searchQuery, visibleSystems])

  const isSearching = searchQuery.trim().length > 0

  return (
    <aside className="sidebar flex flex-col h-screen sticky top-0 select-none bg-white border-r border-slate-200 text-slate-900 shadow-sm w-72">
      {/* Brand Header */}
      <div className="flex items-center gap-2.5 px-4 h-[54px] border-b border-slate-200 shrink-0 bg-white">
        <Link
          href="/"
          replace
          onClick={(e) => {
            if (!requestNavigation("/")) {
              e.preventDefault()
            }
          }}
          className="flex items-center gap-2.5 w-full group"
        >
          <div className="w-7 h-7 rounded-md bg-gradient-to-tr from-red-600 to-rose-500 flex items-center justify-center shadow-md shadow-red-500/20 group-hover:scale-105 transition-transform">
            <Layers className="h-4 w-4 text-white" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-slate-900 text-sm font-bold leading-tight tracking-wide flex items-center justify-between">
              <span>OpSoft ERP</span>
              <span className="text-[10px] font-mono font-bold text-rose-700 bg-rose-50 px-1.5 py-0.5 rounded border border-rose-200">
                {visibleSystems.length} ระบบ
              </span>
            </p>
            <p className="text-slate-500 text-[10px] leading-tight mt-0.5 truncate font-medium">
              Cloud Edition
            </p>
          </div>
        </Link>
      </div>

      {/* Search Bar */}
      <div className="p-2.5 border-b border-slate-200 shrink-0 bg-slate-50/70">
        <div className="relative">
          <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <input
            type="text"
            placeholder="ค้นหาชื่อระบบ / เมนู / รหัส CL (เช่น PUR110)..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-white text-slate-900 placeholder:text-slate-400 border border-slate-300 rounded-md px-3 py-1.5 pl-8 pr-7 text-[12px] font-medium focus:outline-none focus:border-rose-500 focus:ring-1 focus:ring-rose-500/30 transition-all shadow-sm"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery("")}
              className="absolute right-2 top-2 p-0.5 text-slate-400 hover:text-slate-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        {isSearching && (
          <p className="text-[11px] font-semibold text-slate-600 mt-1.5 px-1 flex justify-between">
            <span>ผลการค้นหา: {filteredSystems.length} ระบบ</span>
            <button
              onClick={() => setSearchQuery("")}
              className="text-rose-600 hover:underline font-bold"
            >
              ล้างคำค้น
            </button>
          </p>
        )}
      </div>

      {/* Navigation Menu List */}
      <nav className="flex-1 overflow-y-auto py-2 px-2 space-y-1.5 custom-scrollbar text-xs">
        {filteredSystems.length === 0 ? (
          <div className="py-8 text-center text-slate-500 text-[12px] font-medium">
            ไม่พบเมนูที่ตรงกับคำค้นหา
          </div>
        ) : (
          filteredSystems.map((sys) => {
            const isSysOpen = isSearching || expandedSystemId === sys.id
            const hasSub = sys.categories && sys.categories.length > 0

            return (
              <div key={sys.id} className="rounded-lg overflow-hidden mb-1">
                {/* System Header Accordion Trigger */}
                <button
                  onClick={() => handleSystemClick(sys)}
                  className={cn(
                    "w-full flex items-center justify-between px-2.5 py-2.5 rounded-lg text-left transition-all duration-150 group border",
                    isSysOpen
                      ? "bg-slate-900 text-white font-bold shadow-sm border-slate-900"
                      : "bg-white text-slate-900 font-bold border-slate-200 hover:bg-slate-100/90 hover:border-slate-300"
                  )}
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <span className="shrink-0">{SYSTEM_ICONS[sys.iconName] || <Layers className="h-4 w-4 text-slate-500" />}</span>
                    <span className={cn(
                      "text-[13.5px] truncate font-bold leading-tight",
                      isSysOpen ? "text-white" : "text-slate-900 group-hover:text-rose-600"
                    )}>
                      {sys.name}
                    </span>
                  </div>

                  {hasSub && (
                    <ChevronDown
                      className={cn(
                        "h-4 w-4 shrink-0 transition-transform duration-200 ml-1",
                        isSysOpen ? "text-slate-300 transform rotate-180" : "text-slate-500"
                      )}
                    />
                  )}
                </button>

                {/* Categories & Items Accordion Body */}
                {isSysOpen && hasSub && (
                  <div className="pl-3 pr-1 py-1.5 space-y-1.5 mt-1 border-l-2 border-slate-200 ml-3 bg-slate-50/50 rounded-r-md">
                    {sys.categories
                      .map((cat) => ({
                        cat,
                        visibleItems: cat.items ? cat.items.filter((item) => !item.hidden) : [],
                      }))
                      .filter(({ visibleItems }) => visibleItems.length > 0)
                      .map(({ cat, visibleItems }) => {
                        const singleItem = visibleItems.length === 1 && !isSearching ? visibleItems[0] : null
                        if (singleItem) {
                          const active = isItemActive(singleItem.href)
                          return (
                            <Link
                              key={cat.id}
                              href={singleItem.href}
                              replace
                              title={singleItem.fullLabel}
                              onClick={(e) => {
                                if (!requestNavigation(singleItem.href)) {
                                  e.preventDefault()
                                }
                              }}
                              className={cn(
                                "w-full flex items-center justify-between px-2 py-1.5 text-[13px] font-bold rounded transition-all text-left",
                                active
                                  ? "bg-rose-600 text-white shadow-sm shadow-rose-600/30"
                                  : "text-slate-900 hover:text-rose-600 hover:bg-white hover:shadow-xs"
                              )}
                            >
                              <span className="flex items-center gap-1.5 truncate">
                                <Folder
                                  className={cn(
                                    "h-3.5 w-3.5 shrink-0",
                                    active ? "text-white" : "text-slate-600"
                                  )}
                                />
                                <span className="truncate">{cat.name}</span>
                              </span>
                            </Link>
                          )
                        }

                        const isCatOpen = isSearching || (expandedSystemId === sys.id && expandedCategoryId === cat.id)

                        return (
                          <div key={cat.id} className="space-y-0.5">
                            {/* Category Title Header */}
                            <button
                              onClick={() => toggleCategory(cat.id)}
                              className="w-full flex items-center justify-between px-2 py-1.5 text-[13px] font-bold text-slate-900 hover:text-slate-950 rounded hover:bg-slate-200/60 transition-colors text-left"
                            >
                              <span className="flex items-center gap-1.5 truncate">
                                <Folder className="h-3.5 w-3.5 text-slate-600 shrink-0" />
                                <span className="truncate">{cat.name}</span>
                              </span>
                              <ChevronDown
                                className={cn(
                                  "h-3 w-3 text-slate-600 transition-transform duration-150 shrink-0 ml-1",
                                  !isCatOpen && "-rotate-90"
                                )}
                              />
                            </button>

                            {/* Category Items (รองรับกลุ่มย่อย Level 3 เช่น บันทึกข้อมูล / รายงาน ภายใต้ ระบบจัดซื้อ / ระบบขาย) */}
                            {isCatOpen && (() => {
                              const renderLink = (item: MenuItem, groupName?: string) => {
                                const active = isItemActive(item.href)
                                const isReportCategory = (groupName || cat.name).includes("รายงาน")
                                const displayLabel = (isReportCategory && item.label.startsWith("รายงาน") && item.label.length > 6)
                                  ? item.label.replace(/^รายงาน\s*/, "")
                                  : item.label
                                return (
                                  <Link
                                    key={item.id}
                                    href={item.href}
                                    replace
                                    title={item.fullLabel}
                                    onClick={(e) => {
                                      if (!requestNavigation(item.href)) {
                                        e.preventDefault()
                                      }
                                    }}
                                    className={cn(
                                      "group flex items-center px-2.5 py-1.5 rounded-md text-[12.5px] font-normal leading-snug transition-all",
                                      active
                                        ? "bg-rose-600 text-white font-normal shadow-sm shadow-rose-600/30"
                                        : "text-slate-700 font-normal hover:text-rose-600 hover:bg-white hover:shadow-xs"
                                    )}
                                  >
                                    <div className="flex items-center gap-2 min-w-0 flex-1">
                                      <FileText
                                        className={cn(
                                          "h-3.5 w-3.5 shrink-0",
                                          active ? "text-white" : "text-slate-600 group-hover:text-rose-600"
                                        )}
                                      />
                                      <span className="truncate">{displayLabel}</span>
                                    </div>
                                  </Link>
                                )
                              }

                              const directItems = visibleItems.filter((i) => !i.group)
                              const groupOrder: { name: string; items: MenuItem[] }[] = []
                              for (const item of visibleItems) {
                                if (!item.group) continue
                                const gName = item.group
                                let grp = groupOrder.find((g) => g.name === gName)
                                if (!grp) {
                                  grp = { name: gName, items: [] }
                                  groupOrder.push(grp)
                                }
                                grp.items.push(item)
                              }

                              if (groupOrder.length === 0) {
                                return (
                                  <div className="pl-2 space-y-1 border-l-2 border-slate-300 ml-1.5 my-1">
                                    {visibleItems.map((item) => renderLink(item))}
                                  </div>
                                )
                              }

                              return (
                                <div className="pl-2 space-y-1 border-l-2 border-slate-300 ml-1.5 my-1">
                                  {directItems.map((item) => renderLink(item))}
                                  {groupOrder.map((grp) => {
                                    const gKey = `${cat.id}::${grp.name}`
                                    const hasActiveItem = grp.items.some((i) => isItemActive(i.href))
                                    const isGrpOpen = isSearching || expandedGroupKey === gKey || (expandedGroupKey === null && hasActiveItem)
                                    return (
                                      <div key={gKey} className="space-y-0.5">
                                        <button
                                          onClick={() => toggleSubGroup(gKey)}
                                          className="w-full flex items-center justify-between px-2 py-1 text-[12.5px] font-normal text-slate-800 hover:text-slate-950 rounded hover:bg-slate-200/60 transition-colors text-left"
                                        >
                                          <span className="flex items-center gap-1.5 truncate">
                                            <Folder className="h-3 w-3 text-rose-500 shrink-0" />
                                            <span className="truncate">{grp.name}</span>
                                          </span>
                                          <ChevronDown
                                            className={cn(
                                              "h-3 w-3 text-slate-500 transition-transform duration-150 shrink-0 ml-1",
                                              !isGrpOpen && "-rotate-90"
                                            )}
                                          />
                                        </button>
                                        {isGrpOpen && (
                                          <div className="pl-2 space-y-0.5 border-l border-slate-300 ml-2 my-0.5">
                                            {grp.items.map((item) => renderLink(item, grp.name))}
                                          </div>
                                        )}
                                      </div>
                                    )
                                  })}
                                </div>
                              )
                            })()}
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
      <div className="p-3 border-t border-slate-200 bg-slate-50 text-[11px] text-slate-700 flex items-center justify-between font-bold">
        <span className="font-mono text-slate-800">OpSoft ERP</span>
        <span className="text-emerald-700 flex items-center gap-1">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
          Ready ({visibleSystems.length} ระบบ)
        </span>
      </div>
    </aside>
  )
}
