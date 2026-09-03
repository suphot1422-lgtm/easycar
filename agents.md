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
- ข้อมูลทั้งหมด migrate มาจาก AS/400 Library **`ISZDTA1`** เท่านั้น (ซึ่งเตรียมไว้สำหรับระบบใหม่ของเรา)
- ⚠ **ห้ามยุ่งกับ Library `ISZDTA` เด็ดขาด** เพราะเป็นข้อมูล Production ที่ใช้งานจริงของบริษัท
- schema **`iszdta`** บน PostgreSQL คือแหล่งข้อมูลเดียวของโปรแกรมใหม่

---

## 📋 ขั้นตอนบังคับก่อนทำทุกหน้า

```
ขั้นที่ 1 — อ่าน RPGLE/DSPF/PRTF/CLP source ของหน้านั้น
  Library หลัก: as400/iszlib_source/  (ดึงตรงจาก Library ISZLIB บน AS/400 — READ-ONLY 100%)
  
  โครงสร้างภายในแต่ละระบบ ([XXXSRC].FILE) ใน Library ISZLIB บรรจุครบทั้ง 4 องค์ประกอบ:
    ① ⚙️ RPGLE (Business Logic)   — โปรแกรม RPGLE แท้ (เช่น APQ110, APR310, SSM110)
    ② 🖥️ DSPF (Display Files)     — หน้าจอ UI/Subfile (Member ลงท้ายด้วย 'S' หรือ 'D' เช่น APQ110S, SSM110S)
    ③ 🖨️ PRTF (Printer Files)     — ฟอร์มรายงาน (Member ลงท้ายด้วย 'P', 'PE', 'PT', 'PB' เช่น APR310PE, SSR110P)
    ④ 📜 CLP (Control Language)    — โปรแกรมควบคุม Flow (Member ลงท้ายด้วย 'C' เช่น APQ110C, SSM110C และ QCLSRC)

  ⚠ หมายเหตุสำคัญ:
    - Library `ISZLIB1` บน AS/400 เป็นเพียง Backup / RPG3 เก่า — ห้ามใช้
    - Library `ISZLIB` คือ Single Source of Truth ของ Source Code ทั้งหมด
    - ห้ามอ่าน `RPGSRC` / `ROUTSRC` / `MNUSRC` / `REFSRC` — เป็น utility/reference ไม่ใช่ระบบงานหลัก

  รวม 20 ระบบหลักจาก Library ISZLIB:
    ✅ 1. SETSRC (Setup System / กำหนดค่าเริ่มต้นระบบ) — เสร็จแล้ว
    ✅ 2. APSRC  (Accounts Payable / ระบบเจ้าหนี้การค้า) — เสร็จแล้ว
    ✅ 3. ARSRC  (Accounts Receivable / ระบบลูกหนี้การค้า) — เสร็จแล้ว
    ✅ 4. AUTSRC (Authorizations / ระบบสิทธิ์และควบคุม) — เสร็จแล้ว
    ✅ 5. CARSRC (Car Sales / ระบบงานยานยนต์) — เสร็จแล้ว
    ✅ 6. CUSSRC (Billing & Customer / ระบบลูกค้า) — เสร็จแล้ว
    ✅ 7. DAYSRC (Daily Operations / ระบบงานประจำวัน) — เสร็จแล้ว
    ✅ 8. GLSRC  (General Ledger / บัญชีแยกประเภททั่วไป) — เสร็จแล้ว
    ✅ 9. IDEASRC (Ideas / ระบบงานศูนย์บริการ) — เสร็จแล้ว
    ✅ 10. INVSRC (Inventory Control / ระบบสินค้าคงคลัง) — เสร็จแล้ว
    ✅ 11. KBSRC  (Kick Back Control) — เสร็จแล้ว
    ✅ 12. MONSRC (Monthly Operations / ระบบงานประจำเดือน) — เสร็จแล้ว
    ✅ 13. PAYSRC (Payroll & Payment / การจ่ายชำระ) — เสร็จแล้ว
    ✅ 14. PMTSRC (Promotions & Service / งานบริการ) — เสร็จแล้ว
    ✅ 15. PURSRC (Purchasing Order / ระบบสั่งซื้อ) — เสร็จแล้ว
    ✅ 16. RECSRC (Receipts Analysis / วิเคราะห์การรับสินค้า) — เสร็จแล้ว
    ✅ 17. REDSRC (Red Plates / ระบบทะเบียนป้ายแดง) — เสร็จแล้ว
    ✅ 18. REGSRC (Registration / ระบบงานทะเบียน) — เสร็จแล้ว
    ✅ 19. SALSRC (Sales Analysis / ระบบวิเคราะห์การขาย) — เสร็จแล้ว
    ✅ 20. SERVSRC (Parts & Service / ศูนย์บริการและอะไหล่) — เสร็จแล้ว

  ---

  ### 🌟 สรุป 18 ระบบงานหลักตัวล่าสุด (ตาม Menu-App (CL).xlsx 69 Sheets — Production Standard)
  > ⚠ **ข้อกำหนดระบบ:** ไม่รวมระบบเงินเดือน (Payroll/PAYSRC) และระบบบริการ/ศูนย์บริการ (Service/SERVSRC) ตามคำสั่งของบริษัท
  > โครงสร้างปัจจุบันประกอบด้วย **18 ระบบหลัก, 56 หมวดหมู่, 271 รายการโปรแกรม (DSPF/PRTF)** ครบถ้วน 100%

| ลำดับ | ระบบงานหลัก (ภาษาไทย) | System Key | URL Route | Blueprint ต้นทาง | Physical File หลัก (`iszdta.*`) | หมวด / รายการ | รายละเอียดหมวดหมู่ย่อยและฟังก์ชันหลัก |
|:---:|---|---|---|---|---|:---:|---|
| **1** | **กำหนดค่าเริ่มต้นระบบ** | `setup` | `/setup1` | `SETSRC` | `SSM110S`, `BIKDATA` | 2 หมวด / 22 รายการ | • บันทึกข้อมูล (12): กำหนดรหัสพื้นฐาน, ลูกหนี้, เจ้าหนี้, สินค้า, เป้าหมายยอดขาย, ยอดคงเหลือต้นงวด<br/>• รายงาน (10): รายงานรหัสพื้นฐาน, รายงานลูกหนี้, รายงานเจ้าหนี้, รายงานสินค้า |
| **2** | **ระบบจัดซื้อและรับสินค้า** | `purchasing` | `/purchasing` | `PURSRC` | `BIKOM3`, `BIKOM4`, `BIKDM1` | 4 หมวด / 19 รายการ | • บันทึกข้อมูล (10): บันทึกใบสั่งซื้อ (APM110), พิมพ์ซ้ำ/ยกเลิก (APM120), รับสินค้า (APM130), ใบเดบิต/เครดิต<br/>• ประมวลผล (1): รับสินค้าเข้าคลัง<br/>• รายงานตรวจสอบประจำวัน (4)<br/>• รายงาน (4): รายงานใบสั่งซื้อคงค้าง (PUR210C), ประวัติสั่งซื้อ |
| **3** | **ระบบตั้งเบิกและจ่ายเงิน** | `payment_disbursement` | `/disbursement` | `DAYSRC`, `PAYSRC` | `BIKCK1`, `BIKAP1`, `BIKAP2` | 2 หมวด / 12 รายการ | • บันทึกข้อมูล (9): บันทึกขอเบิกจ่าย, อนุมัติเบิกจ่าย, บันทึกจ่ายเช็ค, ทะเบียนเช็คจ่าย<br/>• รายงานตรวจสอบประจำวัน (3): รายงานการเบิกจ่ายประจำวัน, รายงานการจ่ายเช็ค |
| **4** | **ระบบเจ้าหนี้การค้า** | `ap` | `/ap` | `APSRC` | `BIKOM1`, `BIKAP1`, `BIKCDE` | 2 หมวด / 9 รายการ | • รายงาน (8): รายงานเจ้าหนี้คงค้าง, การเคลื่อนไหวเจ้าหนี้, วิเคราะห์อายุเจ้าหนี้ (Aging AP)<br/>• สอบถามข้อมูล (1): สอบถามยอดและประวัติเจ้าหนี้ (APQ110C) |
| **5** | **ระบบวิเคราะห์จัดซื้อ** | `purchase_analysis` | `/purchase-analysis` | `RECSRC` | `BIKPM1`, `BIKKB3`, `BIKMAS` | 2 หมวด / 10 รายการ | • รายงาน (9): รายงานเปรียบเทียบราคาซื้อ, สถิติการซื้อรายผู้ขาย, ปริมาณการซื้อรายสินค้า<br/>• สอบถามข้อมูล (1): สอบถามประวัติการจัดซื้อรายผู้ผลิต (PAR110C) |
| **6** | **ระบบสินค้าคงคลัง** | `inventory` | `/inventory` | `INVSRC` | `BIKKB3`, `BIKMAS`, `BIKLOC` | 5 หมวด / 17 รายการ | • บันทึกข้อมูล (7): โอนย้ายคลัง, ปรับปรุงยอดสินค้า, ตรวจนับสต็อก<br/>• รายงานตรวจสอบประจำวัน (2)<br/>• รายงาน (7): สต็อกการ์ด, สินค้าคงเหลือ, สินค้าจุดสั่งซื้อ<br/>• สอบถามข้อมูล (1): สอบถามยอดสินค้าคงคลัง (ICQ110C) |
| **7** | **ระบบขายรถยนต์** | `car_sales` | `/car-sales` | `CARSRC` | `BIKCM1`, `BIKCR1`, `BIKSTY` | 3 หมวด / 26 รายการ | • บันทึกรหัสลูกค้า (6): ทะเบียนลูกค้าใหม่, ประวัติลูกค้า<br/>• บันทึกข้อมูล (8): จองรถยนต์ (CRM210), ออกใบขาย, รับเงินมัดจำ, ตัดสต็อกรถยนต์<br/>• รายงาน (12): ยอดขายรถยนต์ตามพนักงาน/รุ่น/สี, รายงานมัดจำคงค้าง |
| **8** | **ระบบขายสินค้าทั่วไป** | `general_sales` | `/general-sales` | `CUSSRC` | `BIKAM1`, `BIKCM1`, `BIKCDE` | 5 หมวด / 12 รายการ | • บันทึกข้อมูล (5): บันทึกใบสั่งขาย, ออกใบกำกับภาษี/ส่งของ (ARM110), บันทึกใบลดหนี้<br/>• ประมวลผล (1): ประมวลผลปิดการขาย<br/>• รายงานตรวจสอบประจำวัน (3)<br/>• รายงาน (3): รายงานยอดขายแยกตามแผนก/พนักงาน |
| **9** | **ระบบรับเงิน** | `receipts` | `/receipts` | `DAYSRC` | `BIKAM2`, `BIKCK1`, `BIKCDE` | 3 หมวด / 7 รายการ | • บันทึกข้อมูล (5): บันทึกใบเสร็จรับเงิน (ARM200), รับเช็คลูกค้า, นำฝากเช็คเข้าธนาคาร<br/>• รายงานตรวจสอบประจำวัน (2): รายงานสรุปการรับเงินประจำวัน, รายงานเช็ครับ |
| **10** | **ระบบทะเบียน** | `registration` | `/registration` | `REGSRC` | `BIKAM6`, `BIKCR1`, `BIKCDE` | 2 หมวด / 9 รายการ | • บันทึกข้อมูล (5): บันทึกยื่นจดทะเบียนรถยนต์ (RGM210), โอนกรรมสิทธิ์, ต่อภาษีประจำปี<br/>• รายงาน (4): รายงานติดตามสถานะการจดทะเบียน, รายงานค่าใช้จ่ายงานทะเบียน |
| **11** | **ระบบป้ายแดง** | `red_plates` | `/red-plates` | `REDSRC` | `BIKAM6`, `BIKCDE`, `BIKCR1` | 2 หมวด / 11 รายการ | • บันทึกข้อมูล (5): เบิก-คืนป้ายแดง (RPM210), ทะเบียนควบคุมป้ายแดง, บันทึกเงินมัดจำป้ายแดง<br/>• รายงาน (6): รายงานสรุปป้ายแดงค้างส่งคืน, รายงานเงินมัดจำป้ายแดง |
| **12** | **ระบบลูกหนี้การค้า** | `ar` | `/ar` | `ARSRC` | `BIKAM1`, `BIKCM1`, `BIKCDE` | 2 หมวด / 7 รายการ | • รายงาน (6): รายงานลูกหนี้คงค้าง, การเคลื่อนไหวลูกหนี้, วิเคราะห์อายุลูกหนี้ (Aging AR)<br/>• สอบถามข้อมูล (1): สอบถามประวัติและสถานะหนี้ลูกค้า (ARQ110C) |
| **13** | **ระบบวิเคราะห์ขาย** | `sales_analysis` | `/sales-analysis` | `SALSRC` | `BIKSM1`, `BIKMAS`, `BIKCDE` | 1 หมวด / 10 รายการ | • รายงาน (10): วิเคราะห์ยอดขายเปรียบเทียบเป้าหมาย, วิเคราะห์ยอดขายตามพื้นที่/รุ่นรถ/พนักงาน, สถิติแนวโน้มการขาย (SAR110C - SAR210C) |
| **14** | **ระบบบัญชี (General Ledger)** | `gl` | `/gl` | `GLSRC` | `BIKGL1`, `BIKGL2`, `BIKCDE` | 9 หมวด / 42 รายการ | • กำหนดค่าเริ่มต้นระบบ (11): ผังบัญชี, โครงสร้างแผนก<br/>• บันทึกข้อมูล (6): บันทึกสมุดรายวันทั่วไป (GLM210), รายวันซื้อ, รายวันขาย, ปรับปรุงบัญชี<br/>• รายงาน (19): รายงานแยกประเภท, งบทดลอง, งบดุล, งบกำไรขาดทุน<br/>• การปิดบัญชี (5): ปิดสิ้นเดือน, ปิดสิ้นปี |
| **15** | **ระบบการเงิน (Finance)** | `finance` | `/finance` | `MONSRC` | `BIKFN1`, `GSKFM1`, `BIKCDE` | 5 หมวด / 27 รายการ | • กำหนดรูปแบบรายงาน (8): โครงสร้างงบการเงิน, อัตราส่วนทางการเงิน<br/>• คำนวณ (7): ประมาณการกระแสเงินสด (Cash Flow), คำนวณต้นทุนการเงิน<br/>• รูปแบบรายงาน (9): งบกระแสเงินสด, สรุปสถานะการเงินผู้บริหาร<br/>• ปิดสิ้นงวด (3) |
| **16** | **ระบบทรัพย์สิน (Fixed Assets)** | `assets` | `/assets` | `KBSRC`, `GLSRC` | `BIKAS1`, `BIKAS2`, `BIKCDE` | 2 หมวด / 11 รายการ | • บันทึกข้อมูล (5): ทะเบียนสินทรัพย์ถาวร (FAM110/GLM310), บันทึกโอนย้าย, ตัดจำหน่ายสินทรัพย์<br/>• รายงาน (6): ทะเบียนสินทรัพย์, คำนวณและรายงานค่าเสื่อมราคาสะสม (FAR110C) |
| **17** | **ระบบภาษี (Tax Control)** | `tax` | `/tax` | `PMTSRC`, `APSRC`, `CUSSRC` | `BIKIT1`, `BIKIT2`, `BIKOT1` | 4 หมวด / 13 รายการ | • ระบบจัดซื้อ (7): ภาษีซื้อ (Input Tax - APR410), ภาษีหัก ณ ที่จ่าย ภ.ง.ด.3/53<br/>• ระบบขาย (5): ภาษีขาย (Output Tax - ARR420), ตรวจสอบภาษีมูลค่าเพิ่ม<br/>• รายงานตรวจสอบประจำวัน (1) |
| **18** | **กำหนดสิทธิผู้ใช้โปรแกรม (Security)** | `security` | `/security` | `AUTSRC` | `BIKAUT`, `BIKPAS`, `BIKCDE` | 1 หมวด / 7 รายการ | • บันทึกข้อมูล (7): ทะเบียนผู้ใช้งาน (AUT010C), กำหนดสิทธิ์รายระบบงาน (AUT020C), ลบผู้ใช้ (AUT030C), เปลี่ยนรหัสผ่าน (AUT040C), กำหนดวงเงินอนุมัติจ่าย (AUT050C), คัดลอกสิทธิ์ (AUT060C) |

  สกัด: F-specs (ตารางที่อ่าน/เขียน), D-specs, Record Formats, Subfile fields, Function Keys, PRTF layouts

ขั้นที่ 2 — อ่าน Schema ของตารางที่เกี่ยวข้อง
  ไฟล์อยู่ที่: as400/iszdta/[TABLENAME].schema.json หรือ PostgreSQL schema iszdta
  ตรวจสอบ: field names จริง (AS/400), field types, field lengths

ขั้นที่ 3 — เทียบกับ document_text.txt และ all_main_codes_details.txt
  ตรวจสอบ: label ภาษาไทยที่ถูกต้อง, ลำดับ fields, ลำดับ buttons

  — ห้ามทำขั้นตอนใดข้ามทั้ง 3 ขั้นตอนนี้ —
```

