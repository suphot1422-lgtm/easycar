---
name: as400-to-web-migration
description: แนวทางการแปลงโปรแกรม AS/400 (DSPF/RPG) มาเป็น Modern Web Application (Next.js + FastAPI + PostgreSQL) เพื่อรักษา User Experience ดั้งเดิม
---

# คู่มือและทักษะการแปลงระบบ AS/400 มาเป็น Web Application

เอกสารฉบับนี้สรุปองค์ประกอบสำคัญ ขั้นตอนการพัฒนา และแนวทางปฏิบัติอย่างละเอียด เพื่อให้ AI Agent สามารถดำเนินงานแปลงระบบบัญชีและการผลิตเดิมบน **IBM AS/400 (iSeries)** มาเป็นเว็บแอปพลิเคชันยุคใหม่ (Next.js + FastAPI + PostgreSQL) ได้อย่างสมบูรณ์ ถูกต้อง และแม่นยำ โดยไม่ต้องรอคำสั่งจากผู้ใช้ในทุกขั้นตอน

---

## 🧩 1. การจับคู่สถาปัตยกรรม (Architecture Mapping)

ในการแปลงโปรแกรม AS/400 แต่ละหน้าจอ ให้แปลงองค์ประกอบดั้งเดิมตามตารางนี้อย่างเคร่งครัด:

```mermaid
graph TD
    subgraph AS/400 (Source)
        DSPF[Display File: Screen Format / Subfile]
        RPG[RPG Program: Calculation & Validation Logic]
        PF[Physical File: DB Table Definition]
    end
    subgraph Web App (Destination)
        NextJS[Next.js Client: Page & Form Dialogs]
        FastAPI[FastAPI: Pydantic Validation & Services]
        PG[PostgreSQL: iszdta Schema Table]
    end
    DSPF -->|UI Layout & Shortcuts| NextJS
    RPG -->|Business Logic| FastAPI
    PF -->|Schema Mapping| PG
```

### 1.1 UI & UX Mapping (DSPF -> Next.js 15+)
1.  **Subfile Control (SFLCTL) -> Search & Filter Header**
    *   ใช้สำหรับแสดงตัวกรองข้อมูลส่วนหัว เช่น รหัสบริษัท (Company), สาขา (Branch), ปี พ.ศ. (Year) และช่องค้นหาหลัก (Search Input)
2.  **Subfile (SFL) -> Data Grid / Table**
    *   แสดงรายการข้อมูลในรูปแบบตาราง `<Table>` ของ Shadcn/ui
    *   **กฎเหล็ก:** คอลัมน์และลำดับคอลัมน์ต้องตรงตามฟิลด์ใน Subfile ของ DSPF (เรียงจากซ้ายไปขวา) และต้องมี Sticky Header เสมอ
3.  **Screen Record Format -> Dialogs / Modals (Form Editor)**
    *   เมื่อกดเพิ่ม (F1) หรือแก้ไข (F5) ให้เปิดกล่องโต้ตอบ (Dialog) ขนาดพอเหมาะ (`max-w-md` หรือ `max-w-4xl` สำหรับตารางหลายเดือน) เพื่อจัดการข้อมูล
    *   ห้ามทำหน้าแยกเดี่ยว (Separate Page) หากต้นฉบับเป็นแค่หน้าจอกรอบอินพุตย่อย
4.  **Function Keys -> Keyboard Shortcut Listeners**
    *   ต้องติดตั้งเครื่องมือดักจับปุ่มกดบนหน้าต่างเบราว์เซอร์ (`window.addEventListener("keydown", ...)`) เสมอ:
        *   **F1:** เพิ่มรายการใหม่ (Add)
        *   **F3:** ย้อนกลับ/ออกจากโปรแกรม (Exit) -> ลิงก์กลับหน้าแรกโมดูล
        *   **F5:** แก้ไขรายการที่เลือก (Edit) หรือ Refresh ข้อมูลหากไม่มีการเลือกแถว
        *   **F12 / Escape:** ยกเลิกการป้อนข้อมูลและปิด Dialog (Cancel)
        *   **Enter (ใน Dialog):** บันทึกข้อมูล (Submit Form)
    *   **ข้อควรระวัง:** ต้องใช้ `e.preventDefault()` ทุกครั้งเพื่อป้องกันปุ่มลัดทำงานซ้ำซ้อนกับเบราว์เซอร์ (เช่น F3 ค้นหาของ Chrome, F5 รีเฟรชหน้าจอ)

---

## 🗄️ 2. การแปลงระบบฐานข้อมูล (Physical Files -> PostgreSQL `iszdta`)

### 2.1 โครงสร้างตาราง (Table Schema)
*   **ชื่อตารางและคอลัมน์:** ต้องใช้อักษรตัวใหญ่ (Uppercase) ตรงตามตารางจริงใน AS/400 (เช่น `BIKBG1`, `BIKCM1`, `STSBG1`, `CMPBG1`)
*   **ชนิดข้อมูล (Data Types):**
    *   `CHAR(N)` -> `String(N)` ใน SQLAlchemy และจำกัดความยาวสูงสุด (Max Length)
    *   `DECIMAL(P, S)` หรือ `ZONED`/`PACKED` -> `Float` หรือ `Integer` (ถ้า Scale = 0) ใน PostgreSQL
