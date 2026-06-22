# AGENTS.md - Accounting & Production Web Redesign & Modernization

## Project Overview
เราสร้างใหม่และออกแบบ UI ใหม่ให้กับระบบบัญชีและการผลิตที่มีอยู่เดิม ซึ่งมาจาก **IBM AS/400 (iSeries)** โดยตรง ระบบเดิมทำงานได้ปกติแต่ UI เก่าและล้าสมัย

ภารกิจหลักของ AI Agent คือ **คัดลอก Business Logic, Workflow, และ Form Fields จากระบบ AS/400 มาสร้าง UI ใหม่ที่สวยงาม ทันสมัย** บน Next.js + FastAPI + PostgreSQL โดยใช้ **โครงสร้างเดิมที่มีอยู่** ไม่สร้างโปรเจ็คใหม่

> **⚠️ Data Source Policy:** ข้อมูลทั้งหมดดึงมาจาก **AS/400 (iSeries) เท่านั้น** — ไม่ใช้ Legacy Firebird Database (ERP_DB.FDB) อีกต่อไป ข้อมูลจาก AS/400 จะถูก migrate และสร้างใหม่ใน **PostgreSQL** ทั้งหมด

## 🚨 AS/400 Golden Rules — อ่านก่อนทำทุกอย่าง

1. **AS/400 = READ-ONLY ต้นแบบเท่านั้น** — ห้ามเขียน ห้ามแก้ไข ห้าม INSERT/UPDATE/DELETE ใดๆ กลับไปที่ AS/400 เด็ดขาด
2. **AS/400 คือต้นแบบ (Blueprint)** — ดู Field Layout, Business Logic, Workflow จาก AS/400 แล้วสร้างใหม่ใน PostgreSQL + Next.js
3. **ห้ามอ้างอิง Firebird เด็ดขาด** — ตาราง schema โค้ด API ทุกอย่างที่เคยทำจาก Firebird ให้ถือว่า deprecated และไม่ใช้
4. **ฐานข้อมูลของโปรแกรมใหม่คือ PostgreSQL** schema `iszdta` — ข้อมูลทั้งหมด migrate มาจาก AS/400 library `ISZDTA1`
5. **โครงสร้างโปรเจ็คคงเดิม** — Next.js (frontend) + FastAPI (backend) + PostgreSQL ไม่เปลี่ยนแปลง