---

## 🗂️ ไฟล์อ้างอิง AS/400 (ใช้เป็น Blueprint)

| ไฟล์ | เนื้อหา | ใช้สำหรับ |
|------|---------|-----------|
| `as400_schema.txt` | Layout ทุก column ทุกตารางใน ISZDTA1 (auto-generated) | ภาพรวม schema ทั้งหมด |
| `as400/iszdta/[TABLE].schema.json` | โครงสร้าง field จาก AS/400 พร้อม PostgreSQL type mapping | Field types จริงของแต่ละตาราง |
| `as400/iszdta/[TABLE].csv` | ข้อมูลจริงจาก AS/400 (ใช้ migrate เข้า PostgreSQL) | ข้อมูล seed / ตรวจสอบ |
| **`as400/iszlib_source/SETSRC_members/[SSMxxx].src`** | **RPGLE/DSPF source ของ Setup1 แยกไฟล์ (119 members: SSM110–SSM260, SSR*)** | **Business Logic + F-specs ของระบบกำหนดค่าเริ่มต้น** |
| `as400/iszlib_source/SETSRC/SETSRC_ALL.src` | Bundle รวมทุก member ของ SETSRC (ใช้ค้นหาข้ามไฟล์) | ภาพรวม SETSRC ทั้งหมด |
| **`as400/iszlib_source/APSRC_members/[APxxx].src`** | **RPGLE/DSPF source ของระบบเจ้าหนี้ (127 members: APQ110, APR*)** | **Business Logic + F-specs ของระบบเจ้าหนี้** |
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
| **Data Library (ข้อมูลสำหรับระบบเรา)** | **`ISZDTA1`** (เตรียมไว้สำหรับระบบใหม่ — READ-ONLY) |
| **Production Data (ห้ามยุ่งเด็ดขาด)** | **`ISZDTA`** (ข้อมูลทำงานจริงของบริษัท — 🚫 ห้ามแตะต้อง) |
| **Source Code Library (Blueprint)** | **`ISZLIB`** (บรรจุ RPGLE, DSPF, PRTF, CLP ครบ 20 ระบบ — READ-ONLY) |
| **User** | `QUSER` / `QUSER` |
| **Driver** | `IBM i Access ODBC Driver` (pyodbc) |
| **Mode** | **READ-ONLY 100% — ห้ามเขียนกลับเด็ดขาด** |

