"""
Financial Reports & Multi-Dimensional Inquiry Service (Category 3)
Blueprint: FNR310-FNR390 (Layouts 01-09, incl. FNR331, FNR371, FNR372) and FNQ310
"""
from typing import Any, Dict, List, Optional, Tuple
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session


LAYOUT_NUMERIC_COLS: Dict[str, List[str]] = {
    "01": ["CATFM1", "LATFM1", "VARFM1", "PCFM1"],
    "02": ["CATFM2", "CBGFM2", "CVAFM2", "PCFM2", "YATFM2", "YBGFM2", "YVAFM2", "YPCFM2"],
    "03": ["CATFM3", "CPCFM3", "CBGFM3", "CBPFM3", "YATFM3", "YPCFM3", "YBGFM3", "YBPFM3"],
    "04": ["CATFM4", "LATFM4", "CVAFM4", "CPCFM4", "YATFM4", "LYAFM4", "YVAFM4", "YPCFM4"],
    "05": [
        "CBGFM5", "CBPFM5", "CATFM5", "CAPFM5", "CVAFM5", "CPCFM5",
        "YBGFM5", "YBPFM5", "YATFM5", "YAPFM5", "YVAFM5", "YPCFM5",
    ],
    "06": [
        "CP1FM6", "CA1FM6", "CP2FM6", "CA2FM6", "CP3FM6",
        "CA3FM6", "CP4FM6", "CA4FM6", "CP5FM6", "CA5FM6",
    ],
    "07": [
        "YATFM7", "YPCFM7", "YLPFM7", "YLCFM7", "YBFFM7",
        "YPBFM7", "VARFM7", "PVRFM7", "VBGFM7", "VPBFM7",
    ],
    "08": [
        "YATFM8", "YPCFM8", "YLPFM8", "YLCFM8", "YBGFM8",
        "YPBFM8", "VARFM8", "PVRFM8", "VBGFM8", "VPBFM8",
    ],
    "09": [
        "CATFM9", "CPCFM9", "CLPFM9", "CLCFM9", "CBGFM9",
        "CPBFM9", "VARFM9", "PVRFM9", "VBGFM9", "VPBFM9",
    ],
}


def normalize_layout(layout: str) -> str:
    raw = str(layout or "01").strip().zfill(2)
    if raw not in LAYOUT_NUMERIC_COLS:
        raise HTTPException(status_code=400, detail="รูปแบบเลย์เอาต์ไม่ถูกต้อง กรุณาระบุ 01 ถึง 09")
    return raw


def format_yymmdd_to_ddmmyy(val: Any) -> str:
    try:
        num = int(val or 0)
    except (TypeError, ValueError):
        return ""
    if num <= 0:
        return ""
    s = str(num).zfill(6)
    return f"{s[4:6]}/{s[2:4]}/{s[0:2]}"


def parse_indent(prnr12: Any) -> int:
    raw = str(prnr12 or "").strip()
    if raw in ("1", "2", "3", "4", "5"):
        return int(raw)
    return 1


def select_lang_text(th: str, en: str, lang: str) -> str:
    th_c = th.strip()
    en_c = en.strip()
    if lang == "2":
        return en_c or th_c
    if lang == "3":
        if th_c and en_c and th_c != en_c:
            return f"{th_c} / {en_c}"
        return th_c or en_c
    return th_c or en_c


def get_company_names(db: Session, company_code: str) -> Tuple[str, str]:
    row = db.execute(
        text('''
            SELECT "TNMORG" AS th, "ENMORG" AS en
            FROM iszdta."GSKORG"
            WHERE TRIM(COALESCE("CMPORG", '')) = :cmp
              AND NULLIF(TRIM(COALESCE("DIVORG", '')), '') IS NULL
            LIMIT 1
        '''),
        {"cmp": company_code.strip()},
    ).mappings().first()
    if row:
        return str(row["th"] or "").strip(), str(row["en"] or "").strip()
    return f"บริษัท {company_code.strip()}", f"Company {company_code.strip()}"