*   **คีย์หลัก (Primary Keys):** ต้องตรวจสอบจาก JSON Schema เสมอ หากเป็น Composite Key (เช่น `CMPBG1` + `BRNBG1` + `PRDBG1`) ต้องกำหนด `primary_key=True` ให้กับทุกคอลัมน์เหล่านั้นใน SQLAlchemy model ห้ามสร้างฟิลด์ `id` แบบ Autoincrement เพิ่มเองเด็ดขาดหากไม่มีในต้นฉบับ
*   **Virtual Fields (เช่น ฟิลด์ ปี พ.ศ.):**
    *   หากบางตารางไม่มีคอลัมน์ปี (เช่น `BIKBG1`/`BIKBG2`) แต่ระบบต้องการรองรับการกรองตามปี ให้ใช้วิธีทำ **Virtual Field / Hybrid Property** บน SQLAlchemy Model เพื่อคืนค่าคงที่ (เช่น `2568` หรืออิงตามพารามิเตอร์ระบบ) เพื่อป้องกันการปรับเปลี่ยนสคีมาฐานข้อมูลจริง

### 2.2 การดึงข้อมูลและทำความสะอาดข้อมูล (Data Fetching & Trimming)
*   **Strip Whitespace:** ข้อมูลประเภท `CHAR` จาก AS/400 มักจะมีการเติมช่องว่างต่อท้าย (Padding) ให้ทำการ `.strip()` ในฝั่ง Backend ก่อนส่งออกไป หรือใช้ `@orm_decorator` เพื่อป้องกันพื้นที่ว่างเกินบนหน้าเว็บ

---

## 🧠 3. การแปลงตรรกะโปรแกรม (RPG Calculations -> FastAPI Services)

ในการแกะไฟล์โปรแกรม RPG (เช่น `.rpg` หรือข้อมูลในตาราง `.csv` ของโค้ดต้นฉบับ) ให้แปลงคำสั่งควบคุมฐานข้อมูลดั้งเดิมเป็น Python APIs ตามแนวทางนี้:

### 3.1 การแมปคำสั่งจัดการข้อมูล (Data Manipulation Command Mapping)

| คำสั่ง RPG | ความหมาย | ตรรกะ Python (SQLAlchemy) |
| :--- | :--- | :--- |
| **`KLIST` / `KFLD`** | กำหนดคีย์ในการค้นหา | การส่งค่าพารามิเตอร์แบบ Composite Key หรือ Filter Query |
| **`CHAIN` [Table]** | ค้นหาข้อมูลตามคีย์ (ตรงๆ) | `db.get(Model, (key1, key2, ...))` หรือ `db.query(Model).filter_by(...).first()` |
| **`*IN51` (หลัง Chain)** | ตัวบ่งชี้ความผิดพลาด (51 = ไม่พบข้อมูล) | `if record is None:` (แสดงว่าไม่พบข้อมูล สามารถทำโหมดสร้างใหม่ได้) |
| **`WRITE` [Record]** | เพิ่มข้อมูลใหม่ลงตาราง | `db.add(new_record)` -> `db.commit()` |
| **`UPDAT` [Record]** | ปรับปรุงข้อมูลเดิม | แก้ไขฟิลด์ในอ็อบเจกต์ -> `db.commit()` |
| **`DELET` [Record]** | ลบข้อมูล | `db.delete(record)` -> `db.commit()` |
| **`SETLL` + `READE`** | ตั้งต้นและอ่านวนลูปกลุ่มข้อมูล | `db.query(Model).filter(...).offset(...).limit(...).all()` (ทำ Pagination) |

### 3.2 ระบบข้อความแจ้งเตือนความผิดพลาด (Error Handling & Inline Soft-Red Alert Banner Standard)
*   ในโค้ด RPG มักพบการเซต Indicator และรหัสข้อความข้อผิดพลาด เช่น `MOVE '0017' MSG#`
*   ให้ตรวจสอบความหมายของรหัสข้อความจากไฟล์ `all_main_codes_details.txt` หรือ `document_text.txt` หรือโฟลเดอร์ข้อความระบบ เพื่อแปลงเป็นข้อความภาษาไทยที่ชัดเจน เช่น:
    *   `0017` -> รหัสซ้ำในระบบ หรือข้อมูลไม่ถูกต้อง
    *   `0139` -> ตัวเลขไม่ถูกต้อง หรือไม่อยู่ในเงื่อนไข
*   ส่งกลับฝั่ง Frontend ในรูปแบบ HTTP 400 Bad Request พร้อมระบุรายละเอียดข้อผิดพลาดที่เข้าใจง่ายในภาษาไทย (ห้ามแสดงคำว่า `AS/400`, `'as400'`, หรือชื่อตารางเทคนิค เช่น `(BIKYM1)`, `BIKVM1` ในข้อความที่แสดงต่อผู้ใช้เด็ดขาด)
*   **มาตรฐานการแสดงผลฝั่ง Frontend (Inline Soft-Red Alert Banner — ห้ามใช้ Browser `alert()`)**:
    *   🚫 **ห้ามใช้ `window.alert(...)` หรือ `alert(...)` ของบราวเซอร์ (`opensoft.aimar.cloud says ...`) เด็ดขาด**
    *   ✅ ให้แสดงเป็นแถบคำเตือนสีแดงอ่อนภายในฟอร์ม (วางไว้ด้านล่างของการ์ด `1. ข้อมูลหัวเอกสาร...`):
        ```tsx
        <div className="mt-1.5 rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{errorMessage}</span>
        </div>
        ```

