"""
Finance Category 1 Setup Service (FNM110-150, FNR110-130)
Database: PostgreSQL schema iszdta (GSKR11, GSKR12, GSKRM2, GSKRM3, GSKRM4, GSKDTB, GSKAC1, GSKORG)
"""
from typing import Any, Dict, List, Optional, Tuple
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session
from .fn_shared_service import (
    format_account_1123,
    format_prefix_code,
    parse_account_parts,
    resolve_company_name,
)

VALID_LAYOUTS = {"01", "02", "03", "04", "05", "06", "07", "08", "09"}


def _format_org8(org_raw: Optional[str]) -> str:
    raw = (org_raw or "").strip()
    if not raw:
        return ""
    p = raw.ljust(8, " ")
    c = p[0:2].strip() or "00"
    d = p[2:3].strip() or "0"
    dp = p[3:6].strip() or "000"
    s = p[6:8].strip() or "00"
    return f"{c}-{d}-{dp}-{s}"


def _format_rm3_line(raw: Optional[str], fallback_rep: str = "01") -> Tuple[str, str, int]:
    """Parse 5-char RRLLL or legacy plain integer string into (RR-LLL, RR, line_int)."""
    s = (raw or "").strip()
    if not s:
        return ("", "", 0)
    if "-" in s:
        parts = s.split("-", 1)
        rr = parts[0].strip().zfill(2)[:2]
        ln = int(parts[1].strip() or 0)
        return (f"{rr}-{str(ln).zfill(3)}", rr, ln)
    if len(s) == 5 and s.isdigit():
        rr = s[0:2]
        ln = int(s[2:5])
        return (f"{rr}-{str(ln).zfill(3)}", rr, ln)
    if s.isdigit():
        ln = int(s)
        rr = (fallback_rep or "01").strip().zfill(2)[:2]
        return (f"{rr}-{str(ln).zfill(3)}", rr, ln)
    return (s, fallback_rep, 0)


def _encode_rm3_line(line_no: int, rep_code: Optional[str], fallback_rep: str) -> str:
    if line_no <= 0:
        return ""
    rr = (rep_code or fallback_rep or "01").strip().zfill(2)[:2]
    return f"{rr}{str(line_no).zfill(3)}"


def list_report_headers(db: Session) -> Dict[str, Any]:
    rows = db.execute(text('''
        SELECT
            COALESCE(NULLIF(TRIM("STSR11"), ''), 'A') AS status,
            TRIM("REPR11") AS report_code,
            TRIM(COALESCE("LAYR11", '01')) AS layout_code,
            TRIM(COALESCE("ENMR11", '')) AS eng_name,
            TRIM(COALESCE("TNMR11", '')) AS thai_name,
            TRIM(COALESCE("REFR11", '')) AS ref_report,
            COALESCE("BLNR11", 0) AS base_line,
            COALESCE(NULLIF(TRIM("SUBR11"), ''), 'N') AS sub_flag,
            TRIM(COALESCE("CPYR11", '')) AS copy_from
        FROM iszdta."GSKR11"
        WHERE COALESCE("RLNR11", 0) = 0
        ORDER BY "REPR11" ASC
    ''')).mappings().fetchall()
    items = [
        {
            "report_code": str(r["report_code"] or "").strip(),
            "layout_code": str(r["layout_code"] or "01").strip().zfill(2),
            "eng_name": str(r["eng_name"] or "").strip(),
            "thai_name": str(r["thai_name"] or "").strip(),
            "ref_report": str(r["ref_report"] or "").strip(),
            "base_line": int(r["base_line"] or 0),
            "sub_flag": str(r["sub_flag"] or "N").strip() or "N",
            "copy_from": str(r["copy_from"] or "").strip(),
            "status": str(r["status"] or "A").strip() or "A",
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
                "layout_code": str(er["layout_code"] or "01").strip().zfill(2),
                "eng_name": f"Report {code}",
                "thai_name": f"รายงาน {code}",
                "ref_report": "",
                "base_line": 0,
                "sub_flag": "N",
                "copy_from": "",
                "status": "A",
            })
    items.sort(key=lambda x: x["report_code"])
    return {"total": len(items), "items": items}


def save_report_header(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
    rep = str(payload.get("report_code", "")).strip()
    if not rep or len(rep) > 2:
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสรูปแบบรายงาน (ไม่เกิน 2 หลัก)")
    rep = rep.zfill(2) if rep.isdigit() else rep

    lay = str(payload.get("layout_code", "01")).strip().zfill(2)
    if lay not in VALID_LAYOUTS:
        raise HTTPException(status_code=400, detail="รหัสเลย์เอาต์ต้องอยู่ระหว่าง 01 ถึง 09 เท่านั้น")

    thai_name = str(payload.get("thai_name", "")).strip()
    eng_name = str(payload.get("eng_name", "")).strip()
    if not thai_name:
        raise HTTPException(status_code=400, detail="กรุณาระบุชื่อรูปแบบรายงานภาษาไทย")

    sub_flag = str(payload.get("sub_flag", "N") or "N").strip().upper()
    if sub_flag not in {"N", "1", "2", "3"}:
        raise HTTPException(status_code=400, detail="ค่าประเภทรายงานย่อยต้องเป็น N, 1, 2 หรือ 3 เท่านั้น")

    status = str(payload.get("status", "A") or "A").strip().upper()
    if status not in {"A", "I"}:
        raise HTTPException(status_code=400, detail="สถานะต้องเป็น A (ใช้งาน) หรือ I (ยกเลิก)")

    ref_report = str(payload.get("ref_report", "") or "").strip()[:2]
    copy_from = str(payload.get("copy_from", "") or "").strip()[:2]
    base_line = int(payload.get("base_line", 0) or 0)

    try:
        exists = db.execute(
            text('SELECT count(*) FROM iszdta."GSKR11" WHERE TRIM("REPR11") = :rep AND COALESCE("RLNR11", 0) = 0'),
            {"rep": rep},
        ).scalar()
        params = {
            "sts": status, "rep": rep, "lay": lay, "enm": eng_name[:45],
            "tnm": thai_name[:50], "ref": ref_report, "bln": base_line,
            "sub": sub_flag, "cpy": copy_from,
        }
        if exists and exists > 0:
            db.execute(text('''
                UPDATE iszdta."GSKR11"
                SET "STSR11" = :sts, "LAYR11" = :lay, "ENMR11" = :enm, "TNMR11" = :tnm,
                    "REFR11" = :ref, "BLNR11" = :bln, "SUBR11" = :sub, "CPYR11" = :cpy
                WHERE TRIM("REPR11") = :rep AND COALESCE("RLNR11", 0) = 0
            '''), params)
        else:
            db.execute(text('''
                INSERT INTO iszdta."GSKR11" (
                    "STSR11", "REPR11", "RLNR11", "LAYR11", "ENMR11", "TNMR11",
                    "REFR11", "BLNR11", "SUBR11", "CPYR11"
                ) VALUES (:sts, :rep, 0, :lay, :enm, :tnm, :ref, :bln, :sub, :cpy)
            '''), params)
        db.commit()
    except HTTPException:
        raise
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"ไม่สามารถบันทึกหัวรูปแบบรายงานได้: {str(exc)}")

    return {
        "status": "success",
        "message": f"บันทึกข้อมูลหัวรูปแบบรายงาน {rep} เรียบร้อยแล้ว",
        "data": {
            "report_code": rep, "layout_code": lay, "thai_name": thai_name,
            "eng_name": eng_name, "ref_report": ref_report, "base_line": base_line,
            "sub_flag": sub_flag, "copy_from": copy_from, "status": status,
        },
    }


def get_report_product_desc(db: Session, report_code: str) -> Dict[str, Any]:
    rep = report_code.strip()
    row = db.execute(text('''
        SELECT TRIM("REPRM4") AS rep, COALESCE(NULLIF(TRIM("STSRM4"), ''), 'A') AS sts,
               TRIM(COALESCE("DC1RM4", '')) AS dc1, TRIM(COALESCE("DC2RM4", '')) AS dc2,
               TRIM(COALESCE("DC3RM4", '')) AS dc3, TRIM(COALESCE("DC4RM4", '')) AS dc4,
               TRIM(COALESCE("DC5RM4", '')) AS dc5
        FROM iszdta."GSKRM4"
        WHERE TRIM("REPRM4") = :rep
        LIMIT 1
    '''), {"rep": rep}).mappings().first()
    if not row:
        return {
            "report_code": rep, "desc1": "", "desc2": "", "desc3": "", "desc4": "", "desc5": "", "status": "A",
        }
    return {
        "report_code": str(row["rep"] or rep).strip(),
        "desc1": str(row["dc1"] or "").strip(),
        "desc2": str(row["dc2"] or "").strip(),
        "desc3": str(row["dc3"] or "").strip(),
        "desc4": str(row["dc4"] or "").strip(),
        "desc5": str(row["dc5"] or "").strip(),
        "status": str(row["sts"] or "A").strip() or "A",
    }


