# AGENTS.md - Accounting & Production Web Redesign & Modernization

## ภาพรวมโปรเจ็ค
เราสร้างใหม่และออกแบบ UI ใหม่ให้กับระบบบัญชีและการผลิตของบริษัท โดยมีต้นแบบมาจาก **IBM AS/400 (iSeries)** โดยตรง

ภารกิจหลักของ AI Agent คือ **คัดลอก Business Logic, Workflow, และ Form Fields จาก AS/400 ต้นแบบ มาสร้าง UI ใหม่ที่สวยงาม ทันสมัย** บน Next.js + FastAPI + PostgreSQL

---

## 🚨 ข้อห้าม — อ่านก่อนทำทุกอย่าง ห้ามข้าม

### 1. AS/400 = READ-ONLY เท่านั้น
- ห้ามเขียน ห้ามแก้ ห้าม INSERT / UPDATE / DELETE ใน AS/400 **เด็ดขาด**
- AS/400 คือ **blueprint** — ดูอย่างเดียว แล้วสร้างใหม่ใน PostgreSQL + Next.js

### 2. ทุก Field, Column, Layout ต้องมาจาก AS/400 เท่านั้น
- **ก่อนทำหน้าใหม่** ต้องอ่าน DSPF source หรือ schema ของหน้านั้นก่อนเสมอ
- ห้ามเพิ่ม field ที่ไม่มีใน AS/400 DSPF / schema
- ห้ามใช้ชื่อ column / label ที่ไม่ตรงกับ AS/400 ต้นแบบ
- ห้ามเพิ่ม button / tab ที่ไม่มีใน AS/400 Function Keys

### 3. ไม่มี Firebird / PC เดิมในโปรเจ็คนี้อีกต่อไป
- ไฟล์ `ERP_DB.FDB`, `LOGDB.FDB` ถูกลบออกไปแล้ว — **ห้าม reference ทุกกรณี**
- `db_schema.txt` (Firebird schema) ถูกลบแล้ว — **ห้ามใช้**
- ตารางเก่าใน `public` schema ของ PostgreSQL (17 ตาราง เช่น `setup_vendors`, `setup_codes`) — **ห้าม reference ห้าม JOIN ห้าม query** ทิ้งไว้ให้เฉยๆ อย่าแตะ
- **ข้อมูลทั้งหมดต้อง query จาก `iszdta` schema เท่านั้น**

### 4. แหล่งข้อมูลใหม่ = PostgreSQL schema `iszdta`
- ข้อมูลทั้งหมด migrate มาจาก AS/400 library `ISZDTA1`
- schema `iszdta` คือแหล่งข้อมูลเดียวของโปรแกรม

---

## 📋 ขั้นตอนบังคับก่อนทำทุกหน้า