def get_rm4_headers(db: Session, report_code: str) -> List[str]:
    defaults = [f"คอลัมน์ {i}" for i in range(1, 6)]
    if not report_code:
        return defaults
    row = db.execute(
        text('''
            SELECT "DC1RM4", "DC2RM4", "DC3RM4", "DC4RM4", "DC5RM4"
            FROM iszdta."GSKRM4"
            WHERE TRIM(COALESCE("REPRM4", '')) = :rep
              AND COALESCE(TRIM("STSRM4"), '') != 'I'
            LIMIT 1
        '''),
        {"rep": report_code.strip()},
    ).mappings().first()
    if not row:
        return defaults
    return [
        str(row[f"DC{i}RM4"] or "").strip() or f"คอลัมน์ {i}"
        for i in range(1, 6)
    ]


def get_reports_catalog(
    db: Session,
    company_code: Optional[str] = None,
    selected_only: bool = False,
    layout: Optional[str] = None,
) -> Dict[str, Any]:
    lay_filter = layout.strip().zfill(2) if layout and layout.strip() else None

    if selected_only:
        where_rb = [
            "TRIM(COALESCE(rb.\"REPRB1\", '')) <> ''",
            "TRIM(COALESCE(rb.\"RNDRB1\", '')) = 'Y'",
            "COALESCE(NULLIF(TRIM(rb.\"STSRB1\"), ''), 'A') = 'A'",
        ]
        params: Dict[str, Any] = {}
        if company_code and company_code.strip():
            where_rb.append("TRIM(COALESCE(rb.\"CMPRB1\", '')) = :cmp")
            params["cmp"] = company_code.strip()
        if lay_filter:
            where_rb.append("LPAD(TRIM(COALESCE(r11.\"LAYR11\", '01')), 2, '0') = :lay")
            params["lay"] = lay_filter

        rows = db.execute(
            text(f'''
                SELECT DISTINCT
                    TRIM(rb."REPRB1") AS report_code,
                    TRIM(COALESCE(r11."LAYR11", '01')) AS layout_code,
                    TRIM(COALESCE(r11."TNMR11", '')) AS name_th,
                    TRIM(COALESCE(r11."ENMR11", '')) AS name_en,
                    TRIM(COALESCE(r11."REFR11", '')) AS ref_report,
                    COALESCE(r11."BLNR11", 0) AS blank_lines,
                    TRIM(COALESCE(r11."SUBR11", 'N')) AS sub_flag,
                    TRIM(COALESCE(r11."CPYR11", '')) AS copy_from
                FROM iszdta."GSKRB1" rb
                LEFT JOIN iszdta."GSKR11" r11
                    ON TRIM(COALESCE(r11."REPR11", '')) = TRIM(rb."REPRB1")
                   AND COALESCE(r11."RLNR11", 0) = 0
                WHERE {" AND ".join(where_rb)}
                ORDER BY 1 ASC
            '''),
            params,
        ).mappings().fetchall()
        items = [
            {
                "report_code": r["report_code"],
                "layout_code": r["layout_code"] or "01",
                "name_th": r["name_th"] or r["name_en"] or f"รายงาน {r['report_code']}",
                "name_en": r["name_en"] or r["name_th"] or f"Report {r['report_code']}",
                "ref_report": r["ref_report"],
                "blank_lines": int(r["blank_lines"] or 0),
                "sub_flag": r["sub_flag"] or "N",
                "copy_from": r["copy_from"],
            }
            for r in rows
        ]
        return {"items": items, "total": len(items)}

    rows = db.execute(
        text('''
            SELECT
                TRIM(COALESCE("REPR11", '')) AS report_code,
                TRIM(COALESCE("LAYR11", '01')) AS layout_code,
                TRIM(COALESCE("TNMR11", '')) AS name_th,
                TRIM(COALESCE("ENMR11", '')) AS name_en,
                TRIM(COALESCE("REFR11", '')) AS ref_report,
                COALESCE("BLNR11", 0) AS blank_lines,
                TRIM(COALESCE("SUBR11", 'N')) AS sub_flag,
                TRIM(COALESCE("CPYR11", '')) AS copy_from
            FROM iszdta."GSKR11"
            WHERE COALESCE("RLNR11", 0) = 0
              AND TRIM(COALESCE("STSR11", 'A')) = 'A'
            ORDER BY "REPR11" ASC
        ''')
    ).mappings().fetchall()
    items = [
        {
            "report_code": r["report_code"],
            "layout_code": r["layout_code"] or "01",
            "name_th": r["name_th"] or r["name_en"] or f"รายงาน {r['report_code']}",
            "name_en": r["name_en"] or r["name_th"] or f"Report {r['report_code']}",
            "ref_report": r["ref_report"],
            "blank_lines": int(r["blank_lines"] or 0),
            "sub_flag": r["sub_flag"] or "N",
            "copy_from": r["copy_from"],
        }
        for r in rows
    ]
    seen_codes = {item["report_code"] for item in items}
    extra_rows = db.execute(text('''
        SELECT DISTINCT TRIM("REPR12") AS report_code, TRIM(COALESCE("LAYR12", '01')) AS layout_code
        FROM iszdta."GSKR12"
        WHERE TRIM(COALESCE("REPR12", '')) <> ''
        UNION
        SELECT DISTINCT TRIM("REPRB1") AS report_code, '01' AS layout_code
        FROM iszdta."GSKRB1"
        WHERE TRIM(COALESCE("REPRB1", '')) <> ''
        ORDER BY 1 ASC
    ''')).mappings().fetchall()
    for er in extra_rows:
        code = str(er["report_code"] or "").strip()
        if code and code not in seen_codes:
            seen_codes.add(code)
            items.append({
                "report_code": code,
                "layout_code": str(er["layout_code"] or "01") or "01",
                "name_th": f"รายงาน {code}",
                "name_en": f"Report {code}",
                "ref_report": "",
                "blank_lines": 0,
                "sub_flag": "N",
                "copy_from": "",
            })
    items.sort(key=lambda x: x["report_code"])
    return {"total": len(items), "items": items}


