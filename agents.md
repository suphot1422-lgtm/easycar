# AGENTS.md - Accounting & Production Web Redesign & Modernization

## ภาพรวมโปรเจ็ค
เราสร้างใหม่และออกแบบ UI ใหม่ให้กับระบบบัญชีและการผลิตของบริษัท โดยมีต้นแบบมาจาก **IBM AS/400 (iSeries)** โดยตรง

ภารกิจหลักของ AI Agent คือ **คัดลอก Business Logic, Workflow, และ Form Fields จาก AS/400 ต้นแบบ มาสร้าง UI ใหม่ที่สวยงาม ทันสมัย** บน Next.js + FastAPI + PostgreSQL

---

## 🚨 ข้อห้าม — อ่านก่อนทำทุกอย่าง ห้ามข้าม

### 1. AS/400 = READ-ONLY เท่านั้น
- ห้ามเขียน ห้ามแก้ ห้าม INSERT / UPDATE / DELETE ใน AS/400 **เด็ดขาด**
- AS/400 คือ **blueprint** — ดูอย่างเดียว แล้วสร้างใหม่ใน PostgreSQL + Next.js

### 2. ทุก Field, Column, Layout ต้องมาจาก AS/400 เท่านั้น (Triple-Check Protocol)
- 🚨 **ห้ามเดา / ห้ามหยิบโมเดลกลางมาใช้เองเด็ดขาด**: ข้อผิดพลาดที่เกิดขึ้นในอดีต (เช่น SSM130) เกิดจากการนำโมเดลกลางแบบกว้างๆ มาใช้โดยไม่ได้อ่าน Source Code จริง
- 🔍 **ก่อนทำหรือแก้ไขทุกหน้าจอ ต้องทำขั้นตอนตรวจสอบ 3 ด้าน (Triple-Check) เสมอ**:
  1. **อ่าน DSPF Source (`as400/iszlib_source/*SRC_members/*.src`)**: ตรวจสอบ Format ทุกตัว (เช่น `SCRN01`, `SCRN02`, `SCRN03`) เพื่อจดรายการฟิลด์ทั้งหมด, ความยาว, รูปแบบการแสดงผล (`Level-1`, `Level-2`, ทศนิยม `2D`, `3D`), และ Function Keys (`F1`, `F3`, `F5`, `F12`)
  2. **อ่าน RPG Source (`*.src`)**: ตรวจสอบตรรกะการ Mapping ตัวแปรหน้าจอเข้าสู่ฐานข้อมูล เช่น `CHAIN`, `MOVEL`, `Z-ADD` และการอ่านตารางรหัสเสริม (เช่น `BIKCDE` เพื่อดึงชื่อไทยของ Brand, Class, Series หรือ `BIKCM1` เพื่อดึงชื่อลูกค้า/ประกัน)
  3. **ตรวจสอบตารางจริงใน PostgreSQL (`iszdta."BIKxxx"`)**: ดูชื่อ Column จริง, Data Type จริง, และตัวอย่างข้อมูลจริง (เช่น `iszdta."BIKPM1"` สำหรับสินค้า, `iszdta."BIKBG1"` สำหรับเป้าหมาย, `iszdta."BIKACC"` สำหรับตัวถังรถ)
- ห้ามเพิ่ม field ที่ไม่มีใน AS/400 DSPF / schema
- ห้ามตัด field ใดๆ ที่ AS/400 มีอยู่ออกเด็ดขาด (จัดเป็นแท็บได้ แต่จำนวนฟิลด์และข้อมูลต้องครบ 100%)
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

