# AGENTS.md - Accounting & Production Web Redesign & Modernization

## เธ เธฒเธเธฃเธงเธกเนเธเธฃเน€เธเนเธ
เน€เธฃเธฒเธชเธฃเนเธฒเธเนเธซเธกเนเนเธฅเธฐเธญเธญเธเนเธเธ UI เนเธซเธกเนเนเธซเนเธเธฑเธเธฃเธฐเธเธเธเธฑเธเธเธตเนเธฅเธฐเธเธฒเธฃเธเธฅเธดเธ•เธเธญเธเธเธฃเธดเธฉเธฑเธ— เนเธ”เธขเธกเธตเธ•เนเธเนเธเธเธกเธฒเธเธฒเธ **IBM AS/400 (iSeries)** เนเธ”เธขเธ•เธฃเธ

เธ เธฒเธฃเธเธดเธเธซเธฅเธฑเธเธเธญเธ AI Agent เธเธทเธญ **เธเธฑเธ”เธฅเธญเธ Business Logic, Workflow, เนเธฅเธฐ Form Fields เธเธฒเธ AS/400 เธ•เนเธเธเธเธฑเธ เธกเธฒเธชเธฃเนเธฒเธ UI เนเธซเธกเนเธ—เธตเนเธชเธงเธขเธเธฒเธก เธ—เธฑเธเธชเธกเธฑเธข** เธเธ Next.js + FastAPI + PostgreSQL

---

## ๐จ เธเธเน€เธซเธฅเนเธ โ€” เธญเนเธฒเธเธเนเธญเธเธ—เธณเธ—เธธเธเธญเธขเนเธฒเธ เธซเนเธฒเธกเธเนเธฒเธก

### 1. AS/400 = READ-ONLY เน€เธ—เนเธฒเธเธฑเนเธ
- เธซเนเธฒเธกเน€เธเธตเธขเธ เธซเนเธฒเธกเนเธเนเนเธ เธซเนเธฒเธก INSERT / UPDATE / DELETE เนเธเธ—เธตเน AS/400 **เน€เธ”เนเธ”เธเธฒเธ”**
- AS/400 เธเธทเธญ **blueprint** โ€” เธ”เธนเธญเธขเนเธฒเธเน€เธ”เธตเธขเธง เนเธฅเนเธงเธชเธฃเนเธฒเธเนเธซเธกเนเนเธ PostgreSQL + Next.js

### 2. เธ—เธธเธ Field, Column, Layout เธ•เนเธญเธเธกเธฒเธเธฒเธ AS/400 เน€เธ—เนเธฒเธเธฑเนเธ
- **เธเนเธญเธเธ—เธณเธซเธเนเธฒเนเธซเธ** เธ•เนเธญเธเธญเนเธฒเธ DSPF source เธซเธฃเธทเธญ schema เธเธญเธเธซเธเนเธฒเธเธฑเนเธเธเนเธญเธเน€เธชเธกเธญ
- เธซเนเธฒเธกเน€เธเธดเนเธก field เธ—เธตเนเนเธกเนเธกเธตเนเธ AS/400 DSPF / schema
- เธซเนเธฒเธกเนเธเนเธเธทเนเธญ column / label เธ—เธตเนเนเธกเนเธ•เธฃเธเธเธฑเธ AS/400 เธ•เนเธเธเธเธฑเธ
- เธซเนเธฒเธกเน€เธเธดเนเธก button / tab เธ—เธตเนเนเธกเนเธกเธตเนเธ AS/400 Function Keys