### วิธีเข้าถึง AS/400 ที่ถูกต้อง
1. **5250 Terminal Emulator** — หน้าจอสีดำที่ user ใช้งานจริง (Session A)
2. **ODBC (Python pyodbc)** — ต่อตรงที่ `192.168.2.11` ด้วย driver `IBM i Access ODBC Driver` สำหรับ query ข้อมูล (SELECT เท่านั้น จาก `ISZDTA1` หรือ Catalog)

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
- Status badge ใช้ Shadcn `<Badge>` — สีเขียวสำหรับ Active, สีแดงสำหรับ Inactive
- Table ทุกตัวต้องมี sticky header และ hover effect
- **การเลือกรายการ (Single & Double Click)**:
  - *Single Click*: ไฮไลต์รายการและนำรหัสไปใส่ในช่องกรอก (Input)
  - *Double Click*: เลือกและประมวลผลเข้าสู่หน้าถัดไปทันที (เสมือนกด Enter) โดยไม่ต้องกดปุ่มยืนยันซ้ำ

---

## 💰 กฎการแสดงผลและการจัดรูปแบบจำนวนเงิน (Amount & Currency Formatting Rules)

> 🚨 **กฎเหล็กเรื่องตัวเลขจำนวนเงิน — ต้องปฏิบัติเหมือนกันทุกหน้าทั้งระบบ**