### 5. มาตรฐาน UI / UX ช่องกรอก (Input Box) และ Label ทั่วทั้ง 18 ระบบ
- 🚫 **ห้ามแสดงชื่อรหัสฟิลด์ AS/400 (Technical Column Name) บนหน้าจอเด็ดขาด**: เช่น `TNMCDE`, `CNOCDE`, `STSCDE`, `CIDCDE`, `VNOVM1` ให้แสดงเฉพาะชื่อ Label ภาษาไทยที่เข้าใจง่าย (เก็บชื่อฟิลด์ไว้เฉพาะใน Code / Comments เท่านั้น)
- 🚫 **ห้ามใส่ข้อความบอกความยาวอักษรบน Label**: เช่น `(สูงสุด 30 ตัวอักษร)` หรือ `(5 ตัว)` ไม่ต้องใส่ ให้ Label สะอาด อ่านง่าย
- 🔒 **ควบคุมความยาวด้วย `maxLength` ที่ช่อง Input โดยตรง (Hard Limit)**: กำหนด `maxLength` ให้ตรงตาม schema/DSPF ของ AS/400 เสมอ เมื่อพิมพ์ถึงจำนวนสูงสุดระบบจะบล็อกไม่ให้พิมพ์ต่ออัตโนมัติ
- 🚫 **ห้ามใส่ Placeholder ตัวอย่างในช่อง Input**: ห้ามใส่ `placeholder="เช่น 01, BN01"`, `placeholder="เช่น 30001"`, หรือข้อความจำลองในช่อง Input เด็ดขาด เพื่อป้องกันผู้ใช้สับสนว่ามีข้อมูลกรอกอยู่แล้วแล้วมองข้ามไป ให้ปล่อยช่อง Input เป็นช่องว่างสะอาด
- 🔢 **ช่องตัวเลข (Numeric / Decimal)**: ให้ใส่ค่าเริ่มต้นเป็นค่าจริงในช่อง เช่น `0` หรือ `0.0000` (เป็น real value ในช่อง ไม่ใช่ placeholder สีเทาหลอกตา) เพื่อให้ผู้ใช้ทราบรูปแบบตัวเลข/ทศนิยมที่ถูกต้อง และเมื่อคลิกหรือ Focus เข้าไปในช่อง ให้ทำ Select All ไฮไลต์ตัวเลขทั้งหมดทันที (`onFocus={(e) => e.target.select()}`) เพื่อให้ผู้ใช้พิมพ์ตัวเลขใหม่ทับได้ทันทีโดยไม่ต้องกดลบ
- 🔴 **ฟิลด์ที่แก้ไขไม่ได้ (Locked / Read-only / Primary Key ในโหมดแก้ไข)**: ต้องแสดงด้วยตัวอักษรสีแดงเข้ม (`text-red-700 dark:text-red-400 font-bold`) เสมอ ห้ามใช้สีเทาจาง (สำหรับ disabled input บน WebKit/Safari/Chrome ต้องใส่ `[&:disabled]:[-webkit-text-fill-color:currentColor]` เพื่อป้องกันบราวเซอร์ override สี) เพื่อให้ผู้ใช้มองเห็นรหัสชัดเจนและทราบทันทีว่าฟิลด์นี้ล็อกไว้แก้ไขไม่ได้
- 🟢 **มาตรฐานฟิลด์สถานะ (Status Field / Active-Inactive Toggle)**: ฟอร์มเพิ่ม/แก้ไขข้อมูลหลักและข้อมูลย่อยที่มีสถานะตามต้นฉบับ AS/400 (เช่น `STSCDE`, `STSVM1`, `STSCM1`, `STSAM3`) ต้องมีปุ่มสลับสถานะ `Active` / `Inactive` ครบถ้วนเสมอ ห้ามตกหล่น และในหน้าตารางต้องแสดง Badge สถานะตรงตามค่าจริง
- ⚡ **การดึงข้อมูลสัมพันธ์อัตโนมัติจาก BIKCDE / Secondary Values (`VA1CDE`, `VA2CDE`)**:
  - เมื่อผู้ใช้เลือก Dropdown ที่มีข้อมูลตัวเลขหรือข้อความสัมพันธ์ใน `BIKCDE` (เช่น ประเภทเงินได้ ภ.ง.ด. `PT` ที่มีอัตราภาษีใน `VA2CDE`, รหัสเงื่อนไขการค้า, หรืออัตราส่วนลด)
  - **ระบบต้องดึงค่า Value-2 / Value-1 มาใส่ในช่องที่เกี่ยวข้องให้อัตโนมัติทันที** เมื่อผู้ใช้เปลี่ยนตัวเลือก โดยไม่ต้องให้ผู้ใช้พิมพ์เองซ้ำซ้อน (แต่ยังคงเปิดให้ผู้ใช้พิมพ์แก้ไขทับได้หากมีกรณีพิเศษ)
- 👤 **มาตรฐานโครงสร้างรหัสหลักและประเภทย่อย (Code Prefix & Classification — AS/400 Standard)**:
  - กรณีที่รหัสใน AS/400 มีการแบ่งกลุ่มที่ตัวอักษรนำหน้า เช่น รหัสลูกค้า (`CNOCM1` 7 หลัก: ตัวแรก `1 = บุคคลทั่วไป`, `2 = นิติบุคคล` ตามด้วยเลขรหัส 6 หลัก)
  - **ในโหมดเพิ่ม**: ฟอร์มต้องมีปุ่มสลับประเภท `1 — บุคคลทั่วไป` / `2 — นิติบุคคล` ควบคู่กับช่องกรอกรหัส 6 หลัก และระบบจะรวมเป็น 7 ตัวอักษรให้อัตโนมัติ
  - **ในโหมดแก้ไข**: แสดงรหัส 7 หลักแบบล็อกสีแดงเข้ม (`text-red-700 dark:text-red-400 font-bold`) พร้อม Badge แสดงประเภท `บุคคลทั่วไป` หรือ `นิติบุคคล` ให้ผู้ใช้มองเห็นชัดเจน
- 📅 **มาตรฐานฟิลด์วันที่ตัวเลขและปฏิทินของ AS/400 (Date Standard: Calendar Picker & 2-Digit Year D/M/YY)**:
  - **รูปแบบปี 2 หลัก (2-Digit Year Standard)**: ปีต้องเป็นเลข 2 หลักเสมอตามธรรมเนียม AS/400 เช่น `26` (สำหรับ 2026/2569) แสดงผลในรูปแบบ `DD/MM/YY` (เช่น `17/09/26`) หรือ `DDMMYY` (6 หลัก) ตามต้นแบบ DSPF ห้ามบังคับใส่ปี 4 หลักเด็ดขาด
  - **ปุ่มปฏิทินเลือกวันที่ (Calendar Picker Popover)**:
    - ช่องกรอกวันที่ทุกหน้าจอ (ทั้งฟอร์มกรอกและฟอร์มตัดยอด เช่น SSM210, SSM230) ต้องมีไอคอนปฏิทิน (`Calendar` จาก `lucide-react`) ให้ผู้ใช้คลิกเปิด Calendar Popover เพื่อเลือกวันที่ได้อย่างสะดวก
    - **พื้นหลังขาวทึบ 100% (Solid White Background)**: ตัวปฏิทิน Popover ต้องใช้พื้นหลังสีขาวทึบ (`!bg-white !text-slate-900 border border-slate-300 shadow-2xl ring-1 ring-black/10 z-[9999]`) ห้ามโปร่งใสหรือกลืนกับพื้นหลังหน้าจอเด็ดขาด เพื่อให้อ่านตัวเลขและเลือกวันที่ได้ชัดเจนและง่ายที่สุด
    - **ป้องกันปฏิทินหลุดจอ (Auto Top/Bottom Placement)**: ระบบต้องคำนวณพื้นที่หน้าจออัตโนมัติ (เช่น ฟอร์มที่อยู่ด้านล่างหน้าจอ ให้เปิดป๊อปอัปขึ้นด้านบน `bottom-full mb-1.5`) ป้องกันไม่ให้ปฏิทินหลุดขอบล่างของหน้าจอ
    - เมื่อผู้ใช้เลือกวันที่จากปฏิทิน ระบบจะแปลงเป็นรูปแบบ `DD/MM/YY` (ปี 2 หลัก) ลงในช่องให้อัตโนมัติทันที
    - ผู้ใช้ยังสามารถพิมพ์ด้วยคีย์บอร์ดได้โดยตรงอย่างอิสระ ทั้งแบบมีขีดทับ `17/09/26` หรือเลขติดกัน 6 หลัก `170926` โดยระบบจะ auto-format หรือ validate ให้อย่างยืดหยุ่น
  - **Component มาตรฐานกลาง**: ใช้คอมโพเนนต์ `AS400DatePicker` (`@/components/ui/as400-date-picker`) เป็นมาตรฐานเดียวกันทั่วทั้ง 18 ระบบ
  - **Data Mapping**:
    - แปลงค่าวันที่หน้าจอ `DD/MM/YY` หรือ `DDMMYY` เป็นตัวเลข AS/400 (Numeric e.g. `170926`) หรือ ISO date (`YYYY-MM-DD`) ก่อนส่งบันทึกเข้า PostgreSQL
    - เมื่อดึงจากฐานข้อมูล แปลงกลับเป็นข้อความ `DD/MM/YY` เพื่อแสดงผลบนหน้าจอ