### 3. เนเธกเนเธกเธต Firebird / PC เน€เธ”เธดเธกเนเธเนเธเธฃเน€เธเนเธเธเธตเนเธญเธตเธเธ•เนเธญเนเธ
- เนเธเธฅเน `ERP_DB.FDB`, `LOGDB.FDB` เธ–เธนเธเธฅเธเธญเธญเธเนเธเนเธฅเนเธง โ€” **เธซเนเธฒเธก reference เธ—เธธเธเธเธฃเธ“เธต**
- `db_schema.txt` (Firebird schema) เธ–เธนเธเธฅเธเนเธฅเนเธง โ€” **เธซเนเธฒเธกเนเธเน**
- เธ•เธฒเธฃเธฒเธเน€เธเนเธฒเนเธ `public` schema เธเธญเธ PostgreSQL (17 เธ•เธฒเธฃเธฒเธ เน€เธเนเธ `setup_vendors`, `setup_codes`) โ€” **เธซเนเธฒเธก reference เธซเนเธฒเธก JOIN เธซเนเธฒเธก query** เธ—เธดเนเธเนเธงเนเนเธซเนเน€เธเธขเน เธญเธขเนเธฒเนเธ•เธฐ
- **เธเนเธญเธกเธนเธฅเธ—เธฑเนเธเธซเธกเธ”เธ•เนเธญเธ query เธเธฒเธ `iszdta` schema เน€เธ—เนเธฒเธเธฑเนเธ**

### 4. เธเธฒเธเธเนเธญเธกเธนเธฅเนเธซเธกเน = PostgreSQL schema `iszdta`
- เธเนเธญเธกเธนเธฅเธ—เธฑเนเธเธซเธกเธ” migrate เธกเธฒเธเธฒเธ AS/400 library `ISZDTA1`
- schema `iszdta` เธเธทเธญเนเธซเธฅเนเธเธเนเธญเธกเธนเธฅเน€เธ”เธตเธขเธงเธเธญเธเนเธเธฃเนเธเธฃเธก

---

## ๐“ เธเธฑเนเธเธ•เธญเธเธเธฑเธเธเธฑเธเธเนเธญเธเธ—เธณเธ—เธธเธเธซเธเนเธฒ

```
เธเธฑเนเธเธ—เธตเน 1 โ€” เธญเนเธฒเธ RPG/DSPF source เธเธญเธเธซเธเนเธฒเธเธฑเนเธ
  Library เธซเธฅเธฑเธ: as400/iszlib_source/  (เน€เธ—เธตเธขเธเน€เธ—เนเธฒ Library ISZLIB เธฃเธงเธกเธ—เธธเธเธฃเธฐเธเธเนเธ AS/400)
  เนเธเธฃเธเธชเธฃเนเธฒเธเนเธเธฅเน€เธ”เธญเธฃเนเธเธ PC (เธ•เธฃเธงเธเธชเธญเธเนเธฅเนเธง):
    - เธฃเธฐเธเธ Setup1 (SETSRC) โ’ เนเธเธฅเนเนเธขเธ member: as400/iszlib_source/SETSRC_members/[SSMxxx].src  (119 เนเธเธฅเน เน€เธเนเธ SSM110.src, SSR110.src)
                            โ’ bundle เธฃเธงเธก:      as400/iszlib_source/SETSRC/SETSRC_ALL.src
    - เธฃเธฐเธเธเธญเธทเนเธเน ([XXXSRC]) โ’ bundle เธฃเธงเธกเธ—เธธเธ member: as400/iszlib_source/[XXXSRC]/[XXXSRC]_ALL.src
                              เธฃเธงเธก 20 เธฃเธฐเธเธเธเธฒเธ Library ISZLIB เนเธ”เนเนเธเน:
                              APSRC, ARSRC, AUTSRC, CARSRC, CUSSRC, DAYSRC,
                              GLSRC, IDEASRC, INVSRC, KBSRC, MONSRC, PAYSRC,
                              PMTSRC, PURSRC, RECSRC, REDSRC, REGSRC,
                              SALSRC, SERVSRC, SETSRC
  โ” เธซเนเธฒเธกเธญเนเธฒเธ RPGSRC / ROUTSRC / QCLSRC / MNUSRC / REFSRC โ€” เน€เธเนเธ utility/reference เนเธกเนเนเธเนเธฃเธฐเธเธเธเธฒเธ
  เธชเธเธฑเธ”: F-specs (เธ•เธฒเธฃเธฒเธเธ—เธตเนเธญเนเธฒเธ/เน€เธเธตเธขเธ), D-specs, Record Format, SFL fields, Function Keys

เธเธฑเนเธเธ—เธตเน 2 โ€” เธญเนเธฒเธ Schema เธเธญเธเธ•เธฒเธฃเธฒเธเธ—เธตเนเน€เธเธตเนเธขเธงเธเนเธญเธ
  เนเธเธฅเนเธญเธขเธนเนเธ—เธตเน: as400/iszdta/[TABLENAME].schema.json
  เธ•เธฃเธงเธเธชเธญเธ: field names เธเธฃเธดเธ (AS/400), field types, field lengths

เธเธฑเนเธเธ—เธตเน 3 โ€” เน€เธ—เธตเธขเธเธเธฑเธ document_text.txt เนเธฅเธฐ as400_schema.txt
  เธ•เธฃเธงเธเธชเธญเธ: label เธ เธฒเธฉเธฒเนเธ—เธขเธ—เธตเนเธ–เธนเธเธ•เนเธญเธ, เธฅเธณเธ”เธฑเธ fields, เธฅเธณเธ”เธฑเธ buttons

  โ€” เธซเนเธฒเธกเธ—เธณเธเธฑเนเธเธ•เธญเธเนเธ”เน เธเนเธญเธเธเธฃเธ 3 เธเธฑเนเธเธเธตเน โ€”
```