---

## 📋 4. ขั้นตอนการดำเนินงานอย่างเป็นระบบ (Standard Implementation Workflow)

เพื่อไม่ให้ต้องคอยถามรายละเอียดจากผู้ใช้ ให้ AI Agent ทำตามเช็คลิสต์ด้านล่างนี้ทุกครั้งเมื่อได้รับคำสั่งสร้างหรือปรับปรุงโปรแกรม:

```
[ ] ขั้นที่ 1: ตรวจสอบข้อมูลอ้างอิง AS/400 ให้ครบ 100% โดยไม่โดนตัด <truncated> (5-Part Blueprint Research)
    - [ ] 1.1 อ่านไฟล์ CL และ DSPF ให้จบก่อน:
          รัน `python3 scripts/inspect_as400_program.py <PROGRAM_CODE> --dspf` เพื่อดึงทุก Record Format (`SCRN01`..`SCRN09`, `SFL*`, `CTL*`), ทุกช่องกรอก (`B`/`O`), ปุ่ม `F-Key`, และการจับคู่ตัวแปรหน้าจอเข้ากับคอลัมน์ (`RPG Map`) โดยตัดบรรทัดคอมเมนต์ `A*` ทิ้ง
    - [ ] 1.2 ดึง F-Spec, KLIST/KFLD ทุกตัว และสารบัญ BEGSR ทั้งหมด (`#01..#N`):
          รัน `python3 scripts/inspect_as400_program.py <PROGRAM_CODE> --toc` เพื่ออ่านตารางใน `F-Spec`, เงื่อนไขคีย์ค้นหา `KLIST`/`KFLD` ทุกตัว, และสารบัญ Subroutine (`BEGSR`..`ENDSR`) ตั้งแต่อันที่ `#01` ถึง `#N` พร้อมเลขบรรทัด
    - [ ] 1.3 แบ่งอ่านเนื้อในของทุก Subroutine ตาม 5 กลุ่มหน้าที่ (ห้ามอ่านรวดเดียวจนโดน `<truncated>`):
          - Group 1 (`--group 1` — คุมการไหลของหน้าจอ `MAIN`, `R001`–`R011`, `RTN001`–`RTN009`)
          - Group 2 (`--group 2` — ตรวจสอบเงื่อนไขและดัก Error `CHK*`, `EDIT*`, `MSG#`)
          - Group 3 (`--group 3` — ดึงข้อมูล แสดงผล คำนวณ และค้นหา F4 `DSP*`, `SFL*`, `CAL*`, `SCH*`)
          - Group 4 (`--group 4` — บันทึก แก้ไข และรันเลขเอกสาร `UPD*`, `ADD*`, `GEN*`, `WRT*`) *หาก Subroutine ใดยาวมากให้ซอยอ่านด้วย `--range` หรือ `--lines <START>-<END>`*
          - Group 5 (`--group 5` — ยกเลิก ลบ และคืนค่า `RTN*`, `RET*`, `CEL*`, `FLG*`, `DEL*`)
    - [ ] 1.4 ทำตารางเช็คลิสต์ทวนสอบ (Checklist 100%) ก่อนเริ่มเขียนโค้ดเว็บ:
          ยืนยันว่าอ่านครบ `N/N Subroutines` แล้ว, ระบุจำนวนหน้าจอและฟิลด์ทั้งหมด, สรุปตารางและสูตรคำนวณที่ใช้ในตอนค้นหา/บันทึก/แก้ไข/ยกเลิก และตรวจสอบโครงสร้างตารางจริงใน PostgreSQL `iszdta`

[ ] ขั้นที่ 2: ตรวจสอบคำภาษาไทยและรหัสระบบ (Localization)
    - [ ] ค้นหาคำอธิบายฟิลด์ภาษาไทยจาก `document_text.txt`
    - [ ] ค้นหาตัวย่อของโมดูลหรือรหัสระบบจาก `all_main_codes_details.txt`

[ ] ขั้นที่ 3: ออกแบบและพัฒนา REST APIs (FastAPI)
    - [ ] สร้าง/ตรวจสอบ SQLAlchemy Model โดยใช้สคีมา `iszdta` และฟิลด์ภาษาอังกฤษตัวใหญ่
    - [ ] สร้าง Pydantic Schemas สำหรับ Create, Update, Response และ ListResponse
    - [ ] พัฒนา Router Endpoint ให้ครบตาม CRUD Flow ดั้งเดิมของ AS/400
    - [ ] เขียน unit test สคริปต์ในโฟลเดอร์ `/scratch` และรันตรวจสอบผล

