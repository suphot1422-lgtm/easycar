"use client"

import { useState, useEffect } from "react"
import Link from "next/link"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  BookOpen,
  Building2,
  FileSpreadsheet,
  FileText,
  Layers,
  Receipt,
  Scale,
  SearchCheck,
  TrendingUp,
  RefreshCw,
  Coins,
  History,
  FileCheck2,
  ArrowRight,
  ShieldCheck,
} from "lucide-react"
import { formatCurrency, cn } from "@/lib/utils"

export default function GLHubPage() {
  const [kpis, setKpis] = useState<any>({
    total_accounts: 4127,
    total_org_units: 306,
    daily_transactions_count: 397,
    daily_total_debit: 104333834.32,
    daily_total_credit: 104333834.32,
    trial_balance_rows: 8476,
    historical_ledger_count: 638,
  })
  const [loading, setLoading] = useState(true)

  const fetchKpis = async () => {
    setLoading(true)
    try {
      const res = await fetch("/api/v1/gl/kpis")
      if (res.ok) {
        const json = await res.json()
        setKpis(json)
      }
    } catch (err) {
      console.error("Error loading GL KPIs:", err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchKpis()
  }, [])

  return (
    <div className="flex flex-col space-y-4 p-1">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-card border border-border p-4 rounded-lg shadow-sm">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-emerald-500/10 text-emerald-600 rounded-lg">
            <BookOpen className="h-7 w-7" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold text-foreground">
                ระบบบัญชีแยกประเภททั่วไป (General Ledger System)
              </h1>
              <Badge variant="outline" className="font-mono text-xs bg-emerald-500/10 text-emerald-600 border-emerald-500/30">
                ISZLIB/GLSRC • System 14
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              ผังบัญชีแยกประเภท, โครงสร้างองค์กรและแผนก, บันทึกสมุดรายวันทั่วไปประจำวัน, สอบถามข้อมูลหลายมิติ และงบทดลอง
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={fetchKpis} className="h-8 text-xs">
            <RefreshCw className={cn("mr-1.5 h-3.5 w-3.5", loading && "animate-spin")} /> รีเฟรชข้อมูล (F5)
          </Button>
          <Link href="/gl/glq110">
            <Button size="sm" className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white">
              <SearchCheck className="mr-1.5 h-3.5 w-3.5" /> สอบถาม GLQ110
            </Button>
          </Link>
        </div>
      </div>

      {/* 4 Live KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="border border-border/80 shadow-xs hover:border-emerald-500/40 transition-colors">
          <CardHeader className="p-3 pb-1 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-xs font-semibold text-muted-foreground">ผังบัญชีแยกประเภท (GSKAC1)</CardTitle>
            <BookOpen className="h-4 w-4 text-emerald-600" />
          </CardHeader>
          <CardContent className="p-3 pt-1">
            <div className="text-xl font-bold font-mono text-foreground">
              {kpis.total_accounts?.toLocaleString() || "4,127"}
              <span className="text-xs font-normal text-muted-foreground ml-1">บัญชี</span>
            </div>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              5 หมวดบัญชี (Asset, Liability, Equity, Revenue, Expense)
            </p>
          </CardContent>
        </Card>

        <Card className="border border-border/80 shadow-xs hover:border-emerald-500/40 transition-colors">
          <CardHeader className="p-3 pb-1 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-xs font-semibold text-muted-foreground">ผังโครงสร้างองค์กร (GSKORG)</CardTitle>
            <Building2 className="h-4 w-4 text-emerald-600" />
          </CardHeader>
          <CardContent className="p-3 pt-1">
            <div className="text-xl font-bold font-mono text-foreground">
              {kpis.total_org_units?.toLocaleString() || "306"}
              <span className="text-xs font-normal text-muted-foreground ml-1">แผนก/หน่วยงาน</span>
            </div>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              สาขา, ฝ่าย, แผนก และ Prefix Code
            </p>
          </CardContent>
        </Card>

        <Card className="border border-border/80 shadow-xs hover:border-emerald-500/40 transition-colors">
          <CardHeader className="p-3 pb-1 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-xs font-semibold text-muted-foreground">สมุดรายวันประจำวัน (GSKGT1)</CardTitle>
            <Receipt className="h-4 w-4 text-emerald-600" />
          </CardHeader>
          <CardContent className="p-3 pt-1">
            <div className="text-xl font-bold font-mono text-emerald-600">
              ฿{formatCurrency(kpis.daily_total_debit || 104333834.32)}
            </div>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              {kpis.daily_transactions_count?.toLocaleString() || "397"} รายการ • เดบิต/เครดิตสมดุล
            </p>
          </CardContent>
        </Card>

        <Card className="border border-border/80 shadow-xs hover:border-emerald-500/40 transition-colors">
          <CardHeader className="p-3 pb-1 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-xs font-semibold text-muted-foreground">งบทดลองสะสม (GSKTYY)</CardTitle>
            <Scale className="h-4 w-4 text-emerald-600" />
          </CardHeader>
          <CardContent className="p-3 pt-1">
            <div className="text-xl font-bold font-mono text-foreground">
              {kpis.trial_balance_rows?.toLocaleString() || "8,476"}
              <span className="text-xs font-normal text-muted-foreground ml-1">รายการบัญชีงวด</span>
            </div>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              12 งวดบัญชี + ยอดยกมาต้นปี (B/F)
            </p>
          </CardContent>
        </Card>
      </div>

      {/* 4 Feature Categories */}
      <div className="space-y-4">
        {/* Category 1: ผังบัญชีและโครงสร้างองค์กร (Master Data) */}
        <div>
          <div className="flex items-center gap-2 mb-2">
            <Building2 className="h-4 w-4 text-emerald-600" />
            <h2 className="text-sm font-bold text-foreground">หมวดที่ 1: ผังบัญชีและโครงสร้างองค์กร (G/L System Setup & Master Data)</h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-2.5">
            <Link href="/gl/glm110" className="group">
              <Card className="h-full border border-border/80 hover:border-emerald-500/50 hover:shadow-xs transition-all">
                <CardHeader className="p-3 pb-1">
                  <div className="flex items-center justify-between">
                    <Badge variant="outline" className="font-mono text-[10px] text-emerald-600 border-emerald-500/20">GLM110</Badge>
                    <BookOpen className="h-4 w-4 text-muted-foreground group-hover:text-emerald-600 transition-colors" />
                  </div>
                  <CardTitle className="text-xs font-bold mt-1.5 group-hover:text-emerald-600 transition-colors">
                    รหัสตารางบัญชี
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-3 pt-1">
                  <CardDescription className="text-[11px] line-clamp-2">
                    Maintain Coding Table File (BIKCDE)
                  </CardDescription>
                </CardContent>
              </Card>
            </Link>

            <Link href="/gl/glm120" className="group">
              <Card className="h-full border border-border/80 hover:border-emerald-500/50 hover:shadow-xs transition-all">
                <CardHeader className="p-3 pb-1">
                  <div className="flex items-center justify-between">
                    <Badge variant="outline" className="font-mono text-[10px] text-emerald-600 border-emerald-500/20">GLM120</Badge>
                    <Building2 className="h-4 w-4 text-muted-foreground group-hover:text-emerald-600 transition-colors" />
                  </div>
                  <CardTitle className="text-xs font-bold mt-1.5 group-hover:text-emerald-600 transition-colors">
                    แผนผังองค์กรและแผนก
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-3 pt-1">
                  <CardDescription className="text-[11px] line-clamp-2">
                    Maintain Org Chart (GSKORG: Company, Branch, Dept, Section)
                  </CardDescription>
                </CardContent>
              </Card>
            </Link>

            <Link href="/gl/glm130" className="group">
              <Card className="h-full border border-border/80 hover:border-emerald-500/50 hover:shadow-xs transition-all">
                <CardHeader className="p-3 pb-1">
                  <div className="flex items-center justify-between">
                    <Badge variant="outline" className="font-mono text-[10px] text-emerald-600 border-emerald-500/20">GLM130</Badge>
                    <BookOpen className="h-4 w-4 text-muted-foreground group-hover:text-emerald-600 transition-colors" />
                  </div>
                  <CardTitle className="text-xs font-bold mt-1.5 group-hover:text-emerald-600 transition-colors">
                    ผังบัญชีแยกประเภท
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-3 pt-1">
                  <CardDescription className="text-[11px] line-clamp-2">
                    Maintain Account Code Master File (GSKAC1 & GSKAC2)
                  </CardDescription>
                </CardContent>
              </Card>
            </Link>

            <Link href="/gl/glm140" className="group">
              <Card className="h-full border border-border/80 hover:border-emerald-500/50 hover:shadow-xs transition-all">
                <CardHeader className="p-3 pb-1">
                  <div className="flex items-center justify-between">
                    <Badge variant="outline" className="font-mono text-[10px] text-emerald-600 border-emerald-500/20">GLM140</Badge>
                    <Coins className="h-4 w-4 text-muted-foreground group-hover:text-emerald-600 transition-colors" />
                  </div>
                  <CardTitle className="text-xs font-bold mt-1.5 group-hover:text-emerald-600 transition-colors">
                    งบประมาณงบทดลอง
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-3 pt-1">
                  <CardDescription className="text-[11px] line-clamp-2">
                    Maintain Budget Value For Trial Balance (GSKBYY)
                  </CardDescription>
                </CardContent>
              </Card>
            </Link>

            <Link href="/gl/glm150" className="group">
              <Card className="h-full border border-border/80 hover:border-emerald-500/50 hover:shadow-xs transition-all">
                <CardHeader className="p-3 pb-1">
                  <div className="flex items-center justify-between">
                    <Badge variant="outline" className="font-mono text-[10px] text-emerald-600 border-emerald-500/20">GLM150</Badge>
                    <Scale className="h-4 w-4 text-muted-foreground group-hover:text-emerald-600 transition-colors" />
                  </div>
                  <CardTitle className="text-xs font-bold mt-1.5 group-hover:text-emerald-600 transition-colors">
                    ยอดยกมางบทดลอง
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-3 pt-1">
                  <CardDescription className="text-[11px] line-clamp-2">
                    Maintain Balance Forward In Trial Balance (GSKTYY)
                  </CardDescription>
                </CardContent>
              </Card>
            </Link>
          </div>
        </div>

        {/* Category 2: บันทึกรายการรายวันและประมวลผล (Routine Work) */}
        <div>
          <div className="flex items-center gap-2 mb-2">
            <Receipt className="h-4 w-4 text-emerald-600" />
            <h2 className="text-sm font-bold text-foreground">หมวดที่ 2: บันทึกรายการรายวันและประมวลผล (Daily Routine Work & Processing)</h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            <Link href="/gl/glm210" className="group">
              <Card className="h-full border border-border/80 hover:border-emerald-500/50 hover:shadow-xs transition-all">
                <CardHeader className="p-3 pb-1">
                  <div className="flex items-center justify-between">
                    <Badge variant="outline" className="font-mono text-[10px] text-emerald-600 border-emerald-500/20">GLM210</Badge>
                    <Receipt className="h-4 w-4 text-muted-foreground group-hover:text-emerald-600 transition-colors" />
                  </div>
                  <CardTitle className="text-xs font-bold mt-1.5 group-hover:text-emerald-600 transition-colors">
                    บันทึกรายการสมุดรายวันประจำวัน
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-3 pt-1">
                  <CardDescription className="text-[11px] line-clamp-2">
                    Process Daily G/L Transactions (GSKGT1: Batch No, JV, RV, PV)
                  </CardDescription>
                </CardContent>
              </Card>
            </Link>

            <Link href="/gl/glp310" className="group">
              <Card className="h-full border border-border/80 hover:border-emerald-500/50 hover:shadow-xs transition-all">
                <CardHeader className="p-3 pb-1">
                  <div className="flex items-center justify-between">
                    <Badge variant="outline" className="font-mono text-[10px] text-emerald-600 border-emerald-500/20">GLP310</Badge>
                    <FileCheck2 className="h-4 w-4 text-muted-foreground group-hover:text-emerald-600 transition-colors" />
                  </div>
                  <CardTitle className="text-xs font-bold mt-1.5 group-hover:text-emerald-600 transition-colors">
                    ผ่านรายการเข้าบัญชีแยกประเภทและงบทดลอง
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-3 pt-1">
                  <CardDescription className="text-[11px] line-clamp-2">
                    Update Monthly G/L Balance To Trial Balance Master (Post Monthly)
                  </CardDescription>
                </CardContent>
              </Card>
            </Link>

            <Link href="/gl/glq110" className="group">
              <Card className="h-full border border-border/80 hover:border-emerald-500/50 hover:shadow-xs transition-all bg-emerald-500/5">
                <CardHeader className="p-3 pb-1">
                  <div className="flex items-center justify-between">
                    <Badge variant="outline" className="font-mono text-[10px] text-emerald-600 border-emerald-500/30">GLQ110</Badge>
                    <SearchCheck className="h-4 w-4 text-emerald-600" />
                  </div>
                  <CardTitle className="text-xs font-bold mt-1.5 text-emerald-700 dark:text-emerald-400">
                    สอบถามข้อมูลระบบบัญชีแยกประเภท
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-3 pt-1">
                  <CardDescription className="text-[11px] line-clamp-2">
                    Multi-dimensional Inquiry (F1 ACCT, F2 DOC, F3 ACCT, F4 PREF, F5 CMP)
                  </CardDescription>
                </CardContent>
              </Card>
            </Link>
          </div>
        </div>

        {/* Category 4: รายงานบัญชีแยกประเภทและงบทดลอง (G/L Reports) */}
        <div>
          <div className="flex items-center gap-2 mb-2">
            <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
            <h2 className="text-sm font-bold text-foreground">หมวดที่ 3: รายงานบัญชีแยกประเภทและงบทดลอง (General Ledger Reports)</h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-2.5">
            {[
              { code: "GLR110", title: "รายงานรหัสตารางบัญชี", desc: "Listing Coding Table File Run Book" },
              { code: "GLR120", title: "รายงานแผนผังองค์กร", desc: "Listing Organization Chart Master (GSKORG)" },
              { code: "GLR130", title: "รายงานผังบัญชีแยกประเภท", desc: "Listing Account Code Master (GSKAC1)" },
              { code: "GLR140", title: "รายงานงบประมาณตามบัญชี", desc: "Listing Budget Value For Trial Balance" },
              { code: "GLR150", title: "รายงานยอดยกมาตามบัญชี", desc: "Listing Balance Forward In Trial Balance" },
              { code: "GLR210", title: "รายงานตรวจสอบรายการประจำวัน", desc: "Daily G/L Transaction Audit Trail (GSKGT1)" },
              { code: "GLR220", title: "รายงานรายการประจำวันตาม Batch", desc: "Daily G/L Transaction By Batch No." },
              { code: "GLR310", title: "รายงานสมุดรายวันตามรหัสบัญชี", desc: "Monthly G/L By Account Code & Prefix" },
              { code: "GLR320", title: "รายงานสมุดรายวันตามเลขที่เอกสาร", desc: "Monthly G/L By Document Code & No." },
              { code: "GLR330", title: "รายงานงบทดลองตามแผนก", desc: "Trial Balance By Prefix & Account Code" },
              { code: "GLR340", title: "รายงานงบทดลองตามบริษัท", desc: "Trial Balance By Company & Account Code" },
              { code: "GLR350", title: "รายงานงบทดลองตามกลุ่มแผนก", desc: "Trial Balance By Company Prefix Group" },
              { code: "GLR410", title: "รายงานประวัติบัญชีแยกประเภท Master", desc: "Historical General Ledger (GSKGT2)" },
            ].map((rep) => (
              <Link key={rep.code} href={`/gl/${rep.code.toLowerCase()}`} className="group">
                <Card className="h-full border border-border/80 hover:border-emerald-500/50 hover:shadow-xs transition-all">
                  <CardHeader className="p-3 pb-1">
                    <div className="flex items-center justify-between">
                      <Badge variant="outline" className="font-mono text-[10px] text-emerald-600 border-emerald-500/20">
                        {rep.code}
                      </Badge>
                      <FileSpreadsheet className="h-3.5 w-3.5 text-muted-foreground group-hover:text-emerald-600 transition-colors" />
                    </div>
                    <CardTitle className="text-xs font-bold mt-1.5 group-hover:text-emerald-600 transition-colors">
                      {rep.title}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="p-3 pt-1">
                    <CardDescription className="text-[11px] line-clamp-1">{rep.desc}</CardDescription>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