def _build_org_prefix_filter(col_org: str, prefix_code: Optional[str], params: Dict[str, Any]) -> str:
    pfx = (prefix_code or "").strip()
    if not pfx or pfx.upper() == "ALL":
        return ""
    pfx_list = [pfx]
    if pfx in ("0000", "000000"):
        pfx_list = ["0000", "000000", ""]
    params["pfx_list"] = pfx_list
    return f" AND TRIM(SUBSTRING(COALESCE({col_org}, ''), 3, 6)) = ANY(:pfx_list)"


def get_statement_layout(
    db: Session,
    layout: str = "01",
    report_code: Optional[str] = None,
    company_code: str = "99",
    prefix_code: Optional[str] = None,
    lang: str = "1",
    report_type: Optional[str] = None,
    limit: int = 1000,
) -> Dict[str, Any]:
    lay = normalize_layout(layout)
    n = str(int(lay))  # '1'..'9'
    tbl = f'iszdta."GSKFM{n}"'
    num_cols = LAYOUT_NUMERIC_COLS[lay]
    extra_cols = ', fm."SRPFM6"' if n == "6" else ""
    num_select = ", ".join(f'COALESCE(fm."{c}", 0) AS "{c}"' for c in num_cols)

    cmp_c = (company_code or "99").strip()
    rcd_c = (report_code or "").strip()
    if rcd_c.upper() == "ALL":
        rcd_c = ""
    lang_c = str(lang or "1").strip()
    if lang_c not in ("1", "2", "3"):
        lang_c = "1"

    params: Dict[str, Any] = {"cmp": cmp_c, "limit": limit}
    where_parts = [
        f'COALESCE(TRIM(fm."STSFM{n}"), \'\') != \'I\'',
        f'SUBSTRING(COALESCE(fm."ORGFM{n}", \'\'), 1, 2) = :cmp',
    ]
    if rcd_c:
        where_parts.append(f'TRIM(COALESCE(fm."RCDFM{n}", \'\')) = :rcd')
        params["rcd"] = rcd_c
    pfx_sql = _build_org_prefix_filter(f'fm."ORGFM{n}"', prefix_code, params)

    sql = text(f'''
        SELECT
            TRIM(COALESCE(fm."RCDFM{n}", '')) AS report_code,
            TRIM(COALESCE(fm."ORGFM{n}", '')) AS org_code,
            COALESCE(fm."YARFM{n}", 0) AS year_val,
            COALESCE(fm."RLNFM{n}", 0) AS line_no,
            TRIM(COALESCE(fm."LAYFM{n}", :lay)) AS layout_code,
            COALESCE(fm."REFFM{n}", 0) AS fm_ref_line,
            TRIM(COALESCE(fm."VALFM{n}", '')) AS fm_val_flag,
            TRIM(COALESCE(fm."SUBFM{n}", '')) AS sub_flag,
            TRIM(COALESCE(fm."CPYFM{n}", '')) AS copy_flag,
            TRIM(COALESCE(fm."RNDFM{n}", '')) AS round_flag,
            {num_select}
            {extra_cols},
            TRIM(COALESCE(r11."TNMR11", '')) AS rep_name_th,
            TRIM(COALESCE(r11."ENMR11", '')) AS rep_name_en,
            TRIM(COALESCE(r12."TNMR12", '')) AS desc_th,
            TRIM(COALESCE(r12."ENMR12", '')) AS desc_en,
            COALESCE(r12."REFR12", 0) AS r12_ref_line,
            TRIM(COALESCE(r12."VALR12", '')) AS r12_val_flag,
            TRIM(COALESCE(r12."PRNR12", '')) AS r12_prn,
            TRIM(COALESCE(r12."UNLR12", '')) AS r12_unl,
            TRIM(COALESCE(r12."AMTR12", '')) AS r12_amt,
            TRIM(COALESCE(r12."FM1R12", '')) AS r12_fm1,
            COALESCE(fm0."SDMFM0", 0) AS sdm_raw,
            COALESCE(fm0."EDMFM0", 0) AS edm_raw
        FROM {tbl} fm
        LEFT JOIN iszdta."GSKR11" r11
            ON TRIM(COALESCE(r11."REPR11", '')) = TRIM(COALESCE(fm."RCDFM{n}", ''))
           AND COALESCE(r11."RLNR11", 0) = 0
        LEFT JOIN iszdta."GSKR12" r12
            ON TRIM(COALESCE(r12."REPR12", '')) = TRIM(COALESCE(fm."RCDFM{n}", ''))
           AND r12."RLNR12" = fm."RLNFM{n}"
        LEFT JOIN iszdta."GSKFM0" fm0
            ON TRIM(COALESCE(fm0."ORGFM0", '')) = TRIM(COALESCE(fm."ORGFM{n}", ''))
           AND TRIM(COALESCE(fm0."RCDFM0", '')) = TRIM(COALESCE(fm."RCDFM{n}", ''))
           AND COALESCE(fm0."RLNFM0", 0) = 0
        WHERE {" AND ".join(where_parts)} {pfx_sql}
        ORDER BY TRIM(COALESCE(fm."RCDFM{n}", '')) ASC,
                 TRIM(COALESCE(fm."ORGFM{n}", '')) ASC,
                 fm."RLNFM{n}" ASC
        LIMIT :limit
    ''')
    params["lay"] = lay
    rows = db.execute(sql, params).mappings().fetchall()

    cmp_th, cmp_en = get_company_names(db, cmp_c)
    header_rep = rcd_c or (rows[0]["report_code"] if rows else "")
    col_headers = get_rm4_headers(db, header_rep)

    start_date = ""
    end_date = ""
    items: List[Dict[str, Any]] = []
    for r in rows:
        if not start_date and r["sdm_raw"]:
            start_date = format_yymmdd_to_ddmmyy(r["sdm_raw"])
        if not end_date and r["edm_raw"]:
            end_date = format_yymmdd_to_ddmmyy(r["edm_raw"])

        desc_th = r["desc_th"]
        desc_en = r["desc_en"]
        val_flag = r["r12_val_flag"] or r["fm_val_flag"] or "1"
        ref_line = int(r["r12_ref_line"] or r["fm_ref_line"] or 0)
        raw_unl = str(r["r12_unl"] or "").strip()
        fm1_c = str(r["r12_fm1"] or "").strip()
        if raw_unl in ("1", "2"):
            unl_flag = raw_unl
        elif val_flag.upper() == "S":
            unl_flag = "2" if fm1_c in ("3", "9") else "1"
        else:
            unl_flag = ""

        entry: Dict[str, Any] = {
            "report_code": r["report_code"],
            "report_name_th": r["rep_name_th"] or f"รายงาน {r['report_code']}",
            "report_name_en": r["rep_name_en"] or f"Report {r['report_code']}",
            "org_code": r["org_code"],
            "year": int(r["year_val"] or 0),
            "line_no": int(r["line_no"] or 0),
            "layout_code": r["layout_code"] or lay,
            "ref_line": ref_line,
            "desc_th": desc_th,
            "desc_en": desc_en,
            "account_name": select_lang_text(desc_th, desc_en, lang_c),
            "val_flag": val_flag,
            "is_summary": val_flag.upper() == "S",
            "print_indent": parse_indent(r["r12_prn"]),
            "underline_flag": unl_flag,
            "amt_sign_flag": r["r12_amt"],
            "sub_flag": r["sub_flag"],
            "round_flag": r["round_flag"],
            "copy_flag": r["copy_flag"],
        }
        for col in num_cols:
            entry[col.lower()] = round(float(r[col] or 0), 2)
        if n == "6":
            entry["srpfm6"] = str(r["SRPFM6"] or "").strip()
        items.append(entry)

    is_empty = len(items) == 0
    msg = (
        "ไม่พบข้อมูลผลการคำนวณงบการเงินสำหรับเงื่อนไขที่เลือก กรุณาดำเนินการประมวลผลคำนวณงบการเงินให้เรียบร้อยก่อน"
        if is_empty else ""
    )
    return {
        "layout": lay,
        "report_code": rcd_c,
        "report_type": (report_type or "").strip(),
        "lang": lang_c,
        "company_code": cmp_c,
        "company_name_th": cmp_th,
        "company_name_en": cmp_en,
        "prefix_code": (prefix_code or "").strip(),
        "start_date": start_date,
        "end_date": end_date,
        "col_headers": col_headers,
        "total": len(items),
        "is_empty": is_empty,
        "message": msg,
        "items": items,
    }