### 6. มาตรฐานการเรียงลำดับข้อมูล (Collation / Sorting Rules — AS/400 EBCDIC Standard)
- 🔤 **ตัวอักษร (A-Z) ต้องขึ้นก่อนตัวเลข (0-9) ทั้งหมดเสมอ**: เนื่องจากระบบจำลองและอ้างอิงจาก IBM AS/400 ซึ่งใช้ชุดอักขระ EBCDIC (ตัวอักษร A-Z มีค่าน้อยกว่าตัวเลข 0-9) แตกต่างจาก ASCII/Unicode ทั่วไป
- 🔢 **ในส่วนของตัวเลข ต้องเรียงตามค่าจริง (Natural / Numeric Sorting) เสมอ**: เช่น `0, 1, 3, 7, 8, 9` ต้องมาก่อน `10, 11, 12` (เพราะ 3, 7, 8, 9 มีค่าน้อยกว่า 10, 11, 12) ห้ามเรียงแบบตัวอักษร ASCII ที่เอา `10` มาก่อน `3` เด็ดขาด
- 🖥️ **ครอบคลุมทั้งหน้าจอ (UI Screens) และรายงาน (Reports / PRTF / SSR Export)**:
  - **หน้าจอ (UI)**: ตารางแสดงผล (Data Tables), Dropdown, Select options, Lookups ทุกหน้าจอ รหัสหลักและรหัสย่อยต้องเรียงตัวอักษรขึ้นก่อนตัวเลข และตัวเลขเรียงตามค่าจริงเสมอ (เช่น `A, B, ..., F` แล้วตามด้วย `0, 1, 3, 7, 8, 9, 10, 11, 12, 91`)
  - **รายงาน (Reports)**: รายงานสรุปและฟอร์มทั้งหมด (SSR110, SSR120, SSR130 ฯลฯ) รวมทั้งการ Export Excel / PDF ต้องเรียงตัวอักษรขึ้นก่อนตัวเลข และตัวเลขเรียงตามค่าจริงเสมอ
  - **Backend / Database (PostgreSQL)**: ในคำสั่ง SQL ต้องใช้การจัดเรียงที่ให้ตัวอักษรมาก่อนตัวเลข และตัวเลขเรียงตามค่าจริง เช่น:
    `ORDER BY (CASE WHEN TRIM(code) ~ '^[0-9]' THEN 2 ELSE 1 END), (CASE WHEN TRIM(code) ~ '^[0-9]+$' THEN LPAD(TRIM(code), 10, '0') ELSE TRIM(code) END) ASC`
    ห้ามใช้ `ORDER BY code ASC` แบบ ASCII ปกติเด็ดขาด
  - **Frontend (Next.js / TypeScript)**: เมื่อมีการ sort หรือ filter ฝั่ง Client-side ให้ใช้ helper `as400SortCompare` เพื่อรักษาลำดับตัวอักษรก่อนตัวเลข และตัวเลขเรียงตามค่าจริงเสมอ เช่น:
    ```typescript
    export function as400SortCompare(a: string, b: string): number {
      const cleanA = (a || "").trim()
      const cleanB = (b || "").trim()
      const aIsDigit = /^[0-9]/.test(cleanA)
      const bIsDigit = /^[0-9]/.test(cleanB)
      if (!aIsDigit && bIsDigit) return -1
      if (aIsDigit && !bIsDigit) return 1
      return cleanA.localeCompare(cleanB, undefined, { numeric: true, sensitivity: "base" })
    }
    ```

### 7. มาตรฐานการทำงานของ Pagination และการรักษาตำแหน่งข้อมูล (Pagination & State Retention Standard)
- 📌 **เมื่อแก้ไขข้อมูล (Edit Mode)**:
  - **ห้ามรีเซ็ตหน้าเป็นหน้า 1 เด็ดขาด**: ระบบต้องรักษาค่าหน้าเดิม (`page`) ไว้เสมอ ไม่เด้งกลับไปหน้า 1
  - **รักษาการไฮไลต์แถวเดิม (Keep Selected Row)**: แถวที่เพิ่งบันทึกสำเร็จ ต้องยังคงถูกเลือกและไฮไลต์ต่อเนื่องในหน้านั้นทันที
- 🆕 **เมื่อเพิ่มข้อมูลใหม่ (Add Mode)**:
  - ให้คำนวณตำแหน่ง index ของข้อมูลใหม่ตามการเรียงลำดับ (EBCDIC Collation) แล้วเปลี่ยนหน้า (`setPage(Math.floor(idx / PAGE_SIZE) + 1)`) พาผู้ใช้ไปยังหน้าที่ข้อมูลใหม่อยู่โดยอัตโนมัติ พร้อมไฮไลต์แถวนั้น