def save_report_product_desc(db: Session, report_code: str, payload: Dict[str, Any]) -> Dict[str, Any]:
    rep = report_code.strip()
    if not rep:
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสรูปแบบรายงาน")

    dc1 = str(payload.get("desc1", "") or "").strip()[:25]
    dc2 = str(payload.get("desc2", "") or "").strip()[:25]
    dc3 = str(payload.get("desc3", "") or "").strip()[:25]
    dc4 = str(payload.get("desc4", "") or "").strip()[:25]
    dc5 = str(payload.get("desc5", "") or "").strip()[:25]
    if not any([dc1, dc2, dc3, dc4, dc5]):
        raise HTTPException(status_code=400, detail="กรุณาระบุคำอธิบายสินค้าอย่างน้อย 1 ช่อง")

    status = str(payload.get("status", "A") or "A").strip().upper()
    if status not in {"A", "I"}:
        raise HTTPException(status_code=400, detail="สถานะต้องเป็น A (ใช้งาน) หรือ I (ยกเลิก)")

    try:
        exists = db.execute(
            text('SELECT count(*) FROM iszdta."GSKRM4" WHERE TRIM("REPRM4") = :rep'),
            {"rep": rep},
        ).scalar()
        params = {"sts": status, "rep": rep, "dc1": dc1, "dc2": dc2, "dc3": dc3, "dc4": dc4, "dc5": dc5}
        if exists and exists > 0:
            db.execute(text('''
                UPDATE iszdta."GSKRM4"
                SET "STSRM4" = :sts, "DC1RM4" = :dc1, "DC2RM4" = :dc2,
                    "DC3RM4" = :dc3, "DC4RM4" = :dc4, "DC5RM4" = :dc5
                WHERE TRIM("REPRM4") = :rep
            '''), params)
        else:
            db.execute(text('''
                INSERT INTO iszdta."GSKRM4" ("STSRM4", "REPRM4", "DC1RM4", "DC2RM4", "DC3RM4", "DC4RM4", "DC5RM4")
                VALUES (:sts, :rep, :dc1, :dc2, :dc3, :dc4, :dc5)
            '''), params)
        db.commit()
    except HTTPException:
        raise
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"ไม่สามารถบันทึกคำอธิบายสินค้าได้: {str(exc)}")

    return {
        "status": "success",
        "message": f"บันทึกคำอธิบายสินค้ารายงาน {rep} เรียบร้อยแล้ว",
        "data": {"report_code": rep, "desc1": dc1, "desc2": dc2, "desc3": dc3, "desc4": dc4, "desc5": dc5, "status": status},
    }


def _get_header_meta(db: Session, report_code: str) -> Dict[str, Any]:
    row = db.execute(text('''
        SELECT TRIM(COALESCE("LAYR11", '01')) AS lay, TRIM(COALESCE("TNMR11", '')) AS tnm,
               TRIM(COALESCE("ENMR11", '')) AS enm
        FROM iszdta."GSKR11"
        WHERE TRIM("REPR11") = :rep AND COALESCE("RLNR11", 0) = 0
        LIMIT 1
    '''), {"rep": report_code.strip()}).mappings().first()
    if row:
        return {
            "layout_code": str(row["lay"] or "01").strip().zfill(2),
            "report_name": str(row["tnm"] or row["enm"] or f"รูปแบบรายงาน {report_code}").strip(),
            "eng_name": str(row["enm"] or "").strip(),
        }
    return {"layout_code": "01", "report_name": f"รูปแบบรายงาน {report_code}", "eng_name": ""}


def list_setup_lines(db: Session, report_code: str, layout_code: Optional[str] = None) -> Dict[str, Any]:
    rep = report_code.strip()
    meta = _get_header_meta(db, rep)
    where_sql = 'TRIM("REPR12") = :rep'
    params: Dict[str, Any] = {"rep": rep}
    if layout_code and layout_code.strip():
        where_sql += ' AND TRIM(COALESCE("LAYR12", \'01\')) = :lay'
        params["lay"] = layout_code.strip().zfill(2)

    rows = db.execute(text(f'''
        SELECT
            COALESCE(NULLIF(TRIM("STSR12"), ''), 'A') AS status,
            TRIM("REPR12") AS report_code,
            "RLNR12" AS line_no,
            TRIM(COALESCE("LAYR12", '01')) AS layout_code,
            TRIM(COALESCE("ENMR12", '')) AS eng_name,
            TRIM(COALESCE("TNMR12", '')) AS thai_name,
            COALESCE("REFR12", 0) AS ref_line,
            TRIM(COALESCE("VALR12", '1')) AS val_type,
            TRIM(COALESCE("PRNR12", '1')) AS print_level,
            TRIM(COALESCE("UNLR12", 'N')) AS underline,
            TRIM(COALESCE("AMTR12", '1')) AS amt_sign,
            TRIM(COALESCE("FM1R12", '')) AS fm1,
            TRIM(COALESCE("FM2R12", '')) AS fm2
        FROM iszdta."GSKR12"
        WHERE {where_sql}
        ORDER BY "RLNR12" ASC
    '''), params).mappings().fetchall()

    rm3_lines = {
        int(r["rln"])
        for r in db.execute(
            text('SELECT DISTINCT "RLNRM3" AS rln FROM iszdta."GSKRM3" WHERE TRIM("REPRM3") = :rep'),
            {"rep": rep},
        ).mappings().fetchall()
        if r["rln"] is not None
    }

    lines = []
    for r in rows:
        ln = int(r["line_no"])
        vt = str(r["val_type"] or "1").strip()
        is_hdr = vt in ("0", "H")
        is_sum = (vt == "S") or (ln in rm3_lines)
        lines.append({
            "report_code": str(r["report_code"] or rep).strip(),
            "layout_code": str(r["layout_code"] or "01").strip().zfill(2),
            "line_no": ln,
            "line_desc": str(r["thai_name"] or "").strip(),
            "thai_name": str(r["thai_name"] or "").strip(),
            "eng_name": str(r["eng_name"] or "").strip(),
            "ref_line": int(r["ref_line"] or 0),
            "val_type": vt,
            "print_level": str(r["print_level"] or "1").strip(),
            "underline": str(r["underline"] or "N").strip(),
            "amt_sign": str(r["amt_sign"] or "1").strip(),
            "fm1": str(r["fm1"] or "").strip(),
            "fm2": str(r["fm2"] or "").strip(),
            "formula": str(r["fm1"] or "").strip(),
            "status": str(r["status"] or "A").strip() or "A",
            "is_header": is_hdr,
            "is_summary": is_sum,
        })

    return {
        "report_code": rep,
        "layout_code": layout_code.strip().zfill(2) if layout_code and layout_code.strip() else meta["layout_code"],
        "report_name": meta["report_name"],
        "lines": lines,
        "total": len(lines),
    }


def save_setup_line(db: Session, report_code: str, payload: Dict[str, Any]) -> Dict[str, Any]:
    rep = str(payload.get("report_code") or report_code or "").strip()
    if not rep:
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสรูปแบบรายงาน")

    line_no = int(payload.get("line_no", 0) or 0)
    if line_no <= 0 or line_no > 999:
        raise HTTPException(status_code=400, detail="กรุณาระบุเลขที่บรรทัดระหว่าง 1 ถึง 999")

    thai_name = str(payload.get("thai_name") or payload.get("line_desc") or "").strip()[:50]
    eng_name = str(payload.get("eng_name") or "").strip()[:45]
    if not thai_name:
        raise HTTPException(status_code=400, detail="กรุณาระบุคำอธิบายบรรทัดภาษาไทย")

    meta = _get_header_meta(db, rep)
    lay = str(payload.get("layout_code") or meta["layout_code"] or "01").strip().zfill(2)

    raw_val = payload.get("val_type")
    if raw_val is not None and str(raw_val).strip() != "":
        val_type = str(raw_val).strip().upper()[:1]
    elif payload.get("is_header"):
        val_type = "0"
    elif payload.get("is_summary"):
        val_type = "S"
    else:
        val_type = "1"
    if val_type not in {"0", "1", "H", "D", "S"}:
        raise HTTPException(status_code=400, detail="ประเภทค่าตัวเลขต้องเป็น 0/1 หรือ H/D/S เท่านั้น")

    print_level = str(payload.get("print_level", "1") or "1").strip().upper()[:1]
    if print_level not in {"1", "2", "3", "4", "5", "Y", "N"}:
        raise HTTPException(status_code=400, detail="ระดับการพิมพ์ต้องเป็น 1 ถึง 5")

    underline = str(payload.get("underline", "N") or "N").strip().upper()[:1]
    if underline not in {"N", "1", "2"}:
        raise HTTPException(status_code=400, detail="รูปแบบเส้นใต้ต้องเป็น N, 1 หรือ 2")

    amt_sign = str(payload.get("amt_sign", "1") or "1").strip().upper()[:1]
    if amt_sign not in {"1", "2", "Y", "N"}:
        raise HTTPException(status_code=400, detail="รหัสการแสดงเครื่องหมายยอดเงินต้องเป็น 1 หรือ 2")

    ref_line = int(payload.get("ref_line", 0) or 0)
    fm1 = str(payload.get("fm1") if payload.get("fm1") is not None else (payload.get("formula") or "")).strip()[:1]
    fm2 = str(payload.get("fm2") or "").strip()[:1]
    status = str(payload.get("status", "A") or "A").strip().upper()[:1]
    if status not in {"A", "I"}:
        raise HTTPException(status_code=400, detail="สถานะต้องเป็น A (ใช้งาน) หรือ I (ยกเลิก)")

    try:
        exists = db.execute(
            text('SELECT count(*) FROM iszdta."GSKR12" WHERE TRIM("REPR12") = :rep AND "RLNR12" = :rln'),
            {"rep": rep, "rln": line_no},
        ).scalar()
        params = {
            "sts": status, "rep": rep, "rln": line_no, "lay": lay,
            "enm": eng_name, "tnm": thai_name, "ref": ref_line,
            "val": val_type, "prn": print_level, "unl": underline,
            "amt": amt_sign, "fm1": fm1 or " ", "fm2": fm2 or " ",
        }
        if exists and exists > 0:
            db.execute(text('''
                UPDATE iszdta."GSKR12"
                SET "STSR12" = :sts, "LAYR12" = :lay, "ENMR12" = :enm, "TNMR12" = :tnm,
                    "REFR12" = :ref, "VALR12" = :val, "PRNR12" = :prn, "UNLR12" = :unl,
                    "AMTR12" = :amt, "FM1R12" = :fm1, "FM2R12" = :fm2
                WHERE TRIM("REPR12") = :rep AND "RLNR12" = :rln
            '''), params)
        else:
            db.execute(text('''
                INSERT INTO iszdta."GSKR12" (
                    "STSR12", "REPR12", "RLNR12", "LAYR12", "ENMR12", "TNMR12",
                    "REFR12", "VALR12", "PRNR12", "UNLR12", "AMTR12", "FM1R12", "FM2R12"
                ) VALUES (
                    :sts, :rep, :rln, :lay, :enm, :tnm,
                    :ref, :val, :prn, :unl, :amt, :fm1, :fm2
                )
            '''), params)
        db.commit()
    except HTTPException:
        raise
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"ไม่สามารถบันทึกบรรทัดรายงานได้: {str(exc)}")

    return {
        "status": "success",
        "message": f"บันทึกข้อมูลบรรทัดที่ {line_no} เรียบร้อยแล้ว",
        "data": {
            "report_code": rep, "layout_code": lay, "line_no": line_no,
            "line_desc": thai_name, "thai_name": thai_name, "eng_name": eng_name,
            "ref_line": ref_line, "val_type": val_type, "print_level": print_level,
            "underline": underline, "amt_sign": amt_sign, "fm1": fm1, "fm2": fm2,
            "status": status, "is_header": val_type in ("0", "H"), "is_summary": val_type == "S",
        },
    }