---

## ๐—๏ธ เนเธเธฅเนเธญเนเธฒเธเธญเธดเธ AS/400 (เนเธเนเน€เธเนเธ Blueprint)

| เนเธเธฅเน | เน€เธเธทเนเธญเธซเธฒ | เนเธเนเธชเธณเธซเธฃเธฑเธ |
|------|---------|-----------|
| `as400_schema.txt` | Layout เธ—เธธเธ column เธ—เธธเธเธ•เธฒเธฃเธฒเธเนเธ ISZDTA (auto-generated) | เธ เธฒเธเธฃเธงเธก schema เธ—เธฑเนเธเธซเธกเธ” |
| `as400/iszdta/[TABLE].schema.json` | เนเธเธฃเธเธชเธฃเนเธฒเธ field เธเธฒเธ AS/400 เธเธฃเนเธญเธก PostgreSQL type mapping | Field types เธเธฃเธดเธเธเธญเธเนเธ•เนเธฅเธฐเธ•เธฒเธฃเธฒเธ |
| `as400/iszdta/[TABLE].csv` | เธเนเธญเธกเธนเธฅเธเธฃเธดเธเธเธฒเธ AS/400 (เนเธเน migrate เน€เธเนเธฒ PostgreSQL) | เธเนเธญเธกเธนเธฅ seed / เธ•เธฃเธงเธเธชเธญเธ |
| **`as400/iszlib_source/SETSRC_members/[SSMxxx].src`** | **RPGLE/DSPF source เธเธญเธ Setup1 เนเธขเธเนเธเธฅเน (119 members: SSM110โ€“SSM260, SSR*)** | **Business Logic + F-specs เธเธญเธเธฃเธฐเธเธเธเธณเธซเธเธ”เธเนเธฒเน€เธฃเธดเนเธกเธ•เนเธ** |
| `as400/iszlib_source/SETSRC/SETSRC_ALL.src` | Bundle เธฃเธงเธกเธ—เธธเธ member เธเธญเธ SETSRC (เนเธเนเธเนเธเธซเธฒเธเนเธฒเธกเนเธเธฅเน) | เธ เธฒเธเธฃเธงเธก SETSRC เธ—เธฑเนเธเธซเธกเธ” |
| `as400/iszlib_source/APSRC/APSRC_ALL.src` | Source/DSPF เธซเธเนเธฒเธเธญเน€เธเนเธฒเธซเธเธตเน (Accounts Payable) | Layout เธซเธเนเธฒ AP |
| `as400/iszlib_source/ARSRC/ARSRC_ALL.src` | Source/DSPF เธซเธเนเธฒเธเธญเธฅเธนเธเธซเธเธตเน (Accounts Receivable) | Layout เธซเธเนเธฒ AR |
| `as400/iszlib_source/GLSRC/GLSRC_ALL.src` | Source/DSPF G/L & Financial Reports | Layout เธซเธเนเธฒ GL |
| `as400/iszlib_source/PURSRC/PURSRC_ALL.src` | Source/DSPF เนเธเธชเธฑเนเธเธเธทเนเธญ (Purchasing Order) | Layout เธซเธเนเธฒ PO |
| `as400/iszlib_source/CARSRC/CARSRC_ALL.src` | Source/DSPF เธขเธฒเธเธเธฒเธซเธเธฐ (Car Sales) | Layout เธซเธเนเธฒ Vehicle |
| `as400/iszlib_source/REGSRC/REGSRC_ALL.src` | Source/DSPF เธ—เธฐเน€เธเธตเธขเธเธ•เนเธฒเธเน (Registration) | Layout เธซเธเนเธฒ Registry |
| `as400/iszlib_source/RECSRC/RECSRC_ALL.src` | Source/DSPF เธงเธดเน€เธเธฃเธฒเธฐเธซเนเนเธเธชเธฑเนเธเธเธทเนเธญ (PO Analysis) | Layout เธซเธเนเธฒ Rec |
| `as400/iszlib_source/KBSRC/KBSRC_ALL.src` | Source/DSPF Kick Back Control | Layout เธซเธเนเธฒ KB |
| `as400/iszlib_source/SALSRC/SALSRC_ALL.src` | Source/DSPF Sales Analysis | Layout เธซเธเนเธฒ Sales |
| `as400/iszlib_source/SERVSRC/SERVSRC_ALL.src` | Source/DSPF Parts & Service System | Layout เธซเธเนเธฒ Service |
| `as400/prtf/*.prtf` | Print File layouts | Layout เธฃเธฒเธขเธเธฒเธ (Report) |
| `document_text.txt` | OCR เธเธฒเธเธซเธเนเธฒเธเธญ AS/400 (label เธ เธฒเธฉเธฒเนเธ—เธข) | เธเธทเนเธญ label เธ เธฒเธฉเธฒเนเธ—เธข, เธฅเธณเธ”เธฑเธ buttons |
| `all_main_codes_details.txt` | เธฃเธซเธฑเธชเธซเธฅเธฑเธ-เธฃเธซเธฑเธชเธขเนเธญเธขเธ—เธฑเนเธเธซเธกเธ” | Main Codes / Sub Codes reference |
| `pt_codes.txt` | เธเธฃเธฐเน€เธ เธ—เน€เธเธดเธเนเธ”เน (PT codes) | Withholding Tax types |
| `layout.xlsx` | Layout mapping เธเธญเธเธ•เธฒเธฃเธฒเธ | Field mapping reference |
| `as400/migrate_iszdta1.py` | Migration script | เธ”เธนเธงเธดเธเธตเธเธฒเธฃ migrate เธเนเธญเธกเธนเธฅ |