- 🗑️ **เมื่อลบข้อมูล (Delete Mode)**:
  - มีระบบปรับลดหน้าอัตโนมัติ (`if (page > totalPages) setPage(totalPages)`) กรณีที่ลบรายการสุดท้ายในหน้าสุดท้าย ป้องกันการแสดงผลเป็นหน้าว่างเปล่า
- 🔍 **การรีเซ็ตกลับหน้า 1 (Reset to Page 1 Trigger)**:
  - คำสั่ง `setPage(1)` จะต้องถูกเรียกทำงาน **เฉพาะเมื่อผู้ใช้พิมพ์คำค้นหาใหม่ในช่อง Search หรือเปลี่ยน Dropdown ตัวกรอง (Filter)** เท่านั้น
- ⚙️ **การเขียน Code (Data Flow)**:
  - ห้ามผูก `setPage(1)` ไว้ใน `useEffect` ที่มี `data` หรือฟังก์ชันดึงข้อมูลเป็น dependency เพราะจะทำให้ทุกครั้งที่รีเฟรชข้อมูลหน้าจะเด้งกลับหน้า 1
  - สำหรับ Client-side pagination ให้ใช้ `useMemo` ในการกรองข้อมูล และจัดการ `page` ตามเงื่อนไขด้านบนเสมอ

### 8. มาตรฐานการออกแบบโมดอลฟอร์มข้อมูลหลักแบบแบ่งแท็บ (Tabbed Modal Architecture for Master Data)
- 🏛️ **ยึดหน้าจอ SSM120 (ลูกหนี้ 3 แท็บ), SSM140 (เจ้าหนี้ 4 แท็บ) และ SSM130 (สินค้า 4 แท็บ) เป็น Gold Standard**:
  - เมื่อหน้าจอข้อมูลหลักมีฟิลด์ข้อมูลจำนวนมาก ให้จัดกลุ่มฟิลด์ตามตรรกะ AS/400 ให้กระชับ เป็นธรรมชาติ และไม่ซอยย่อยเกินจำเป็น
  - **ตัวอย่างการจัดกลุ่มตามระบบต้นแบบ**:
    - **Customer Master (SSM120 — มาตรฐาน 3 แท็บ)**:
      1. `1. ข้อมูลทั่วไปลูกค้าและการขาย`: ข้อมูลรหัส, ประเภทบุคคล (1/2), ชื่อไทย-อังกฤษ, ที่อยู่ 3 บรรทัด (`TA1CM1`, `TA2CM1`, `TA2CMX`), ภาค/เขต/แขวง/อำเภอ (`RG`, `AR`, `SA`, `AC`), ผู้แทนจำหน่าย, ผู้ติดต่อ, สกุลเงิน, การจัดส่งทาง (`SPRCM1`: L/S/A), ส่งสินค้าให้ (`SHPCM1`)
      2. `2. ข้อมูลภาษีและสาขา`: สถานประกอบการ (`CQ`: 00-สำนักงานใหญ่), สาขาที่ (5 หลัก), เลขประจำตัวผู้เสียภาษี พร้อมข้อความสีแดงกำกับ `( เฉพาะลูกค้าศูนย์บริการ )` ตาม AS/400 DSPF, รหัส P.S., วันที่เริ่มต้น `(D/M/Y)`, เบอร์โทรศัพท์
      3. `3. เครดิตเทอมแผนก (x)`: ตารางรายการแผนกที่ผูกไว้ (`BIKAM3`) พร้อมวงเงินเครดิต `(OD)` และฟอร์มเพิ่ม/แก้ไขแผนก
    - **Vendor Master (SSM140 — มาตรฐาน 4 แท็บ)**:
      1. `1. ข้อมูลผู้ขายและชื่อสำหรับพิมพ์เช็ค`
      2. `2. ข้อมูลสำหรับพิมพ์หนังสือรับรองหัก ณ ที่จ่าย ภ.ง.ด.`
      3. `3. ข้อมูลภาษี, บัญชีธนาคาร และอัตราภาษีหัก ณ ที่จ่าย`
      4. `4. เครดิตเทอมแผนก (x)`
    - **Item / Vehicle Master (SSM130 — มาตรฐาน 4 แท็บตาม SCRN03 / BIKPM1)**:
      1. `1. ข้อมูลทั่วไปและชื่อสินค้า`: รหัสสินค้า (`ITEMNO`), ประเภท (`ITEMTY`), ชื่อภาษาไทย 2 บรรทัด (`TNM1PM`, `TNM2PM`), ชื่อภาษาอังกฤษ 2 บรรทัด (`ENM1PM`, `ENM2PM`), คลังสินค้าเริ่มต้น (`DWHSPM`), ชื่อย่อ (`ABR1PM`), รหัสประกันภัย (`INSCPM`)
      2. `2. หน่วยนับและการแปลงหน่วย`: หน่วยนับขั้นที่ 1 ไทย/อังกฤษ (`UNT1PM`, `ENMUNT`), อัตราแปลงหน่วย (`CUNTPM`), หน่วยนับขั้นที่ 2 ไทย/อังกฤษ (`UNT2PM`, `ENMUN2`)
      3. `3. ราคาขายและต้นทุน`: ราคาขายขั้น 1 & 2 (`PRC1PM`, `PRC2PM`), ต้นทุนมาตรฐาน (`CSTMPM`), ต้นทุนเฉลี่ย (`AVGPPM`), ค่าคอมมิชชั่น (`COMMIS`), รหัสส่วนลด (`CDSPM1`)
      4. `4. หมวดหมู่และการควบคุมสต็อก`: หมวดหมู่สินค้า (`CLASPM`), หมวดหมู่ย่อย (`SCLAPM`), ซีรีส์ (`SERIPM`), ควบคุมสต็อก (`STKUPM`), ควบคุม Lot (`LOTUPM`), อายุสินค้า/เสื่อมสภาพ (`LDTUPM`, `LIFPM`), รูปแบบโครงรถ/กลุ่มรุ่น (เฉพาะยานพาหนะ: `FRMPM`, `MDLPM`)