```
ขั้นที่ 1 — อ่าน RPG/DSPF source ของหน้านั้น
  Library หลัก: as400/iszlib_source/  (เทียบเท่า Library ISZLIB รวมทุกระบบใน AS/400)
  โครงสร้างไฟล์เดอร์ PC (ตรวจสอบแล้ว):
    - ระบบ Setup1 (SETSRC) ① ไฟล์ย่อย member: as400/iszlib_source/SETSRC_members/[SSMxxx].src  (119 ไฟล์ เช่น SSM110.src, SSR110.src)
                            ② bundle รวม:      as400/iszlib_source/SETSRC/SETSRC_ALL.src
    - ระบบอื่นๆ ([XXXSRC]) ① bundle รวมทุก member: as400/iszlib_source/[XXXSRC]/[XXXSRC]_ALL.src
                              รวม 20 ระบบจาก Library ISZLIB ได้แก่:
                              APSRC, ARSRC, AUTSRC, CARSRC, CUSSRC, DAYSRC,
                              GLSRC, IDEASRC, INVSRC, KBSRC, MONSRC, PAYSRC,
                              PMTSRC, PURSRC, RECSRC, REDSRC, REGSRC,
                              SALSRC, SERVSRC, SETSRC
  ⚠ ห้ามอ่าน RPGSRC / ROUTSRC / QCLSRC / MNUSRC / REFSRC — เป็น utility/reference ไม่ใช่ระบบงาน
  สกัด: F-specs (ตารางที่อ่าน/เขียน), D-specs, Record Format, SFL fields, Function Keys

ขั้นที่ 2 — อ่าน Schema ของตารางที่เกี่ยวข้อง
  ไฟล์อยู่ที่: as400/iszdta/[TABLENAME].schema.json
  ตรวจสอบ: field names จริง (AS/400), field types, field lengths

ขั้นที่ 3 — เทียบกับ document_text.txt และ as400_schema.txt
  ตรวจสอบ: label ภาษาไทยที่ถูกต้อง, ลำดับ fields, ลำดับ buttons

  — ห้ามทำขั้นตอนใดข้ามทั้ง 3 ขั้นตอนนี้ —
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
| `as400/iszlib_source/APSRC/APSRC_ALL.src` | Source/DSPF หน้าเจ้าหนี้ (Accounts Payable) | Layout หน้า AP |
| `as400/iszlib_source/ARSRC/ARSRC_ALL.src` | Source/DSPF หน้าลูกหนี้ (Accounts Receivable) | Layout หน้า AR |
| `as400/iszlib_source/GLSRC/GLSRC_ALL.src` | Source/DSPF G/L & Financial Reports | Layout หน้า GL |
| `as400/iszlib_source/PURSRC/PURSRC_ALL.src` | Source/DSPF ใบสั่งซื้อ (Purchasing Order) | Layout หน้า PO |
| `as400/iszlib_source/CARSRC/CARSRC_ALL.src` | Source/DSPF ยานยนต์ (Car Sales) | Layout หน้า Vehicle |
| `as400/iszlib_source/REGSRC/REGSRC_ALL.src` | Source/DSPF ทะเบียนต่างๆ (Registration) | Layout หน้า Registry |
| `as400/iszlib_source/RECSRC/RECSRC_ALL.src` | Source/DSPF วิเคราะห์ใบสั่งซื้อ (PO Analysis) | Layout หน้า Rec |
| `as400/iszlib_source/KBSRC/KBSRC_ALL.src` | Source/DSPF Kick Back Control | Layout หน้า KB |
| `as400/iszlib_source/SALSRC/SALSRC_ALL.src` | Source/DSPF Sales Analysis | Layout หน้า Sales |
| `as400/iszlib_source/SERVSRC/SERVSRC_ALL.src` | Source/DSPF Parts & Service System | Layout หน้า Service |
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

## 🗂️ แหล่งข้อมูล AS/400 (Read-Only)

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

### ⚠ สิ่งที่ไม่ใช่ AS/400 — ห้ามสับสน

> **`http://localhost:8077` ไม่ใช่ AS/400 web interface**
> นั่นคือ **โปรแกรมเก่าบน PC (Firebird)** ที่ถูกลบทิ้งไปแล้ว
> ห้าม reference และห้ามเข้าถึงทุกกรณี

---

## 🗂️ PostgreSQL — ฐานข้อมูลของโปรแกรมใหม่

| Schema | ที่มา | วัตถุประสงค์ |
|--------|-------|---------------|
| **`iszdta`** | Migrate จาก AS/400 `ISZDTA1` | **ฐานข้อมูลหลักของโปรแกรม — ใช้ที่นี่เท่านั้น** |
| `public` | (เก่า — ห้ามแตะ) | ทิ้งไว้ ไม่ DROP ไม่ reference ไม่ JOIN |

> ⚠ **`public` schema มีตารางเก่า 17 ตารางจากระบบเดิม:**
> `setup_codes`, `setup_customers`, `setup_vendors`, `setup_products`,
> `setup_ar_outstanding`, `setup_ap_outstanding`, `setup_ar_payments`, `setup_ap_payments`,
> `setup_document_numbers`, `setup_company_tax`, `setup_frame_numbers`,
> `setup_opening_inventory`, `setup_sales_targets`, `setup_input_tax_outstanding`,
> `setup_red_plates`, `main_code_categories`, `setup_vendors`
> **① ห้ามแตะทุกกรณี ไม่ query ไม่ JOIN ไม่ DROP**

---

## Tech Stack & Environment