### เธงเธดเธเธตเธญเนเธฒเธ DSPF source (AS/400 Display File)
```
A  R SCRN01            = Record Format เธเธทเนเธญ SCRN01 (= เธซเธเนเธฒเธเธญ/เธชเนเธงเธเธซเธเธถเนเธ)
A  R SCRDA01  SFL      = Subfile (เธฃเธฒเธขเธเธฒเธฃ scrollable เน€เธซเธกเธทเธญเธ table)
A  R SCRCT01  SFLCTL   = Subfile Control (header เธเธญเธ table)
A    VDTNM$  30A  O  5  2  = field เธเธทเนเธญ VDTNM$, เธเธเธฒเธ” 30 เธ•เธฑเธงเธญเธฑเธเธฉเธฃ, เนเธชเธ”เธเธ—เธตเน row 5 col 2
A    CF01(01 'SEARCH NAME')  = F1 key = เธเธธเนเธกเนเธเธซเธเนเธฒเธเธญ
```

---

## ๐—๏ธ เนเธซเธฅเนเธเธเนเธญเธกเธนเธฅ AS/400 (Read-Only)

| เธฃเธฒเธขเธเธฒเธฃ | เธฃเธฒเธขเธฅเธฐเน€เธญเธตเธขเธ” |
|--------|------------|
| **Host** | `192.168.2.11` (เธ•เนเธญเธเน€เธเธดเธ” VPN) |
| **Library เธซเธฅเธฑเธ** | `ISZDTA` (725 Physical Tables) |
| **User** | `QUSER` / `QUSER` |
| **Driver** | `IBM i Access ODBC Driver` (pyodbc) |
| **Mode** | **READ-ONLY เธญเธขเนเธฒเธเน€เธ”เธตเธขเธง โ€” เธซเนเธฒเธกเน€เธเธตเธขเธเธเธฅเธฑเธเน€เธ”เนเธ”เธเธฒเธ”** |

