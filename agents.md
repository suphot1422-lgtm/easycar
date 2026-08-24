# AGENTS.md - Accounting & Production Web Redesign & Modernization

## ภาพรวมโปรเจ็ค
เราสร้างใหม่และออกแบบ UI ใหม่ให้กับระบบบัญชีและการผลิตของบริษัท โดยมีต้นแบบมาจาก **IBM AS/400 (iSeries)** โดยตรง

ภารกิจหลักของ AI Agent คือ **คัดลอก Business Logic, Workflow, และ Form Fields จาก AS/400 ต้นฉบับ มาสร้าง UI ใหม่ที่สวยงาม ทันสมัย** บน Next.js + FastAPI + PostgreSQL

---

## 🚨 กฎเหล็ก — อ่านก่อนทำทุกอย่าง ห้ามข้าม

### 1. AS/400 = READ-ONLY เท่านั้น
- ห้ามเขียน ห้ามแก้ไข ห้าม INSERT / UPDATE / DELETE ไปที่ AS/400 **เด็ดขาด**
- AS/400 คือ **blueprint** — ดูอย่างเดียว แล้วสร้างใหม่ใน PostgreSQL + Next.js

### 2. ทุก Field, Column, Layout ต้องมาจาก AS/400 เท่านั้น
- **ก่อนทำหน้าไหน** ต้องอ่าน DSPF source หรือ schema ของหน้านั้นก่อนเสมอ
- ห้ามเพิ่ม field ที่ไม่มีใน AS/400 DSPF / schema
- ห้ามใช้ชื่อ column / label ที่ไม่ตรงกับ AS/400 ต้นฉบับ
- ห้ามเพิ่ม button / tab ที่ไม่มีใน AS/400 Function Keys

### 3. ไม่มี Firebird / PC เดิมในโปรเจ็คนี้อีกต่อไป
- ไฟล์ `ERP_DB.FDB`, `LOGDB.FDB` ถูกลบออกไปแล้ว — **ห้าม reference ทุกกรณี**
- `db_schema.txt` (Firebird schema) ถูกลบแล้ว — **ห้ามใช้**
- ตารางเก่าใน `public` schema ของ PostgreSQL (17 ตาราง เช่น `setup_vendors`, `setup_codes`) — **ห้าม reference ห้าม JOIN ห้าม query** ทิ้งไว้ให้เฉยๆ อย่าแตะ
- **ข้อมูลทั้งหมดต้อง query จาก `iszdta` schema เท่านั้น**

### 4. ฐานข้อมูลใหม่ = PostgreSQL schema `iszdta`
- ข้อมูลทั้งหมด migrate มาจาก AS/400 library `ISZDTA1`
- schema `iszdta` คือแหล่งข้อมูลเดียวของโปรแกรม

---

## 📋 ขั้นตอนบังคับก่อนทำทุกหน้า

```
ขั้นที่ 1 — อ่าน RPG/DSPF source ของหน้านั้น
  Library หลัก: as400/iszlib_source/  (เทียบเท่า Library ISZLIB รวมทุกระบบใน AS/400)
  โครงสร้างโฟลเดอร์บน PC (ตรวจสอบแล้ว):
    - ระบบ Setup1 (SETSRC) → ไฟล์แยก member: as400/iszlib_source/SETSRC_members/[SSMxxx].src  (119 ไฟล์ เช่น SSM110.src, SSR110.src)
                            → bundle รวม:      as400/iszlib_source/SETSRC/SETSRC_ALL.src
    - ระบบอื่นๆ ([XXXSRC]) → bundle รวมทุก member: as400/iszlib_source/[XXXSRC]/[XXXSRC]_ALL.src
                              (เช่น APSRC, ARSRC, CARSRC, DOCSRC, KBSRC1, REGSRC, QTASRC รวม 34 ระบบ)
  ⛔ ห้ามอ่าน RPGSRC — เป็น RPG/III (เก่า ไม่ใช่ version ที่ใช้งานจริง)
  สกัด: F-specs (ตารางที่อ่าน/เขียน), D-specs, Record Format, SFL fields, Function Keys

ขั้นที่ 2 — อ่าน Schema ของตารางที่เกี่ยวข้อง
  ไฟล์อยู่ที่: as400/iszdta/[TABLENAME].schema.json
  ตรวจสอบ: field names จริง (AS/400), field types, field lengths

ขั้นที่ 3 — เทียบกับ document_text.txt และ as400_schema.txt
  ตรวจสอบ: label ภาษาไทยที่ถูกต้อง, ลำดับ fields, ลำดับ buttons

  — ห้ามทำขั้นตอนใดๆ ก่อนครบ 3 ขั้นนี้ —
```

---

## 🗂️ ไฟล์อ้างอิง AS/400 (ใช้เป็น Blueprint)