1. **แสดงทศนิยม 2 ตำแหน่งเสมอ (2 Decimal Places Mandatory)**:
   - ข้อมูลที่เป็นจำนวนเงินทุกประเภท เช่น **ยอดเงิน (Amount), ยอดคงเหลือ (Balance), ยอดค้างชำระ (Outstanding), ภาษี (VAT/Tax), ยอดรวม (Total), ราคาต่อหน่วย (Unit Price)**
   - **ต้องแสดงเป็นทศนิยม 2 ตำแหน่ง พร้อม thousand separator เสมอ** เช่น `4,000.00`, `0.00`, `929,150.00`
   - **ห้ามแสดงเป็นเลขจำนวนเต็มล้วนเด็ดขาด** (เช่น ห้ามแสดง `4000` ต้องเป็น `4,000.00` หรือ `4000.00`)

2. **ช่องกรอกข้อมูลจำนวนเงิน (Input Fields)**:
   - **เมื่อผู้ใช้กรอกเสร็จ (กด Enter / onBlur)** หรือเมื่อระบบนำข้อมูลมา populate ลงในช่อง Input: ต้องแปลงและฟอร์แมตให้อยู่ในรูปทศนิยม 2 ตำแหน่งเสมอ (`4,000.00`)
   - **Placeholder** ของช่องจำนวนเงินต้องใช้ `"0.00"`
   - ช่อง Input ที่เป็นจำนวนเงินต้องใส่คลาส `font-mono text-right`
   - การประมวลผล / คำนวณ / ส่ง API ให้แปลงค่า string กลับเป็น number โดยตัดเครื่องหมาย comma ออก เช่น `parseFloat(val.replace(/,/g, ""))` หรือ `parseAmount(val)`