MODE_LABELS: Dict[str, str] = {
    "F1": "คำอธิบายและโครงสร้างบรรทัดรายงาน",
    "F2": "สูตรช่วงรหัสบัญชี",
    "F3": "สูตรรวมยอดระหว่างบรรทัด",
    "F4": "ผังบริษัทและหน่วยงานที่เลือกรายงาน",
    "F5": "ผลลัพธ์ตัวเลขงบการเงิน",
}


def _f5_column_spec(lay: str, view_period: str, rm4_headers: List[str]) -> Tuple[List[str], Tuple[str, str, str]]:
    is_ytd = view_period.upper() == "Y"
    if lay == "01":
        return ["งวดปัจจุบันสะสม", "งวดก่อนสะสม", "ผลต่าง"], ("CATFM1", "LATFM1", "VARFM1")
    if lay == "02":
        if is_ytd:
            return ["จริงสะสมทั้งปี", "งบประมาณสะสม", "ผลต่างสะสม"], ("YATFM2", "YBGFM2", "YVAFM2")
        return ["จริงเดือนนี้", "งบประมาณเดือนนี้", "ผลต่างเดือนนี้"], ("CATFM2", "CBGFM2", "CVAFM2")
    if lay == "03":
        if is_ytd:
            return ["จริงสะสมทั้งปี", "งบประมาณสะสม", "สัดส่วน (%)"], ("YATFM3", "YBGFM3", "YPCFM3")
        return ["จริงเดือนนี้", "งบประมาณเดือนนี้", "สัดส่วน (%)"], ("CATFM3", "CBGFM3", "CPCFM3")
    if lay == "04":
        if is_ytd:
            return ["สะสมปีนี้", "สะสมปีก่อน", "ผลต่างสะสม"], ("YATFM4", "LYAFM4", "YVAFM4")
        return ["เดือนนี้", "เดือนก่อน", "ผลต่างเดือนนี้"], ("CATFM4", "LATFM4", "CVAFM4")
    if lay == "05":
        if is_ytd:
            return ["งบประมาณสะสม", "จริงสะสม", "ผลต่างสะสม"], ("YBGFM5", "YATFM5", "YVAFM5")
        return ["งบประมาณเดือนนี้", "จริงเดือนนี้", "ผลต่างเดือนนี้"], ("CBGFM5", "CATFM5", "CVAFM5")
    if lay == "06":
        return rm4_headers[:3], ("CA1FM6", "CA2FM6", "CA3FM6")
    if lay == "07":
        if is_ytd:
            return ["สะสมปีนี้", "ยอดยกมาต้นปี", "ผลต่างกับงบประมาณ"], ("YATFM7", "YBFFM7", "VBGFM7")
        return ["สะสมปีนี้", "สะสมเดือนก่อน", "ผลต่างกับเดือนก่อน"], ("YATFM7", "YLPFM7", "VARFM7")
    if lay == "08":
        return ["สะสมปีนี้", "สะสมปีก่อน", "ผลต่างกับปีก่อน"], ("YATFM8", "YLPFM8", "VARFM8")
    return ["เดือนนี้ปีนี้", "เดือนนี้ปีก่อน", "ผลต่างกับปีก่อน"], ("CATFM9", "CLPFM9", "VARFM9")


