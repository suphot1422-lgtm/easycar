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

### 3.2 ระบบข้อความแจ้งเตือนความผิดพลาด (Error Handling & System Messages)
*   ในโค้ด RPG มักพบการเซต Indicator และรหัสข้อความข้อผิดพลาด เช่น `MOVE '0017' MSG#`
*   ให้ตรวจสอบความหมายของรหัสข้อความจากไฟล์ `all_main_codes_details.txt` หรือ `document_text.txt` หรือโฟลเดอร์ข้อความระบบ เพื่อแปลงเป็นข้อความภาษาไทยที่ชัดเจน เช่น:
    *   `0017` -> รหัสซ้ำในระบบ หรือข้อมูลไม่ถูกต้อง
    *   `0139` -> ตัวเลขไม่ถูกต้อง หรือไม่อยู่ในเงื่อนไข
*   ส่งกลับฝั่ง Frontend ในรูปแบบ HTTP 400 Bad Request พร้อมระบุรายละเอียดข้อผิดพลาดที่เข้าใจง่ายในภาษาไทย

---

## 📋 4. ขั้นตอนการดำเนินงานอย่างเป็นระบบ (Standard Implementation Workflow)

เพื่อไม่ให้ต้องคอยถามรายละเอียดจากผู้ใช้ ให้ AI Agent ทำตามเช็คลิสต์ด้านล่างนี้ทุกครั้งเมื่อได้รับคำสั่งสร้างหรือปรับปรุงโปรแกรม:

```
[ ] ขั้นที่ 1: ตรวจสอบข้อมูลอ้างอิง AS/400 (Blueprint Research)
    - [ ] ตรวจสอบโครงสร้างตารางจาก `as400/iszdta/[TABLE].schema.json`
    - [ ] ค้นหาไฟล์ต้นฉบับหน้าจอ (DSPF) และโค้ดโปรแกรม (RPG) จาก `as400/iszlib_source`
    - [ ] หากไม่มีไฟล์เดี่ยว ให้ตรวจสอบในไฟล์รวมของโมดูล เช่น `QTASRC.csv`, `SETSRC.csv`
    - [ ] สกัดเอาลำดับคอลัมน์, ขนาดความกว้าง, และ Function Keys ที่เกี่ยวข้องออกมา

[ ] ขั้นที่ 2: ตรวจสอบคำภาษาไทยและรหัสระบบ (Localization)
    - [ ] ค้นหาคำอธิบายฟิลด์ภาษาไทยจาก `document_text.txt`
    - [ ] ค้นหาตัวย่อของโมดูลหรือรหัสระบบจาก `all_main_codes_details.txt`

[ ] ขั้นที่ 3: ออกแบบและพัฒนา REST APIs (FastAPI)
    - [ ] สร้าง/ตรวจสอบ SQLAlchemy Model โดยใช้สคีมา `iszdta` และฟิลด์ภาษาอังกฤษตัวใหญ่
    - [ ] สร้าง Pydantic Schemas สำหรับ Create, Update, Response และ ListResponse
    - [ ] พัฒนา Router Endpoint ให้ครบตาม CRUD Flow ดั้งเดิมของ AS/400
    - [ ] เขียน unit test สคริปต์ในโฟลเดอร์ `/scratch` และรันตรวจสอบผล

[ ] ขั้นที่ 4: ออกแบบหน้าจอเว็บ (Next.js Client Components)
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
