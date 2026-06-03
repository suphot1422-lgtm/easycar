# AGENTS.md - Accounting & Production Web Redesign & Modernization

## Project Overview
We are rebuilding and redesigning an existing web-based Accounting and Production system (which was originally migrated from legacy AS/400). The current web system is fully functional but suffers from poor, outdated user interface (UI) design. 

The main mission for the AI Agent is to **extract the exact functional requirements, workflows, and form elements from the old system, but completely transform and upgrade the visual identity into a premium, modern dashboard experience (Premium Dashboard Experience)**. We use a decoupled architecture with a Next.js frontend and a Python (FastAPI) backend.

## ไฟล์ รหัสหลัก.doc และไฟล์ฐานข้อมูลอยู่ที่  LAYOUT.xlsx ในโฟลเดอร์โปรเจ็คนี้ คุณลองทำความเข้าใจดูก่อน ว่าจะวางแผนทำอย่างไร ถ้าไม่เข้าใจไปเปิดดูได้ที่ http://localhost:8077/ เช็คให้ละเอียดขอ

## 🗄️ Legacy Database & Extracted Data Locations

### 1. Original Database Files
* **Legacy Firebird Database File:** [database/ERP_DB.FDB](file:///c:/opSoft/database/ERP_DB.FDB) (Size: ~24MB, charset `utf8`)
  - **Connection Parameters:** Host: `localhost`, User: `SYSDBA`, Password: `masterkey`
  - **Client Library DLL (64-bit):** `C:\Program Files\Firebird\Firebird_2_5\bin\fbclient.dll`
* **Log Database File:** [database/LOGDB.FDB](file:///c:/opSoft/database/LOGDB.FDB)
* **Firebird Query Test Scripts:**
  - `firebird-driver` connection test: `c:\Users\USER\.gemini\antigravity-ide\scratch\query_fb.py`
  - `fdb` driver connection test (using `fbclient.dll`): `c:\Users\USER\.gemini\antigravity-ide\scratch\query_fdb.py`
  - List tables utility: `c:\Users\USER\.gemini\antigravity-ide\scratch\list_tables.py`

### 2. Extracted Data & Schema Specifications
* **Database Schema Columns:** [db_schema.txt](file:///c:/opSoft/db_schema.txt) (Extracted column listing for all legacy tables)
* **Spreadsheet Layout Fields Mapping:** [layout.xlsx](file:///c:/opSoft/layout.xlsx) (Contains detailed tables structure, data types, and comments for codes/customers/running numbers)
* **Main Codes & Sub Codes Registry (Text Export):** [all_main_codes_details.txt](file:///c:/opSoft/all_main_codes_details.txt) (The source file used to seed the `setup_codes` and `main_code_categories` tables in PostgreSQL)
* **Withholding Tax Payment Types (Text Export):** [pt_codes.txt](file:///c:/opSoft/pt_codes.txt) (Predefined `PT` category reference data)
* **UI Screen Text Captures:** [document_text.txt](file:///c:/opSoft/document_text.txt) (OCR/Text dump of legacy form screens)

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