### เธงเธดเธเธตเน€เธเนเธฒเธ–เธถเธ AS/400 เธ—เธตเนเธ–เธนเธเธ•เนเธญเธ
1. **5250 Terminal Emulator** โ€” เธซเธเนเธฒเธเธญเธชเธตเธ”เธณเธ—เธตเน user เนเธเนเธเธฒเธเธเธฃเธดเธ (Session A)
2. **ODBC (Python pyodbc)** โ€” เธ•เนเธญเธ•เธฃเธเธ—เธตเน `192.168.2.11` เธ”เนเธงเธข driver `IBM i Access ODBC Driver` เธชเธณเธซเธฃเธฑเธ query เธเนเธญเธกเธนเธฅ (SELECT เน€เธ—เนเธฒเธเธฑเนเธ)

### โ” เธชเธดเนเธเธ—เธตเนเนเธกเนเนเธเน AS/400 โ€” เธซเนเธฒเธกเธชเธฑเธเธชเธ

> **`http://localhost:8077` เนเธกเนเนเธเน AS/400 web interface**
> เธเธฑเนเธเธเธทเธญ **เนเธเธฃเนเธเธฃเธกเน€เธเนเธฒเธเธ PC (Firebird)** เธ—เธตเนเธ–เธนเธเธฅเธเธ—เธดเนเธเนเธเนเธฅเนเธง
> เธซเนเธฒเธก reference เนเธฅเธฐเธซเนเธฒเธกเน€เธเนเธฒเธ–เธถเธเธ—เธธเธเธเธฃเธ“เธต

---

## ๐—๏ธ PostgreSQL โ€” เธเธฒเธเธเนเธญเธกเธนเธฅเธเธญเธเนเธเธฃเนเธเธฃเธกเนเธซเธกเน

| Schema | เธ—เธตเนเธกเธฒ | เธงเธฑเธ•เธ–เธธเธเธฃเธฐเธชเธเธเน |
|--------|-------|---------------|
| **`iszdta`** | Migrate เธเธฒเธ AS/400 `ISZDTA1` | **เธเธฒเธเธเนเธญเธกเธนเธฅเธซเธฅเธฑเธเธเธญเธเนเธเธฃเนเธเธฃเธก โ€” เนเธเนเธ—เธตเนเธเธตเนเน€เธ—เนเธฒเธเธฑเนเธ** |
| `public` | (เน€เธเนเธฒ โ€” เธซเนเธฒเธกเนเธ•เธฐ) | เธ—เธดเนเธเนเธงเน เนเธกเน DROP เนเธกเน reference เนเธกเน JOIN |

> โ” **`public` schema เธกเธตเธ•เธฒเธฃเธฒเธเน€เธเนเธฒ 17 เธ•เธฒเธฃเธฒเธเธเธฒเธเธฃเธฐเธเธเน€เธ”เธดเธก:**
> `setup_codes`, `setup_customers`, `setup_vendors`, `setup_products`,
> `setup_ar_outstanding`, `setup_ap_outstanding`, `setup_ar_payments`, `setup_ap_payments`,
> `setup_document_numbers`, `setup_company_tax`, `setup_frame_numbers`,
> `setup_opening_inventory`, `setup_sales_targets`, `setup_input_tax_outstanding`,
> `setup_red_plates`, `main_code_categories`, `setup_vendors`
> **โ’ เธซเนเธฒเธกเนเธ•เธฐเธ—เธธเธเธเธฃเธ“เธต เนเธกเน query เนเธกเน JOIN เนเธกเน DROP**

---

## Tech Stack & Environment

- **Frontend:** Next.js 15+ (App Router), TypeScript, Tailwind CSS, Shadcn/ui
- **Backend:** Python 3.12+, FastAPI, SQLAlchemy 2.0+, Alembic
- **Database:** PostgreSQL 16+ (schema `iszdta`)
- **Reporting:** Pandas, OpenPyXL (Excel), ReportLab (PDF)
- **Package Managers:** `bun` (Frontend), `poetry` (Backend)