def delete_setup_line(db: Session, report_code: str, line_no: int) -> Dict[str, Any]:
    try:
        db.execute(
            text('DELETE FROM iszdta."GSKR12" WHERE TRIM("REPR12") = :rep AND "RLNR12" = :rln'),
            {"rep": report_code.strip(), "rln": line_no},
        )
        db.commit()
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"ไม่สามารถลบบรรทัดรายงานได้: {str(exc)}")
    return {"status": "success", "message": f"ลบบรรทัดที่ {line_no} เรียบร้อยแล้ว"}


def _lookup_account_name(db: Session, agp: str, asg: str, atp: str, arn: str, company_code: Optional[str]) -> str:
    if not agp:
        return ""
    params: Dict[str, Any] = {"agp": agp, "asg": asg, "atp": atp, "arn": arn}
    cmp_sql = ""
    if company_code and company_code.strip():
        cmp_sql = 'AND TRIM("CMPAC1") = :cmp'
        params["cmp"] = company_code.strip()
    row = db.execute(text(f'''
        SELECT TRIM(COALESCE("TNMAC1", '')) AS tnm, TRIM(COALESCE("ENMAC1", '')) AS enm
        FROM iszdta."GSKAC1"
        WHERE TRIM(COALESCE("AGPAC1", '')) = :agp
          AND TRIM(COALESCE("ASGAC1", '')) = :asg
          AND TRIM(COALESCE("ATPAC1", '')) = :atp
          AND TRIM(COALESCE("ARNAC1", '')) = :arn
          {cmp_sql}
        ORDER BY CASE WHEN TRIM("CMPAC1") = '99' THEN 0 ELSE 1 END
        LIMIT 1
    '''), params).mappings().first()
    if not row:
        return ""
    return str(row["tnm"] or row["enm"] or "").strip()


def _lookup_org8_name(db: Session, org8: str) -> str:
    raw = (org8 or "").strip()
    if not raw or set(raw) == {"0"}:
        return "ทุกหน่วยงาน"
    cmp_c = raw[0:2].strip()
    pfx = raw[2:].strip()
    div = pfx[0:2].strip() if len(pfx) >= 2 else ""
    dep = pfx[2:4].strip() if len(pfx) >= 4 else ""
    sec = pfx[4:6].strip() if len(pfx) >= 6 else ""
    row = db.execute(text('''
        SELECT TRIM(COALESCE("TNMORG", '')) AS tnm, TRIM(COALESCE("ENMORG", '')) AS enm
        FROM iszdta."GSKORG"
        WHERE TRIM("CMPORG") = :cmp
          AND TRIM(COALESCE("DIVORG", '')) = :div
          AND TRIM(COALESCE("DEPORG", '')) = :dep
          AND TRIM(COALESCE("SECORG", '')) = :sec
        LIMIT 1
    '''), {"cmp": cmp_c, "div": div, "dep": dep, "sec": sec}).mappings().first()
    if not row:
        return ""
    return str(row["tnm"] or row["enm"] or "").strip()


def list_setup_accounts(
    db: Session,
    report_code: str,
    layout_code: Optional[str] = None,
    line_no: Optional[int] = None,
    company_code: Optional[str] = None,
) -> Dict[str, Any]:
    rep = report_code.strip()
    meta = _get_header_meta(db, rep)
    lay = layout_code.strip().zfill(2) if layout_code and layout_code.strip() else meta["layout_code"]

    where_clauses = ['TRIM(m."REPRM2") = :rep']
    params: Dict[str, Any] = {"rep": rep}
    if layout_code and layout_code.strip():
        where_clauses.append('TRIM(COALESCE(m."LAYRM2", \'01\')) = :lay')
        params["lay"] = lay
    if line_no is not None:
        where_clauses.append('m."RLNRM2" = :rln')
        params["rln"] = int(line_no)

    where_sql = " AND ".join(where_clauses)
    rows = db.execute(text(f'''
        SELECT
            COALESCE(NULLIF(TRIM(m."STSRM2"), ''), 'A') AS status,
            TRIM(m."REPRM2") AS report_code,
            m."RLNRM2" AS line_no,
            COALESCE(m."RNORM2", 1) AS seq_no,
            TRIM(COALESCE(m."LAYRM2", '01')) AS layout_code,
            TRIM(COALESCE(m."SAGRM2", '')) AS sag, TRIM(COALESCE(m."SASRM2", '')) AS sas,
            TRIM(COALESCE(m."SATRM2", '')) AS sat, TRIM(COALESCE(m."SARRM2", '')) AS sar,
            TRIM(COALESCE(m."EAGRM2", '')) AS eag, TRIM(COALESCE(m."EASRM2", '')) AS eas,
            TRIM(COALESCE(m."EATRM2", '')) AS eat, TRIM(COALESCE(m."EARRM2", '')) AS ear,
            TRIM(COALESCE(m."ACTRM2", 'A')) AS action_code,
            TRIM(COALESCE(m."TOCRM2", '1')) AS to_col,
            TRIM(COALESCE(m."VALRM2", 'C')) AS val_type,
            TRIM(COALESCE(m."ORGRM2", '')) AS org_code,
            TRIM(COALESCE(r12."TNMR12", '')) AS line_desc,
            TRIM(COALESCE(r12."ENMR12", '')) AS line_eng
        FROM iszdta."GSKRM2" m
        LEFT JOIN iszdta."GSKR12" r12
            ON TRIM(m."REPRM2") = TRIM(r12."REPR12") AND m."RLNRM2" = r12."RLNR12"
        WHERE {where_sql}
        ORDER BY m."RLNRM2" ASC, m."RNORM2" ASC
    '''), params).mappings().fetchall()

    items = []
    for r in rows:
        s_acc = format_account_1123(r["sag"], r["sas"], r["sat"], r["sar"])
        e_acc = format_account_1123(r["eag"], r["eas"], r["eat"], r["ear"])
        org_raw = str(r["org_code"] or "").strip()
        items.append({
            "report_code": str(r["report_code"] or rep).strip(),
            "layout_code": str(r["layout_code"] or lay).strip().zfill(2),
            "line_no": int(r["line_no"]),
            "seq_no": int(r["seq_no"] or 1),
            "line_desc": str(r["line_desc"] or "").strip(),
            "line_eng": str(r["line_eng"] or "").strip(),
            "start_acc": s_acc,
            "end_acc": e_acc,
            "sag": str(r["sag"] or "").strip(), "sas": str(r["sas"] or "").strip(),
            "sat": str(r["sat"] or "").strip(), "sar": str(r["sar"] or "").strip(),
            "eag": str(r["eag"] or "").strip(), "eas": str(r["eas"] or "").strip(),
            "eat": str(r["eat"] or "").strip(), "ear": str(r["ear"] or "").strip(),
            "start_acc_name": _lookup_account_name(db, r["sag"], r["sas"], r["sat"], r["sar"], company_code),
            "end_acc_name": _lookup_account_name(db, r["eag"], r["eas"], r["eat"], r["ear"], company_code),
            "action_code": str(r["action_code"] or "A").strip(),
            "to_col": str(r["to_col"] or "1").strip(),
            "val_type": str(r["val_type"] or "C").strip(),
            "org_code": org_raw,
            "org_formatted": _format_org8(org_raw),
            "org_name": _lookup_org8_name(db, org_raw),
            "status": str(r["status"] or "A").strip() or "A",
            "desc": f"ช่วงบัญชี {s_acc} ถึง {e_acc}",
        })
    return {"report_code": rep, "layout_code": lay, "items": items, "total": len(items)}