[ ] ขั้นที่ 4: ออกแบบหน้าจอเว็บ (Next.js Client Components)
    - [ ] **บังคับวาง `[Label] [Input]` ในบรรทัดเดียวกัน (Inline Horizontal 100%):** ทุกฟอร์มเอกสารและแถบตัวกรองต้องใช้ `grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center` คู่กับ `flex items-center gap-2 min-w-0` และความสูง **`h-7`** ทั้งหมด (`<Input>`, `<select>`, `AS400DatePicker`, ปุ่ม F4) **ห้ามใช้ `<label className="block mb-1">` แยกบรรทัดบน-ล่างและห้ามใช้ `h-8` เด็ดขาด**
    - [ ] สร้าง UI ที่มี Table เรียงคอลัมน์ตาม DSPF Subfile เป๊ะๆ
    - [ ] ออกแบบหน้ากรอกข้อมูลในรูป Dialog / Modal โดยไม่มีการเพิ่มปุ่มหรือฟิลด์ที่นอกเหนือจาก AS/400
    - [ ] ติดตั้งแป้นพิมพ์ลัด F1, F3, F5, F12, Enter
    - [ ] ตรวจสอบว่าตัวเลขเงินมีการจัดรูปแบบ (Thousand Separator, ทศนิยม) ขวาชิดขวา อักษร Monospace

[ ] ขั้นที่ 5: ทดสอบการทำงานของระบบ (Self-Verification)
    - [ ] สั่งเปิดเบราว์เซอร์ย่อยเพื่อกดทดสอบ เพิ่ม, แก้ไข, กรองข้อมูล, ลบ
    - [ ] ตรวจสอบว่าคีย์บอร์ดลัดทำงานได้โดยไม่ต้องจับเมาส์
    - [ ] จัดเก็บบันทึกผลลัพธ์และรูปภาพหลักฐานการตรวจสอบไว้ใน `walkthrough.md`