- 🖱️ **มาตรฐานดับเบิลคลิกที่แถวเพื่อแก้ไข (Double-click Row to Edit)**:
  - ทุกตารางข้อมูลหลัก ต้องรองรับการดับเบิลคลิก (`onDoubleClick={() => handleEdit(row)}`) เพื่อเปิด Modal แก้ไขข้อมูลได้ทันที โดยมีข้อความกำกับ `(ดับเบิลคลิกที่แถวเพื่อแก้ไขข้อมูล)` ชัดเจน
- 🏷️ **Sub-table Item Count Badge บนหัวแท็บ**:
  - แท็บที่มีข้อมูลตารางลูกผูกอยู่ (Sub-table เช่น แผนกและเครดิตเทอม `BIKAM3` / `BIKYM3`) ต้องแสดง Badge จำนวนรายการจริงบนปุ่มแท็บเสมอ เช่น `3. เครดิตเทอมแผนก (5)` เพื่อให้ผู้ใช้ทราบทันทีว่ามีข้อมูลกี่รายการโดยไม่ต้องคลิกเข้าไปดู
- 📋 **การจัดการรายการย่อยในแท็บ Sub-table**:
  - ด้านบนเป็นตารางแสดงรายการย่อยพร้อมปุ่มแก้ไข (ไอคอนดินสอ) และปุ่มลบ (ไอคอนถังขยะสีแดง)
  - เมื่อคลิกแก้ไขรายการใด ให้ไฮไลต์แถวนั้นและดึงข้อมูลลงมาในฟอร์มด้านล่าง พร้อมเปลี่ยนปุ่มเป็น "บันทึกการแก้ไข" และมีปุ่ม "ยกเลิก"
  - ช่องตัวเลขวงเงิน/เครดิตเทอมต้องเป็นตัวเลขจริง (ไม่ใช่ placeholder) และทำ `onFocus={(e) => e.target.select()}`
  - มีปุ่มสลับสถานะ `Active` / `Inactive` ครบถ้วน

### 9. มาตรฐานโครงสร้างหน้าต่าง Popup Modal (Modal Architecture Standard — Fixed Header & Footer, Internal Scroll Only)
- 🚫 **ห้ามมี Outer Scrollbar ของตัว Popup ทั้งกล่องเด็ดขาด**:
  - ตัว Popup ต้องกำหนดโครงสร้างแบบ Fixed Flex Container (`max-h-[90vh] flex flex-col overflow-hidden`) พอดีหน้าจอเสมอ ป้องกันการเลื่อนหลุดเฟรม
- 📌 **ส่วนหัว (Header) และส่วนท้าย (Footer) ต้อง Fixed ตรึงแน่นตลอดเวลา**:
  - **Header**: ชื่อ Dialog, Toggle สถานะ Active/Inactive, และแท็บเมนู ต้องอยู่คงที่ด้านบนสุด (`shrink-0`)
  - **Footer**: ปุ่มการดำเนินการหลัก เช่น `ยกเลิก (F12)` และ `บันทึกข้อมูลหลัก (Enter)` ต้องติดตรึงอยู่ด้านล่างสุดเสมอ (`shrink-0`) ไม่มีการเลื่อนหนีหรือโดนดันตกจอ
- 📜 **Scrollbar ต้องอยู่เฉพาะ "ท่อนกลาง" เท่านั้น (Internal Table Scroll)**:
  - ในแท็บที่มีตารางลูก (Sub-table เช่น ตารางแผนกและเครดิตเทอม `BIKYM3` / `BIKAM3`) ให้กำหนดความสูงของตารางและ Scroll ภายในตารางเท่านั้น (`max-h-[190px] overflow-y-auto` พร้อม Sticky Table Header)
- 👁️ **ฟอร์มย่อยและปุ่มบันทึกย่อยต้องมองเห็นครบถ้วนตลอดเวลา**:
  - ฟอร์มเพิ่ม/แก้ไขรายการย่อย (เช่น "เพิ่มแผนกใหม่ให้เจ้าหนี้/ลูกหนี้") พร้อมปุ่ม "บันทึกเพิ่มแผนก (Enter)" ต้องวางอยู่ใต้ตารางและมองเห็นได้ทันทีในสายตา โดยไม่ต้อง Scroll หน้าต่าง Popup ป้องกันผู้ใช้สับสนและมองไม่เห็นว่ามีปุ่มและฟอร์มอยู่ด้านล่าง

### 10. มาตรฐานตำแหน่งปุ่ม ออก (F3) ทุกโปรแกรม (Global AS/400 Navigation & Function Key Standard — SSM110 Blueprint)
- 🏛️ **ยึดหน้าจอ SSM110 เป็นพิมพ์เขียว (Gold Standard Blueprint)**:
  - ทุกหน้าจอโปรแกรมของทั้ง 18–20 ระบบ ต้องมีแถบ Footer Bar ติดด้านล่างของหน้าจอเสมอ
- 📍 **ปุ่ม `ออก (F3)` ต้องวางอยู่ที่มุมล่างขวาสุดเสมอ**:
  - ด้านซ้ายของ Footer Bar: จัดวางข้อมูลการแบ่งหน้า (Pagination: `แสดงหน้า x จากทั้งหมด y หน้า` และปุ่ม `ก่อนหน้า / ถัดไป`) หรือ Function Action Buttons
  - **ด้านขวาสุดของ Footer Bar: ต้องเป็นปุ่ม `ออก (F3)` เสมอ**
- 🚫 **ห้ามใส่ปุ่ม `<- กลับ` ที่มุมซ้ายบนของ Header เด็ดขาด**:
  - ห้ามวางปุ่ม `<- กลับ` ลอยอยู่ที่มุมซ้ายบนของหน้าจอ ให้ใช้ปุ่ม `ออก (F3)` ที่มุมล่างขวาเป็นมาตรฐานหนึ่งเดียวทั่วทั้งระบบ