def save_setup_account(db: Session, report_code: str, payload: Dict[str, Any]) -> Dict[str, Any]:
    rep = str(payload.get("report_code") or report_code or "").strip()
    if not rep:
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสรูปแบบรายงาน")

    meta = _get_header_meta(db, rep)
    lay = str(payload.get("layout_code") or meta["layout_code"] or "01").strip().zfill(2)
    line_no = int(payload.get("line_no", 0) or 0)
    if line_no <= 0:
        raise HTTPException(status_code=400, detail="กรุณาระบุเลขที่บรรทัดรายงาน")

    line_row = db.execute(
        text('SELECT TRIM(COALESCE("FM1R12", \'\')) AS fm1 FROM iszdta."GSKR12" WHERE TRIM("REPR12") = :rep AND "RLNR12" = :rln LIMIT 1'),
        {"rep": rep, "rln": line_no},
    ).mappings().first()
    if not line_row:
        raise HTTPException(status_code=400, detail=f"ไม่พบบรรทัดที่ {line_no} ในรายงาน {rep}")
    if str(line_row["fm1"] or "").strip().upper() != "Y":
        raise HTTPException(
            status_code=400,
            detail=f"บรรทัดที่ {line_no} ไม่ได้กำหนดสูตร 1 = Y ไม่สามารถบันทึกช่วงรหัสบัญชีได้",
        )

    if payload.get("sag") is not None:
        sag = str(payload.get("sag") or "").strip()[:1]
        sas = str(payload.get("sas") or "").strip()[:1]
        sat = str(payload.get("sat") or "").strip()[:2]
        sar = str(payload.get("sar") or "").strip()[:3]
    else:
        sag, sas, sat, sar = parse_account_parts(str(payload.get("start_acc", "")), pad_end=False)

    if payload.get("eag") is not None:
        eag = str(payload.get("eag") or "").strip()[:1]
        eas = str(payload.get("eas") or "").strip()[:1]
        eat = str(payload.get("eat") or "").strip()[:2]
        ear = str(payload.get("ear") or "").strip()[:3]
    else:
        eag, eas, eat, ear = parse_account_parts(str(payload.get("end_acc", "")), pad_end=True)

    if not sag or not eag:
        raise HTTPException(status_code=400, detail="กรุณาระบุช่วงรหัสบัญชีเริ่มต้นและสิ้นสุด")

    action_code = str(payload.get("action_code") or "A").strip().upper()[:1]
    if action_code == "+":
        action_code = "A"
    elif action_code == "-":
        action_code = "S"
    if action_code not in {"A", "S", "M", "D"}:
        raise HTTPException(status_code=400, detail="ตัวดำเนินการต้องเป็น A (บวก), S (ลบ), M (คูณ) หรือ D (หาร)")

    to_col = str(payload.get("to_col") or "1").strip()[:1]
    if to_col not in {"1", "2", "3", "4", "5"}:
        raise HTTPException(status_code=400, detail="คอลัมน์ปลายทางต้องเป็น 1 ถึง 5")

    val_type = str(payload.get("val_type") or "C").strip().upper()[:1]
    if val_type not in {"B", "C", "Y", "L", "P", "F"}:
        raise HTTPException(status_code=400, detail="ประเภทมูลค่าต้องเป็น B, C, Y, L, P หรือ F")

    org_code = str(payload.get("org_code") or "").strip()[:8]
    status = str(payload.get("status") or "A").strip().upper()[:1]
    if status not in {"A", "I"}:
        raise HTTPException(status_code=400, detail="สถานะต้องเป็น A (ใช้งาน) หรือ I (ยกเลิก)")

    seq_raw = payload.get("seq_no")
    try:
        if seq_raw is not None and int(seq_raw) > 0:
            seq_no = int(seq_raw)
        else:
            max_seq = db.execute(text('''
                SELECT COALESCE(MAX("RNORM2"), 0) FROM iszdta."GSKRM2"
                WHERE TRIM("REPRM2") = :rep AND TRIM(COALESCE("LAYRM2", '01')) = :lay AND "RLNRM2" = :rln
            '''), {"rep": rep, "lay": lay, "rln": line_no}).scalar() or 0
            seq_no = int(max_seq) + 1

        existing = db.execute(text('''
            SELECT COALESCE(NULLIF(TRIM("STSRM2"), ''), 'A') AS sts
            FROM iszdta."GSKRM2"
            WHERE TRIM("REPRM2") = :rep AND TRIM(COALESCE("LAYRM2", '01')) = :lay
              AND "RLNRM2" = :rln AND "RNORM2" = :rno
            LIMIT 1
        '''), {"rep": rep, "lay": lay, "rln": line_no, "rno": seq_no}).mappings().first()

        if existing and str(existing["sts"]).strip() == "I" and status == "I":
            raise HTTPException(status_code=400, detail="ไม่สามารถแก้ไขรายการที่มีสถานะยกเลิกได้ (กรุณาเปลี่ยนสถานะเป็นใช้งานก่อน)")

        params = {
            "sts": status, "rep": rep, "rln": line_no, "rno": seq_no, "lay": lay,
            "sag": sag, "sas": sas, "sat": sat, "sar": sar,
            "eag": eag, "eas": eas, "eat": eat, "ear": ear,
            "act": action_code, "toc": to_col, "val": val_type, "org": org_code,
        }
        if existing:
            db.execute(text('''
                UPDATE iszdta."GSKRM2"
                SET "STSRM2" = :sts, "SAGRM2" = :sag, "SASRM2" = :sas, "SATRM2" = :sat, "SARRM2" = :sar,
                    "EAGRM2" = :eag, "EASRM2" = :eas, "EATRM2" = :eat, "EARRM2" = :ear,
                    "ACTRM2" = :act, "TOCRM2" = :toc, "VALRM2" = :val, "ORGRM2" = :org
                WHERE TRIM("REPRM2") = :rep AND TRIM(COALESCE("LAYRM2", '01')) = :lay
                  AND "RLNRM2" = :rln AND "RNORM2" = :rno
            '''), params)
        else:
            db.execute(text('''
                INSERT INTO iszdta."GSKRM2" (
                    "STSRM2", "REPRM2", "RLNRM2", "RNORM2", "LAYRM2",
                    "SAGRM2", "SASRM2", "SATRM2", "SARRM2",
                    "EAGRM2", "EASRM2", "EATRM2", "EARRM2",
                    "ACTRM2", "TOCRM2", "VALRM2", "ORGRM2"
                ) VALUES (
                    :sts, :rep, :rln, :rno, :lay,
                    :sag, :sas, :sat, :sar,
                    :eag, :eas, :eat, :ear,
                    :act, :toc, :val, :org
                )
            '''), params)
        db.commit()
    except HTTPException:
        raise
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"ไม่สามารถบันทึกรหัสบัญชีได้: {str(exc)}")

    return {
        "status": "success",
        "message": f"บันทึกรหัสบัญชีบรรทัด {line_no} ลำดับที่ {seq_no} เรียบร้อยแล้ว",
        "data": {
            "report_code": rep, "layout_code": lay, "line_no": line_no, "seq_no": seq_no,
            "start_acc": format_account_1123(sag, sas, sat, sar),
            "end_acc": format_account_1123(eag, eas, eat, ear),
            "action_code": action_code, "to_col": to_col, "val_type": val_type,
            "org_code": org_code, "status": status,
        },
    }


def delete_setup_account(
    db: Session,
    report_code: str,
    line_no: int,
    layout_code: Optional[str] = None,
    seq_no: Optional[int] = None,
) -> Dict[str, Any]:
    where_clauses = ['TRIM("REPRM2") = :rep', '"RLNRM2" = :rln']
    params: Dict[str, Any] = {"rep": report_code.strip(), "rln": line_no}
    if layout_code and layout_code.strip():
        where_clauses.append('TRIM(COALESCE("LAYRM2", \'01\')) = :lay')
        params["lay"] = layout_code.strip().zfill(2)
    if seq_no is not None:
        where_clauses.append('"RNORM2" = :rno')
        params["rno"] = int(seq_no)

    try:
        db.execute(text(f'DELETE FROM iszdta."GSKRM2" WHERE {" AND ".join(where_clauses)}'), params)
        db.commit()
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"ไม่สามารถลบการผูกรหัสบัญชีได้: {str(exc)}")
    msg = f"ลบรหัสบัญชีบรรทัดที่ {line_no} ลำดับที่ {seq_no} เรียบร้อยแล้ว" if seq_no is not None else f"ลบรหัสบัญชีบรรทัดที่ {line_no} เรียบร้อยแล้ว"
    return {"status": "success", "message": msg}


def _normalize_action(raw: Optional[str]) -> str:
    val = (raw or "A").strip().upper()[:1]
    return {"+": "A", "-": "S", "*": "M", "/": "D"}.get(val, val or "A")


def list_setup_formulas(
    db: Session,
    report_code: str,
    layout_code: Optional[str] = None,
    line_no: Optional[int] = None,
) -> Dict[str, Any]:
    rep = report_code.strip()
    meta = _get_header_meta(db, rep)
    lay = layout_code.strip().zfill(2) if layout_code and layout_code.strip() else meta["layout_code"]

    where_clauses = ['TRIM(m."REPRM3") = :rep']
    params: Dict[str, Any] = {"rep": rep}
    if layout_code and layout_code.strip():
        where_clauses.append('TRIM(COALESCE(m."LAYRM3", \'01\')) = :lay')
        params["lay"] = lay
    if line_no is not None:
        where_clauses.append('m."RLNRM3" = :rln')
        params["rln"] = int(line_no)

    rows = db.execute(text(f'''
        SELECT
            COALESCE(NULLIF(TRIM(m."STSRM3"), ''), 'A') AS status,
            TRIM(m."REPRM3") AS report_code,
            m."RLNRM3" AS line_no,
            COALESCE(m."RNORM3", 1) AS seq_no,
            TRIM(COALESCE(m."LAYRM3", '01')) AS layout_code,
            TRIM(COALESCE(m."SLNRM3", '')) AS sln,
            TRIM(COALESCE(m."ELNRM3", '')) AS eln,
            TRIM(COALESCE(m."FRCRM3", '1')) AS from_col,
            TRIM(COALESCE(m."ACTRM3", 'A')) AS action_code,
            TRIM(COALESCE(m."TOCRM3", '1')) AS to_col,
            TRIM(COALESCE(r12."TNMR12", '')) AS line_desc,
            TRIM(COALESCE(r12."ENMR12", '')) AS line_eng
        FROM iszdta."GSKRM3" m
        LEFT JOIN iszdta."GSKR12" r12
            ON TRIM(m."REPRM3") = TRIM(r12."REPR12") AND m."RLNRM3" = r12."RLNR12"
        WHERE {" AND ".join(where_clauses)}
        ORDER BY m."RLNRM3" ASC, m."RNORM3" ASC
    '''), params).mappings().fetchall()

    items = []
    for r in rows:
        s_fmt, s_rep, s_ln = _format_rm3_line(r["sln"], rep)
        e_fmt, e_rep, e_ln = _format_rm3_line(r["eln"], rep)
        act = _normalize_action(r["action_code"])
        frc = str(r["from_col"] or "1").strip()
        if frc not in {"1", "2"}:
            frc = "1"
        items.append({
            "report_code": str(r["report_code"] or rep).strip(),
            "layout_code": str(r["layout_code"] or lay).strip().zfill(2),
            "line_no": int(r["line_no"]),
            "seq_no": int(r["seq_no"] or 1),
            "line_desc": str(r["line_desc"] or "").strip(),
            "line_eng": str(r["line_eng"] or "").strip(),
            "start_rep": s_rep,
            "start_line": s_ln,
            "start_line_fmt": s_fmt,
            "end_rep": e_rep,
            "end_line": e_ln,
            "end_line_fmt": e_fmt,
            "from_col": frc,
            "action_code": act,
            "operation": act,
            "to_col": str(r["to_col"] or "1").strip() or "1",
            "status": str(r["status"] or "A").strip() or "A",
            "desc": f"คำนวณจากบรรทัด {s_fmt} ถึง {e_fmt}" if e_ln else f"คำนวณจากบรรทัด {s_fmt}",
        })
    return {"report_code": rep, "layout_code": lay, "items": items, "total": len(items)}