| ไฟล์ | เนื้อหา | ใช้สำหรับ |
|------|---------|-----------|
| `as400_schema.txt` | Layout ทุก column ทุกตารางใน ISZDTA (auto-generated) | ภาพรวม schema ทั้งหมด |
| `as400/iszdta/[TABLE].schema.json` | โครงสร้าง field จาก AS/400 พร้อม PostgreSQL type mapping | Field types จริงของแต่ละตาราง |
| `as400/iszdta/[TABLE].csv` | ข้อมูลจริงจาก AS/400 (ใช้ migrate เข้า PostgreSQL) | ข้อมูล seed / ตรวจสอบ |
| **`as400/iszlib_source/SETSRC_members/[SSMxxx].src`** | **RPGLE/DSPF source ของ Setup1 แยกไฟล์ (119 members: SSM110–SSM260, SSR*)** | **Business Logic + F-specs ของระบบกำหนดค่าเริ่มต้น** |
| `as400/iszlib_source/SETSRC/SETSRC_ALL.src` | Bundle รวมทุก member ของ SETSRC (ใช้ค้นหาข้ามไฟล์) | ภาพรวม SETSRC ทั้งหมด |
| `as400/iszlib_source/APSRC/APSRC_ALL.src` | Source/DSPF หน้าจอเจ้าหนี้ (bundle รวมทุก member) | Layout หน้า Creditors |
| `as400/iszlib_source/ARSRC/ARSRC_ALL.src` | Source/DSPF หน้าจอลูกหนี้ (bundle รวมทุก member) | Layout หน้า Debtors |
| `as400/iszlib_source/DOCSRC/DOCSRC_ALL.src` | Source/DSPF หน้าจอเอกสาร (bundle รวมทุก member) | Layout หน้า Documents |
| `as400/iszlib_source/KBSRC1/KBSRC1_ALL.src` | Source/DSPF สมุดบัญชี/stock (bundle รวมทุก member) | Layout หน้า Ledger/Stock |
| `as400/iszlib_source/REGSRC/REGSRC_ALL.src` | Source/DSPF ทะเบียนต่างๆ (bundle รวมทุก member) | Layout หน้า Registry |
| `as400/iszlib_source/QTASRC/QTASRC_ALL.src` | Source/DSPF quota/การขาย (bundle รวมทุก member) | Layout หน้า Sales |
| `as400/iszlib_source/CARSRC/CARSRC_ALL.src` | Source/DSPF ยานพาหนะ (bundle รวมทุก member) | Layout หน้า Vehicle |
| `as400/prtf/*.prtf` | Print File layouts | Layout รายงาน (Report) |
| `document_text.txt` | OCR จากหน้าจอ AS/400 (label ภาษาไทย) | ชื่อ label ภาษาไทย, ลำดับ buttons |
| `all_main_codes_details.txt` | รหัสหลัก-รหัสย่อยทั้งหมด | Main Codes / Sub Codes reference |
| `pt_codes.txt` | ประเภทเงินได้ (PT codes) | Withholding Tax types |
| `layout.xlsx` | Layout mapping ของตาราง | Field mapping reference |
| `as400/migrate_iszdta1.py` | Migration script | ดูวิธีการ migrate ข้อมูล |

### วิธีอ่าน DSPF source (AS/400 Display File)
```
A  R SCRN01            = Record Format ชื่อ SCRN01 (= หน้าจอ/ส่วนหนึ่ง)
A  R SCRDA01  SFL      = Subfile (รายการ scrollable เหมือน table)
A  R SCRCT01  SFLCTL   = Subfile Control (header ของ table)
A    VDTNM$  30A  O  5  2  = field ชื่อ VDTNM$, ขนาด 30 ตัวอักษร, แสดงที่ row 5 col 2
A    CF01(01 'SEARCH NAME')  = F1 key = ปุ่มในหน้าจอ
```

---

## 🗄️ แหล่งข้อมูล AS/400 (Read-Only)

| รายการ | รายละเอียด |
|--------|------------|
| **Host** | `192.168.2.11` (ต้องเปิด VPN) |
| **Library หลัก** | `ISZDTA` (725 Physical Tables) |
| **User** | `QUSER` / `QUSER` |
| **Driver** | `IBM i Access ODBC Driver` (pyodbc) |
| **Mode** | **READ-ONLY อย่างเดียว — ห้ามเขียนกลับเด็ดขาด** |

### วิธีเข้าถึง AS/400 ที่ถูกต้อง
1. **5250 Terminal Emulator** — หน้าจอสีดำที่ user ใช้งานจริง (Session A)
2. **ODBC (Python pyodbc)** — ต่อตรงที่ `192.168.2.11` ด้วย driver `IBM i Access ODBC Driver` สำหรับ query ข้อมูล (SELECT เท่านั้น)