- ⌨️ **ต้องรองรับทั้งการคลิกเมาส์และกดแป้นพิมพ์ `F3` (Keyboard Listener)**:
  - เมื่อผู้ใช้กดปุ่ม F3 บนคีย์บอร์ด ระบบจะต้องสั่งปิด Modal หรือนำผู้ใช้ย้อนกลับไปยังหน้าจอหลัก/เมนูก่อนหน้าทันทีตามพฤติกรรมดั้งเดิมของ AS/400

### 11. มาตรฐานตารางข้อมูลหลัก ห้ามมีคอลัมน์ "การดำเนินการ" (ไอคอนดินสอ/ถังขยะ) บนแถวตาราง (Master Data Table Standard — No Row Action Column & No Hard Delete)
- 🚫 **ห้ามมีคอลัมน์ "การดำเนินการ" (Actions) ที่ใส่ปุ่มไอคอนดินสอ (Pencil) และถังขยะ (Trash) ในแถวตารางข้อมูลหลักเด็ดขาด**:
  - **ปุ่มดินสอซ้ำซ้อน (Redundant Edit Icon)**: การเข้าสู่โหมดแก้ไขข้อมูลใช้การ **ดับเบิลคลิกที่แถว (`Double-click Row to Edit`)** หรือปุ่ม แก้ไข (F5) เมื่อเลือกแถวอยู่แล้ว การใส่ปุ่มดินสอในทุกแถวจึงซ้ำซ้อน รกสายตา และเบียดบังพื้นที่ตารางโดยไม่จำเป็น
  - **ปุ่มถังขยะเสี่ยงอันตรายต่อฐานข้อมูล (High Risk of Hard Delete)**: ข้อมูลหลัก (Master Data เช่น สินค้า, เจ้าหนี้, ลูกค้า, ผังบัญชี) ห้ามลบออกจากฐานข้อมูลแบบ Hard Delete เด็ดขาด เพราะจะทำให้ประวัติธุรกรรมย้อนหลังและ Foreign Keys เสียหาย โดยระบบ AS/400 ทุกระบบมีมาตรฐานการควบคุมด้วยสถานะ **Active / Inactive** อยู่แล้ว
  - **การระงับการใช้งาน**: หากไม่ต้องการใช้ข้อมูลรายการใด ให้ผู้ใช้ดับเบิลคลิกเข้าไปสลับสถานะเป็น `Inactive` ในฟอร์มแก้ไขแทน ห้ามมีปุ่มลบ/ถังขยะบนแถวตารางในทุกโปรแกรม
  - **ตารางต้องสะอาด สบายตา สไตล์ AS/400 Subfile**: แสดงเฉพาะคอลัมน์ข้อมูลสำคัญ พร้อมข้อความกำกับ `(ดับเบิลคลิกที่แถวเพื่อแก้ไขข้อมูล)` เหนือตารางเสมอ

### 12. มาตรฐานการจำกัดความสูงตารางไม่ให้ล้นหน้าจอและการแบ่งหน้า 10 แถวต่อหน้า (Table Viewport Bounding, 10-Row Pagination & Inner Scrollbar Standard)
- 📄 **กำหนดขนาดหน้าเริ่มต้นเป็น 10 แถวต่อหน้า (Default 10 Rows per Page)**:
  - ตารางข้อมูลและ Subfile ทุกหน้าจอ (รวมถึง APM130, APM120, APM110, SSM, GL ฯลฯ) ต้องกำหนดจำนวนรายการเริ่มต้นเป็น **10 แถวต่อหน้า (`pageSize = 10`)** เสมอ เพื่อให้ความสูงรวมของตารางพอดีกับความสูงของ Viewport หน้าจอทั่วไป (ความสูง 750px - 900px)
- 🔒 **จำกัดความสูงของตารางให้อยู่ในพื้นที่หน้าจอ (Bounded Viewport Container — No Screen Overflow)**:
  - **ห้ามตารางยาวเกินขอบล่างของหน้าจอเด็ดขาด**: พื้นที่ของตารางต้องถูกจำกัดความสูงด้วย `max-h-[calc(100vh-380px)]` ถึง `max-h-[calc(100vh-390px)]` (หรือ Flexbox `flex-1 min-h-0` ตามความสูงของ Header และ Filter) เพื่อให้ส่วนประกอบทั้งหมด (Header, Filter Bar, ตาราง 10 รายการ, และ Pagination Bar) มองเห็นได้ครบในหน้าจอเดียวโดยไม่ต้องเลื่อนหน้าเว็บทั้งหน้าลงไป
  - **แถบ Sticky Footer Bar ต้องไม่บังข้อมูล**: หน้าจอต้องมีระยะเว้นด้านล่าง (`pb-16` หรือ `pb-20`) เพื่อให้แถบปุ่ม Sticky Footer Bar ด้านล่างไม่ทับซ้อนหรือบดบังแถวสุดท้ายและแถบควบคุมการเปลี่ยนหน้า (Pagination Bar) โดย Pagination Bar ต้องอยู่สูงกว่าขอบบนของ Sticky Footer อย่างน้อย 10-20px เสมอ
- 📜 **มีสกรอลบาร์ภายในกล่องตารางเมื่อข้อมูลยาวเกิน (Inner Scrollbar with Sticky Table Header)**:
  - กรณีที่มีข้อมูลหรือความสูงแถวเกินพื้นที่ที่จำกัด ตัวกล่องแสดงข้อมูลตารางต้องเปิดใช้งาน `overflow-y-auto` โดยอัตโนมัติ เพื่อให้ผู้ใช้สามารถเลื่อน (Scroll) ดูแถวข้อมูลที่อยู่ด้านล่างได้ภายในกล่องตาราง
  - ส่วนหัวคอลัมน์ของตาราง (`TableHeader`) ต้องเป็นแบบตรึง (`sticky top-0 bg-slate-100 dark:bg-slate-800 z-10`) ตลอดการเลื่อน เพื่อให้ผู้ใช้ทราบหัวข้อคอลัมน์อยู่เสมอ