- **Frontend:** Next.js 15+ (App Router), TypeScript, Tailwind CSS, Shadcn/ui
- **Backend:** Python 3.12+, FastAPI, SQLAlchemy 2.0+, Alembic
- **Database:** PostgreSQL 16+ (schema `iszdta`)
- **Reporting:** Pandas, OpenPyXL (Excel), ReportLab (PDF)
- **Package Managers:** `bun` (Frontend), `poetry` (Backend)

---

## 🎨 หลักการออกแบบ UI

### ข้อกำหนด
1. **ทุก field/column ต้องมาจาก AS/400** — ตรวจสอบจาก DSPF source หรือ schema.json ก่อนเสมอ
2. **ชื่อ column header** ต้องตรงกับ label ใน DSPF (ภาษาอังกฤษ) และ document_text.txt (ภาษาไทย)
3. **ลำดับ column** ต้องตรงกับลำดับ field ใน Subfile (SFL) ของ DSPF
4. **ชื่อ button** ต้องตรงกับ Function Key ใน AS/400 (F1=..., F5=..., F12=...)
5. **ห้ามเพิ่ม tab, section, หรือ field** ที่ไม่มีใน AS/400 ต้นแบบ

### แนวทาง Visual
- ใช้ **Shadcn/ui** components — tight padding (`p-2`, `space-y-2`)
- ตัวเลขตัวเงินทุกตัวต้องใช้ `font-mono` และ `text-right`
- ตัวเลขต้องมี thousand separator และทศนิยมที่ถูกต้อง เช่น `929,150.00`
- Status badge ใช้ Shadcn `<Badge>` — สีเขียวสำหรับ Active, สีแดงสำหรับ Inactive
- Table ทุกตัวต้องมี sticky header และ hover effect
- **การเลือกรายการ (Single & Double Click)**:
  - *Single Click*: ไฮไลต์รายการและนำรหัสไปใส่ในช่องกรอก (Input)
  - *Double Click*: เลือกและประมวลผลเข้าสู่หน้าถัดไปทันที (เสมือนกด Enter) โดยไม่ต้องกดปุ่มยืนยันซ้ำ

---

## Function Keys — กฎบังคับทุกหน้า

ทุก F-key ที่ปรากฏบนหน้าจอ **ต้องเป็น `<Button>` ที่กดได้จริง** ห้ามเป็น `<span>`/`<div>` ข้อความธรรมดา และห้ามใช้ `variant="ghost"` เด็ดขาด ชื่อปุ่มต้องใช้รูปแบบ **"ชื่อไทย (Fn)"** เท่านั้น เช่น `ออก (F3)`, `ยกเลิก (F12)`, `เพิ่ม (F1)` ห้ามขึ้นต้นด้วย F-key (เช่น `F3 — End Of Job`, `F1 — เพิ่มข้อมูล`) หน้าที่มีหลาย screenStep ต้องมีปุ่มครบ **ทุก screen** ไม่ใช่แค่ screen หลัก

Variant: บันทึก/เพิ่ม = `default` | ออก/ยกเลิก/แก้ไข/กลับ = `outline` | ลบ = `outline text-destructive` | F1 = `openAdd()`/`handleSave()` | F3 = `router.back()` หรือ `router.push("/setup1")` | F4 = `resetForm()` | F5 = `openEdit()`/`fetchData()` | F8 = `handleDelete()` | F12 = `setDialogOpen(false)` / `setScreenStep(prev)` / `router.back()`

---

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

// Footer buttons — ตาม AS/400 Function Keys (ทุก F-key ต้องเป็น <Button> ที่กดได้)
<div className="flex items-center gap-2">
  <Button size="sm" className="h-7 text-xs" onClick={openAdd}>
    <Plus className="mr-1 h-3 w-3" />เพิ่ม (F1)
  </Button>
  <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => { if (selected) openEdit(selected) }} disabled={!selected}>
    <Pencil className="mr-1 h-3 w-3" />แก้ไข (F5)
  </Button>
  <Button variant="outline" size="sm" className="h-7 text-xs text-destructive border-destructive/30 hover:bg-destructive/10" onClick={() => { if (selected) setDeleteTarget(selected) }} disabled={!selected}>
    <Trash2 className="mr-1 h-3 w-3" />ลบ
  </Button>
  <div className="flex-1" />
  <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => router.back()}>
    ออก (F3)
  </Button>
</div>
```