---

## ๐จ เธซเธฅเธฑเธเธเธฒเธฃเธญเธญเธเนเธเธ UI

### เธเนเธญเธเธฑเธเธเธฑเธ
1. **เธ—เธธเธ field/column เธ•เนเธญเธเธกเธฒเธเธฒเธ AS/400** โ€” เธ•เธฃเธงเธเธชเธญเธเธเธฒเธ DSPF source เธซเธฃเธทเธญ schema.json เธเนเธญเธเน€เธชเธกเธญ
2. **เธเธทเนเธญ column header** เธ•เนเธญเธเธ•เธฃเธเธเธฑเธ label เนเธ DSPF (เธ เธฒเธฉเธฒเธญเธฑเธเธเธคเธฉ) เนเธฅเธฐ document_text.txt (เธ เธฒเธฉเธฒเนเธ—เธข)
3. **เธฅเธณเธ”เธฑเธ column** เธ•เนเธญเธเธ•เธฃเธเธเธฑเธเธฅเธณเธ”เธฑเธ field เนเธ Subfile (SFL) เธเธญเธ DSPF
4. **เธเธทเนเธญ button** เธ•เนเธญเธเธ•เธฃเธเธเธฑเธ Function Key เนเธ AS/400 (F1=..., F5=..., F12=...)
5. **เธซเนเธฒเธกเน€เธเธดเนเธก tab, section, เธซเธฃเธทเธญ field** เธ—เธตเนเนเธกเนเธกเธตเนเธ AS/400 เธ•เนเธเธเธเธฑเธ

### เนเธเธงเธ—เธฒเธ Visual
- เนเธเน **Shadcn/ui** components โ€” tight padding (`p-2`, `space-y-2`)
- เธ•เธฑเธงเน€เธฅเธเธเธฑเธเธเธตเธ—เธธเธเธ•เธฑเธงเธ•เนเธญเธเนเธเน `font-mono` เนเธฅเธฐ `text-right`
- เธ•เธฑเธงเน€เธฅเธเธ•เนเธญเธเธกเธต thousand separator เนเธฅเธฐเธ—เธจเธเธดเธขเธกเธ—เธตเนเธ–เธนเธเธ•เนเธญเธ เน€เธเนเธ `929,150.00`
- Status badge เนเธเน Shadcn `<Badge>` โ€” เธชเธตเน€เธเธตเธขเธงเธชเธณเธซเธฃเธฑเธ Active, เธชเธตเนเธ”เธเธชเธณเธซเธฃเธฑเธ Inactive
- Table เธ—เธธเธเธ•เธฑเธงเธ•เนเธญเธเธกเธต sticky header เนเธฅเธฐ hover effect

---

## 🎹 Function Keys — กฎการแสดงปุ่ม F-Key (บังคับทุกหน้า)

### ❌ รูปแบบที่ห้ามใช้ทั้งหมด (Anti-patterns)

**1. span / div ข้อความธรรมดา — ห้ามเด็ดขาด**

**2. ชื่อปุ่มขึ้นต้นด้วย F{n} — ผิดรูปแบบ**
- ห้ามใช้: F3 — End Of Job, F12 — Return To Company Code, F1 — เพิ่มข้อมูล, F5 — แก้ไข

**3. variant="ghost" สำหรับ F-key — ห้ามทุกกรณี**
- F-key ห้ามใช้ variant ghost เพราะดูเหมือนข้อความไม่ใช่ปุ่ม

### ✅ รูปแบบบังคับ — F-Key ทุกตัวต้องเป็น Button ที่กดได้

### 📋 กฎชื่อปุ่มบังคับ

- **รูปแบบ**: [ชื่อภาษาไทย] (F{n}) — ชื่อไทยก่อนเสมอ เว้นวรรค วงเล็บ F-key
- **ห้ามใช้**: F{n} — ชื่อ / F{n}=ชื่อ / F{n} ชื่อ / ชื่อ · F{n}=ชื่อ
- **ตัวอย่างถูกต้อง**: ออก (F3), ยกเลิก (F12), เพิ่ม (F1), แก้ไข (F5), รีเฟรช (F5), บันทึก (F1), ยกเลิก (F4), กลับตั้งค่า (F12)