- 🔢 **แถบแสดงจำนวนรายการและปุ่มเปลี่ยนหน้า (Pagination Bar) ต้องมองเห็นได้ 100%**:
  - แถบควบคุม `แสดง X ถึง Y จากทั้งหมด Z รายการ` พร้อมปุ่ม `ก่อนหน้า` และ `ถัดไป` ต้องอยู่ติดขอบล่างของกล่องตาราง และต้องลอยเด่นอยู่เหนือแถบ Sticky Footer Bar ด้านล่างเสมอ สามารถคลิกเปลี่ยนหน้าได้อย่างสะดวกตลอดเวลา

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

- **Frontend:** Next.js 16 (App Router), TypeScript, Tailwind CSS, Shadcn/ui
- **Backend:** Python 3.12+, FastAPI, SQLAlchemy 2.0+, Alembic
- **Database:** PostgreSQL 16+ (schema `iszdta` บน `72.61.148.36:5432/opsoft_db`)
- **Reporting:** Pandas, OpenPyXL (Excel), ReportLab (PDF)
- **Package Managers:** `npm` (Frontend — อ้างอิง `package-lock.json`), `poetry` (Backend)

### 🌐 สภาพแวดล้อมระบบจริง (Production & Cloud Infrastructure)
- **URL ระบบจริง**: `https://opensoft.aimar.cloud`
- **Coolify Host**: `72.61.148.36` (Application ID: `9`)
- **Database**: PostgreSQL `72.61.148.36:5432/opsoft_db` (schema `iszdta`)
- **Docker Containers**: `opensoft-frontend-...` (Port 3000), `opensoft-backend-...` (Port 8000)
- **การทดสอบก่อนส่งมอบ**:
  - Frontend: รัน `npm run build` ในโฟลเดอร์ `frontend/` เพื่อตรวจ TypeScript & Turbopack
  - Backend: รัน `poetry run python -c "import app.api.xxx"` ในโฟลเดอร์ `backend/`
- **การ Deploy**: Push โค้ดขึ้น branch `main` แล้ว Trigger deployment บน Coolify ผ่าน Artisan command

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
   - **ช่องตัวเลขในโหมดเพิ่มใหม่ต้องเป็นค่าว่าง**: ห้ามใส่ placeholder `"0.00"` หรือ `"0"` หลอกตา เพื่อไม่ให้ผู้ใช้เข้าใจผิดว่ามีข้อมูลแล้ว และเมื่อมีค่าให้รองรับ onFocus select (`onFocus={(e) => e.target.select()}`) เพื่อคลิกพิมพ์ทับได้ทันที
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

---

## 📐 กฎมาตรฐาน UI Layout ทุกหน้าจอโปรแกรม (Screen-Fit & Pinned Footer Action Bar Rule)

> 🚨 **กฎเหล็กการแสดงผลหน้าจอโปรแกรม (Detail / Table / Subfile / Report) — ต้องเป็นมาตรฐานเดียวกันทุกโปรแกรมทั้งระบบ**
> **ยึดหน้าจอ SSM111 เป็นต้นแบบอ้างอิงมาตรฐานสูงสุด (Gold Standard)**

1. **Zero External Scroll (ความสูงพอดีหน้าจอ 100% เสมอ)**:
   - ทุกหน้าจอโปรแกรมที่ทำงานอยู่ภายใน Dashboard Layout ต้องใช้คอนเทนเนอร์หลักเป็น:
     `className="flex flex-col h-full bg-background overflow-hidden"`
   - ห้ามใช้ `h-[calc(...)]` หรือ `space-y-4` แบบไม่กำหนด `h-full` ซึ่งทำให้คอนเทนต์ยืดเกินความสูงของหน้าจอเด็ดขาด
   - หน้าจอต้องไม่มี Scrollbar ภายนอก (ห้ามเกิด Window/Body Scroll)

2. **Pinned Action Bar & Pagination (แถบปุ่มล่างและเปลี่ยนหน้าต้องตรึงติดขอบล่างเสมอ)**:
   - แถบปุ่ม Action Buttons / Function Keys (เช่น `เพิ่ม (F1)`, `แก้ไข (F5)`, `ลบ`, `พิมพ์เอกสาร (PDF)`, `ส่งออก Excel`, `ออก (F3)`) และตัวเปลี่ยนหน้า (Pagination) ต้องอยู่ล่างสุดเสมอ
   - ต้องกำหนดคลาส `shrink-0 border-t bg-muted/5 mt-auto` ให้กับคอนเทนเนอร์ส่วนล่าง
   - **ห้ามปล่อยให้ปุ่มด้านล่างหลุด/หล่นตกขอบจอเด็ดขาด** ผู้ใช้ต้องมองเห็นและคลิกปุ่มด้านล่างได้ทันทีโดยไม่ต้องเลื่อนหน้าจอ

3. **Ctrl + / Ctrl - Zoom Resilience (ทนทานต่อการย่อ/ขยายหน้าจอ)**:
   - ไม่ว่าผู้ใช้งานจะกด `Ctrl +` (ขยายการแสดงผล) หรือ `Ctrl -` (ย่อการแสดงผล) แถบปุ่มล่างต้องยังคงปรากฏและตรึงอยู่ที่ขอบล่างเสมอ
   - ส่วนที่จะต้องยืดหดและรองรับแรงขยายคือ **ตารางข้อมูล (Table / Subfile)** ตรงกลางเท่านั้น

4. **Internal Table Scroll (ตารางเลื่อน Scroll ภายในเท่านั้น)**:
   - คอนเทนเนอร์ของตารางข้อมูลต้องใช้ `className="flex-1 min-h-0 overflow-auto"` เสมอ
   - ส่วนหัวของตารางต้องมี `sticky top-0 bg-muted/90 backdrop-blur-sm z-10 border-b` เสมอ เพื่อให้หัวคอลัมน์ตรึงอยู่ด้านบนขณะเลื่อนดูแถวข้อมูล