```

---

## 🎨 5. ข้อพึงระวังและข้อห้ามอย่างเด็ดขาด (Developer Constraints)

> [!CAUTION]
> **1. ห้ามเขียนข้อมูลกลับไปยังระบบ AS/400 จริง (192.168.2.11) เด็ดขาด**
> ฐานข้อมูล AS/400 เป็นแบบ **Read-Only** ใช้เพื่อแกะตรรกะและโครงสร้างข้อมูลเท่านั้น งานเขียนทั้งหมดต้องทำบน **PostgreSQL**
> 
> **2. ห้ามใช้ตารางใน `public` schema เด็ดขาด**
> ตาราง 17 ตารางใน `public` เช่น `setup_vendors`, `setup_customers` เป็นตารางเก่าที่ถูกยกเลิกแล้ว การอ่านและบันทึกข้อมูลหลักต้องใช้ schema **`iszdta`** (เช่น `iszdta.BIKBG1`) เท่านั้น
> 
> **3. ห้ามเพิ่มอินเตอร์เฟส ฟิลด์ หรือส่วนประกอบที่ไม่มีใน AS/400**
> ทุกหน้าต่าง ปุ่ม แท็บ หรือช่องอินพุต ต้องตรงตามหน้าจอสีดำของเดิม ห้ามคิดและเพิ่มฟังก์ชันการทำงานใหม่ๆ เองเด็ดขาดโดยไม่ได้รับอนุมัติจากผู้ใช้ก่อน

---

## 📋 6. แผนผังการจับคู่โปรแกรมของระบบกำหนดค่าเริ่มต้น (Setup1 / SE1 Program Mapping)

ตารางนี้คือโครงสร้างความสัมพันธ์ระหว่างหน้าจอ AS/400 (DSPF), โปรแกรมรันหลัก (CL/RPG), และตารางฐานข้อมูลเพื่อแปลงมาเป็น Next.js + FastAPI + PostgreSQL (iszdta schema):

| เมนู (Option) | ชื่อเมนูภาษาไทย (AS/400 Label) | โปรแกรม CL / RPG / DSPF | ไฟล์ Source ใน AS/400 | ตารางข้อมูล AS/400 & PostgreSQL | ข้อมูลและฟิลด์หลักที่ใช้งาน (Core Fields & Logic Details) | คำอธิบายพฤติกรรมการทำงาน (Business Logic) |
| :---: | :--- | :---: | :--- | :--- | :--- | :--- |
| **1** | ปรับปรุงรหัสเริ่มต้นของระบบ | `SSM110C`<br>`SSM110`<br>`SSM110S` | CL: `ISZLIB/QCLSRC(SSM110C)`<br>RPG: `ISZLIB/RPGSRC(SSM110)`<br>DSPF: `ISZLIB/SETSRC(SSM110S)` | PF: `BIKCDE`<br>PG: `iszdta.BIKCDE` | **Key fields:** `CDECDE` (Main Category), `CODCDE` (Sub Code), `DESCDE` (Thai Desc), `EGNCDE` (English Desc), `STSCDE` (Status A/I) | จัดการข้อมูลรหัสตั้งต้นระบบ (Main/Sub Codes) |
| **2** | ปรับปรุงเลขที่ระบบเอกสาร | `SSM111C`<br>`SSM111`<br>`SSM111S` | CL: `ISZLIB/QCLSRC(SSM111C)`<br>RPG: `ISZLIB/RPGSRC(SSM111)`<br>DSPF: `ISZLIB/SETSRC(SSM111S)` | PF: `BIKNB1`<br>PG: `iszdta.BIKNB1` | **Key fields:** `COMPNB1` (Company), `BRNNB1` (Branch), `CODNB1` (Doc Code), `YERNB1` (Year), `RUNNB1` (Running No.) | จัดการการรันเลขที่เอกสารของระบบงานย่อยต่างๆ |
| **3** | ปรับปรุงรหัสและรายละเอียดลูกหนี้/เจ้าหนี้ | `SSM120C`<br>`SSM120`<br>`SSM120S` | CL: `ISZLIB/QCLSRC(SSM120C)`<br>RPG: `ISZLIB/RPGSRC(SSM120)`<br>DSPF: `ISZLIB/SETSRC(SSM120S)` | PF: `BIKCM1`, `BIKCM3`<br>PG: `iszdta.BIKCM1`, `iszdta.vendors` | **Key fields:** Customers (`CNOCM1`, `ENMCM1`, `TNMCM1`), Vendors (`VNDCM3`, `ENMCM3`, `TNMCM3`) | ทะเบียนข้อมูลทั่วไปของลูกหนี้ และเจ้าหนี้การค้า |
| **4** | ปรับปรุงรหัสและรายละเอียดสินค้า/วัตถุดิบ | `SSM130C`<br>`SSM130`<br>`SSM130S` | CL: `ISZLIB/QCLSRC(SSM130C)`<br>RPG: `ISZLIB/RPGSRC(SSM130)`<br>DSPF: `ISZLIB/SETSRC(SSM130S)` | PF: `BIKMAS`<br>PG: `iszdta.BIKMAS`, `iszdta.setup_products` | **Key fields:** `ITMMAS` (Item Code), `DESMAS` (Description TH), `ENGMAS` (Description EN), `STSMAS` (Status A/I) | รหัสสินค้า/วัตถุดิบอ้างอิงรหัสหลักไอเทม (`IT`/`IS`/`IM`) |
| **5** | กำหนดเป้ายอดขายระบบวิเคราะห์การขาย | `SSM160C`<br>`SSM160`<br>`SSM160S` | CL: `ISZLIB/QCLSRC(SSM160C)`<br>RPG: `ISZLIB/RPGSRC(SSM160)`<br>DSPF: `ISZLIB/SETSRC(SSM160S)` | PF: `BIKBG1`, `BIKBG2`<br>PG: `iszdta.BIKBG1`, `iszdta.BIKBG2` | **Key fields:** Header (`CMPBG1`, `BRNBG1`, `SALBG1`, `YR_BG1`), Detail (`CMPBG2`, `BRNBG2`, `CUSBG2`, `YR_BG2`, `PRDBG2`) | เป้าหมายการขายแยกตามรหัสพนักงานขายหรือลูกค้า |
| **6** | กำหนดมูลค่าเริ่มต้นของสินค้าคงคลัง | `SSM170C`<br>`SSM170`<br>`SSM170S` | CL: `ISZLIB/QCLSRC(SSM170C)`<br>RPG: `ISZLIB/RPGSRC(SSM170)`<br>DSPF: `ISZLIB/SETSRC(SSM170S)` | PF: `BIKKB3`<br>PG: `iszdta.BIKKB3` | **Key fields:** `CMPKB3` (Company), `BRNKB3` (Branch), `ITMKB3` (Item), `YR_KB3` (Year), quantities `QT01`-`QT12`, values `AM01`-`AM12` | ยอดสต็อกและมูลค่าสินค้าคงเหลือยกมาต้นงวด |
| **7** | ปรับปรุงรหัสและรายละเอียด Frame No. | `SSM180C`<br>`SSM180`<br>`SSM180S` | CL: `ISZLIB/QCLSRC(SSM180C)`<br>RPG: `ISZLIB/RPGSRC(SSM180)`<br>DSPF: `ISZLIB/SETSRC(SSM180S)` | PF: `BIKSTY`<br>PG: `iszdta.BIKSTY` | **Key fields:** `SERSTY` (Frame No), `STSSTY` (Status), `EATSTY`/`TATSTY` (Model EN/TH), `CNOSTY` (Customer No), `ECUSTY`/`TCUSTY` (Name) | ทะเบียนรถยนต์ คัสซี/เครื่องยนต์ และการแมปจองลูกค้า |
| **8** | บันทึก/แก้ไข ยอดค้างชำระลูกหนี้ | `SSM200C`<br>`SSM200`<br>`SSM200S` | CL: `ISZLIB/QCLSRC(SSM200C)`<br>RPG: `ISZLIB/RPGSRC(SSM200)`<br>DSPF: `ISZLIB/SETSRC(SSM200S)` | PF: `BIKAM1`<br>PG: `iszdta.BIKAM1` | **Key fields:** `CMPAM1` (Company), `BRNAM1` (Branch), `CNOAM1` (Customer No), `DOCAM1` (Doc No), `BALAM1` (Outstanding Balance) | บันทึกตั้งหนี้คงค้างยกมาของฝั่งลูกหนี้การค้า |
| **9** | บันทึก/แก้ไข การชำระยอดค้างชำระของลูกหนี้ | `SSM210C`<br>`SSM210`<br>`SSM210S` | CL: `ISZLIB/QCLSRC(SSM210C)`<br>RPG: `ISZLIB/RPGSRC(SSM210)`<br>DSPF: `ISZLIB/SETSRC(SSM210S)` | PF: `BIKAM2`<br>PG: `iszdta.BIKAM2` | **Key fields:** `CMPAM2` (Company), `BRNAM2` (Branch), `CNOAM2` (Customer No), `DOCAM2` (Doc No), `SEQAM2` (Seq), `PAYAM2` (Payment Amount) | บันทึกการเคลื่อนไหว/การรับชำระของหนี้คงค้างยกมา |
| **10** | บันทึก/แก้ไข ยอดค้างชำระ เจ้าหนี้ | `SSM220C`<br>`SSM220`<br>`SSM220S` | CL: `ISZLIB/QCLSRC(SSM220C)`<br>RPG: `ISZLIB/RPGSRC(SSM220)`<br>DSPF: `ISZLIB/SETSRC(SSM220S)` | PF: `BIKOM1`<br>PG: `iszdta.BIKOM1` | **Key fields:** `CMPOM1` (Company), `BRNOM1` (Branch), `VNDOM1` (Vendor No), `DOCOM1` (Doc No), `BALOM1` (Outstanding Balance) | บันทึกตั้งยอดเจ้าหนี้คงค้างยกมาของฝั่งเจ้าหนี้การค้า |
| **11** | บันทึก/แก้ไข การชำระยอดค้างชำระ เจ้าหนี้ | `SSM230C`<br>`SSM230`<br>`SSM230S` | CL: `ISZLIB/QCLSRC(SSM230C)`<br>RPG: `ISZLIB/RPGSRC(SSM230)`<br>DSPF: `ISZLIB/SETSRC(SSM230S)` | PF: `BIKOM3`<br>PG: `iszdta.BIKOM3` | **Key fields:** `CMPOM3` (Company), `BRNOM3` (Branch), `VNDOM3` (Vendor No), `DOCOM3` (Doc No), `PAYOM3` (Payment Amount) | บันทึกการเคลื่อนไหว/การจ่ายชำระของหนี้คงค้างยกมา |
| **12** | บันทึก/แก้ไข ยอดค้างภาษีซื้อ | `SSM250C`<br>`SSM250`<br>`SSM250S` | CL: `ISZLIB/QCLSRC(SSM250C)`<br>RPG: `ISZLIB/RPGSRC(SSM250)`<br>DSPF: `ISZLIB/SETSRC(SSM250S)` | PF: `BIKIT1`, `BIKIT2`<br>PG: `iszdta.BIKIT1`, `iszdta.BIKIT2` | **Key fields:** `CMPIT1` (Company), `BRNIT1` (Branch), `VNDIT1` (Vendor No), `DOCIT1` (Doc No), `VATIT1` (VAT Amount), `TXDIT2` (Tax Date) | ทะเบียนบันทึกยอดภาษีซื้อรอสิทธิ์/ค้างตรวจสอบยื่นภาษี |
| **14** | บันทึก ถอนจองนำออกจากระบบ | `SSM260C`<br>`SSM260`<br>`SSM260S` | CL: `ISZLIB/QCLSRC(SSM260C)`<br>RPG: `ISZLIB/RPGSRC(SSM260)`<br>DSPF: `ISZLIB/SETSRC(SSM260S)` | PF: `BIKSTY`<br>PG: `iszdta.BIKSTY` | **Key fields:** `SERSTY` (Frame No - key), **Clear fields to release reservation:** `CNOSTY` (Cust No), `ECUSTY` (Name EN), `TCUSTY` (Name TH) | **ถอนการจองรถยนต์:** ทำการเคลียร์ข้อมูลลูกค้า (`CNOSTY`, `ECUSTY`, `TCUSTY`) ออกจากเลขคัสซีรถยนต์ (`SERSTY`) เพื่อนำสินทรัพย์กลับมาว่างพร้อมขาย |
| **15** | กำหนดวันที่บันทึกข้อมูล | `SSM110C`<br>`SSM110`<br>`SSM110S` | CL: `ISZLIB/QCLSRC(SSM110C)`<br>RPG: `ISZLIB/RPGSRC(SSM110)`<br>DSPF: `ISZLIB/SETSRC(SSM110S)` | PF: `BIKCDE`<br>PG: `iszdta.BIKCDE` | **Key fields:** `CDECDE` = 'DA' (Lock Date config category), `CODCDE` = Branch/Sub Code, `DESCDE` = Lock Date value | กำหนดวันล็อกโพสต์/ปิดบันทึกระบบย่อย (ใช้ตรรกะร่วมกับ SSM110) |
| **22** | ไปหน้าจอพิมพ์รายงาน | - | PRTFs: `ISZLIB/SETSRC(SSR110P)` ถึง `SETSRC(SSR230P)` | PF: ตารางต่างๆ<br>PG: schema `iszdta` | **Key fields:** พารามิเตอร์เงื่อนไขรายงาน (Company, Branch, Year, etc.) ดึงข้อมูลจากตารางตั้งค่าระบบที่เกี่ยวข้องมาออกรายงาน | หน้ารวมสำหรับเลือกพรีวิวพิมพ์และส่งออกรายงานทั้งหมดในโมดูล |
| **99** | กลับสู่หน้าจอหลัก | - | - | - | - | ย้อนกลับสู่เมนูหลักภายนอกระบบงาน |

---

## 🏛️ 7. พิมพ์เขียวธุรกรรมมาตรฐาน 5 เสาหลัก (Universal AS/400 Transaction Master Blueprint)

เมื่อสร้างหรือแก้ไขโมดูลธุรกรรม (Transaction / Voucher / Order Entry) เช่น APM110, APM130, CRM, ICM, APM ต้องปฏิบัติตาม 5 เสาหลักนี้อย่างเคร่งครัด:

1. **Detail Table is Single Source of Truth**:
   - ตารางรายการย่อย (`BIKOM3`, `BIKMP3`, `BIKAP2`, `BIKRT4`) คือแหล่งข้อมูลจริงเพียงหนึ่งเดียวของยอดเงินรวม, จำนวนรวม, สถานะค้างรับ/ตัดรับ, และสิทธิ์ยกเลิก
   - ตารางหัวเอกสาร (`BIKOT3`, `BIKMP4`, `BIKAP1`, `BIKRT1`) เป็นเพียง Snapshot / Backup Header ห้ามนำยอด `QR` หรือสถานะจากหัวเอกสารมาตัดสินทางตรรกะ
2. **Strict Single-Case QO/QR Guard**:
   - ใช้กฎเคสเดียวตัดสิทธิ์แบบ AS/400 RPG Early Exit:
     > **"ถ้าเจอรายการใดในตารางย่อยที่มี `QO1 != QR1` หรือ `QO2 != QR2` แม้แต่รายการเดียว $\rightarrow$ ถือว่าตกสิทธิ์ (ยกเลิกไม่ได้ / รับสินค้าไปแล้ว)"**
   - ใน SQL:
     ```sql
     NOT EXISTS (
         SELECT 1 FROM [item_table] item
         WHERE item.doc_no = header.doc_no
           AND (COALESCE(item.QO1, 0) != COALESCE(item.QR1, 0) 
             OR COALESCE(item.QO2, 0) != COALESCE(item.QR2, 0))
     )
     ```
   - ตอนสร้างเอกสารใหม่ (`Create / F1`): บันทึกค่าเริ่มต้น `QR1 = QO1` และ `QR2 = QO2` เสมอ (ค้างรับ 100%)
3. **Monthly Numbering via BIKNB1**:
   - ห้ามใช้ `SELECT MAX + 1` จากตารางธุรกรรมเด็ดขาด
   - ดึงจากตารางคุมเลข `iszdta."BIKNB1"` ตามคอลัมน์ของเดือนนั้น (`N01NB1`..`N12NB1`) ตามเงื่อนไข `CMPNB1`, `BRNNB1`, `DCDNB1`, `YARNB1`
   - จัดรูปแบบ 6 หลัก เช่น เอกสารเดือน 10 เป็น `100001` - `109999` และอัปเดตกลับเข้า `BIKNB1` ทันที
4. **Standard 4-Endpoint Backend Architecture**:
   - `GET /orders` — หน้ารายการหลัก (`GROUP BY` 1 เอกสาร = 1 แถว, `po_status` OUTSTANDING / RECEIVED, `is_cancellable`)
   - `GET /orders/{doc_no}` — ดึงหัวเอกสาร + รายการย่อยทั้งหมด พร้อมเช็ค `is_locked` รายบรรทัด (`QO != QR`)
   - `POST /orders` — บันทึกสร้างใหม่/แก้ไข (Insert หัวเอกสาร + Insert รายการย่อยทั้งหมดใน `db.begin()`)
   - `POST /orders/{doc_no}/cancel` — กดยกเลิก (ตรวจสอบกฎเคสเดียวจากตารางย่อย ถ้าผ่านให้อัปเดต `STS = 'I'`)
5. **Screen-Fit UI & Line Locking**:
   - หน้าตารางหลัก (`Screen 1`): คอลัมน์ลำดับ `#` ➔ `สถานะ (ปกติ/ยกเลิก)` ➔ `เลขที่เอกสาร` ➔ `วันที่` ➔ `แผนก` ➔ `คู่ค้า` ➔ `ยอดเงิน` ➔ `การจัดการ`. ปุ่ม `+ เพิ่มเอกสาร (F1)` อยู่หน้า `ออก (F3)` ทางขวาล่างเสมอ. รองรับ Double-Click.
   - หน้าฟอร์มบันทึก (`Screen 2`): ช่องกรอกสูง `h-7 / 28px`. ตารางรายการมีแถวว่างบรรทัดที่ 1 รอเสมอ (ห้ามมี empty state คั่น). บรรทัดที่รับของแล้ว (`QO != QR`) แสดงตัวหนังสือสีแดงเข้มและล็อก No Active (`disabled`). สรุปยอดก่อน VAT, VAT 7%, ยอดสุทธิชัดเจน.