### ⛔ สิ่งที่ไม่ใช่ AS/400 — ห้ามสับสน

> **`http://localhost:8077` ไม่ใช่ AS/400 web interface**
> นั่นคือ **โปรแกรมเก่าบน PC (Firebird)** ที่ถูกลบทิ้งไปแล้ว
> ห้าม reference และห้ามเข้าถึงทุกกรณี

---

## 🗄️ PostgreSQL — ฐานข้อมูลของโปรแกรมใหม่

| Schema | ที่มา | วัตถุประสงค์ |
|--------|-------|---------------|
| **`iszdta`** | Migrate จาก AS/400 `ISZDTA1` | **ฐานข้อมูลหลักของโปรแกรม — ใช้ที่นี่เท่านั้น** |
| `public` | (เก่า — ห้ามแตะ) | ทิ้งไว้ ไม่ DROP ไม่ reference ไม่ JOIN |

> ⛔ **`public` schema มีตารางเก่า 17 ตารางจากระบบเดิม:**
> `setup_codes`, `setup_customers`, `setup_vendors`, `setup_products`,
> `setup_ar_outstanding`, `setup_ap_outstanding`, `setup_ar_payments`, `setup_ap_payments`,
> `setup_document_numbers`, `setup_company_tax`, `setup_frame_numbers`,
> `setup_opening_inventory`, `setup_sales_targets`, `setup_input_tax_outstanding`,
> `setup_red_plates`, `main_code_categories`, `setup_vendors`
> **→ ห้ามแตะทุกกรณี ไม่ query ไม่ JOIN ไม่ DROP**

---

## Tech Stack & Environment

- **Frontend:** Next.js 15+ (App Router), TypeScript, Tailwind CSS, Shadcn/ui
- **Backend:** Python 3.12+, FastAPI, SQLAlchemy 2.0+, Alembic
- **Database:** PostgreSQL 16+ (schema `iszdta`)
- **Reporting:** Pandas, OpenPyXL (Excel), ReportLab (PDF)
- **Package Managers:** `bun` (Frontend), `poetry` (Backend)

---

## 🎨 หลักการออกแบบ UI

### ข้อบังคับ
1. **ทุก field/column ต้องมาจาก AS/400** — ตรวจสอบจาก DSPF source หรือ schema.json ก่อนเสมอ
2. **ชื่อ column header** ต้องตรงกับ label ใน DSPF (ภาษาอังกฤษ) และ document_text.txt (ภาษาไทย)
3. **ลำดับ column** ต้องตรงกับลำดับ field ใน Subfile (SFL) ของ DSPF
4. **ชื่อ button** ต้องตรงกับ Function Key ใน AS/400 (F1=..., F5=..., F12=...)
5. **ห้ามเพิ่ม tab, section, หรือ field** ที่ไม่มีใน AS/400 ต้นฉบับ

### แนวทาง Visual
- ใช้ **Shadcn/ui** components — tight padding (`p-2`, `space-y-2`)
- ตัวเลขบัญชีทุกตัวต้องใช้ `font-mono` และ `text-right`
- ตัวเลขต้องมี thousand separator และทศนิยมที่ถูกต้อง เช่น `929,150.00`
- Status badge ใช้ Shadcn `<Badge>` — สีเขียวสำหรับ Active, สีแดงสำหรับ Inactive
- Table ทุกตัวต้องมี sticky header และ hover effect

### ตัวอย่าง Component มาตรฐาน
```tsx
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"

// List page pattern (ตาม AS/400 Subfile)
<Table>
  <TableHeader className="sticky top-0 bg-muted/80 backdrop-blur-sm z-10">
    <TableRow>
      {/* columns ตรงตาม DSPF SFL fields — เรียงลำดับตาม AS/400 */}
      <TableHead className="font-semibold">ชื่อ Column ตาม AS/400</TableHead>
    </TableRow>
  </TableHeader>
  <TableBody>
    <TableRow className="cursor-pointer hover:bg-muted/40 transition-colors border-b">
      <TableCell className="font-mono text-xs">ข้อมูล</TableCell>
    </TableRow>
  </TableBody>
</Table>

// Footer buttons — ตาม AS/400 Function Keys
<div className="flex items-center gap-2">
  <Button variant="outline" size="sm" className="h-7 text-xs" disabled={!selectedItem}>
    แก้ไข  {/* ตรงกับ F5 หรือ Function Key ใน AS/400 */}
  </Button>
  <Button size="sm" className="h-7 text-xs">
    เพิ่ม   {/* ตรงกับ Function Key เพิ่มข้อมูล */}
  </Button>
  <Button variant="outline" size="sm" className="h-7 text-xs text-destructive" disabled={!selectedItem}>
    ลบ     {/* ตรงกับ Function Key ลบ */}
  </Button>
</div>
```