5. **Compact Header & Metrics (ส่วนหัวและแถบสรุปต้องกะทัดรัด)**:
   - ส่วนหัวโปรแกรม (Header) ต้องใช้ `shrink-0` แสดงรหัสโปรแกรม, ชื่อภาษาไทย, ฟิลด์ค้นหา, และปุ่มรีเฟรช ในแถวเดียวที่กระชับ
   - แถบสรุปตัวเลข (Metrics / Physical File) ต้องออกแบบเป็นแถบแนวนอนกะทัดรัด (`shrink-0 px-4 py-1.5`) ห้ามใช้การ์ดขนาดใหญ่ที่กินพื้นที่แนวตั้งเกินไป

---

### ตัวอย่าง Component มาตรฐาน (Standard Screen-Fit Template)
```tsx
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Search, RefreshCw, Plus, Pencil, Trash2, ArrowLeft, ChevronLeft, ChevronRight } from "lucide-react"

// โครงสร้างมาตรฐานแบบพอดีหน้าจอ 100% (เหมือน SSM111)
export default function StandardProgramPage() {
  return (
    <div className="flex flex-col h-full bg-background overflow-hidden">
      {/* 1. ส่วนหัวโปรแกรม — Compact Header (shrink-0) */}
      <div className="border-b bg-card px-4 py-2 shrink-0">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="font-mono text-xs font-bold text-foreground tracking-wide shrink-0">XXX110</span>
            <div className="h-4 w-px bg-border shrink-0" />
            <h1 className="text-xs font-semibold text-foreground truncate">ชื่อโปรแกรมภาษาไทย</h1>
            <span className="text-[10px] text-muted-foreground hidden sm:inline">(Program English Title)</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <div className="relative">
              <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
              <Input placeholder="ค้นหาข้อมูล..." className="pl-8 h-7 text-xs w-48" />
            </div>
            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={refresh}>
              <RefreshCw className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </div>

      {/* 2. แถบสรุปตัวเลข/สถิติแบบย่อ (shrink-0 ถ้ามี) */}
      <div className="px-4 py-1 bg-muted/20 border-b flex items-center justify-between text-xs shrink-0">
        <span className="text-[11px] text-muted-foreground">ตาราง AS/400: iszdta.TABLE</span>
        <span className="font-mono font-bold text-rose-600">ยอดรวม: 1,000,000.00 บาท</span>
      </div>

      {/* 3. ตารางข้อมูล Subfile — ยืดหดเต็มพื้นที่และ Scroll ภายใน (flex-1 min-h-0 overflow-auto) */}
      <div className="flex-1 min-h-0 overflow-auto">
        <Table className="min-w-full">
          <TableHeader className="sticky top-0 bg-muted/90 backdrop-blur-sm z-10 border-b">
            <TableRow className="border-b hover:bg-transparent">
              <TableHead className="w-8 font-semibold text-[11px] text-center"></TableHead>
              <TableHead className="font-semibold text-[11px]">รหัส</TableHead>
              <TableHead className="font-semibold text-[11px]">รายละเอียด</TableHead>
              <TableHead className="text-right font-semibold text-[11px]">จำนวนเงิน</TableHead>
              <TableHead className="text-center font-semibold text-[11px]">สถานะ</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id} className="cursor-pointer hover:bg-muted/40 transition-colors border-b text-xs">
                <TableCell className="text-center font-mono text-[11px] py-1 px-2 text-muted-foreground">▶</TableCell>
                <TableCell className="font-mono text-xs py-1.5">{row.code}</TableCell>
                <TableCell className="text-xs py-1.5">{row.name}</TableCell>
                <TableCell className="font-mono text-right text-xs py-1.5 font-semibold text-rose-600">{fmtAmt(row.amount)}</TableCell>
                <TableCell className="text-center py-1.5">
                  <Badge variant="active" className="text-[9px] px-1 py-0 h-4">Active</Badge>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* 4. แถบปุ่ม Function Keys และเปลี่ยนหน้า — ตรึงติดขอบล่างเสมอ (shrink-0 border-t bg-muted/5) */}
      <div className="border-t bg-muted/5 shrink-0">
        {/* แถบตัวเปลี่ยนหน้า (Pagination) */}
        <div className="flex items-center justify-between px-3 py-1 border-b border-border/40">
          <span className="text-[10px] text-muted-foreground">แสดง 15 จาก 1,000 รายการ</span>
          <div className="flex items-center gap-1">
            <Button variant="outline" size="icon" className="h-5 w-5"><ChevronLeft className="h-3 w-3" /></Button>
            <span className="text-[10px] text-muted-foreground px-1 font-mono">1 / 67</span>
            <Button variant="outline" size="icon" className="h-5 w-5"><ChevronRight className="h-3 w-3" /></Button>
          </div>
        </div>

        {/* แถบปุ่มฟังก์ชัน (Function Keys) */}
        <div className="flex items-center gap-2 px-3 py-2">
          <Button size="sm" className="h-7 text-[11px]" onClick={openAdd}>
            <Plus className="mr-1 h-3 w-3" />เพิ่ม (F1)
          </Button>
          <Button variant="outline" size="sm" className="h-7 text-[11px]" onClick={openEdit} disabled={!selected}>
            <Pencil className="mr-1 h-3 w-3" />แก้ไข (F5)
          </Button>
          <Button variant="outline" size="sm" className="h-7 text-[11px] text-destructive border-destructive/30 hover:bg-destructive/10" onClick={openDelete} disabled={!selected}>
            <Trash2 className="mr-1 h-3 w-3" />ลบ
          </Button>
          <div className="flex-1" />
          <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => router.back()}>
            <ArrowLeft className="mr-1 h-3 w-3" />ออก (F3)
          </Button>
        </div>
      </div>
    </div>
  )
}
```