def save_setup_formula(db: Session, report_code: str, payload: Dict[str, Any]) -> Dict[str, Any]:
    rep = str(payload.get("report_code") or report_code or "").strip()
    if not rep:
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสรูปแบบรายงาน")

    meta = _get_header_meta(db, rep)
    lay = str(payload.get("layout_code") or meta["layout_code"] or "01").strip().zfill(2)
    line_no = int(payload.get("line_no", 0) or 0)
    if line_no <= 0:
        raise HTTPException(status_code=400, detail="กรุณาระบุเลขที่บรรทัดรายงาน")

    start_rep = str(payload.get("start_rep") or rep).strip().zfill(2)[:2]
    start_line = int(payload.get("start_line", 0) or 0)
    end_rep = str(payload.get("end_rep") or start_rep).strip().zfill(2)[:2]
    end_line = int(payload.get("end_line", 0) or 0)

    if payload.get("start_line_fmt"):
        _, start_rep, start_line = _format_rm3_line(str(payload["start_line_fmt"]), rep)
    if payload.get("end_line_fmt"):
        _, end_rep, end_line = _format_rm3_line(str(payload["end_line_fmt"]), start_rep)

    if start_line <= 0:
        raise HTTPException(status_code=400, detail="กรุณาระบุบรรทัดเริ่มต้นของการคำนวณ")

    # Validate target line exists in GSKR12 and has สูตร 2 = Y (FM2R12 = 'Y')
    target_row = db.execute(
        text('SELECT TRIM(COALESCE("FM2R12", \'\')) AS fm2 FROM iszdta."GSKR12" WHERE TRIM("REPR12") = :r AND "RLNR12" = :l'),
        {"r": rep, "l": line_no},
    ).mappings().first()
    if not target_row:
        raise HTTPException(status_code=400, detail=f"ไม่พบบรรทัดเป้าหมาย (รายงาน {rep} บรรทัด {line_no}) ในรายการรูปแบบรายงาน")
    if (target_row["fm2"] or "").strip().upper() != "Y":
        raise HTTPException(
            status_code=400,
            detail=f"บรรทัดที่ {line_no} ไม่ได้กำหนดสูตร 2 = Y ไม่สามารถบันทึกสูตรคำนวณยอดรวมได้",
        )

    # Validate start/end lines exist in GSKR12
    for chk_rep, chk_ln, label in [
        (start_rep, start_line, "บรรทัดเริ่มต้น"),
    ] + ([(end_rep, end_line, "บรรทัดสิ้นสุด")] if end_line > 0 else []):
        cnt = db.execute(
            text('SELECT count(*) FROM iszdta."GSKR12" WHERE TRIM("REPR12") = :r AND "RLNR12" = :l'),
            {"r": chk_rep, "l": chk_ln},
        ).scalar()
        if not cnt:
            raise HTTPException(status_code=400, detail=f"ไม่พบ{label} (รายงาน {chk_rep} บรรทัด {chk_ln}) ในรายการรูปแบบรายงาน")

    sln_code = _encode_rm3_line(start_line, start_rep, rep)
    eln_code = _encode_rm3_line(end_line, end_rep, start_rep) if end_line > 0 else ""
    if eln_code and sln_code > eln_code:
        raise HTTPException(status_code=400, detail="บรรทัดเริ่มต้นต้องน้อยกว่าหรือเท่ากับบรรทัดสิ้นสุด")

    from_col = str(payload.get("from_col") or "1").strip()[:1]
    if from_col not in {"1", "2"}:
        raise HTTPException(status_code=400, detail="คอลัมน์ต้นทางต้องเป็น 1 หรือ 2")

    raw_act = payload.get("action_code") if payload.get("action_code") is not None else payload.get("operation", "A")
    action_code = _normalize_action(str(raw_act))
    if action_code not in {"A", "S", "M", "D"}:
        raise HTTPException(status_code=400, detail="ตัวดำเนินการต้องเป็น A (บวก), S (ลบ), M (คูณ) หรือ D (หาร)")

    to_col = str(payload.get("to_col") or "1").strip()[:1]
    if to_col not in {"1", "2"}:
        raise HTTPException(status_code=400, detail="คอลัมน์ปลายทางต้องเป็น 1 หรือ 2")

    status = str(payload.get("status") or "A").strip().upper()[:1]
    if status not in {"A", "I"}:
        raise HTTPException(status_code=400, detail="สถานะต้องเป็น A (ใช้งาน) หรือ I (ยกเลิก)")

    seq_raw = payload.get("seq_no")
    try:
        if seq_raw is not None and int(seq_raw) > 0:
            seq_no = int(seq_raw)
        else:
            max_seq = db.execute(text('''
                SELECT COALESCE(MAX("RNORM3"), 0) FROM iszdta."GSKRM3"
                WHERE TRIM("REPRM3") = :rep AND TRIM(COALESCE("LAYRM3", '01')) = :lay AND "RLNRM3" = :rln
            '''), {"rep": rep, "lay": lay, "rln": line_no}).scalar() or 0
            seq_no = int(max_seq) + 1

        existing = db.execute(text('''
            SELECT COALESCE(NULLIF(TRIM("STSRM3"), ''), 'A') AS sts
            FROM iszdta."GSKRM3"
            WHERE TRIM("REPRM3") = :rep AND TRIM(COALESCE("LAYRM3", '01')) = :lay
              AND "RLNRM3" = :rln AND "RNORM3" = :rno
            LIMIT 1
        '''), {"rep": rep, "lay": lay, "rln": line_no, "rno": seq_no}).mappings().first()

        if existing and str(existing["sts"]).strip() == "I" and status == "I":
            raise HTTPException(status_code=400, detail="ไม่สามารถแก้ไขรายการที่มีสถานะยกเลิกได้ (กรุณาเปลี่ยนสถานะเป็นใช้งานก่อน)")

        params = {
            "sts": status, "rep": rep, "rln": line_no, "rno": seq_no, "lay": lay,
            "sln": sln_code, "eln": eln_code, "frc": from_col, "act": action_code, "toc": to_col,
        }
        if existing:
            db.execute(text('''
                UPDATE iszdta."GSKRM3"
                SET "STSRM3" = :sts, "SLNRM3" = :sln, "ELNRM3" = :eln,
                    "FRCRM3" = :frc, "ACTRM3" = :act, "TOCRM3" = :toc
                WHERE TRIM("REPRM3") = :rep AND TRIM(COALESCE("LAYRM3", '01')) = :lay
                  AND "RLNRM3" = :rln AND "RNORM3" = :rno
            '''), params)
        else:
            db.execute(text('''
                INSERT INTO iszdta."GSKRM3" (
                    "STSRM3", "REPRM3", "RLNRM3", "RNORM3", "LAYRM3",
                    "SLNRM3", "ELNRM3", "FRCRM3", "ACTRM3", "TOCRM3"
                ) VALUES (:sts, :rep, :rln, :rno, :lay, :sln, :eln, :frc, :act, :toc)
            '''), params)
        db.commit()
    except HTTPException:
        raise
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"ไม่สามารถบันทึกสูตรคำนวณได้: {str(exc)}")

    return {
        "status": "success",
        "message": f"บันทึกสูตรคำนวณบรรทัด {line_no} ลำดับที่ {seq_no} เรียบร้อยแล้ว",
        "data": {
            "report_code": rep, "layout_code": lay, "line_no": line_no, "seq_no": seq_no,
            "start_rep": start_rep, "start_line": start_line,
            "end_rep": end_rep, "end_line": end_line,
            "from_col": from_col, "action_code": action_code, "to_col": to_col, "status": status,
        },
    }


def delete_setup_formula(
    db: Session,
    report_code: str,
    line_no: int,
    layout_code: Optional[str] = None,
    seq_no: Optional[int] = None,
) -> Dict[str, Any]:
    where_clauses = ['TRIM("REPRM3") = :rep', '"RLNRM3" = :rln']
    params: Dict[str, Any] = {"rep": report_code.strip(), "rln": line_no}
    if layout_code and layout_code.strip():
        where_clauses.append('TRIM(COALESCE("LAYRM3", \'01\')) = :lay')
        params["lay"] = layout_code.strip().zfill(2)
    if seq_no is not None:
        where_clauses.append('"RNORM3" = :rno')
        params["rno"] = int(seq_no)

    try:
        db.execute(text(f'DELETE FROM iszdta."GSKRM3" WHERE {" AND ".join(where_clauses)}'), params)
        db.commit()
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"ไม่สามารถลบสูตรคำนวณได้: {str(exc)}")
    msg = f"ลบสูตรคำนวณบรรทัดที่ {line_no} ลำดับที่ {seq_no} เรียบร้อยแล้ว" if seq_no is not None else f"ลบสูตรคำนวณบรรทัดที่ {line_no} เรียบร้อยแล้ว"
    return {"status": "success", "message": msg}