6. **Goods Receipt & Invoice Entry Blueprint (`APM130` PO-Based & `APM140` Non-PO)**:
   - **การแยก `PUPPT1` ใน `iszdta."BIKPT1"`**: `APM130` (อ้างใบสั่งซื้อ) บันทึก `PUPPT1 = 'Y'` และ `RDNPT1 > 0` ส่วน `APM140` (ไม่อ้างใบสั่งซื้อ) บันทึก `PUPPT1 = 'N'` และ `RDNPT1 = 0`. ห้ามดึงข้อมูล `PUPPT1 = 'Y'` มาแสดงปนในหน้า `APM140` เด็ดขาด.
   - **การอ่านยอดเงินและวันที่ใบกำกับจาก `BIKPT1`**: สำหรับสกุลเงินบาท (`BHT`) AS/400 บันทึกยอดเงินรายบรรทัดไว้ใน `AT1PT1` (ปล่อย `AC1PT1 = 0`) และวันที่ใบกำกับภาษีไว้ใน `RDVPT1` (ปล่อย `RDTPT1 = 0`). ต้องใช้ `COALESCE(NULLIF(pt1."AT1PT1", 0), NULLIF(pt1."AC1PT1", 0), pt1."QR1PT1" * pt1."UC1PT1", 0)` และ `COALESCE(NULLIF(pt1."RDVPT1", 0), pt1."RDTPT1")` เสมอ.
   - **กฎ `CHKVAL` (`BIKYM1`) สำหรับสิทธิ์แก้ไขและยกเลิก**: เอกสารใบรับสินค้าจะแก้ไขได้ (`is_editable`) และยกเลิกได้ (`is_cancellable`) ก็ต่อเมื่อ `STS == 'A'` และในตารางตั้งหนี้เจ้าหนี้ `iszdta."BIKYM1"` (`DCDYM1 = '602'`, `DNOYM1 = RNOPT1`) มีค่า `AMTYM1 == BALYM1` และ `AMTYM1 == AVBYM1` (ยังไม่ถูกนำไปตั้งเบิกหรือตัดจ่าย).
   - **Dual Filter ในแถวที่ 2**: ประกอบด้วย `สถานะตั้งเบิก/แก้ไข (R.V. Status)` (`ทั้งหมด` / `ยังไม่ตั้งเบิก (แก้ไขได้)` / `ตั้งเบิก/ตัดจ่ายแล้ว (ล็อก)`) คู่กับ `การจัดการ (Action Mode)` (`แก้ไข / ดูข้อมูล` / `พิมพ์ซ้ำ` / `ยกเลิก`).