## ไฟล์อ้างอิงสำคัญ
* **AS/400 Schema Layout:** [as400_schema.txt](file:///c:/opSoft/as400_schema.txt) (auto-generated layout ของทุกตารางใน ISZDTA)
* **Migration Script:** [as400/migrate_iszdta1.py](file:///c:/opSoft/as400/migrate_iszdta1.py)
* **Legacy Screen Captures:** ดูได้ที่ http://localhost:8077/ (AS/400 web interface เดิม — เพื่อดู UI เท่านั้น)

## 🗄️ Data Source & Migration

### 1. Primary Data Source — AS/400 (iSeries) READ-ONLY
| รายการ | รายละเอียด |
|--------|------------|
| **Host** | `192.168.2.11` (ต้องเปิด VPN ก่อน) |
| **Library หลัก** | `ISZDTA` (725 Physical Tables) |
| **User** | `QUSER` / `QUSER` |
| **Driver** | `IBM i Access ODBC Driver` |
| **Mode** | READ-ONLY — ห้ามเขียนกลับเด็ดขาด |

### 2. PostgreSQL — ฐานข้อมูลของโปรแกรมใหม่
| Schema | ที่มา | วัตถุประสงค์ |
|--------|-------|---------------|
| `iszdta` | Migrate จาก AS/400 `ISZDTA1` | **ฐานข้อมูลหลักของโปรแกรม** |
| `public` | สร้างใหม่ | Application tables (users, sessions, etc.) |
| ~~`as400`~~ | ~~ISZLIB เก่า~~ | ~~Deprecated - ไม่ใช้~~ |

> ⛔ **public schema — ตารางเก่าจาก Firebird (17 ตาราง):** `setup_codes`, `setup_customers`, `setup_vendors`, `setup_products`, `setup_ar_outstanding`, `setup_ar_payments`, `setup_ap_outstanding`, `setup_ap_payments`, `setup_document_numbers`, `setup_company_tax`, `setup_frame_numbers`, `setup_opening_inventory`, `setup_sales_targets`, `setup_input_tax_outstanding`, `setup_red_plates`, `main_code_categories`, `setup_vendors`
> — **ห้ามแตะ ห้ามดึงข้อมูลมาใช้เด็ดขาด** ทิ้งไว้อย่างนั้น ไม่ DROP ไม่ reference ไม่ JOIN
> — ข้อมูลทั้งหมดต้อง query จาก **`iszdta` schema เท่านั้น**

> ❌ **Deprecated Forever:** Legacy Firebird Database (`ERP_DB.FDB`, `LOGDB.FDB`) — **ไม่ใช้แล้ว ห้าม reference เด็ดขาด**

### 3. Reference Files
* **AS/400 Schema Layout (Auto-generated):** [as400_schema.txt](file:///c:/opSoft/as400_schema.txt) — layout ทุก column ของทุกตาราง ISZDTA
* **AS/400 Individual Table Layouts & Data:** อยู่ภายใต้ห้อง `as400/iszdta/` ประกอบไปด้วย:
  * **`.schema.json`**: โครงสร้างฟิลด์และประเภทข้อมูลดั้งเดิมจาก AS/400 และการแมปเป็น PostgreSQL Type (เช่น [BIKCM1.schema.json](file:///c:/opSoft/as400/iszdta/BIKCM1.schema.json) และ [BIKCMY.schema.json](file:///c:/opSoft/as400/iszdta/BIKCMY.schema.json))
  * **`.csv`**: ข้อมูลจริงที่ Dump มาจากตารางทางฝั่ง AS/400 เพื่อย้ายเข้าสู่ PostgreSQL `iszdta` schema
* **Migration Script:** [as400/migrate_iszdta1.py](file:///c:/opSoft/as400/migrate_iszdta1.py)
* **Main Codes & Sub Codes:** [all_main_codes_details.txt](file:///c:/opSoft/all_main_codes_details.txt)
* **Withholding Tax Payment Types:** [pt_codes.txt](file:///c:/opSoft/pt_codes.txt)
* **UI Screen Text Captures:** [document_text.txt](file:///c:/opSoft/document_text.txt) (OCR dump ของหน้าจอ AS/400 เดิม)

## Tech Stack & Environment
- **Frontend:** Next.js 15+ (App Router), TypeScript, Tailwind CSS, Shadcn/ui
- **Backend (Back Office API):** Python 3.12+, FastAPI, SQLAlchemy 2.0+, Alembic
- **Database:** PostgreSQL 16+
- **Reporting & Data Processing:** Pandas, OpenPyXL (Excel), ReportLab (PDF)
- **Package Managers:** `bun` (Frontend), `poetry` (Backend)

---

## 🎨 UI/UX Redesign Principles (Visual Transformation)

When interpreting screen captures of the outdated web interface, the AI Agent must execute the following transformations to achieve a premium feel while maintaining high data utility:

1. **Modern Aesthetic with High Data Density:**
   - **Do not** make the UI too sparse or full of unnecessary whitespace (accounting users need to see data at a glance).
   - Use **Shadcn/ui** components with tight padding (`p-2`, `space-y-2`) and clean corporate typography.
   - Replace old, ugly HTML tables with polished, hover-effect tables featuring **Sticky Headers** for long financial/production lists.

2. **Visual Hierarchy & Premium Components:**
   - Implement clean corporate light/dark themes.
   - Status indicators (e.g., Pending, Approved, Void, Active) must use subtle, professional badging via Shadcn `<Badge variant="outline">`. **Never use raw, bright, or neon text colors from the old system.**

3. **Financial Data Formatting:**
   - All accounting metrics, costs, and production numbers must use a **Monospace Font** (`font-mono`) and be **Right-Aligned** (`text-right`) to prevent misalignment.
   - Numbers must be strictly formatted with thousand separators and exact decimals (e.g., `929,150.00`).

### 🛠️ UI Transformation Blueprint for AI:

```tsx
// ALWAYS transform ugly legacy web captures into clean, component-based professional layouts
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ArrowDownToLine, FileSpreadsheet } from "lucide-react";

export default function RedesignedProductionReport() {
  return (
    <Card className="w-full border-none shadow-sm bg-background">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4 border-b">
        <div>
          <CardTitle className="text-lg font-semibold tracking-tight">Production Audit Ledger</CardTitle>
          <p className="text-xs text-muted-foreground mt-1">Transformed from legacy web ledger view</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" className="h-8 text-xs font-medium">
            <FileSpreadsheet className="mr-1.5 h-3.5 w-3.5 text-emerald-600" /> Export Excel
          </Button>
          <Button size="sm" className="h-8 text-xs font-medium">
            <ArrowDownToLine className="mr-1.5 h-3.5 w-3.5" /> Export PDF
          </Button>
        </div>
      </CardHeader>
      
      <CardContent className="pt-4">
        <Table className="text-xs">
          <TableHeader className="bg-muted/50 sticky top-0"> {/* Sticky Header applied */}
            <TableRow>
              <TableHead className="font-semibold">Voucher No.</TableHead>
              <TableHead className="font-semibold">Product Description</TableHead>
              <TableHead className="font-semibold text-center">Status</TableHead>
              <TableHead className="font-semibold text-right">Total Amount</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow className="hover:bg-muted/30 transition-colors"> {/* Hover effect applied */}
              <TableCell className="font-mono font-medium">VO-2026-00412</TableCell>
              <TableCell className="text-muted-foreground">Premium Vegetable Core Tablets</TableCell>
              <TableCell className="text-center">
                <Badge variant="secondary" className="bg-emerald-500/10 text-emerald-600 border-none text-[10px] font-semibold">APPROVED</Badge>
              </TableCell>
              <TableCell className="text-right font-mono font-semibold text-foreground">929,150.00</TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}