### 🎨 Variant ของปุ่มตาม Action (บังคับ)

| Action | Variant | ตัวอย่าง |
|--------|---------|---------|
| บันทึก / ยืนยัน / เพิ่ม | default (primary สีน้ำเงิน) | บันทึก, เพิ่ม (F1) |
| ออก / ยกเลิก / แก้ไข / รีเฟรช / กลับ | outline | ออก (F3), ยกเลิก (F12), แก้ไข (F5) |
| ลบ / ถอน | outline + text-destructive border-destructive/30 | ลบ |
| ghost | ห้ามใช้กับ F-key ทุกกรณี | — |

### 🔗 F-Key Action Mapping มาตรฐาน

| F-Key | ความหมาย | onClick | ชื่อปุ่ม |
|-------|---------|---------|---------|
| F1 | เพิ่ม / บันทึก / Process | openAdd() / handleSave() | เพิ่ม (F1) / บันทึก (F1) |
| F3 | ออก / End Of Job / กลับหน้าหลัก | router.back() หรือ router.push("/setup1") | ออก (F3) |
| F4 | ยกเลิกรายการ / Cancel Doc No. | resetForm() | ยกเลิก (F4) |
| F5 | แก้ไข / รีเฟรช / ค้นหา | openEdit() / fetchData() / load() | แก้ไข (F5) / รีเฟรช (F5) |
| F8 | ลบ | handleDelete() | ลบ (F8) |
| F12 | ยกเลิก / กลับ screen ก่อน / ปิด dialog | setDialogOpen(false) / setScreenStep(prev) / router.back() | ยกเลิก (F12) / กลับตั้งค่า (F12) / เลือกใหม่ (F12) |

### 🚨 กฎพิเศษ Multi-Screen Pages (SSM210/SSM220/SSM230 pattern)

หน้าที่มีหลาย screenStep ทุก screen ต้องมี F-key เป็นปุ่มครบ ห้ามมีแม้แต่ screen เดียวที่ใช้ span/div

---
---

### เธ•เธฑเธงเธญเธขเนเธฒเธ Component เธกเธฒเธ•เธฃเธเธฒเธ
```tsx
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"

// List page pattern (เธ•เธฒเธก AS/400 Subfile)
<Table>
  <TableHeader className="sticky top-0 bg-muted/80 backdrop-blur-sm z-10">
    <TableRow>
      {/* columns เธ•เธฃเธเธ•เธฒเธก DSPF SFL fields โ€” เน€เธฃเธตเธขเธเธฅเธณเธ”เธฑเธเธ•เธฒเธก AS/400 */}
      <TableHead className="font-semibold">เธเธทเนเธญ Column เธ•เธฒเธก AS/400</TableHead>
    </TableRow>
  </TableHeader>
  <TableBody>
    <TableRow className="cursor-pointer hover:bg-muted/40 transition-colors border-b">
      <TableCell className="font-mono text-xs">เธเนเธญเธกเธนเธฅ</TableCell>
    </TableRow>
  </TableBody>
</Table>

// Footer buttons โ€” เธ•เธฒเธก AS/400 Function Keys (เธ—เธธเธ F-key เธ•เนเธญเธเน€เธเนเธ <Button> เธ—เธตเนเธเธ”เนเธ”เน)
<div className="flex items-center gap-2">
  <Button size="sm" className="h-7 text-xs" onClick={openAdd}>
    <Plus className="mr-1 h-3 w-3" />เน€เธเธดเนเธก (F1)
  </Button>
  <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => { if (selected) openEdit(selected) }} disabled={!selected}>
    <Pencil className="mr-1 h-3 w-3" />เนเธเนเนเธ (F5)
  </Button>
  <Button variant="outline" size="sm" className="h-7 text-xs text-destructive border-destructive/30 hover:bg-destructive/10" onClick={() => { if (selected) setDeleteTarget(selected) }} disabled={!selected}>
    <Trash2 className="mr-1 h-3 w-3" />เธฅเธ
  </Button>
  <div className="flex-1" />
  <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => router.back()}>
    เธญเธญเธ (F3)
  </Button>
</div>
```