def copy_setup_report(
    db: Session,
    from_report: str,
    to_report: str,
    to_layout: Optional[str] = None,
) -> Dict[str, Any]:
    src = (from_report or "").strip()
    dst = (to_report or "").strip()
    if not src or not dst:
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสรูปแบบรายงานต้นทางและปลายทาง")
    if src == dst:
        raise HTTPException(status_code=400, detail="รูปแบบรายงานต้นทางและปลายทางต้องไม่เหมือนกัน")

    src_meta = _get_header_meta(db, src)
    dst_lay = (to_layout or src_meta["layout_code"] or "01").strip().zfill(2)
    if dst_lay not in VALID_LAYOUTS:
        raise HTTPException(status_code=400, detail="รหัสเลย์เอาต์ปลายทางต้องอยู่ระหว่าง 01 ถึง 09")

    src_count = db.execute(
        text('SELECT count(*) FROM iszdta."GSKR11" WHERE TRIM("REPR11") = :src'),
        {"src": src},
    ).scalar() or 0
    if not src_count:
        src_r12 = db.execute(
            text('SELECT count(*) FROM iszdta."GSKR12" WHERE TRIM("REPR12") = :src'),
            {"src": src},
        ).scalar() or 0
        if not src_r12:
            raise HTTPException(status_code=404, detail=f"ไม่พบรูปแบบรายงานต้นทาง {src}")

    try:
        with db.begin_nested():
            db.execute(text('DELETE FROM iszdta."GSKR11" WHERE TRIM("REPR11") = :dst'), {"dst": dst})
            db.execute(text('DELETE FROM iszdta."GSKR12" WHERE TRIM("REPR12") = :dst'), {"dst": dst})
            db.execute(text('DELETE FROM iszdta."GSKRM2" WHERE TRIM("REPRM2") = :dst'), {"dst": dst})
            db.execute(text('DELETE FROM iszdta."GSKRM3" WHERE TRIM("REPRM3") = :dst'), {"dst": dst})

            r11 = db.execute(text('''
                INSERT INTO iszdta."GSKR11" (
                    "STSR11", "REPR11", "RLNR11", "LAYR11", "ENMR11", "TNMR11",
                    "REFR11", "BLNR11", "SUBR11", "CPYR11"
                )
                SELECT
                    "STSR11", :dst, "RLNR11", :lay, "ENMR11", "TNMR11",
                    "REFR11", "BLNR11", "SUBR11", "CPYR11"
                FROM iszdta."GSKR11"
                WHERE TRIM("REPR11") = :src
            '''), {"dst": dst, "lay": dst_lay, "src": src}).rowcount

            r12 = db.execute(text('''
                INSERT INTO iszdta."GSKR12" (
                    "STSR12", "REPR12", "RLNR12", "LAYR12", "ENMR12", "TNMR12",
                    "REFR12", "VALR12", "PRNR12", "UNLR12", "AMTR12", "FM1R12", "FM2R12"
                )
                SELECT
                    "STSR12", :dst, "RLNR12", :lay, "ENMR12", "TNMR12",
                    "REFR12", "VALR12", "PRNR12", "UNLR12", "AMTR12", "FM1R12", "FM2R12"
                FROM iszdta."GSKR12"
                WHERE TRIM("REPR12") = :src
            '''), {"dst": dst, "lay": dst_lay, "src": src}).rowcount

            rm2 = db.execute(text('''
                INSERT INTO iszdta."GSKRM2" (
                    "STSRM2", "REPRM2", "RLNRM2", "RNORM2", "LAYRM2",
                    "SAGRM2", "SASRM2", "SATRM2", "SARRM2",
                    "EAGRM2", "EASRM2", "EATRM2", "EARRM2",
                    "ACTRM2", "TOCRM2", "VALRM2", "ORGRM2"
                )
                SELECT
                    "STSRM2", :dst, "RLNRM2", "RNORM2", :lay,
                    "SAGRM2", "SASRM2", "SATRM2", "SARRM2",
                    "EAGRM2", "EASRM2", "EATRM2", "EARRM2",
                    "ACTRM2", "TOCRM2", "VALRM2", "ORGRM2"
                FROM iszdta."GSKRM2"
                WHERE TRIM("REPRM2") = :src
            '''), {"dst": dst, "lay": dst_lay, "src": src}).rowcount

            rm3 = db.execute(text('''
                INSERT INTO iszdta."GSKRM3" (
                    "STSRM3", "REPRM3", "RLNRM3", "RNORM3", "LAYRM3",
                    "SLNRM3", "ELNRM3", "FRCRM3", "ACTRM3", "TOCRM3"
                )
                SELECT
                    "STSRM3", :dst, "RLNRM3", "RNORM3", :lay,
                    "SLNRM3", "ELNRM3", "FRCRM3", "ACTRM3", "TOCRM3"
                FROM iszdta."GSKRM3"
                WHERE TRIM("REPRM3") = :src
            '''), {"dst": dst, "lay": dst_lay, "src": src}).rowcount
        db.commit()
    except HTTPException:
        raise
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"เกิดข้อผิดพลาดในการคัดลอกรูปแบบรายงาน: {str(exc)}")

    return {
        "status": "success",
        "from_report": src,
        "to_report": dst,
        "to_layout": dst_lay,
        "copied": {"headers": r11, "lines": r12, "accounts": rm2, "formulas": rm3},
        "message": f"คัดลอกรูปแบบรายงานจาก {src} ไปยัง {dst} (เลย์เอาต์ {dst_lay}) เรียบร้อยแล้ว",
    }


def copy_product_desc(db: Session, from_report: str, to_report: str) -> Dict[str, Any]:
    src = (from_report or "").strip()
    dst = (to_report or "").strip()
    if not src or not dst:
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสรูปแบบรายงานต้นทางและปลายทาง")
    if src == dst:
        raise HTTPException(status_code=400, detail="รูปแบบรายงานต้นทางและปลายทางต้องไม่เหมือนกัน")

    src_row = db.execute(text('''
        SELECT "STSRM4", "DC1RM4", "DC2RM4", "DC3RM4", "DC4RM4", "DC5RM4"
        FROM iszdta."GSKRM4" WHERE TRIM("REPRM4") = :src LIMIT 1
    '''), {"src": src}).mappings().first()
    if not src_row:
        raise HTTPException(status_code=404, detail=f"ไม่พบข้อมูลคำอธิบายสินค้าของรายงาน {src}")

    try:
        with db.begin_nested():
            db.execute(text('DELETE FROM iszdta."GSKRM4" WHERE TRIM("REPRM4") = :dst'), {"dst": dst})
            db.execute(text('''
                INSERT INTO iszdta."GSKRM4" ("STSRM4", "REPRM4", "DC1RM4", "DC2RM4", "DC3RM4", "DC4RM4", "DC5RM4")
                VALUES (:sts, :dst, :dc1, :dc2, :dc3, :dc4, :dc5)
            '''), {
                "sts": src_row["STSRM4"] or "A", "dst": dst,
                "dc1": src_row["DC1RM4"] or "", "dc2": src_row["DC2RM4"] or "",
                "dc3": src_row["DC3RM4"] or "", "dc4": src_row["DC4RM4"] or "",
                "dc5": src_row["DC5RM4"] or "",
            })
        db.commit()
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"ไม่สามารถคัดลอกคำอธิบายสินค้าได้: {str(exc)}")

    return {
        "status": "success",
        "from_report": src,
        "to_report": dst,
        "message": f"คัดลอกคำอธิบายสินค้าจากรายงาน {src} ไปยัง {dst} เรียบร้อยแล้ว",
    }


def cancel_report(db: Session, report_code: str) -> Dict[str, Any]:
    rep = (report_code or "").strip()
    if not rep:
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสรูปแบบรายงานที่ต้องการยกเลิก")

    try:
        with db.begin_nested():
            d11 = db.execute(text('DELETE FROM iszdta."GSKR11" WHERE TRIM("REPR11") = :rep'), {"rep": rep}).rowcount
            d12 = db.execute(text('DELETE FROM iszdta."GSKR12" WHERE TRIM("REPR12") = :rep'), {"rep": rep}).rowcount
            dm2 = db.execute(text('DELETE FROM iszdta."GSKRM2" WHERE TRIM("REPRM2") = :rep'), {"rep": rep}).rowcount
            dm3 = db.execute(text('DELETE FROM iszdta."GSKRM3" WHERE TRIM("REPRM3") = :rep'), {"rep": rep}).rowcount
            dm4 = db.execute(text('DELETE FROM iszdta."GSKRM4" WHERE TRIM("REPRM4") = :rep'), {"rep": rep}).rowcount
        db.commit()
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"ไม่สามารถยกเลิกรูปแบบรายงานได้: {str(exc)}")

    total_deleted = d11 + d12 + dm2 + dm3 + dm4
    if total_deleted == 0:
        raise HTTPException(status_code=404, detail=f"ไม่พบรูปแบบรายงาน {rep} ในระบบ")

    return {
        "status": "success",
        "report_code": rep,
        "deleted": {"headers": d11, "lines": d12, "accounts": dm2, "formulas": dm3, "product_desc": dm4},
        "message": f"ยกเลิกและลบข้อมูลรูปแบบรายงาน {rep} ทั้งหมด ({total_deleted} รายการ) เรียบร้อยแล้ว",
    }


def _normalize_org8(org_str: Optional[str], default_cmp: str = "99") -> str:
    raw = (org_str or "").strip().replace("-", "")
    if not raw:
        return f"{default_cmp.strip().zfill(2)[:2]}0000"
    if len(raw) <= 6:
        return f"{default_cmp.strip().zfill(2)[:2]}{raw}"[:8]
    return raw[:8]


def _lookup_org8_flexible(db: Session, org8: str) -> str:
    raw = (org8 or "").strip()
    if not raw:
        return ""
    cmp_c = raw[0:2]
    pfx = raw[2:].strip()
    row = db.execute(text('''
        SELECT TRIM(COALESCE("TNMORG", '')) AS tnm, TRIM(COALESCE("ENMORG", '')) AS enm
        FROM iszdta."GSKORG"
        WHERE TRIM("CMPORG") = :cmp
          AND (TRIM(COALESCE("DIVORG", '')) || TRIM(COALESCE("DEPORG", '')) || TRIM(COALESCE("SECORG", ''))) = :pfx
        LIMIT 1
    '''), {"cmp": cmp_c, "pfx": pfx}).mappings().first()
    if not row:
        return ""
    return str(row["tnm"] or row["enm"] or "").strip()