---

## ⚡ 8. มาตรฐานการแยกไฟล์ย่อยและป้องกัน Stream Timeout / Context Bloat 100% (Modular File-Split, Micro-Edit & Live Deploy Protocol)

ห้ามส่งคำสั่งเขียนหรือแก้ไขโค้ดก้อนใหญ่รวดเดียวจนเกิด `Stream Interrupted` หรือ `http2: timeout` เด็ดขาด ให้ปฏิบัติตามกฎเหล็กนี้เสมอทุกโปรแกรม:

1. **แยกไฟล์โมดูลย่อยเสมอ (ห้ามปั้นไฟล์เดี่ยวยาวหลายพันบรรทัด)**:
   - **ฝั่ง Backend**: สร้างไฟล์ `<program_lower>_service.py` (เช่น `arm140_service.py`) เก็บ Logic อ่าน/ตรวจสอบ/บันทึก/แก้ไข/ยกเลิก แล้วเชื่อมเข้า Router หลักด้วย **Surgical Micro-Edits** (`edit_file` **ห้ามเกิน 35–40 บรรทัดต่อคำสั่งเด็ดขาด**)
   - **ฝั่ง Frontend**: แยกไฟล์ในโฟลเดอร์หน้านั้นเป็น `types.ts`, `<Prog>HeaderCard.tsx`, `<Prog>DetailTabs.tsx`, `<Prog>Modals.tsx`, `<Prog>PrintModal.tsx`, และ `page.tsx`