3. **การแสดงผลในตาราง / ข้อความ / การ์ดสรุป (Table, Label, Card, Summary)**:
   - ใช้ฟังก์ชัน helper มาตรฐาน เช่น `fmtAmt(n)` หรือ `formatCurrency(n)` จาก `@/lib/utils`
   - ตัวอย่าง helper:
     ```typescript
     const fmtAmt = (n: number | string | null | undefined) => {
       if (n === null || n === undefined || n === "") return "0.00"
       const num = typeof n === "string" ? parseFloat(n.replace(/,/g, "")) : n
       return isNaN(num) ? "0.00" : num.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
     }
     ```
   - คอลัมน์และข้อความจำนวนเงินต้องจัดชิดขวา (`text-right`) และใช้ฟอนต์ตัวเลขแบบ Monospace (`font-mono`)

4. **ความแตกต่างระหว่างจำนวนนับ (Quantity) และจำนวนเงิน (Amount)**:
   - **จำนวนนับ (Quantity/Unit/Count)**: แสดงเป็นจำนวนเต็ม `fmt(n)` เช่น `15 คัน`
   - **จำนวนเงิน (Amount/Price/Balance)**: แสดงเป็นทศนิยม 2 ตำแหน่ง `fmtAmt(n)` เช่น `4,000.00 บาท`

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