def list_allocations(
    db: Session,
    company_code: Optional[str] = None,
    account_code: Optional[str] = None,
    from_org: Optional[str] = None,
) -> Dict[str, Any]:
    cmp_clean = (company_code or "99").strip()
    where_clauses = ["1=1"]
    params: Dict[str, Any] = {}
    if company_code and company_code.strip():
        where_clauses.append('(LEFT(TRIM(COALESCE("FORDTB", \'\')), 2) = :cmp OR LEFT(TRIM(COALESCE("TORDTB", \'\')), 2) = :cmp)')
        params["cmp"] = cmp_clean
    if account_code and account_code.strip():
        agp, asg, atp, arn = parse_account_parts(account_code)
        where_clauses.append('TRIM("AGPDTB") = :agp')
        params["agp"] = agp
        if asg:
            where_clauses.append('TRIM("ASGDTB") = :asg')
            params["asg"] = asg
        if atp:
            where_clauses.append('TRIM("ATPDTB") = :atp')
            params["atp"] = atp
        if arn:
            where_clauses.append('TRIM("ARNDTB") = :arn')
            params["arn"] = arn
    if from_org and from_org.strip():
        where_clauses.append('TRIM("FORDTB") = :forg')
        params["forg"] = from_org.strip()

    rows = db.execute(text(f'''
        SELECT
            COALESCE(NULLIF(TRIM("STSDTB"), ''), 'A') AS status,
            TRIM(COALESCE("AGPDTB", '')) AS agp,
            TRIM(COALESCE("ASGDTB", '')) AS asg,
            TRIM(COALESCE("ATPDTB", '')) AS atp,
            TRIM(COALESCE("ARNDTB", '')) AS arn,
            TRIM(COALESCE("FORDTB", '')) AS forg,
            TRIM(COALESCE("TORDTB", '')) AS torg,
            COALESCE("PCDTB", 0) AS pct
        FROM iszdta."GSKDTB"
        WHERE {" AND ".join(where_clauses)}
        ORDER BY "AGPDTB" ASC, "ASGDTB" ASC, "ATPDTB" ASC, "ARNDTB" ASC, "FORDTB" ASC, "TORDTB" ASC
    '''), params).mappings().fetchall()

    items = []
    total_pct = 0.0
    for r in rows:
        acc_code = format_account_1123(r["agp"], r["asg"], r["atp"], r["arn"])
        forg = str(r["forg"] or "").strip()
        torg = str(r["torg"] or "").strip()
        pct = float(r["pct"] or 0)
        sts = str(r["status"] or "A").strip() or "A"
        if sts == "A":
            total_pct += pct
        torg_name = _lookup_org8_flexible(db, torg)
        forg_name = _lookup_org8_flexible(db, forg)
        acc_name = _lookup_account_name(db, r["agp"], r["asg"], r["atp"], r["arn"], cmp_clean)
        items.append({
            "account_code": acc_code,
            "account_name": acc_name,
            "agp": str(r["agp"] or "").strip(),
            "asg": str(r["asg"] or "").strip(),
            "atp": str(r["atp"] or "").strip(),
            "arn": str(r["arn"] or "").strip(),
            "from_org": forg,
            "from_org_name": forg_name,
            "to_org": torg,
            "to_org_name": torg_name,
            "dept_code": torg,
            "dept_name": torg_name,
            "percent": round(pct, 2),
            "status": sts,
        })

    return {
        "company_code": cmp_clean,
        "company_name": resolve_company_name(db, cmp_clean),
        "allocations": items,
        "total": len(items),
        "total_percent": round(total_pct, 2),
    }


def _upsert_single_allocation(db: Session, item: Dict[str, Any], default_cmp: str = "99") -> Dict[str, Any]:
    cmp_c = str(item.get("company_code") or default_cmp or "99").strip()[:2]
    if item.get("agp") is not None:
        agp = str(item.get("agp") or "").strip()[:1]
        asg = str(item.get("asg") or "").strip()[:1]
        atp = str(item.get("atp") or "").strip()[:2]
        arn = str(item.get("arn") or "").strip()[:3]
    else:
        acc_raw = str(item.get("account_code") or "0-0-00-000").strip()
        agp, asg, atp, arn = parse_account_parts(acc_raw)
    if not agp:
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสบัญชีสำหรับปันส่วน")

    forg = _normalize_org8(str(item.get("from_org") or f"{cmp_c}0000"), cmp_c)
    torg_raw = item.get("to_org") or item.get("dept_code") or ""
    if not str(torg_raw).strip():
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสหน่วยงานปลายทาง")
    torg = _normalize_org8(str(torg_raw), cmp_c)

    pct = float(item.get("percent", 0) or 0)
    if pct < 0 or pct > 100:
        raise HTTPException(status_code=400, detail="อัตราส่วนปันส่วน (%) ต้องอยู่ระหว่าง 0 ถึง 100")

    sts = str(item.get("status", "A") or "A").strip().upper()[:1]
    if sts not in {"A", "I"}:
        raise HTTPException(status_code=400, detail="สถานะต้องเป็น A (ใช้งาน) หรือ I (ยกเลิก)")

    params = {
        "sts": sts, "agp": agp, "asg": asg, "atp": atp, "arn": arn,
        "forg": forg, "torg": torg, "pct": pct,
    }
    exists = db.execute(text('''
        SELECT count(*) FROM iszdta."GSKDTB"
        WHERE TRIM("AGPDTB") = :agp AND TRIM(COALESCE("ASGDTB", '')) = :asg
          AND TRIM(COALESCE("ATPDTB", '')) = :atp AND TRIM(COALESCE("ARNDTB", '')) = :arn
          AND TRIM("FORDTB") = :forg AND TRIM("TORDTB") = :torg
    '''), params).scalar()
    if exists and exists > 0:
        db.execute(text('''
            UPDATE iszdta."GSKDTB"
            SET "STSDTB" = :sts, "PCDTB" = :pct
            WHERE TRIM("AGPDTB") = :agp AND TRIM(COALESCE("ASGDTB", '')) = :asg
              AND TRIM(COALESCE("ATPDTB", '')) = :atp AND TRIM(COALESCE("ARNDTB", '')) = :arn
              AND TRIM("FORDTB") = :forg AND TRIM("TORDTB") = :torg
        '''), params)
    else:
        db.execute(text('''
            INSERT INTO iszdta."GSKDTB" (
                "STSDTB", "AGPDTB", "ASGDTB", "ATPDTB", "ARNDTB", "FORDTB", "TORDTB", "PCDTB"
            ) VALUES (:sts, :agp, :asg, :atp, :arn, :forg, :torg, :pct)
        '''), params)

    group_sum = db.execute(text('''
        SELECT COALESCE(SUM("PCDTB"), 0) FROM iszdta."GSKDTB"
        WHERE TRIM("AGPDTB") = :agp AND TRIM(COALESCE("ASGDTB", '')) = :asg
          AND TRIM(COALESCE("ATPDTB", '')) = :atp AND TRIM(COALESCE("ARNDTB", '')) = :arn
          AND TRIM("FORDTB") = :forg AND COALESCE(NULLIF(TRIM("STSDTB"), ''), 'A') = 'A'
    '''), params).scalar() or 0
    return {"account_code": format_account_1123(agp, asg, atp, arn), "from_org": forg, "to_org": torg, "group_total_percent": round(float(group_sum), 2)}


def save_allocations(db: Session, payload: Any, company_code: str = "99") -> Dict[str, Any]:
    items = payload if isinstance(payload, list) else [payload]
    if not items:
        raise HTTPException(status_code=400, detail="ไม่มีรายการปันส่วนที่ต้องการบันทึก")
    try:
        last_res = {}
        for it in items:
            last_res = _upsert_single_allocation(db, it, company_code)
        db.commit()
    except HTTPException:
        db.rollback()
        raise
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"ไม่สามารถบันทึกข้อมูลการปันส่วนได้: {str(exc)}")

    grp_sum = last_res.get("group_total_percent", 0.0)
    warn = None
    if abs(grp_sum - 100.0) > 0.01:
        warn = f"ผลรวมสัดส่วนปันส่วนของบัญชี {last_res.get('account_code')} อยู่ที่ {grp_sum:.2f}% (ยังไม่ครบ 100.00%)"
    res = list_allocations(db, company_code=company_code)
    res["status"] = "success"
    res["message"] = "บันทึกข้อมูลการปันส่วนรายได้และค่าใช้จ่ายเรียบร้อยแล้ว"
    if warn:
        res["warning"] = warn
    return res


def delete_allocation(
    db: Session,
    to_org: str,
    account_code: Optional[str] = None,
    from_org: Optional[str] = None,
) -> Dict[str, Any]:
    params: Dict[str, Any] = {"torg": to_org.strip()}
    where_clauses = ['TRIM("TORDTB") = :torg']
    if account_code and account_code.strip():
        agp, asg, atp, arn = parse_account_parts(account_code)
        where_clauses.extend([
            'TRIM("AGPDTB") = :agp',
            'TRIM(COALESCE("ASGDTB", \'\')) = :asg',
            'TRIM(COALESCE("ATPDTB", \'\')) = :atp',
            'TRIM(COALESCE("ARNDTB", \'\')) = :arn',
        ])
        params.update({"agp": agp, "asg": asg, "atp": atp, "arn": arn})
    if from_org and from_org.strip():
        where_clauses.append('TRIM("FORDTB") = :forg')
        params["forg"] = from_org.strip()
    try:
        db.execute(text(f'DELETE FROM iszdta."GSKDTB" WHERE {" AND ".join(where_clauses)}'), params)
        db.commit()
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"ไม่สามารถลบรายการปันส่วนได้: {str(exc)}")
    return {"status": "success", "message": f"ลบรายการปันส่วนหน่วยงาน {to_org} เรียบร้อยแล้ว"}