2. **จำกัดขนาด `write_file` ไม่เกิน 180 บรรทัดต่อคำสั่งเด็ดขาด**:
   - หากไฟล์ยาวเกิน 180 บรรทัด ต้องเขียนส่วนแรกด้วย `Overwrite: true` (<= 180 บรรทัด) แล้วเขียนต่อท้ายด้วย `Append: true` ครั้งละไม่เกิน 180 บรรทัดเสมอ
3. **อ่านครบทั้งโปรแกรมหลัก + โปรแกรมพิมพ์เอกสารคู่กัน (`ARR*` / `APR*` / `ICR*`)**:
   - ใช้ `python3 scripts/inspect_as400_program.py <CODE> --toc`, `--dspf`, `--group 1..5 [--chunk N]` จนครบ 100% ทุก Subroutine (หรือแตก `research` Subagent ไปอ่านสรุปกลับมา) และอ่านไฟล์พิมพ์เอกสารคู่กันเสมอ
4. **ทดสอบ Local + Deploy Coolify จริงก่อนจบงาน**:
   - รัน `python3 -m py_compile`, ทดสอบด้วย `/Users/saewin/anaconda3/bin/python` (`FastAPI TestClient` พร้อมลบข้อมูลทดสอบและคืนค่า `BIKNB1`), และรัน `cd frontend && npx tsc --noEmit` (0 Error)
   - Push ขึ้น `main` แล้วสั่ง Deploy บน Coolify (`72.61.148.36`, App UUID `hc8o8080s0ww084k4wgws00w`) ใช้ `schedule` รอจน `finished` แล้วตรวจ `docker ps` และ `curl` ยืนยันบน `https://opensoft.aimar.cloud` จริงเสมอ