def get_inquiry_data(
    db: Session,
    mode: str = "F1",
    report_code: str = "01",
    layout: str = "01",
    company_code: str = "99",
    prefix_code: Optional[str] = None,
    view_period: str = "M",
    limit: int = 500,
) -> Dict[str, Any]:
    mode_c = str(mode or "F1").strip().upper()
    if mode_c not in MODE_LABELS:
        raise HTTPException(status_code=400, detail="โหมดสอบถามข้อมูลไม่ถูกต้อง กรุณาเลือก F1 ถึง F5")

    lay = normalize_layout(layout)
    rcd_c = (report_code or "01").strip()
    cmp_c = (company_code or "99").strip()
    vp = "Y" if str(view_period or "M").strip().upper() == "Y" else "M"

    rep_row = db.execute(
        text('''
            SELECT TRIM(COALESCE("TNMR11", '')) AS th, TRIM(COALESCE("ENMR11", '')) AS en
            FROM iszdta."GSKR11"
            WHERE TRIM(COALESCE("REPR11", '')) = :rep AND COALESCE("RLNR11", 0) = 0
            LIMIT 1
        '''),
        {"rep": rcd_c},
    ).mappings().first()
    rep_th = (rep_row["th"] if rep_row else "") or f"รายงาน {rcd_c}"
    rep_en = (rep_row["en"] if rep_row else "") or f"Report {rcd_c}"

    items: List[Dict[str, Any]] = []
    col_headers: List[str] = []
    is_empty = False
    message = ""

    if mode_c == "F1":
        rows = db.execute(
            text('''
                SELECT "RLNR12", "TNMR12", "ENMR12", "REFR12", "VALR12",
                       "PRNR12", "UNLR12", "AMTR12", "FM1R12", "FM2R12", "LAYR12", "STSR12"
                FROM iszdta."GSKR12"
                WHERE TRIM(COALESCE("REPR12", '')) = :rep
                  AND COALESCE(TRIM("STSR12"), '') != 'I'
                ORDER BY "RLNR12" ASC
                LIMIT :limit
            '''),
            {"rep": rcd_c, "limit": limit},
        ).mappings().fetchall()
        for r in rows:
            items.append({
                "line_no": int(r["RLNR12"] or 0),
                "desc_th": str(r["TNMR12"] or "").strip(),
                "desc_en": str(r["ENMR12"] or "").strip(),
                "ref_line": int(r["REFR12"] or 0),
                "val_type": str(r["VALR12"] or "").strip(),
                "print_level": str(r["PRNR12"] or "").strip(),
                "underline": str(r["UNLR12"] or "").strip(),
                "amt_sign": str(r["AMTR12"] or "").strip(),
                "formula_1": str(r["FM1R12"] or "").strip(),
                "formula_2": str(r["FM2R12"] or "").strip(),
                "layout_code": str(r["LAYR12"] or "").strip(),
                "status": str(r["STSR12"] or "A").strip(),
            })
    elif mode_c == "F2":
        rows = db.execute(
            text('''
                SELECT m."RLNRM2", m."RNORM2", m."SAGRM2", m."SASRM2", m."SATRM2", m."SARRM2",
                       m."EAGRM2", m."EASRM2", m."EATRM2", m."EARRM2",
                       m."ACTRM2", m."TOCRM2", m."ORGRM2", m."VALRM2", m."STSRM2",
                       r12."TNMR12", r12."ENMR12"
                FROM iszdta."GSKRM2" m
                LEFT JOIN iszdta."GSKR12" r12
                    ON TRIM(COALESCE(r12."REPR12", '')) = TRIM(COALESCE(m."REPRM2", ''))
                   AND r12."RLNR12" = m."RLNRM2"
                WHERE TRIM(COALESCE(m."REPRM2", '')) = :rep
                  AND COALESCE(TRIM(m."STSRM2"), '') != 'I'
                ORDER BY m."RLNRM2" ASC, m."RNORM2" ASC
                LIMIT :limit
            '''),
            {"rep": rcd_c, "limit": limit},
        ).mappings().fetchall()
        for r in rows:
            acc_from = "-".join([
                str(r["SAGRM2"] or "").strip(), str(r["SASRM2"] or "").strip(),
                str(r["SATRM2"] or "").strip(), str(r["SARRM2"] or "").strip(),
            ])
            acc_to = "-".join([
                str(r["EAGRM2"] or "").strip(), str(r["EASRM2"] or "").strip(),
                str(r["EATRM2"] or "").strip(), str(r["EARRM2"] or "").strip(),
            ])
            items.append({
                "line_no": int(r["RLNRM2"] or 0),
                "desc_th": str(r["TNMR12"] or "").strip(),
                "desc_en": str(r["ENMR12"] or "").strip(),
                "seq_no": int(r["RNORM2"] or 0),
                "acc_from": acc_from,
                "acc_to": acc_to,
                "action_code": str(r["ACTRM2"] or "").strip(),
                "to_col": str(r["TOCRM2"] or "").strip(),
                "org_code": str(r["ORGRM2"] or "").strip(),
                "val_type": str(r["VALRM2"] or "").strip(),
                "status": str(r["STSRM2"] or "A").strip(),
            })
    elif mode_c == "F3":
        rows = db.execute(
            text('''
                SELECT m."RLNRM3", m."RNORM3", m."SLNRM3", m."ELNRM3",
                       m."FRCRM3", m."ACTRM3", m."TOCRM3", m."STSRM3",
                       r12."TNMR12", r12."ENMR12"
                FROM iszdta."GSKRM3" m
                LEFT JOIN iszdta."GSKR12" r12
                    ON TRIM(COALESCE(r12."REPR12", '')) = TRIM(COALESCE(m."REPRM3", ''))
                   AND r12."RLNR12" = m."RLNRM3"
                WHERE TRIM(COALESCE(m."REPRM3", '')) = :rep
                  AND COALESCE(TRIM(m."STSRM3"), '') != 'I'
                ORDER BY m."RLNRM3" ASC, m."RNORM3" ASC
                LIMIT :limit
            '''),
            {"rep": rcd_c, "limit": limit},
        ).mappings().fetchall()
        for r in rows:
            frc_c = str(r["FRCRM3"] or "1").strip()
            toc_c = str(r["TOCRM3"] or "1").strip()
            act_raw = str(r["ACTRM3"] or "A").strip().upper()[:1]
            act_norm = {"+": "A", "-": "S", "*": "M", "/": "D"}.get(act_raw, act_raw or "A")
            items.append({
                "line_no": int(r["RLNRM3"] or 0),
                "desc_th": str(r["TNMR12"] or "").strip(),
                "desc_en": str(r["ENMR12"] or "").strip(),
                "seq_no": int(r["RNORM3"] or 0),
                "start_line": str(r["SLNRM3"] or "").strip(),
                "end_line": str(r["ELNRM3"] or "").strip(),
                "from_col": frc_c if frc_c in ("1", "2") else "1",
                "to_col": toc_c if toc_c in ("1", "2") else "1",
                "action_code": act_norm,
                "status": str(r["STSRM3"] or "A").strip(),
            })
    elif mode_c == "F4":
        rows = db.execute(
            text('''
                SELECT b."CMPRB1", b."PFXRB1", b."REPRB1", b."RNDRB1", b."STSRB1",
                       o."TNMORG", o."ENMORG",
                       r11."TNMR11", r11."ENMR11"
                FROM iszdta."GSKRB1" b
                LEFT JOIN iszdta."GSKORG" o
                    ON TRIM(COALESCE(o."CMPORG", '')) = TRIM(COALESCE(b."CMPRB1", ''))
                   AND NULLIF(TRIM(COALESCE(o."DIVORG", '')), '') IS NULL
                LEFT JOIN iszdta."GSKR11" r11
                    ON TRIM(COALESCE(r11."REPR11", '')) = TRIM(COALESCE(b."REPRB1", ''))
                   AND COALESCE(r11."RLNR11", 0) = 0
                WHERE TRIM(COALESCE(b."CMPRB1", '')) = :cmp
                  AND COALESCE(TRIM(b."STSRB1"), '') != 'I'
                ORDER BY b."CMPRB1" ASC, b."PFXRB1" ASC, b."REPRB1" ASC
                LIMIT :limit
            '''),
            {"cmp": cmp_c, "limit": limit},
        ).mappings().fetchall()
        for r in rows:
            items.append({
                "company_code": str(r["CMPRB1"] or "").strip(),
                "prefix_code": str(r["PFXRB1"] or "").strip(),
                "org_name_th": str(r["TNMORG"] or "").strip(),
                "org_name_en": str(r["ENMORG"] or "").strip(),
                "report_code": str(r["REPRB1"] or "").strip(),
                "report_name_th": str(r["TNMR11"] or "").strip(),
                "report_name_en": str(r["ENMR11"] or "").strip(),
                "need_calc": str(r["RNDRB1"] or "").strip(),
                "status": str(r["STSRB1"] or "A").strip(),
            })
    else:  # F5
        n = str(int(lay))
        rm4_headers = get_rm4_headers(db, rcd_c)
        col_headers, (c1, c2, c3) = _f5_column_spec(lay, vp, rm4_headers)
        params: Dict[str, Any] = {"cmp": cmp_c, "rep": rcd_c, "limit": limit}
        pfx_sql = _build_org_prefix_filter(f'fm."ORGFM{n}"', prefix_code, params)
        rows = db.execute(
            text(f'''
                SELECT COALESCE(fm."RLNFM{n}", 0) AS line_no,
                       COALESCE(fm."{c1}", 0) AS col1,
                       COALESCE(fm."{c2}", 0) AS col2,
                       COALESCE(fm."{c3}", 0) AS col3,
                       TRIM(COALESCE(fm."VALFM{n}", '')) AS fm_val_flag,
                       TRIM(COALESCE(r12."TNMR12", '')) AS desc_th,
                       TRIM(COALESCE(r12."ENMR12", '')) AS desc_en,
                       TRIM(COALESCE(r12."VALR12", '')) AS r12_val_flag,
                       TRIM(COALESCE(r12."PRNR12", '')) AS r12_prn,
                       TRIM(COALESCE(r12."UNLR12", '')) AS r12_unl
                FROM iszdta."GSKFM{n}" fm
                LEFT JOIN iszdta."GSKR12" r12
                    ON TRIM(COALESCE(r12."REPR12", '')) = TRIM(COALESCE(fm."RCDFM{n}", ''))
                   AND r12."RLNR12" = fm."RLNFM{n}"
                WHERE COALESCE(TRIM(fm."STSFM{n}"), '') != 'I'
                  AND SUBSTRING(COALESCE(fm."ORGFM{n}", ''), 1, 2) = :cmp
                  AND TRIM(COALESCE(fm."RCDFM{n}", '')) = :rep
                  {pfx_sql}
                ORDER BY fm."RLNFM{n}" ASC
                LIMIT :limit
            '''),
            params,
        ).mappings().fetchall()
        for r in rows:
            items.append({
                "line_no": int(r["line_no"] or 0),
                "desc_th": r["desc_th"],
                "desc_en": r["desc_en"],
                "val_flag": r["r12_val_flag"] or r["fm_val_flag"] or "1",
                "print_indent": parse_indent(r["r12_prn"]),
                "underline_flag": r["r12_unl"],
                "col1": round(float(r["col1"] or 0), 2),
                "col2": round(float(r["col2"] or 0), 2),
                "col3": round(float(r["col3"] or 0), 2),
            })
        if len(items) == 0:
            is_empty = True
            message = "ไม่พบข้อมูลผลลัพธ์งบการเงินสำหรับรูปแบบที่เลือก กรุณาดำเนินการประมวลผลคำนวณงบการเงินให้เรียบร้อยก่อน"

    return {
        "mode": mode_c,
        "mode_label": MODE_LABELS[mode_c],
        "report_code": rcd_c,
        "report_name_th": rep_th,
        "report_name_en": rep_en,
        "layout": lay,
        "company_code": cmp_c,
        "prefix_code": (prefix_code or "").strip(),
        "view_period": vp,
        "col_headers": col_headers,
        "total": len(items),
        "is_empty": is_empty,
        "message": message,
        "items": items,
    }