def get_fnr110_report(db: Session, report_code: Optional[str] = None) -> Dict[str, Any]:
    rep = (report_code or "").strip()
    where_sql = 'TRIM(r12."REPR12") = :rep' if rep else "1=1"
    params = {"rep": rep} if rep else {}
    rows = db.execute(text(f'''
        SELECT
            TRIM(r12."REPR12") AS report_code,
            TRIM(COALESCE(r11."TNMR11", '')) AS report_name_th,
            TRIM(COALESCE(r11."ENMR11", '')) AS report_name_en,
            TRIM(COALESCE(r11."LAYR11", r12."LAYR12", '01')) AS layout_code,
            r12."RLNR12" AS line_no,
            TRIM(COALESCE(r12."ENMR12", '')) AS eng_name,
            TRIM(COALESCE(r12."TNMR12", '')) AS thai_name,
            COALESCE(r12."REFR12", 0) AS ref_line,
            TRIM(COALESCE(r12."VALR12", '')) AS val_type,
            TRIM(COALESCE(r12."PRNR12", '')) AS print_level,
            TRIM(COALESCE(r12."UNLR12", '')) AS underline,
            TRIM(COALESCE(r12."AMTR12", '')) AS amt_sign,
            TRIM(COALESCE(r12."FM1R12", '')) AS fm1,
            TRIM(COALESCE(r12."FM2R12", '')) AS fm2,
            COALESCE(NULLIF(TRIM(r12."STSR12"), ''), 'A') AS status
        FROM iszdta."GSKR12" r12
        LEFT JOIN iszdta."GSKR11" r11
            ON TRIM(r12."REPR12") = TRIM(r11."REPR11") AND COALESCE(r11."RLNR11", 0) = 0
        WHERE {where_sql}
        ORDER BY r12."REPR12" ASC, r12."RLNR12" ASC
    '''), params).mappings().fetchall()

    items = [
        {
            "report_code": str(r["report_code"] or "").strip(),
            "report_name_th": str(r["report_name_th"] or "").strip(),
            "report_name_en": str(r["report_name_en"] or "").strip(),
            "layout_code": str(r["layout_code"] or "01").strip().zfill(2),
            "line_no": int(r["line_no"] or 0),
            "eng_name": str(r["eng_name"] or "").strip(),
            "thai_name": str(r["thai_name"] or "").strip(),
            "ref_line": int(r["ref_line"] or 0),
            "val_type": str(r["val_type"] or "").strip(),
            "print_level": str(r["print_level"] or "").strip(),
            "underline": str(r["underline"] or "").strip(),
            "amt_sign": str(r["amt_sign"] or "").strip(),
            "fm1": str(r["fm1"] or "").strip(),
            "fm2": str(r["fm2"] or "").strip(),
            "status": str(r["status"] or "A").strip() or "A",
        }
        for r in rows
    ]
    return {"report_code": rep, "total": len(items), "items": items}


def get_fnr120_report(db: Session, report_code: Optional[str] = None) -> Dict[str, Any]:
    rep = (report_code or "").strip()
    where_sql = 'TRIM(m."REPRM2") = :rep' if rep else "1=1"
    params = {"rep": rep} if rep else {}
    rows = db.execute(text(f'''
        SELECT
            TRIM(m."REPRM2") AS report_code,
            TRIM(COALESCE(r11."TNMR11", '')) AS report_name_th,
            TRIM(COALESCE(r11."ENMR11", '')) AS report_name_en,
            TRIM(COALESCE(r11."LAYR11", m."LAYRM2", '01')) AS layout_code,
            m."RLNRM2" AS line_no,
            COALESCE(m."RNORM2", 1) AS seq_no,
            TRIM(COALESCE(r12."ENMR12", '')) AS eng_name,
            TRIM(COALESCE(r12."TNMR12", '')) AS thai_name,
            TRIM(COALESCE(m."SAGRM2", '')) AS sag, TRIM(COALESCE(m."SASRM2", '')) AS sas,
            TRIM(COALESCE(m."SATRM2", '')) AS sat, TRIM(COALESCE(m."SARRM2", '')) AS sar,
            TRIM(COALESCE(m."EAGRM2", '')) AS eag, TRIM(COALESCE(m."EASRM2", '')) AS eas,
            TRIM(COALESCE(m."EATRM2", '')) AS eat, TRIM(COALESCE(m."EARRM2", '')) AS ear,
            TRIM(COALESCE(m."ACTRM2", '')) AS action_code,
            TRIM(COALESCE(m."TOCRM2", '')) AS to_col,
            TRIM(COALESCE(m."ORGRM2", '')) AS org_code,
            TRIM(COALESCE(m."VALRM2", '')) AS val_type,
            COALESCE(NULLIF(TRIM(m."STSRM2"), ''), 'A') AS status
        FROM iszdta."GSKRM2" m
        LEFT JOIN iszdta."GSKR11" r11
            ON TRIM(m."REPRM2") = TRIM(r11."REPR11") AND COALESCE(r11."RLNR11", 0) = 0
        LEFT JOIN iszdta."GSKR12" r12
            ON TRIM(m."REPRM2") = TRIM(r12."REPR12") AND m."RLNRM2" = r12."RLNR12"
        WHERE {where_sql}
        ORDER BY m."REPRM2" ASC, m."RLNRM2" ASC, m."RNORM2" ASC
    '''), params).mappings().fetchall()

    items = []
    for r in rows:
        org_raw = str(r["org_code"] or "").strip()
        items.append({
            "report_code": str(r["report_code"] or "").strip(),
            "report_name_th": str(r["report_name_th"] or "").strip(),
            "report_name_en": str(r["report_name_en"] or "").strip(),
            "layout_code": str(r["layout_code"] or "01").strip().zfill(2),
            "line_no": int(r["line_no"] or 0),
            "seq_no": int(r["seq_no"] or 1),
            "eng_name": str(r["eng_name"] or "").strip(),
            "thai_name": str(r["thai_name"] or "").strip(),
            "start_acc": format_account_1123(r["sag"], r["sas"], r["sat"], r["sar"]),
            "end_acc": format_account_1123(r["eag"], r["eas"], r["eat"], r["ear"]),
            "action_code": str(r["action_code"] or "").strip(),
            "to_col": str(r["to_col"] or "").strip(),
            "org_code": org_raw,
            "org_formatted": _format_org8(org_raw),
            "val_type": str(r["val_type"] or "").strip(),
            "status": str(r["status"] or "A").strip() or "A",
        })
    return {"report_code": rep, "total": len(items), "items": items}


def get_fnr130_report(db: Session, report_code: Optional[str] = None) -> Dict[str, Any]:
    rep = (report_code or "").strip()
    where_sql = 'TRIM(m."REPRM3") = :rep' if rep else "1=1"
    params = {"rep": rep} if rep else {}
    rows = db.execute(text(f'''
        SELECT
            TRIM(m."REPRM3") AS report_code,
            TRIM(COALESCE(r11."TNMR11", '')) AS report_name_th,
            TRIM(COALESCE(r11."ENMR11", '')) AS report_name_en,
            TRIM(COALESCE(r11."LAYR11", m."LAYRM3", '01')) AS layout_code,
            m."RLNRM3" AS line_no,
            COALESCE(m."RNORM3", 1) AS seq_no,
            TRIM(COALESCE(r12."ENMR12", '')) AS eng_name,
            TRIM(COALESCE(r12."TNMR12", '')) AS thai_name,
            TRIM(COALESCE(m."SLNRM3", '')) AS sln,
            TRIM(COALESCE(m."ELNRM3", '')) AS eln,
            TRIM(COALESCE(m."FRCRM3", '1')) AS from_col,
            TRIM(COALESCE(m."ACTRM3", 'A')) AS action_code,
            TRIM(COALESCE(m."TOCRM3", '1')) AS to_col,
            COALESCE(NULLIF(TRIM(m."STSRM3"), ''), 'A') AS status
        FROM iszdta."GSKRM3" m
        LEFT JOIN iszdta."GSKR11" r11
            ON TRIM(m."REPRM3") = TRIM(r11."REPR11") AND COALESCE(r11."RLNR11", 0) = 0
        LEFT JOIN iszdta."GSKR12" r12
            ON TRIM(m."REPRM3") = TRIM(r12."REPR12") AND m."RLNRM3" = r12."RLNR12"
        WHERE {where_sql}
        ORDER BY m."REPRM3" ASC, m."RLNRM3" ASC, m."RNORM3" ASC
    '''), params).mappings().fetchall()

    items = []
    for r in rows:
        rep_c = str(r["report_code"] or "").strip()
        s_fmt, _, s_ln = _format_rm3_line(r["sln"], rep_c)
        e_fmt, _, e_ln = _format_rm3_line(r["eln"], rep_c)
        frc_raw = str(r["from_col"] or "1").strip()
        toc_raw = str(r["to_col"] or "1").strip()
        items.append({
            "report_code": rep_c,
            "report_name_th": str(r["report_name_th"] or "").strip(),
            "report_name_en": str(r["report_name_en"] or "").strip(),
            "layout_code": str(r["layout_code"] or "01").strip().zfill(2),
            "line_no": int(r["line_no"] or 0),
            "seq_no": int(r["seq_no"] or 1),
            "eng_name": str(r["eng_name"] or "").strip(),
            "thai_name": str(r["thai_name"] or "").strip(),
            "start_line": s_ln,
            "end_line": e_ln,
            "start_line_fmt": s_fmt,
            "end_line_fmt": e_fmt,
            "from_col": frc_raw if frc_raw in {"1", "2"} else "1",
            "action_code": _normalize_action(r["action_code"]),
            "to_col": toc_raw if toc_raw in {"1", "2"} else "1",
            "status": str(r["status"] or "A").strip() or "A",
        })
    return {"report_code": rep, "total": len(items), "items": items}
