"""
Finance Category 2 Routine & Calculation Engine Service (FNM210-220, FNR210-220, FNP210-230)
Database: PostgreSQL schema iszdta (GSKRB1, GSKDTE, GSKTYY, GSKTMM, GSKLYY, GSKBYY, GSKDTB, GSKFM0-9)
"""
from typing import Any, Dict, List, Optional, Tuple
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session
from .fn_shared_service import (
    format_account_1123,
    format_prefix_code,
    get_company_name_map,
    parse_account_parts,
    resolve_company_name,
)


def _format_yymmdd(val: Any) -> str:
    if val is None or int(val or 0) == 0:
        return ""
    s = str(int(val)).zfill(6)
    return f"{s[4:6]}/{s[2:4]}/{s[0:2]}"


def list_report_selection(
    db: Session,
    company_code: Optional[str] = None,
    prefix_code: Optional[str] = None,
    report_code: Optional[str] = None,
) -> Dict[str, Any]:
    where_clauses = ["1=1"]
    params: Dict[str, Any] = {}
    if company_code and company_code.strip():
        where_clauses.append('TRIM(rb."CMPRB1") = :cmp')
        params["cmp"] = company_code.strip()
    if prefix_code and prefix_code.strip():
        where_clauses.append('TRIM(COALESCE(rb."PFXRB1", \'\')) = :pfx')
        params["pfx"] = prefix_code.strip()
    if report_code and report_code.strip():
        where_clauses.append('TRIM(rb."REPRB1") = :rep')
        params["rep"] = report_code.strip()

    rows = db.execute(text(f'''
        SELECT
            COALESCE(NULLIF(TRIM(rb."STSRB1"), ''), 'A') AS status,
            TRIM(rb."CMPRB1") AS company_code,
            TRIM(COALESCE(rb."PFXRB1", '')) AS prefix_code,
            TRIM(rb."REPRB1") AS report_code,
            COALESCE(NULLIF(TRIM(rb."RNDRB1"), ''), 'Y') AS need_calc,
            TRIM(COALESCE(r11."TNMR11", '')) AS report_name_th,
            TRIM(COALESCE(r11."ENMR11", '')) AS report_name_en,
            TRIM(COALESCE(r11."LAYR11", '01')) AS layout_code,
            TRIM(COALESCE(org."TNMORG", '')) AS prefix_name_th,
            TRIM(COALESCE(org."ENMORG", '')) AS prefix_name_en
        FROM iszdta."GSKRB1" rb
        LEFT JOIN iszdta."GSKR11" r11
            ON TRIM(rb."REPRB1") = TRIM(r11."REPR11") AND COALESCE(r11."RLNR11", 0) = 0
        LEFT JOIN iszdta."GSKORG" org
            ON TRIM(rb."CMPRB1") = TRIM(org."CMPORG")
            AND TRIM(COALESCE(rb."PFXRB1", '')) = (TRIM(COALESCE(org."DIVORG", '')) || TRIM(COALESCE(org."DEPORG", '')) || TRIM(COALESCE(org."SECORG", '')))
        WHERE {" AND ".join(where_clauses)}
        ORDER BY
            CASE WHEN TRIM(COALESCE(rb."PFXRB1", '')) = '' THEN 0 ELSE 1 END ASC,
            rb."CMPRB1" ASC,
            TRIM(COALESCE(rb."PFXRB1", '')) ASC,
            rb."REPRB1" ASC
    '''), params).mappings().fetchall()

    cmp_names = get_company_name_map(db)
    items = []
    for r in rows:
        cmp_c = str(r["company_code"] or "").strip()
        pfx = str(r["prefix_code"] or "").strip()
        rep_c = str(r["report_code"] or "").strip()
        items.append({
            "company_code": cmp_c,
            "company_name": cmp_names.get(cmp_c, f"บริษัท {cmp_c}"),
            "prefix_code": pfx,
            "prefix_formatted": format_prefix_code(pfx) if pfx else "",
            "prefix_name_th": str(r["prefix_name_th"] or "").strip(),
            "prefix_name_en": str(r["prefix_name_en"] or "").strip(),
            "report_code": rep_c,
            "report_name_th": str(r["report_name_th"] or f"รูปแบบรายงาน {rep_c}").strip(),
            "report_name_en": str(r["report_name_en"] or "").strip(),
            "layout_code": str(r["layout_code"] or "01").strip().zfill(2),
            "status": str(r["status"] or "A").strip() or "A",
            "need_calc": str(r["need_calc"] or "Y").strip() or "Y",
        })
    return {"total": len(items), "items": items}


def save_report_selection(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
    cmp_c = str(payload.get("company_code", "") or "").strip()[:2]
    pfx = str(payload.get("prefix_code", "") or "").strip().replace("-", "")[:6]
    rep = str(payload.get("report_code", "") or "").strip()[:2]
    sts = str(payload.get("status", "A") or "A").strip().upper()[:1]
    rnd = str(payload.get("need_calc", "Y") or "Y").strip().upper()[:1]

    if not rep:
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสรูปแบบรายงาน")
    if sts not in {"A", "I"}:
        raise HTTPException(status_code=400, detail="สถานะต้องเป็น A (ใช้งาน) หรือ I (ยกเลิก)")
    if rnd not in {"Y", "N"}:
        raise HTTPException(status_code=400, detail="ค่าต้องการคำนวณต้องเป็น Y (ต้องการ) หรือ N (ไม่ต้องการ)")

    if cmp_c:
        cmp_ok = db.execute(
            text('SELECT count(*) FROM iszdta."GSKORG" WHERE TRIM("CMPORG") = :c AND TRIM(COALESCE("DIVORG", \'\')) = \'\''),
            {"c": cmp_c},
        ).scalar()
        if not cmp_ok:
            raise HTTPException(status_code=400, detail=f"ไม่พบรหัสบริษัท {cmp_c} ในระบบ")

    if cmp_c and pfx:
        pfx_ok = db.execute(text('''
            SELECT count(*) FROM iszdta."GSKORG"
            WHERE TRIM("CMPORG") = :c
              AND (TRIM(COALESCE("DIVORG", '')) || TRIM(COALESCE("DEPORG", '')) || TRIM(COALESCE("SECORG", ''))) = :pfx
        '''), {"c": cmp_c, "pfx": pfx}).scalar()
        if not pfx_ok:
            raise HTTPException(status_code=400, detail=f"ไม่พบรหัสหน่วยงาน {format_prefix_code(pfx)} ภายใต้บริษัท {cmp_c}")

    rep_ok = db.execute(
        text('SELECT count(*) FROM iszdta."GSKR11" WHERE TRIM("REPR11") = :rep AND COALESCE("RLNR11", 0) = 0'),
        {"rep": rep},
    ).scalar()
    if not rep_ok:
        raise HTTPException(status_code=400, detail=f"ไม่พบรหัสรูปแบบรายงาน {rep} ในระบบ")

    try:
        exists = db.execute(text('''
            SELECT count(*) FROM iszdta."GSKRB1"
            WHERE TRIM(COALESCE("CMPRB1", '')) = :cmp
              AND TRIM(COALESCE("PFXRB1", '')) = :pfx
              AND TRIM("REPRB1") = :rep
        '''), {"cmp": cmp_c, "pfx": pfx, "rep": rep}).scalar()

        if exists and exists > 0:
            db.execute(text('''
                UPDATE iszdta."GSKRB1"
                SET "STSRB1" = :sts, "RNDRB1" = :rnd
                WHERE TRIM(COALESCE("CMPRB1", '')) = :cmp
                  AND TRIM(COALESCE("PFXRB1", '')) = :pfx
                  AND TRIM("REPRB1") = :rep
            '''), {"sts": sts, "rnd": rnd, "cmp": cmp_c, "pfx": pfx, "rep": rep})
        else:
            db.execute(text('''
                INSERT INTO iszdta."GSKRB1" ("STSRB1", "CMPRB1", "PFXRB1", "REPRB1", "RNDRB1")
                VALUES (:sts, :cmp, :pfx, :rep, :rnd)
            '''), {"sts": sts, "cmp": cmp_c, "pfx": pfx, "rep": rep, "rnd": rnd})
        db.commit()
    except HTTPException:
        raise
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"ไม่สามารถบันทึกรายการเลือกรายงานได้: {str(exc)}")

    pfx_label = format_prefix_code(pfx) if pfx else "(ว่าง — ทุกหน่วยงาน)"
    was_updated = bool(exists and exists > 0)
    action_msg = (
        f"อัปเดตรายการเดิม: รายงาน {rep} (บริษัท {cmp_c or 'ทั้งหมด'} หน่วยงาน {pfx_label}) เรียบร้อยแล้ว"
        if was_updated
        else f"เพิ่มการเลือกรายงาน {rep} (บริษัท {cmp_c or 'ทั้งหมด'} หน่วยงาน {pfx_label}) เรียบร้อยแล้ว"
    )
    return {
        "status": "success",
        "action": "updated" if was_updated else "created",
        "message": action_msg,
        "data": {
            "company_code": cmp_c, "prefix_code": pfx, "report_code": rep,
            "status": sts, "need_calc": rnd,
        },
    }


def delete_report_selection(db: Session, company_code: str, prefix_code: str, report_code: str) -> Dict[str, Any]:
    try:
        db.execute(text('''
            DELETE FROM iszdta."GSKRB1"
            WHERE TRIM(COALESCE("CMPRB1", '')) = :cmp
              AND TRIM(COALESCE("PFXRB1", '')) = :pfx
              AND TRIM("REPRB1") = :rep
        '''), {
            "cmp": (company_code or "").strip(),
            "pfx": (prefix_code or "").strip().replace("-", ""),
            "rep": (report_code or "").strip(),
        })
        db.commit()
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"ไม่สามารถลบรายการเลือกรายงานได้: {str(exc)}")
    return {"status": "success", "message": f"ลบการเลือกรายงาน {report_code} เรียบร้อยแล้ว"}


_FM_ZERO_COLS: Dict[int, List[str]] = {
    1: ["CATFM1", "LATFM1", "VARFM1", "PCFM1"],
    2: ["CATFM2", "CBGFM2", "CVAFM2", "PCFM2", "YATFM2", "YBGFM2", "YVAFM2", "YPCFM2"],
    3: ["CATFM3", "CPCFM3", "CBGFM3", "CBPFM3", "YATFM3", "YPCFM3", "YBGFM3", "YBPFM3"],
    4: ["CATFM4", "LATFM4", "CVAFM4", "CPCFM4", "YATFM4", "LYAFM4", "YVAFM4", "YPCFM4"],
    5: ["CBGFM5", "CBPFM5", "CATFM5", "CAPFM5", "CVAFM5", "CPCFM5", "YBGFM5", "YBPFM5", "YATFM5", "YAPFM5", "YVAFM5", "YPCFM5"],
    6: ["CP1FM6", "CA1FM6", "CP2FM6", "CA2FM6", "CP3FM6", "CA3FM6", "CP4FM6", "CA4FM6", "CP5FM6", "CA5FM6"],
    7: ["YATFM7", "YPCFM7", "YLPFM7", "YLCFM7", "YBFFM7", "YPBFM7", "VARFM7", "PVRFM7", "VBGFM7", "VPBFM7"],
    8: ["YATFM8", "YPCFM8", "YLPFM8", "YLCFM8", "YBGFM8", "YPBFM8", "VARFM8", "PVRFM8", "VBGFM8", "VPBFM8"],
    9: ["CATFM9", "CPCFM9", "CLPFM9", "CLCFM9", "CBGFM9", "CPBFM9", "VARFM9", "PVRFM9", "VBGFM9", "VPBFM9"],
}


def prepare_work_files(db: Session, year: int, period: int) -> Dict[str, Any]:
    """FNP210: Clear GSKFM0..GSKFM9 and prepare report working files from GSKRB1/GSKDTE/GSKR11/GSKR12/GSKRM4."""
    if period < 1 or period > 12:
        raise HTTPException(status_code=400, detail="งวดบัญชีต้องอยู่ระหว่าง 1 ถึง 12")
    if year < 0 or year > 99:
        raise HTTPException(status_code=400, detail="กรุณาระบุปีบัญชี 2 หลัก (เช่น 26)")

    dte_col = f'"D{str(period).zfill(2)}DTE"'
    counts: Dict[str, int] = {str(i): 0 for i in range(10)}

    try:
        with db.begin_nested():
            for idx in range(10):
                db.execute(text(f'DELETE FROM iszdta."GSKFM{idx}"'))

            rb_rows = db.execute(text('''
                SELECT TRIM(COALESCE("CMPRB1", '')) AS cmp,
                       TRIM(COALESCE("PFXRB1", '')) AS pfx,
                       TRIM("REPRB1") AS rep,
                       TRIM("RNDRB1") AS rnd
                FROM iszdta."GSKRB1"
                WHERE COALESCE(NULLIF(TRIM("STSRB1"), ''), 'A') = 'A'
                  AND TRIM("RNDRB1") = 'Y'
                ORDER BY "CMPRB1" ASC, "PFXRB1" ASC, "REPRB1" ASC
            ''')).mappings().fetchall()

            if not rb_rows:
                raise HTTPException(status_code=400, detail="ไม่พบรายการรูปแบบรายงานที่เปิดใช้งานและเลือกคำนวณ")

            for rb in rb_rows:
                cmp_c = str(rb["cmp"] or "").strip()
                pfx = str(rb["pfx"] or "").strip()
                rep = str(rb["rep"] or "").strip()
                rnd = str(rb["rnd"] or "Y").strip()
                org8 = f"{cmp_c.ljust(2)[:2]}{pfx.ljust(6)[:6]}"

                sdm = db.execute(text(f'''
                    SELECT COALESCE({dte_col}, 0) FROM iszdta."GSKDTE"
                    WHERE "YARDTE" = :yr AND TRIM("CMPDTE") = :cmp AND TRIM("SEDDTE") = 'S'
                    LIMIT 1
                '''), {"yr": year, "cmp": cmp_c}).scalar() or 0
                edm = db.execute(text(f'''
                    SELECT COALESCE({dte_col}, 0) FROM iszdta."GSKDTE"
                    WHERE "YARDTE" = :yr AND TRIM("CMPDTE") = :cmp AND TRIM("SEDDTE") = 'E'
                    LIMIT 1
                '''), {"yr": year, "cmp": cmp_c}).scalar() or 0

                db.execute(text('''
                    INSERT INTO iszdta."GSKFM0" (
                        "STSFM0", "YARFM0", "ORGFM0", "RCDFM0", "RLNFM0", "LAYFM0", "SDMFM0", "EDMFM0"
                    ) VALUES ('A', :yr, :org, :rep, 0, '00', :sdm, :edm)
                '''), {"yr": year, "org": org8, "rep": rep, "sdm": int(sdm), "edm": int(edm)})
                counts["0"] += 1

                r11 = db.execute(text('''
                    SELECT COALESCE(NULLIF(TRIM("SUBR11"), ''), 'N') AS sub,
                           TRIM(COALESCE("CPYR11", '')) AS cpy
                    FROM iszdta."GSKR11"
                    WHERE TRIM("REPR11") = :rep AND COALESCE("RLNR11", 0) = 0
                    LIMIT 1
                '''), {"rep": rep}).mappings().first()
                sub_flag = str(r11["sub"] if r11 else "N").strip() or "N"
                cpy_flag = str(r11["cpy"] if r11 else "").strip()

                rm4_cnt = db.execute(
                    text('SELECT count(*) FROM iszdta."GSKRM4" WHERE TRIM("REPRM4") = :rep'),
                    {"rep": rep},
                ).scalar() or 0
                srp_flag = "1" if rm4_cnt > 0 else "2"

                r12_rows = db.execute(text('''
                    SELECT "RLNR12" AS rln, TRIM(COALESCE("LAYR12", '01')) AS lay,
                           COALESCE("REFR12", 0) AS ref, TRIM(COALESCE("VALR12", '1')) AS val,
                           TRIM(COALESCE("FM2R12", '')) AS fmu
                    FROM iszdta."GSKR12"
                    WHERE TRIM("REPR12") = :rep AND COALESCE(NULLIF(TRIM("STSR12"), ''), 'A') != 'I'
                    ORDER BY "RLNR12" ASC
                '''), {"rep": rep}).mappings().fetchall()

                for r12 in r12_rows:
                    lay_str = str(r12["lay"] or "01").strip().zfill(2)
                    if not lay_str.isdigit() or not (1 <= int(lay_str) <= 9):
                        continue
                    idx = int(lay_str)
                    zero_cols = _FM_ZERO_COLS[idx]
                    extra_cols = ['"SRPFM6"'] if idx == 6 else []
                    extra_vals = [":srp"] if idx == 6 else []
                    col_list = (
                        f'"STSFM{idx}", "YARFM{idx}", "ORGFM{idx}", "RCDFM{idx}", "RLNFM{idx}", '
                        f'"LAYFM{idx}", "REFFM{idx}", "VALFM{idx}", "FMUFM{idx}", '
                        + ", ".join(f'"{c}"' for c in zero_cols)
                        + (", " + ", ".join(extra_cols) if extra_cols else "")
                        + f', "SUBFM{idx}", "CPYFM{idx}", "RNDFM{idx}"'
                    )
                    val_list = (
                        ":sts, :yr, :org, :rep, :rln, :lay, :ref, :val, :fmu, "
                        + ", ".join("0" for _ in zero_cols)
                        + (", " + ", ".join(extra_vals) if extra_vals else "")
                        + ", :sub, :cpy, :rnd"
                    )
                    ins_params: Dict[str, Any] = {
                        "sts": "A", "yr": year, "org": org8, "rep": rep,
                        "rln": int(r12["rln"]), "lay": lay_str,
                        "ref": int(r12["ref"] or 0), "val": str(r12["val"] or "1")[:1],
                        "fmu": str(r12["fmu"] or " ")[:1], "sub": sub_flag[:1],
                        "cpy": cpy_flag[:2], "rnd": rnd[:1],
                    }
                    if idx == 6:
                        ins_params["srp"] = srp_flag
                    db.execute(text(f'INSERT INTO iszdta."GSKFM{idx}" ({col_list}) VALUES ({val_list})'), ins_params)
                    counts[str(idx)] += 1
        db.commit()
    except HTTPException:
        db.rollback()
        raise
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"ไม่สามารถเตรียมแฟ้มคำนวณงบการเงินได้: {str(exc)}")

    total_rows = sum(counts.values())
    return {
        "status": "success",
        "year": year,
        "period": period,
        "reports_prepared": counts["0"],
        "counts_by_format": counts,
        "total_rows": total_rows,
        "message": f"เตรียมแฟ้มคำนวณงบการเงิน ปี {year:02d} งวดที่ {period} จำนวน {counts['0']} รายงาน ({total_rows:,} บรรทัด) เรียบร้อยแล้ว",
    }


def copy_working_paper(
    db: Session,
    year: int,
    period: int,
    company_code: Optional[str] = None,
) -> Dict[str, Any]:
    """FNP220: Clear GSKTMM and copy active GSKTYY for year + LEFT JOIN GSKLYY (BFALYY/PFALYY)."""
    if period < 1 or period > 12:
        raise HTTPException(status_code=400, detail="งวดบัญชีต้องอยู่ระหว่าง 1 ถึง 12")
    if year < 0 or year > 99:
        raise HTTPException(status_code=400, detail="กรุณาระบุปีบัญชี 2 หลัก (เช่น 26)")

    cmp_clean = (company_code or "").strip()
    try:
        with db.begin_nested():
            if cmp_clean:
                db.execute(text('DELETE FROM iszdta."GSKTMM" WHERE TRIM("CMPTMM") = :c'), {"c": cmp_clean})
                cmp_filter = ' AND TRIM(t."CMPTYY") = :c'
                params: Dict[str, Any] = {"yr": year, "c": cmp_clean}
            else:
                db.execute(text('DELETE FROM iszdta."GSKTMM"'))
                cmp_filter = ""
                params = {"yr": year}

            res = db.execute(text(f'''
                INSERT INTO iszdta."GSKTMM" (
                    "STSTMM", "YARTMM", "CMPTMM", "AGPTMM", "ASGTMM", "ATPTMM", "ARNTMM",
                    "PFXTMM", "ACTTMM", "STTTMM",
                    "A01TMM", "A02TMM", "A03TMM", "A04TMM", "A05TMM", "A06TMM",
                    "A07TMM", "A08TMM", "A09TMM", "A10TMM", "A11TMM", "A12TMM",
                    "BFATMM", "PFATMM"
                )
                SELECT
                    'A',
                    t."YARTYY", t."CMPTYY", t."AGPTYY", t."ASGTYY", t."ATPTYY", t."ARNTYY",
                    COALESCE(t."PFXTYY", ''), COALESCE(t."ACTTYY", ' '), COALESCE(t."STTTYY", ' '),
                    COALESCE(t."A01TYY", 0), COALESCE(t."A02TYY", 0), COALESCE(t."A03TYY", 0), COALESCE(t."A04TYY", 0),
                    COALESCE(t."A05TYY", 0), COALESCE(t."A06TYY", 0), COALESCE(t."A07TYY", 0), COALESCE(t."A08TYY", 0),
                    COALESCE(t."A09TYY", 0), COALESCE(t."A10TYY", 0), COALESCE(t."A11TYY", 0), COALESCE(t."A12TYY", 0),
                    COALESCE(l."BFALYY", t."BFATYY", 0),
                    COALESCE(l."PFALYY", 0)
                FROM iszdta."GSKTYY" t
                LEFT JOIN iszdta."GSKLYY" l
                    ON l."YARLYY" = t."YARTYY"
                    AND TRIM(l."CMPLYY") = TRIM(t."CMPTYY")
                    AND TRIM(COALESCE(l."AGPLYY", '')) = TRIM(COALESCE(t."AGPTYY", ''))
                    AND TRIM(COALESCE(l."ASGLYY", '')) = TRIM(COALESCE(t."ASGTYY", ''))
                    AND TRIM(COALESCE(l."ATPLYY", '')) = TRIM(COALESCE(t."ATPTYY", ''))
                    AND TRIM(COALESCE(l."ARNLYY", '')) = TRIM(COALESCE(t."ARNTYY", ''))
                    AND TRIM(COALESCE(l."PFXLYY", '')) = TRIM(COALESCE(t."PFXTYY", ''))
                WHERE t."YARTYY" = :yr
                  AND COALESCE(NULLIF(TRIM(t."STSTYY"), ''), 'A') = 'A'
                  {cmp_filter}
            '''), params)
            count = res.rowcount
        db.commit()
    except HTTPException:
        raise
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"ไม่สามารถคัดลอกงบทดลองเข้ากระดาษทำการได้: {str(exc)}")

    return {
        "status": "success",
        "year": year,
        "period": period,
        "company_code": cmp_clean or "ALL",
        "company_name": resolve_company_name(db, cmp_clean) if cmp_clean else "ทุกบริษัท",
        "copied_count": count,
        "message": f"คัดลอกยอดงบทดลองประจำปี {year:02d} งวดที่ {period} เข้ากระดาษทำการจำนวน {count:,} รายการ เรียบร้อยแล้ว",
    }


def _validate_account_and_org(
    db: Session,
    company_code: str,
    account_code: str,
    pfx: str,
) -> Tuple[str, str, str, str, str, str]:
    agp, asg, atp, arn = parse_account_parts(account_code)
    if not agp:
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสบัญชีให้ถูกต้อง")
    ac1 = db.execute(text('''
        SELECT TRIM(COALESCE("ACTAC1", ' ')) AS act, TRIM(COALESCE("STTAC1", ' ')) AS stt,
               TRIM(COALESCE("TNMAC1", '')) AS tnm
        FROM iszdta."GSKAC1"
        WHERE TRIM("CMPAC1") = :cmp
          AND TRIM(COALESCE("AGPAC1", '')) = :agp
          AND TRIM(COALESCE("ASGAC1", '')) = :asg
          AND TRIM(COALESCE("ATPAC1", '')) = :atp
          AND TRIM(COALESCE("ARNAC1", '')) = :arn
        LIMIT 1
    '''), {"cmp": company_code, "agp": agp, "asg": asg, "atp": atp, "arn": arn}).mappings().first()
    if not ac1:
        raise HTTPException(status_code=400, detail=f"ไม่พบรหัสบัญชี {account_code} ในผังบัญชีของบริษัท {company_code}")

    if pfx:
        org_cnt = db.execute(text('''
            SELECT count(*) FROM iszdta."GSKORG"
            WHERE TRIM("CMPORG") = :cmp
              AND (TRIM(COALESCE("DIVORG", '')) || TRIM(COALESCE("DEPORG", '')) || TRIM(COALESCE("SECORG", ''))) = :pfx
        '''), {"cmp": company_code, "pfx": pfx}).scalar()
        if not org_cnt:
            raise HTTPException(status_code=400, detail=f"ไม่พบรหัสหน่วยงาน {format_prefix_code(pfx)} ในบริษัท {company_code}")

    return agp, asg, atp, arn, str(ac1["act"] or " "), str(ac1["stt"] or " ")


def _upsert_tmm_leg(
    db: Session,
    year: int,
    company_code: str,
    agp: str,
    asg: str,
    atp: str,
    arn: str,
    pfx: str,
    act: str,
    stt: str,
    period: int,
    dr_cr: str,
    amount: float,
) -> None:
    p_col = f'"A{str(period).zfill(2)}TMM"'
    delta = amount if dr_cr == "DR" else -amount
    params = {
        "yr": year, "cmp": company_code, "agp": agp, "asg": asg, "atp": atp, "arn": arn, "pfx": pfx,
    }
    exists = db.execute(text('''
        SELECT count(*) FROM iszdta."GSKTMM"
        WHERE "YARTMM" = :yr AND TRIM("CMPTMM") = :cmp
          AND TRIM(COALESCE("AGPTMM", '')) = :agp AND TRIM(COALESCE("ASGTMM", '')) = :asg
          AND TRIM(COALESCE("ATPTMM", '')) = :atp AND TRIM(COALESCE("ARNTMM", '')) = :arn
          AND TRIM(COALESCE("PFXTMM", '')) = :pfx
    '''), params).scalar()

    if exists and exists > 0:
        db.execute(text(f'''
            UPDATE iszdta."GSKTMM"
            SET {p_col} = COALESCE({p_col}, 0) + :delta, "STSTMM" = 'A'
            WHERE "YARTMM" = :yr AND TRIM("CMPTMM") = :cmp
              AND TRIM(COALESCE("AGPTMM", '')) = :agp AND TRIM(COALESCE("ASGTMM", '')) = :asg
              AND TRIM(COALESCE("ATPTMM", '')) = :atp AND TRIM(COALESCE("ARNTMM", '')) = :arn
              AND TRIM(COALESCE("PFXTMM", '')) = :pfx
        '''), {**params, "delta": delta})
    else:
        amts = {f"a{str(m).zfill(2)}": (delta if m == period else 0.0) for m in range(1, 13)}
        db.execute(text('''
            INSERT INTO iszdta."GSKTMM" (
                "STSTMM", "YARTMM", "CMPTMM", "AGPTMM", "ASGTMM", "ATPTMM", "ARNTMM",
                "PFXTMM", "ACTTMM", "STTTMM",
                "A01TMM", "A02TMM", "A03TMM", "A04TMM", "A05TMM", "A06TMM",
                "A07TMM", "A08TMM", "A09TMM", "A10TMM", "A11TMM", "A12TMM",
                "BFATMM", "PFATMM"
            ) VALUES (
                'A', :yr, :cmp, :agp, :asg, :atp, :arn,
                :pfx, :act, :stt,
                :a01, :a02, :a03, :a04, :a05, :a06,
                :a07, :a08, :a09, :a10, :a11, :a12,
                0, 0
            )
        '''), {**params, "act": act[:1], "stt": stt[:1], **amts})


def _extract_pfx(leg: Dict[str, Any]) -> str:
    if leg.get("prefix_code") is not None:
        return str(leg.get("prefix_code") or "").strip().replace("-", "")[:6]
    div = str(leg.get("div") or "").strip()[:2]
    dep = str(leg.get("dep") or "").strip()[:2]
    sec = str(leg.get("sec") or "").strip()[:2]
    return f"{div}{dep}{sec}"


def get_working_paper(
    db: Session,
    company_code: str = "99",
    period: int = 1,
    year: Optional[int] = None,
    prefix_code: Optional[str] = None,
    search: Optional[str] = None,
    limit: int = 500,
    offset: int = 0,
) -> Dict[str, Any]:
    """FNM220: Query persisted working paper balances directly from iszdta.GSKTMM."""
    cmp_clean = company_code.strip()
    if period < 1 or period > 12:
        raise HTTPException(status_code=400, detail="งวดบัญชีต้องอยู่ระหว่าง 1 ถึง 12")

    p_col = f'"A{str(period).zfill(2)}TMM"'
    where_clauses = ['TRIM(t."CMPTMM") = :cmp', "COALESCE(NULLIF(TRIM(t.\"STSTMM\"), ''), 'A') != 'I'"]
    params: Dict[str, Any] = {"cmp": cmp_clean, "limit": limit, "offset": offset}
    if year is not None:
        where_clauses.append('t."YARTMM" = :yr')
        params["yr"] = int(year)
    if prefix_code and prefix_code.strip():
        where_clauses.append('TRIM(COALESCE(t."PFXTMM", \'\')) = :pfx')
        params["pfx"] = prefix_code.strip().replace("-", "")
    if search and search.strip():
        term = f"%{search.strip()}%"
        where_clauses.append('''(
            TRIM(COALESCE(a."TNMAC1", '')) ILIKE :q
            OR TRIM(COALESCE(a."ENMAC1", '')) ILIKE :q
            OR (TRIM(COALESCE(t."AGPTMM", '')) || '-' || TRIM(COALESCE(t."ASGTMM", '')) || '-' || TRIM(COALESCE(t."ATPTMM", '')) || '-' || TRIM(COALESCE(t."ARNTMM", ''))) ILIKE :q
        )''')
        params["q"] = term

    where_sql = " AND ".join(where_clauses)
    agg_row = db.execute(text(f'''
        SELECT
            COUNT(*) AS cnt,
            COALESCE(SUM(CASE WHEN COALESCE(t.{p_col}, 0) > 0 THEN t.{p_col} ELSE 0 END), 0) AS sum_dr,
            COALESCE(SUM(CASE WHEN COALESCE(t.{p_col}, 0) < 0 THEN ABS(t.{p_col}) ELSE 0 END), 0) AS sum_cr
        FROM iszdta."GSKTMM" t
        LEFT JOIN iszdta."GSKAC1" a
            ON TRIM(t."AGPTMM") = TRIM(a."AGPAC1")
            AND TRIM(COALESCE(t."ASGTMM", '')) = TRIM(COALESCE(a."ASGAC1", ''))
            AND TRIM(COALESCE(t."ATPTMM", '')) = TRIM(COALESCE(a."ATPAC1", ''))
            AND TRIM(COALESCE(t."ARNTMM", '')) = TRIM(COALESCE(a."ARNAC1", ''))
            AND TRIM(a."CMPAC1") = TRIM(t."CMPTMM")
        WHERE {where_sql}
    '''), params).mappings().first()
    total_count = int(agg_row["cnt"] or 0) if agg_row else 0
    full_tot_dr = float(agg_row["sum_dr"] or 0) if agg_row else 0.0
    full_tot_cr = float(agg_row["sum_cr"] or 0) if agg_row else 0.0

    rows = db.execute(text(f'''
        SELECT
            t."YARTMM" AS year,
            TRIM(t."AGPTMM") AS acc_grp, TRIM(COALESCE(t."ASGTMM", '')) AS acc_subgrp,
            TRIM(COALESCE(t."ATPTMM", '')) AS acc_type_code, TRIM(COALESCE(t."ARNTMM", '')) AS acc_running,
            TRIM(COALESCE(t."PFXTMM", '')) AS prefix_code,
            TRIM(COALESCE(t."STTTMM", a."STTAC1", '')) AS stt_type,
            TRIM(COALESCE(a."TNMAC1", '')) AS account_name,
            TRIM(COALESCE(a."ENMAC1", '')) AS eng_name,
            TRIM(COALESCE(o."TNMORG", '')) AS org_name,
            COALESCE(t.{p_col}, 0) AS cur_balance,
            COALESCE(t."BFATMM", 0) AS bf_balance,
            COALESCE(t."PFATMM", 0) AS pf_balance
        FROM iszdta."GSKTMM" t
        LEFT JOIN iszdta."GSKAC1" a
            ON TRIM(t."AGPTMM") = TRIM(a."AGPAC1")
            AND TRIM(COALESCE(t."ASGTMM", '')) = TRIM(COALESCE(a."ASGAC1", ''))
            AND TRIM(COALESCE(t."ATPTMM", '')) = TRIM(COALESCE(a."ATPAC1", ''))
            AND TRIM(COALESCE(t."ARNTMM", '')) = TRIM(COALESCE(a."ARNAC1", ''))
            AND TRIM(a."CMPAC1") = TRIM(t."CMPTMM")
        LEFT JOIN iszdta."GSKORG" o
            ON TRIM(t."CMPTMM") = TRIM(o."CMPORG")
            AND TRIM(COALESCE(t."PFXTMM", '')) = (TRIM(COALESCE(o."DIVORG", '')) || TRIM(COALESCE(o."DEPORG", '')) || TRIM(COALESCE(o."SECORG", '')))
        WHERE {where_sql}
        ORDER BY t."YARTMM" DESC, t."AGPTMM" ASC, t."ASGTMM" ASC, t."ATPTMM" ASC, t."ARNTMM" ASC, t."PFXTMM" ASC
        LIMIT :limit OFFSET :offset
    '''), params).mappings().fetchall()

    items = []
    tot_dr = 0.0
    tot_cr = 0.0
    for idx, r in enumerate(rows):
        bal = float(r["cur_balance"] or 0)
        dr = bal if bal > 0 else 0.0
        cr = abs(bal) if bal < 0 else 0.0
        tot_dr += dr
        tot_cr += cr
        code = format_account_1123(r["acc_grp"], r["acc_subgrp"], r["acc_type_code"], r["acc_running"])
        pfx = str(r["prefix_code"] or "").strip()
        items.append({
            "line_no": offset + idx + 1,
            "year": int(r["year"] or 26),
            "account_code": code,
            "account_name": str(r["account_name"] or r["eng_name"] or code).strip(),
            "eng_name": str(r["eng_name"] or "").strip(),
            "prefix_code": pfx,
            "prefix_formatted": format_prefix_code(pfx),
            "org_name": str(r["org_name"] or "").strip(),
            "stt_type": str(r["stt_type"] or "").strip(),
            "bf_balance": round(float(r["bf_balance"] or 0), 2),
            "pf_balance": round(float(r["pf_balance"] or 0), 2),
            "cur_balance": round(bal, 2),
            "debit": round(dr, 2),
            "credit": round(cr, 2),
            "unadjusted_dr": round(dr, 2),
            "unadjusted_cr": round(cr, 2),
            "adjusted_dr": round(dr, 2),
            "adjusted_cr": round(cr, 2),
        })

    return {
        "company_code": cmp_clean,
        "company_name": resolve_company_name(db, cmp_clean),
        "period": period,
        "total": total_count,
        "total_lines": len(items),
        "totals": {
            "debit": round(full_tot_dr, 2),
            "credit": round(full_tot_cr, 2),
            "adjusted_dr": round(full_tot_dr, 2),
            "adjusted_cr": round(full_tot_cr, 2),
        },
        "items": items,
    }


def adjust_working_paper(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
    """FNM220: Balanced DR/CR reclassification persisted directly to iszdta.GSKTMM."""
    cmp_c = str(payload.get("company_code", "")).strip()
    period = int(payload.get("period", 1) or 1)
    year = int(payload.get("year", 26) or 26)
    if not cmp_c:
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสบริษัท")
    if period < 1 or period > 12:
        raise HTTPException(status_code=400, detail="งวดบัญชีต้องอยู่ระหว่าง 1 ถึง 12")

    primary = payload.get("primary") or {}
    offsets = payload.get("offsets") or []
    dr_cr_1 = str(primary.get("dr_cr", "")).strip().upper()
    if dr_cr_1 not in {"DR", "CR"}:
        raise HTTPException(status_code=400, detail="กรุณาระบุฝั่งบัญชีหลักเป็น DR (เดบิต) หรือ CR (เครดิต)")

    amt_1 = round(float(primary.get("amount", 0) or 0), 2)
    if amt_1 <= 0:
        raise HTTPException(status_code=400, detail="จำนวนเงินปรับปรุงต้องมากกว่า 0")
    if not offsets:
        raise HTTPException(status_code=400, detail="กรุณาระบุรายการบัญชีคู่ปรับปรุงอย่างน้อย 1 รายการ")

    off_sum = round(sum(float(o.get("amount", 0) or 0) for o in offsets), 2)
    if abs(off_sum - amt_1) > 0.01:
        raise HTTPException(
            status_code=400,
            detail=f"ยอดรวมบัญชีคู่ปรับปรุง ({off_sum:,.2f}) ต้องเท่ากับยอดบัญชีหลัก ({amt_1:,.2f})",
        )

    pfx_1 = _extract_pfx(primary)
    agp1, asg1, atp1, arn1, act1, stt1 = _validate_account_and_org(db, cmp_c, str(primary.get("account_code", "")), pfx_1)
    opp_drcr = "CR" if dr_cr_1 == "DR" else "DR"

    validated_offsets = []
    for off in offsets:
        o_amt = round(float(off.get("amount", 0) or 0), 2)
        if o_amt <= 0:
            raise HTTPException(status_code=400, detail="จำนวนเงินทุกรายการคู่ปรับปรุงต้องมากกว่า 0")
        o_pfx = _extract_pfx(off)
        agp2, asg2, atp2, arn2, act2, stt2 = _validate_account_and_org(db, cmp_c, str(off.get("account_code", "")), o_pfx)
        validated_offsets.append((agp2, asg2, atp2, arn2, o_pfx, act2, stt2, o_amt))

    try:
        with db.begin_nested():
            _upsert_tmm_leg(db, year, cmp_c, agp1, asg1, atp1, arn1, pfx_1, act1, stt1, period, dr_cr_1, amt_1)
            for agp2, asg2, atp2, arn2, o_pfx, act2, stt2, o_amt in validated_offsets:
                _upsert_tmm_leg(db, year, cmp_c, agp2, asg2, atp2, arn2, o_pfx, act2, stt2, period, opp_drcr, o_amt)
        db.commit()
    except HTTPException:
        raise
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"ไม่สามารถบันทึกรายการปรับปรุงกระดาษทำการได้: {str(exc)}")

    return {
        "status": "success",
        "company_code": cmp_c,
        "year": year,
        "period": period,
        "legs_updated": 1 + len(validated_offsets),
        "message": f"บันทึกรายการปรับปรุงสมดุล {dr_cr_1}/{opp_drcr} จำนวน {amt_1:,.2f} บาท (รวม {1 + len(validated_offsets)} รายการ) เรียบร้อยแล้ว",
    }


def distribute_working_paper(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
    """FNM220 F1 (DISPCT) & F2 (DISACC): Auto-distribute amount across GSKDTB rules into GSKTMM."""
    cmp_c = str(payload.get("company_code", "")).strip()
    period = int(payload.get("period", 1) or 1)
    year = int(payload.get("year", 26) or 26)
    mode = str(payload.get("mode", "F1")).strip().upper()
    dr_cr = str(payload.get("dr_cr", "")).strip().upper()
    amt = round(float(payload.get("amount", 0) or 0), 2)

    if not cmp_c:
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสบริษัท")
    if period < 1 or period > 12:
        raise HTTPException(status_code=400, detail="งวดบัญชีต้องอยู่ระหว่าง 1 ถึง 12")
    if dr_cr not in {"DR", "CR"}:
        raise HTTPException(status_code=400, detail="กรุณาระบุฝั่งบัญชีเป็น DR (เดบิต) หรือ CR (เครดิต)")
    if amt <= 0:
        raise HTTPException(status_code=400, detail="จำนวนเงินปันส่วนต้องมากกว่า 0")
    if mode not in {"F1", "F2"}:
        raise HTTPException(status_code=400, detail="โหมดการปันส่วนต้องเป็น F1 หรือ F2")

    src_acc = str(payload.get("account_code", "")).strip()
    src_pfx = _extract_pfx(payload)
    _validate_account_and_org(db, cmp_c, src_acc, src_pfx)

    target_acc = src_acc if mode == "F1" else str(payload.get("dist_account_code", "")).strip()
    if not target_acc:
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสบัญชีปลายทางสำหรับการปันส่วน")
    agp, asg, atp, arn, act, stt = _validate_account_and_org(db, cmp_c, target_acc, "")

    from_org8 = f"{cmp_c[:2]}{src_pfx}"
    rules = db.execute(text('''
        SELECT TRIM("TORDTB") AS torg, COALESCE("PCDTB", 0) AS pct
        FROM iszdta."GSKDTB"
        WHERE TRIM("AGPDTB") = :agp AND TRIM(COALESCE("ASGDTB", '')) = :asg
          AND TRIM(COALESCE("ATPDTB", '')) = :atp AND TRIM(COALESCE("ARNDTB", '')) = :arn
          AND TRIM("FORDTB") = :forg
          AND COALESCE(NULLIF(TRIM("STSDTB"), ''), 'A') = 'A'
    '''), {"agp": agp, "asg": asg, "atp": atp, "arn": arn, "forg": from_org8}).mappings().fetchall()

    if not rules:
        raise HTTPException(status_code=400, detail="ไม่พบสูตรอัตราส่วนการปันส่วนสำหรับรหัสบัญชีและหน่วยงานที่ระบุ")

    applied = []
    try:
        with db.begin_nested():
            for r in rules:
                pct = float(r["pct"] or 0)
                wamt = round(amt * pct / 100.0, 2)
                torg = str(r["torg"] or "").strip()
                to_cmp = torg[0:2] or cmp_c
                to_pfx = torg[2:].strip()
                _upsert_tmm_leg(db, year, to_cmp, agp, asg, atp, arn, to_pfx, act, stt, period, dr_cr, wamt)
                applied.append({"to_org": torg, "percent": pct, "amount": wamt})
        db.commit()
    except HTTPException:
        raise
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"ไม่สามารถปันส่วนยอดในกระดาษทำการได้: {str(exc)}")

    return {
        "status": "success",
        "mode": mode,
        "target_account": target_acc,
        "distributed_count": len(applied),
        "details": applied,
        "message": f"ปันส่วนยอด {amt:,.2f} บาท เข้าบัญชี {target_acc} จำนวน {len(applied)} หน่วยงานเรียบร้อยแล้ว",
    }


def _pct_var(actual_abs: float, budget: float) -> float:
    if abs(budget) < 1e-9:
        return 0.0
    return round(((actual_abs - budget) * 100.0) / budget, 2)


def get_trial_balance_report(
    db: Session,
    company_code: Optional[str] = None,
    prefix_code: Optional[str] = None,
    year: int = 26,
    period: int = 1,
    lang: str = "3",
    option: str = "1",
) -> Dict[str, Any]:
    """FNR220 / FNR221: Trial Balance Report with Current/YTD Dr/Cr, Budget (GSKBYY) & % Variance."""
    if period < 1 or period > 12:
        raise HTTPException(status_code=400, detail="งวดบัญชีต้องอยู่ระหว่าง 1 ถึง 12")

    cmp_clean = (company_code or "").strip()
    pfx_clean = (prefix_code or "").strip().replace("-", "")
    dte_col = f'"D{str(period).zfill(2)}DTE"'

    where_clauses = ['t."YARTMM" = :yr', "COALESCE(NULLIF(TRIM(t.\"STSTMM\"), ''), 'A') != 'I'"]
    params: Dict[str, Any] = {"yr": year}
    if cmp_clean:
        where_clauses.append('TRIM(t."CMPTMM") = :cmp')
        params["cmp"] = cmp_clean
    if pfx_clean:
        where_clauses.append('TRIM(COALESCE(t."PFXTMM", \'\')) = :pfx')
        params["pfx"] = pfx_clean

    rows = db.execute(text(f'''
        SELECT
            TRIM(t."CMPTMM") AS cmp,
            TRIM(t."AGPTMM") AS agp, TRIM(COALESCE(t."ASGTMM", '')) AS asg,
            TRIM(COALESCE(t."ATPTMM", '')) AS atp, TRIM(COALESCE(t."ARNTMM", '')) AS arn,
            TRIM(COALESCE(t."PFXTMM", '')) AS pfx,
            TRIM(COALESCE(a."STTAC1", t."STTTMM", '')) AS stt,
            TRIM(COALESCE(a."TNMAC1", '')) AS tnm,
            TRIM(COALESCE(a."ENMAC1", '')) AS enm,
            TRIM(COALESCE(o."TNMORG", '')) AS org_th,
            TRIM(COALESCE(o."ENMORG", '')) AS org_en,
            COALESCE(t."A01TMM", 0) AS t01, COALESCE(t."A02TMM", 0) AS t02, COALESCE(t."A03TMM", 0) AS t03,
            COALESCE(t."A04TMM", 0) AS t04, COALESCE(t."A05TMM", 0) AS t05, COALESCE(t."A06TMM", 0) AS t06,
            COALESCE(t."A07TMM", 0) AS t07, COALESCE(t."A08TMM", 0) AS t08, COALESCE(t."A09TMM", 0) AS t09,
            COALESCE(t."A10TMM", 0) AS t10, COALESCE(t."A11TMM", 0) AS t11, COALESCE(t."A12TMM", 0) AS t12,
            COALESCE(t."BFATMM", 0) AS t13,
            COALESCE(b."A01BYY", 0) AS b01, COALESCE(b."A02BYY", 0) AS b02, COALESCE(b."A03BYY", 0) AS b03,
            COALESCE(b."A04BYY", 0) AS b04, COALESCE(b."A05BYY", 0) AS b05, COALESCE(b."A06BYY", 0) AS b06,
            COALESCE(b."A07BYY", 0) AS b07, COALESCE(b."A08BYY", 0) AS b08, COALESCE(b."A09BYY", 0) AS b09,
            COALESCE(b."A10BYY", 0) AS b10, COALESCE(b."A11BYY", 0) AS b11, COALESCE(b."A12BYY", 0) AS b12
        FROM iszdta."GSKTMM" t
        LEFT JOIN iszdta."GSKAC1" a
            ON TRIM(t."CMPTMM") = TRIM(a."CMPAC1")
            AND TRIM(t."AGPTMM") = TRIM(a."AGPAC1")
            AND TRIM(COALESCE(t."ASGTMM", '')) = TRIM(COALESCE(a."ASGAC1", ''))
            AND TRIM(COALESCE(t."ATPTMM", '')) = TRIM(COALESCE(a."ATPAC1", ''))
            AND TRIM(COALESCE(t."ARNTMM", '')) = TRIM(COALESCE(a."ARNAC1", ''))
        LEFT JOIN iszdta."GSKORG" o
            ON TRIM(t."CMPTMM") = TRIM(o."CMPORG")
            AND TRIM(COALESCE(t."PFXTMM", '')) = (TRIM(COALESCE(o."DIVORG", '')) || TRIM(COALESCE(o."DEPORG", '')) || TRIM(COALESCE(o."SECORG", '')))
        LEFT JOIN iszdta."GSKBYY" b
            ON b."YARBYY" = t."YARTMM"
            AND TRIM(b."CMPBYY") = TRIM(t."CMPTMM")
            AND TRIM(COALESCE(b."AGPBYY", '')) = TRIM(COALESCE(t."AGPTMM", ''))
            AND TRIM(COALESCE(b."ASGBYY", '')) = TRIM(COALESCE(t."ASGTMM", ''))
            AND TRIM(COALESCE(b."ATPBYY", '')) = TRIM(COALESCE(t."ATPTMM", ''))
            AND TRIM(COALESCE(b."ARNBYY", '')) = TRIM(COALESCE(t."ARNTMM", ''))
            AND TRIM(COALESCE(b."PFXBYY", '')) = TRIM(COALESCE(t."PFXTMM", ''))
        WHERE {" AND ".join(where_clauses)}
        ORDER BY t."CMPTMM" ASC, t."AGPTMM" ASC, t."ASGTMM" ASC, t."ATPTMM" ASC, t."ARNTMM" ASC, t."PFXTMM" ASC
    '''), params).mappings().fetchall()

    # Period start/end dates per company from GSKDTE
    dte_rows = db.execute(text(f'''
        SELECT TRIM("CMPDTE") AS cmp, TRIM("SEDDTE") AS sed, COALESCE({dte_col}, 0) AS dt
        FROM iszdta."GSKDTE" WHERE "YARDTE" = :yr
    '''), {"yr": year}).mappings().fetchall()
    dte_map: Dict[str, Dict[str, str]] = {}
    for dr in dte_rows:
        c = str(dr["cmp"] or "").strip()
        dte_map.setdefault(c, {})[str(dr["sed"] or "").strip()] = _format_yymmdd(dr["dt"])

    cmp_names = get_company_name_map(db)
    prev_idx = (period - 1) if period > 1 else 13
    detail_items: List[Dict[str, Any]] = []
    summary_map: Dict[Tuple[str, str], Dict[str, Any]] = {}
    totals = {"cur_dr": 0.0, "cur_cr": 0.0, "cur_budget": 0.0, "ytd_dr": 0.0, "ytd_cr": 0.0, "ytd_budget": 0.0}

    for r in rows:
        tmm = {m: float(r[f"t{str(m).zfill(2)}"] or 0) for m in range(1, 14)}
        byy = {m: float(r[f"b{str(m).zfill(2)}"] or 0) for m in range(1, 13)}
        stt = str(r["stt"] or "").strip()

        if stt == "B":
            cur_amt = tmm[period] - tmm[prev_idx]
            ytd_amt = tmm[period]
        else:
            cur_amt = tmm[period]
            ytd_amt = sum(tmm[m] for m in range(1, period + 1))

        cur_dr = cur_amt if cur_amt > 0 else 0.0
        cur_cr = -cur_amt if cur_amt < 0 else 0.0
        ytd_dr = ytd_amt if ytd_amt > 0 else 0.0
        ytd_cr = -ytd_amt if ytd_amt < 0 else 0.0
        cur_bg = byy[period]
        ytd_bg = sum(byy[m] for m in range(1, period + 1))

        cmp_c = str(r["cmp"] or "").strip()
        acc_code = format_account_1123(r["agp"], r["asg"], r["atp"], r["arn"])
        pfx = str(r["pfx"] or "").strip()
        row_obj = {
            "company_code": cmp_c,
            "company_name": cmp_names.get(cmp_c, f"บริษัท {cmp_c}"),
            "account_code": acc_code,
            "account_name_th": str(r["tnm"] or "").strip(),
            "account_name_en": str(r["enm"] or "").strip(),
            "prefix_code": pfx,
            "prefix_formatted": format_prefix_code(pfx),
            "org_name_th": str(r["org_th"] or "").strip(),
            "org_name_en": str(r["org_en"] or "").strip(),
            "stt_type": stt,
            "cur_dr": round(cur_dr, 2),
            "cur_cr": round(cur_cr, 2),
            "cur_budget": round(cur_bg, 2),
            "cur_var_pct": _pct_var(abs(cur_amt), cur_bg),
            "ytd_dr": round(ytd_dr, 2),
            "ytd_cr": round(ytd_cr, 2),
            "ytd_budget": round(ytd_bg, 2),
            "ytd_var_pct": _pct_var(abs(ytd_amt), ytd_bg),
        }
        detail_items.append(row_obj)

        totals["cur_dr"] += cur_dr
        totals["cur_cr"] += cur_cr
        totals["cur_budget"] += cur_bg
        totals["ytd_dr"] += ytd_dr
        totals["ytd_cr"] += ytd_cr
        totals["ytd_budget"] += ytd_bg

        s_key = (cmp_c, acc_code)
        if s_key not in summary_map:
            summary_map[s_key] = {
                **row_obj,
                "prefix_code": "",
                "prefix_formatted": "รวมทุกหน่วยงาน",
                "org_name_th": "รวมทุกหน่วยงาน",
                "org_name_en": "ALL PREFIXES",
            }
        else:
            sm = summary_map[s_key]
            sm["cur_dr"] = round(sm["cur_dr"] + cur_dr, 2)
            sm["cur_cr"] = round(sm["cur_cr"] + cur_cr, 2)
            sm["cur_budget"] = round(sm["cur_budget"] + cur_bg, 2)
            sm["ytd_dr"] = round(sm["ytd_dr"] + ytd_dr, 2)
            sm["ytd_cr"] = round(sm["ytd_cr"] + ytd_cr, 2)
            sm["ytd_budget"] = round(sm["ytd_budget"] + ytd_bg, 2)

    if option == "2":
        items = []
        for sm in summary_map.values():
            sm["cur_var_pct"] = _pct_var(abs(sm["cur_dr"] - sm["cur_cr"]), sm["cur_budget"])
            sm["ytd_var_pct"] = _pct_var(abs(sm["ytd_dr"] - sm["ytd_cr"]), sm["ytd_budget"])
            items.append(sm)
    else:
        items = detail_items

    ref_cmp = cmp_clean or (items[0]["company_code"] if items else "99")
    dates = dte_map.get(ref_cmp, {})

    return {
        "company_code": cmp_clean or "ALL",
        "company_name": cmp_names.get(cmp_clean, "ทุกบริษัท") if cmp_clean else "ทุกบริษัท",
        "prefix_code": pfx_clean,
        "year": year,
        "period": period,
        "lang": lang,
        "option": option,
        "start_date": dates.get("S", ""),
        "end_date": dates.get("E", ""),
        "total": len(items),
        "totals": {k: round(v, 2) for k, v in totals.items()},
        "items": items,
    }


def _calc_period_indices(period: int) -> Tuple[int, int, int]:
    i = period
    if i == 1:
        return (i, 13, 14)
    if i == 2:
        return (i, 1, 13)
    return (i, i - 1, i - 2)


def _calc_tmm_val(arr: Dict[int, float], stt: str, val_type: str, i: int, n: int, m: int) -> float:
    if stt == "B":
        if val_type == "B":
            return arr.get(13, 0.0)
        if val_type == "C":
            return arr.get(i, 0.0) - arr.get(n, 0.0)
        if val_type == "Y":
            return arr.get(i, 0.0)
        if val_type == "L":
            return arr.get(n, 0.0)
        if val_type == "P":
            return arr.get(m, 0.0)
        if val_type == "F":
            return arr.get(1, 0.0)
        return 0.0
    if val_type == "B":
        return arr.get(13, 0.0)
    if val_type == "C":
        return arr.get(i, 0.0)
    if val_type == "Y":
        return sum(arr.get(k, 0.0) for k in range(1, i + 1))
    if val_type == "L":
        return arr.get(n, 0.0)
    if val_type == "P":
        return arr.get(m, 0.0)
    if val_type == "F":
        return arr.get(1, 0.0)
    return 0.0


def _calc_last_val(arr: Dict[int, float], stt: str, val_type: str, n: int, m: int) -> float:
    if stt == "B":
        if val_type == "C":
            return arr.get(n, 0.0) - arr.get(m, 0.0)
        if val_type == "Y":
            return arr.get(n, 0.0)
        return 0.0
    if val_type == "C":
        return arr.get(n, 0.0)
    if val_type == "Y":
        if n == 13:
            return arr.get(13, 0.0)
        return sum(arr.get(k, 0.0) for k in range(1, n + 1))
    return 0.0


def _calc_byy_val(arr: Dict[int, float], val_type: str, i: int) -> float:
    if val_type == "B":
        return arr.get(1, 0.0)
    if val_type == "C":
        return arr.get(i, 0.0)
    if val_type == "Y":
        return sum(arr.get(k, 0.0) for k in range(1, i + 1))
    return 0.0


def _apply_op(acc: float, act: str, operand: float) -> float:
    if act in ("A", "+"):
        return acc + operand
    if act in ("S", "-"):
        return acc - operand
    if act in ("M", "*"):
        return acc * operand
    if act in ("D", "/"):
        return (acc / operand) if abs(operand) > 1e-12 else acc
    return acc


def _as400_pct(numerator: float, denominator: float) -> float:
    """AS/400 FNP250-258 percentage: round(num*100/den, 2) with sign matching numerator."""
    if abs(denominator) < 1e-9:
        return 0.0
    pct = round(abs((numerator * 100.0) / denominator), 2)
    if pct == 0.0:
        return 0.0
    return -pct if numerator < 0 else pct


def _match_org_filter(tmm_cmp: str, tmm_pfx: str, org_fm: str, org_rm2: str) -> bool:
    rm2_clean = org_rm2.strip()
    use_rm2 = bool(rm2_clean) and not set(rm2_clean).issubset({"0", " "})
    target_org = org_rm2.ljust(8, " ") if use_rm2 else org_fm.ljust(8, " ")
    tgt_cmp = target_org[0:2].strip()
    if tgt_cmp and tmm_cmp != tgt_cmp:
        return False
    tgt_pfx = target_org[2:8]
    if set(tgt_pfx.strip()).issubset({"0", ""}):
        return True
    t_pfx = tmm_pfx.ljust(6, " ")
    div_f = tgt_pfx[0:1].strip()
    dep_f = tgt_pfx[1:4].strip()
    sec_f = tgt_pfx[4:6].strip()
    if sec_f and set(sec_f) != {"0"}:
        return t_pfx.strip() == tgt_pfx.strip()
    if div_f and div_f != "0" and t_pfx[0:1].strip() != div_f:
        return False
    if dep_f and set(dep_f) != {"0"} and t_pfx[1:4].strip() != dep_f:
        return False
    return True


def _acc_key7(agp: str, asg: str, atp: str, arn: str, pad_char: str = "0") -> str:
    return (
        (agp or "").strip().ljust(1, pad_char)[:1]
        + (asg or "").strip().ljust(1, pad_char)[:1]
        + (atp or "").strip().ljust(2, pad_char)[:2]
        + (arn or "").strip().ljust(3, pad_char)[:3]
    )


def _normalize_rm2_codes(act_raw: str, val_raw: str) -> Tuple[str, str]:
    act = (act_raw or "").strip().upper()
    val = (val_raw or "").strip().upper()
    valid_acts = {"A", "S", "M", "D", "+", "-", "*", "/"}
    valid_vals = {"B", "C", "Y", "L", "P", "F"}
    if act in valid_vals and val in valid_acts:
        act, val = val, act
    act = {"+": "A", "-": "S", "*": "M", "/": "D"}.get(act, act)
    if not val and act in {"A", "S", "M", "D"}:
        val = "Y"
    return act, val


def _preload_calc_sources(db: Session, year: int) -> Dict[str, Any]:
    tmm_rows = []
    for r in db.execute(text('''
        SELECT TRIM("CMPTMM") AS cmp, TRIM(COALESCE("PFXTMM", '')) AS pfx,
               TRIM(COALESCE("AGPTMM", '')) AS agp, TRIM(COALESCE("ASGTMM", '')) AS asg,
               TRIM(COALESCE("ATPTMM", '')) AS atp, TRIM(COALESCE("ARNTMM", '')) AS arn,
               TRIM(COALESCE("STTTMM", ' ')) AS stt,
               "A01TMM", "A02TMM", "A03TMM", "A04TMM", "A05TMM", "A06TMM",
               "A07TMM", "A08TMM", "A09TMM", "A10TMM", "A11TMM", "A12TMM",
               "BFATMM", "PFATMM"
        FROM iszdta."GSKTMM"
        WHERE "YARTMM" = :yr AND COALESCE(NULLIF(TRIM("STSTMM"), ''), 'A') != 'I'
    '''), {"yr": year}).mappings().fetchall():
        arr = {m: float(r[f"A{str(m).zfill(2)}TMM"] or 0) for m in range(1, 13)}
        arr[13] = float(r["BFATMM"] or 0)
        arr[14] = float(r["PFATMM"] or 0)
        tmm_rows.append({
            "cmp": str(r["cmp"] or "").strip(),
            "pfx": str(r["pfx"] or "").strip(),
            "acc": _acc_key7(r["agp"], r["asg"], r["atp"], r["arn"], "0"),
            "stt": str(r["stt"] or " ").strip(),
            "arr": arr,
        })

    byy_map: Dict[Tuple[str, str, str], Dict[int, float]] = {}
    for r in db.execute(text('''
        SELECT TRIM("CMPBYY") AS cmp, TRIM(COALESCE("PFXBYY", '')) AS pfx,
               TRIM(COALESCE("AGPBYY", '')) AS agp, TRIM(COALESCE("ASGBYY", '')) AS asg,
               TRIM(COALESCE("ATPBYY", '')) AS atp, TRIM(COALESCE("ARNBYY", '')) AS arn,
               "A01BYY", "A02BYY", "A03BYY", "A04BYY", "A05BYY", "A06BYY",
               "A07BYY", "A08BYY", "A09BYY", "A10BYY", "A11BYY", "A12BYY"
        FROM iszdta."GSKBYY" WHERE "YARBYY" = :yr
    '''), {"yr": year}).mappings().fetchall():
        k = (str(r["cmp"] or "").strip(), str(r["pfx"] or "").strip(), _acc_key7(r["agp"], r["asg"], r["atp"], r["arn"], "0"))
        byy_map[k] = {m: float(r[f"A{str(m).zfill(2)}BYY"] or 0) for m in range(1, 13)}

    lyy_map: Dict[Tuple[str, str, str], Dict[int, float]] = {}
    for r in db.execute(text('''
        SELECT TRIM("CMPLYY") AS cmp, TRIM(COALESCE("PFXLYY", '')) AS pfx,
               TRIM(COALESCE("AGPLYY", '')) AS agp, TRIM(COALESCE("ASGLYY", '')) AS asg,
               TRIM(COALESCE("ATPLYY", '')) AS atp, TRIM(COALESCE("ARNLYY", '')) AS arn,
               "A01LYY", "A02LYY", "A03LYY", "A04LYY", "A05LYY", "A06LYY",
               "A07LYY", "A08LYY", "A09LYY", "A10LYY", "A11LYY", "A12LYY", "BFALYY", "PFALYY"
        FROM iszdta."GSKLYY" WHERE "YARLYY" = :yr
    '''), {"yr": year}).mappings().fetchall():
        k = (str(r["cmp"] or "").strip(), str(r["pfx"] or "").strip(), _acc_key7(r["agp"], r["asg"], r["atp"], r["arn"], "0"))
        arr = {m: float(r[f"A{str(m).zfill(2)}LYY"] or 0) for m in range(1, 13)}
        arr[13] = float(r["BFALYY"] or 0)
        arr[14] = float(r["PFALYY"] or 0)
        lyy_map[k] = arr

    rm2_map: Dict[Tuple[str, int], List[Dict[str, Any]]] = {}
    for r in db.execute(text('''
        SELECT TRIM("REPRM2") AS rep, "RLNRM2" AS rln,
               "SAGRM2", "SASRM2", "SATRM2", "SARRM2",
               "EAGRM2", "EASRM2", "EATRM2", "EARRM2",
               "ACTRM2", "TOCRM2", "VALRM2", "ORGRM2"
        FROM iszdta."GSKRM2"
        WHERE COALESCE(NULLIF(TRIM("STSRM2"), ''), 'A') != 'I'
        ORDER BY "REPRM2" ASC, "RLNRM2" ASC, "RNORM2" ASC
    ''')).mappings().fetchall():
        act, val = _normalize_rm2_codes(str(r["ACTRM2"] or ""), str(r["VALRM2"] or ""))
        if act not in {"A", "S", "M", "D"} or val not in {"B", "C", "Y", "L", "P", "F"}:
            continue
        rm2_map.setdefault((str(r["rep"]).strip(), int(r["rln"])), []).append({
            "sac": _acc_key7(r["SAGRM2"], r["SASRM2"], r["SATRM2"], r["SARRM2"], "0"),
            "eac": _acc_key7(r["EAGRM2"], r["EASRM2"], r["EATRM2"], r["EARRM2"], "9"),
            "act": act,
            "toc": int(str(r["TOCRM2"] or "1").strip() or "1"),
            "val": val,
            "org": str(r["ORGRM2"] or ""),
        })

    rm3_map: Dict[Tuple[str, int], List[Dict[str, Any]]] = {}
    for r in db.execute(text('''
        SELECT TRIM("REPRM3") AS rep, "RLNRM3" AS rln,
               TRIM(COALESCE("SLNRM3", '')) AS sln, TRIM(COALESCE("ELNRM3", '')) AS eln,
               TRIM(COALESCE("FRCRM3", '1')) AS frc, TRIM(COALESCE("ACTRM3", 'A')) AS act,
               TRIM(COALESCE("TOCRM3", '1')) AS toc
        FROM iszdta."GSKRM3"
        WHERE COALESCE(NULLIF(TRIM("STSRM3"), ''), 'A') != 'I'
        ORDER BY "REPRM3" ASC, "RLNRM3" ASC, "RNORM3" ASC
    ''')).mappings().fetchall():
        rep_c = str(r["rep"]).strip()
        act_raw = str(r["act"] or "A").strip().upper()
        act = {"+": "A", "-": "S", "*": "M", "/": "D"}.get(act_raw, act_raw)
        if act not in {"A", "S", "M", "D"}:
            continue
        sln_s = str(r["sln"] or "").strip()
        eln_s = str(r["eln"] or "").strip()
        if len(sln_s) == 5 and sln_s.isdigit():
            sln_key = f"{rep_c.zfill(2)}{sln_s[2:]}" if sln_s.startswith("00") else sln_s
        else:
            sln_key = f"{rep_c.zfill(2)}{sln_s.zfill(3)}"
        if eln_s:
            if len(eln_s) == 5 and eln_s.isdigit():
                eln_key = f"{rep_c.zfill(2)}{eln_s[2:]}" if eln_s.startswith("00") else eln_s
            else:
                eln_key = f"{rep_c.zfill(2)}{eln_s.zfill(3)}"
        else:
            eln_key = sln_key
        frc_s = str(r["frc"] or "1").strip()
        toc_s = str(r["toc"] or "1").strip()
        toc_norm = int(toc_s) if toc_s.isdigit() and int(toc_s) in (1, 2) else 1
        frc_norm = int(frc_s) if frc_s.isdigit() and int(frc_s) in (1, 2) else 1
        rm3_map.setdefault((rep_c, int(r["rln"])), []).append({
            "sln": sln_key,
            "eln": eln_key,
            "frc": frc_norm,
            "act": act,
            "toc": toc_norm,
        })

    bln_map: Dict[str, int] = {}
    for r in db.execute(text('SELECT TRIM("REPR11") AS rep, COALESCE("BLNR11", 0) AS bln FROM iszdta."GSKR11" WHERE COALESCE("RLNR11", 0) = 0')).mappings().fetchall():
        bln_map[str(r["rep"]).strip()] = int(r["bln"] or 0)

    return {"tmm": tmm_rows, "byy": byy_map, "lyy": lyy_map, "rm2": rm2_map, "rm3": rm3_map, "bln": bln_map}


_PCT_COLS = {
    "PCFM1", "PCFM2", "YPCFM2", "CPCFM3", "CBPFM3", "YPCFM3", "YBPFM3",
    "CPCFM4", "YPCFM4", "CBPFM5", "CAPFM5", "CPCFM5", "YBPFM5", "YAPFM5", "YPCFM5",
    "CP1FM6", "CP2FM6", "CP3FM6", "CP4FM6", "CP5FM6",
    "YPCFM7", "YLCFM7", "YPBFM7", "PVRFM7", "VPBFM7",
    "YPCFM8", "YLCFM8", "YPBFM8", "PVRFM8", "VPBFM8",
    "CPCFM9", "CLCFM9", "CPBFM9", "PVRFM9", "VPBFM9",
}
_INT9_COLS = {"CBGFM2", "YBGFM2", "CBGFM3", "YBGFM3", "CBGFM5", "YBGFM5"}


def _clamp_fm_val(col: str, val: float) -> float:
    if col in _PCT_COLS:
        return round(max(-999.99, min(999.99, val)), 2)
    if col in _INT9_COLS:
        return round(max(-999999999.0, min(999999999.0, val)), 0)
    return round(max(-9999999999.99, min(9999999999.99, val)), 2)


def _update_fm_row(db: Session, lay: int, org: str, rep: str, rln: int, values: Dict[str, float]) -> None:
    if not values:
        return
    clamped = {k: _clamp_fm_val(k, float(v)) for k, v in values.items()}
    set_sql = ", ".join(f'"{k}" = :{k}' for k in clamped.keys())
    db.execute(
        text(f'UPDATE iszdta."GSKFM{lay}" SET {set_sql} WHERE "ORGFM{lay}" = :org AND "RCDFM{lay}" = :rep AND "RLNFM{lay}" = :rln'),
        {**clamped, "org": org, "rep": rep, "rln": rln},
    )


def _run_stage1_layout(db: Session, lay: int, sub_pass: str, year: int, period: int, src: Dict[str, Any]) -> int:
    i, n, m = _calc_period_indices(period)
    rows = db.execute(text(f'''
        SELECT "ORGFM{lay}" AS org, TRIM("RCDFM{lay}") AS rcd, "RLNFM{lay}" AS rln,
               COALESCE("REFFM{lay}", 0) AS ref, TRIM(COALESCE("CPYFM{lay}", '')) AS cpy
        FROM iszdta."GSKFM{lay}"
        WHERE "YARFM{lay}" = :yr AND COALESCE(NULLIF(TRIM("SUBFM{lay}"), ''), 'N') = :sub
        ORDER BY "ORGFM{lay}" ASC, "RCDFM{lay}" ASC, "RLNFM{lay}" ASC
    '''), {"yr": year, "sub": sub_pass}).mappings().fetchall()

    updated = 0
    for r in rows:
        org = str(r["org"])
        rcd = str(r["rcd"]).strip()
        rln = int(r["rln"])
        ref = int(r["ref"] or 0)
        cpy = str(r["cpy"] or "").strip()

        cam = {k: 0.0 for k in range(1, 9)}
        cbm = {k: 0.0 for k in range(1, 9)}

        for rule in src["rm2"].get((rcd, rln), []):
            camt = lamt = bamt = lyrs = cbyy = 0.0
            for t in src["tmm"]:
                if not (rule["sac"] <= t["acc"] <= rule["eac"]):
                    continue
                if not _match_org_filter(t["cmp"], t["pfx"], org, rule["org"]):
                    continue
                camt += _calc_tmm_val(t["arr"], t["stt"], rule["val"], i, n, m)
                lamt += _calc_last_val(t["arr"], t["stt"], rule["val"], n, m)
                if lay == 7:
                    bamt += t["arr"].get(13, 0.0)
                if lay in (2, 3, 5, 8, 9):
                    byy_arr = src["byy"].get((t["cmp"], t["pfx"], t["acc"]))
                    if byy_arr:
                        cbyy += _calc_byy_val(byy_arr, rule["val"], i)
                if lay in (4, 8, 9):
                    lyy_arr = src["lyy"].get((t["cmp"], t["pfx"], t["acc"]))
                    if lyy_arr:
                        lyrs += _calc_tmm_val(lyy_arr, t["stt"], rule["val"], i, n, m)

            act = rule["act"]
            toc = rule["toc"]
            cam[toc] = _apply_op(cam.get(toc, 0.0), act, camt)
            if lay == 1:
                cam[2] = _apply_op(cam[2], act, lamt)
            elif lay in (2, 3, 5):
                cbm[toc] = _apply_op(cbm.get(toc, 0.0), act, cbyy)
            elif lay == 4:
                if toc == 1:
                    cam[3] = _apply_op(cam[3], act, lamt)
                elif toc == 2:
                    cam[4] = _apply_op(cam[4], act, lyrs)
            elif lay == 7:
                cam[2] = _apply_op(cam[2], act, lamt)
                cam[3] = _apply_op(cam[3], act, bamt)
            elif lay in (8, 9):
                cbm[1] = _apply_op(cbm[1], act, cbyy)
                cam[2] = _apply_op(cam[2], act, lyrs)

        if ref > 0 and cpy:
            ref_row = db.execute(text(f'''
                SELECT * FROM iszdta."GSKFM{lay}"
                WHERE "ORGFM{lay}" = :org AND TRIM("RCDFM{lay}") = :cpy AND "RLNFM{lay}" = :ref
                LIMIT 1
            '''), {"org": org, "cpy": cpy, "ref": ref}).mappings().first()
            if ref_row:
                if lay == 1:
                    cam[1], cam[2] = float(ref_row["CATFM1"] or 0), float(ref_row["LATFM1"] or 0)
                elif lay == 2:
                    cam[1], cbm[1] = float(ref_row["CATFM2"] or 0), float(ref_row["CBGFM2"] or 0)
                    cam[2], cbm[2] = float(ref_row["YATFM2"] or 0), float(ref_row["YBGFM2"] or 0)
                elif lay == 3:
                    cam[1], cbm[1] = float(ref_row["CATFM3"] or 0), float(ref_row["CBGFM3"] or 0)
                    cam[2], cbm[2] = float(ref_row["YATFM3"] or 0), float(ref_row["YBGFM3"] or 0)
                elif lay == 4:
                    cam[1], cam[3] = float(ref_row["CATFM4"] or 0), float(ref_row["LATFM4"] or 0)
                    cam[2], cam[4] = float(ref_row["YATFM4"] or 0), float(ref_row["LYAFM4"] or 0)
                elif lay == 5:
                    cam[1], cbm[1] = float(ref_row["CATFM5"] or 0), float(ref_row["CBGFM5"] or 0)
                    cam[2], cbm[2] = float(ref_row["YATFM5"] or 0), float(ref_row["YBGFM5"] or 0)
                elif lay == 6:
                    for k in range(1, 6):
                        cam[k] = float(ref_row[f"CA{k}FM6"] or 0)
                elif lay == 7:
                    cam[1], cam[2], cam[3] = float(ref_row["YATFM7"] or 0), float(ref_row["YLPFM7"] or 0), float(ref_row["YBFFM7"] or 0)
                elif lay == 8:
                    cam[1], cbm[1], cam[2] = float(ref_row["YATFM8"] or 0), float(ref_row["YBGFM8"] or 0), float(ref_row["YLPFM8"] or 0)
                elif lay == 9:
                    cam[1], cbm[1], cam[2] = float(ref_row["CATFM9"] or 0), float(ref_row["CBGFM9"] or 0), float(ref_row["CLPFM9"] or 0)

        vals: Dict[str, float] = {}
        if lay == 1:
            vals = {"CATFM1": round(cam[1], 2), "LATFM1": round(cam[2], 2), "VARFM1": round(cam[1] - cam[2], 2)}
        elif lay == 2:
            vals = {
                "CATFM2": round(cam[1], 2), "CBGFM2": round(cbm[1], 0), "CVAFM2": round(cam[1] - cbm[1], 2),
                "YATFM2": round(cam[2], 2), "YBGFM2": round(cbm[2], 0), "YVAFM2": round(cam[2] - cbm[2], 2),
            }
        elif lay == 3:
            vals = {"CATFM3": round(cam[1], 2), "CBGFM3": round(cbm[1], 0), "YATFM3": round(cam[2], 2), "YBGFM3": round(cbm[2], 0)}
        elif lay == 4:
            vals = {
                "CATFM4": round(cam[1], 2), "LATFM4": round(cam[3], 2), "CVAFM4": round(cam[1] - cam[3], 2),
                "YATFM4": round(cam[2], 2), "LYAFM4": round(cam[4], 2), "YVAFM4": round(cam[2] - cam[4], 2),
            }
        elif lay == 5:
            vals = {
                "CATFM5": round(cam[1], 2), "CBGFM5": round(cbm[1], 0), "CVAFM5": round(cbm[1] - cam[1], 2),
                "YATFM5": round(cam[2], 2), "YBGFM5": round(cbm[2], 0), "YVAFM5": round(cbm[2] - cam[2], 2),
            }
        elif lay == 6:
            vals = {f"CA{k}FM6": round(cam[k], 2) for k in range(1, 6)}
        elif lay == 7:
            vals = {
                "YATFM7": round(cam[1], 2), "YLPFM7": round(cam[2], 2), "YBFFM7": round(cam[3], 2),
                "VARFM7": round(cam[1] - cam[2], 2), "VBGFM7": round(cam[1] - cam[3], 2),
            }
        elif lay == 8:
            vals = {
                "YATFM8": round(cam[1], 2), "YBGFM8": round(cbm[1], 2), "VBGFM8": round(cam[1] - cbm[1], 2),
                "YLPFM8": round(cam[2], 2), "VARFM8": round(cam[1] - cam[2], 2),
            }
        elif lay == 9:
            vals = {
                "CATFM9": round(cam[1], 2), "CBGFM9": round(cbm[1], 2), "VBGFM9": round(cam[1] - cbm[1], 2),
                "CLPFM9": round(cam[2], 2), "VARFM9": round(cam[1] - cam[2], 2),
            }
        _update_fm_row(db, lay, org, rcd, rln, vals)
        updated += 1
    return updated


def _run_stage2_layout(db: Session, lay: int, sub_pass: str, year: int, src: Dict[str, Any]) -> None:
    all_rows = db.execute(text(f'''
        SELECT * FROM iszdta."GSKFM{lay}"
        WHERE "YARFM{lay}" = :yr
        ORDER BY "ORGFM{lay}" ASC, "RCDFM{lay}" ASC, "RLNFM{lay}" ASC
    '''), {"yr": year}).mappings().fetchall()

    by_org: Dict[str, List[Dict[str, Any]]] = {}
    for r in all_rows:
        by_org.setdefault(str(r[f"ORGFM{lay}"]), []).append(dict(r))

    for org, org_rows in by_org.items():
        for row in org_rows:
            sub = str(row.get(f"SUBFM{lay}") or "N").strip() or "N"
            if sub != sub_pass:
                continue
            rcd = str(row[f"RCDFM{lay}"]).strip()
            rln = int(row[f"RLNFM{lay}"])
            rules = src["rm3"].get((rcd, rln), [])
            if not rules:
                continue

            cam = {k: 0.0 for k in range(1, 6)}
            cbm = {k: 0.0 for k in range(1, 6)}
            for rule in rules:
                matched = [
                    x for x in org_rows
                    if rule["sln"] <= f"{str(x[f'RCDFM{lay}']).strip().zfill(2)}{str(int(x[f'RLNFM{lay}'])).zfill(3)}" <= rule["eln"]
                ]
                act, toc, frc = rule["act"], rule["toc"], rule["frc"]
                if lay == 1:
                    s_cat = sum(float(x["CATFM1"] or 0) for x in matched)
                    s_lat = sum(float(x["LATFM1"] or 0) for x in matched)
                    cam[toc] = _apply_op(cam.get(toc, 0.0), act, s_cat)
                    cam[2] = _apply_op(cam[2], act, s_lat)
                elif lay in (2, 3, 5):
                    s_cat = sum(float(x[f"CATFM{lay}"] or 0) for x in matched)
                    s_cbg = sum(float(x[f"CBGFM{lay}"] or 0) for x in matched)
                    s_yat = sum(float(x[f"YATFM{lay}"] or 0) for x in matched)
                    s_ybg = sum(float(x[f"YBGFM{lay}"] or 0) for x in matched)
                    if lay == 2:
                        cam[frc] = _apply_op(cam.get(frc, 0.0), act, s_cat)
                        cam[toc] = _apply_op(cam.get(toc, 0.0), act, s_yat)
                        cbm[frc] = _apply_op(cbm.get(frc, 0.0), act, s_cbg)
                        cbm[toc] = _apply_op(cbm.get(toc, 0.0), act, s_ybg)
                    else:
                        cam[1] = _apply_op(cam[1], act, s_cat)
                        cam[2] = _apply_op(cam[2], act, s_yat)
                        cbm[1] = _apply_op(cbm[1], act, s_cbg)
                        cbm[2] = _apply_op(cbm[2], act, s_ybg)
                elif lay == 4:
                    cam[1] = _apply_op(cam[1], act, sum(float(x["CATFM4"] or 0) for x in matched))
                    cam[2] = _apply_op(cam[2], act, sum(float(x["LATFM4"] or 0) for x in matched))
                    cam[3] = _apply_op(cam[3], act, sum(float(x["YATFM4"] or 0) for x in matched))
                    cam[4] = _apply_op(cam[4], act, sum(float(x["LYAFM4"] or 0) for x in matched))
                elif lay == 6:
                    for k in range(1, 6):
                        cam[k] = _apply_op(cam[k], act, sum(float(x[f"CA{k}FM6"] or 0) for x in matched))
                elif lay == 7:
                    cam[1] = _apply_op(cam[1], act, sum(float(x["YATFM7"] or 0) for x in matched))
                    cam[2] = _apply_op(cam[2], act, sum(float(x["YLPFM7"] or 0) for x in matched))
                    cam[3] = _apply_op(cam[3], act, sum(float(x["YBFFM7"] or 0) for x in matched))
                elif lay == 8:
                    cam[1] = _apply_op(cam[1], act, sum(float(x["YATFM8"] or 0) for x in matched))
                    cam[2] = _apply_op(cam[2], act, sum(float(x["YLPFM8"] or 0) for x in matched))
                    cbm[1] = _apply_op(cbm[1], act, sum(float(x["YBGFM8"] or 0) for x in matched))
                elif lay == 9:
                    cam[1] = _apply_op(cam[1], act, sum(float(x["CATFM9"] or 0) for x in matched))
                    cam[2] = _apply_op(cam[2], act, sum(float(x["CLPFM9"] or 0) for x in matched))
                    cbm[1] = _apply_op(cbm[1], act, sum(float(x["CBGFM9"] or 0) for x in matched))

            vals: Dict[str, float] = {}
            if lay == 1:
                vals = {"CATFM1": round(cam[1], 2), "LATFM1": round(cam[2], 2), "VARFM1": round(cam[1] - cam[2], 2)}
            elif lay == 2:
                vals = {
                    "CATFM2": round(cam[1], 2), "CBGFM2": round(cbm[1], 0), "CVAFM2": round(cam[1] - cbm[1], 2),
                    "YATFM2": round(cam[2], 2), "YBGFM2": round(cbm[2], 0), "YVAFM2": round(cam[2] - cbm[2], 2),
                }
            elif lay == 3:
                vals = {"CATFM3": round(cam[1], 2), "CBGFM3": round(cbm[1], 0), "YATFM3": round(cam[2], 2), "YBGFM3": round(cbm[2], 0)}
            elif lay == 4:
                vals = {
                    "CATFM4": round(cam[1], 2), "LATFM4": round(cam[2], 2), "CVAFM4": round(cam[1] - cam[2], 2),
                    "YATFM4": round(cam[3], 2), "LYAFM4": round(cam[4], 2), "YVAFM4": round(cam[3] - cam[4], 2),
                }
            elif lay == 5:
                vals = {
                    "CBGFM5": round(cbm[1], 0), "CATFM5": round(cam[1], 2), "CVAFM5": round(cbm[1] - cam[1], 2),
                    "YBGFM5": round(cbm[2], 0), "YATFM5": round(cam[2], 2), "YVAFM5": round(cbm[2] - cam[2], 2),
                }
            elif lay == 6:
                vals = {f"CA{k}FM6": round(cam[k], 2) for k in range(1, 6)}
            elif lay == 7:
                vals = {
                    "YATFM7": round(cam[1], 2), "YLPFM7": round(cam[2], 2), "YBFFM7": round(cam[3], 2),
                    "VARFM7": round(cam[1] - cam[2], 2), "VBGFM7": round(cam[1] - cam[3], 2),
                }
            elif lay == 8:
                vals = {
                    "YATFM8": round(cam[1], 2), "YLPFM8": round(cam[2], 2), "YBGFM8": round(cbm[1], 2),
                    "VARFM8": round(cam[1] - cam[2], 2), "VBGFM8": round(cam[1] - cbm[1], 2),
                }
            elif lay == 9:
                vals = {
                    "CATFM9": round(cam[1], 2), "CLPFM9": round(cam[2], 2), "CBGFM9": round(cbm[1], 2),
                    "VARFM9": round(cam[1] - cam[2], 2), "VBGFM9": round(cam[1] - cbm[1], 2),
                }
            row.update(vals)
            _update_fm_row(db, lay, org, rcd, rln, vals)


def _find_common_size_base(grp_rows: List[Dict[str, Any]], lay: int, bln: int, rln: int) -> Optional[Dict[str, Any]]:
    fmu_key = f"FMUFM{lay}"
    base_candidates = [x for x in grp_rows if str(x.get(fmu_key) or "").strip() != ""]
    if base_candidates:
        for cand in base_candidates:
            if int(cand[f"RLNFM{lay}"]) >= rln:
                return cand
        return base_candidates[-1]
    if bln > 0:
        for cand in grp_rows:
            if int(cand[f"RLNFM{lay}"]) == bln:
                return cand
    return None


def _run_stage3_layout(db: Session, lay: int, sub_pass: str, year: int, src: Dict[str, Any]) -> None:
    rows = db.execute(text(f'''
        SELECT * FROM iszdta."GSKFM{lay}"
        WHERE "YARFM{lay}" = :yr AND COALESCE(NULLIF(TRIM("SUBFM{lay}"), ''), 'N') = :sub
        ORDER BY "ORGFM{lay}" ASC, "RCDFM{lay}" ASC, "RLNFM{lay}" ASC
    '''), {"yr": year, "sub": sub_pass}).mappings().fetchall()

    grouped: Dict[Tuple[str, str], List[Dict[str, Any]]] = {}
    for r in rows:
        grouped.setdefault((str(r[f"ORGFM{lay}"]), str(r[f"RCDFM{lay}"]).strip()), []).append(dict(r))

    for (org, rcd), grp_rows in grouped.items():
        bln = src["bln"].get(rcd, 0)
        for row in grp_rows:
            rln = int(row[f"RLNFM{lay}"])
            vals: Dict[str, float] = {}
            if lay == 1:
                cat, lat = float(row["CATFM1"] or 0), float(row["LATFM1"] or 0)
                var = cat - lat
                vals = {"VARFM1": round(var, 2), "PCFM1": _as400_pct(var, lat)}
            elif lay == 2:
                cat, cbg = float(row["CATFM2"] or 0), float(row["CBGFM2"] or 0)
                yat, ybg = float(row["YATFM2"] or 0), float(row["YBGFM2"] or 0)
                cva, yva = cat - cbg, yat - ybg
                vals = {
                    "CVAFM2": round(cva, 2), "PCFM2": _as400_pct(cva, cbg),
                    "YVAFM2": round(yva, 2), "YPCFM2": _as400_pct(yva, ybg),
                }
            elif lay == 4:
                cat, lat = float(row["CATFM4"] or 0), float(row["LATFM4"] or 0)
                yat, lya = float(row["YATFM4"] or 0), float(row["LYAFM4"] or 0)
                cva, yva = cat - lat, yat - lya
                vals = {
                    "CVAFM4": round(cva, 2), "CPCFM4": _as400_pct(cva, lat),
                    "YVAFM4": round(yva, 2), "YPCFM4": _as400_pct(yva, lya),
                }
            elif lay == 3:
                base = _find_common_size_base(grp_rows, 3, bln, rln)
                if base:
                    vals = {
                        "CPCFM3": _as400_pct(float(row["CATFM3"] or 0), float(base["CATFM3"] or 0)),
                        "CBPFM3": _as400_pct(float(row["CBGFM3"] or 0), float(base["CBGFM3"] or 0)),
                        "YPCFM3": _as400_pct(float(row["YATFM3"] or 0), float(base["YATFM3"] or 0)),
                        "YBPFM3": _as400_pct(float(row["YBGFM3"] or 0), float(base["YBGFM3"] or 0)),
                    }
            elif lay == 5:
                base = _find_common_size_base(grp_rows, 5, bln, rln)
                if base:
                    vals = {
                        "CBPFM5": _as400_pct(float(row["CBGFM5"] or 0), float(base["CBGFM5"] or 0)),
                        "CAPFM5": _as400_pct(float(row["CATFM5"] or 0), float(base["CATFM5"] or 0)),
                        "CPCFM5": _as400_pct(float(row["CVAFM5"] or 0), float(base["CVAFM5"] or 0)),
                        "YBPFM5": _as400_pct(float(row["YBGFM5"] or 0), float(base["YBGFM5"] or 0)),
                        "YAPFM5": _as400_pct(float(row["YATFM5"] or 0), float(base["YATFM5"] or 0)),
                        "YPCFM5": _as400_pct(float(row["YVAFM5"] or 0), float(base["YVAFM5"] or 0)),
                    }
            elif lay == 6:
                base = next((x for x in grp_rows if int(x["RLNFM6"]) == bln), None) if bln > 0 else None
                if base:
                    vals = {f"CP{k}FM6": _as400_pct(float(row[f"CA{k}FM6"] or 0), float(base[f"CA{k}FM6"] or 0)) for k in range(1, 6)}
            elif lay == 7:
                base = _find_common_size_base(grp_rows, 7, bln, rln)
                if base:
                    vals = {
                        "YPCFM7": _as400_pct(float(row["YATFM7"] or 0), float(base["YATFM7"] or 0)),
                        "YLCFM7": _as400_pct(float(row["YLPFM7"] or 0), float(base["YLPFM7"] or 0)),
                        "YPBFM7": _as400_pct(float(row["YBFFM7"] or 0), float(base["YBFFM7"] or 0)),
                        "PVRFM7": _as400_pct(float(row["VARFM7"] or 0), float(base["VARFM7"] or 0)),
                        "VPBFM7": _as400_pct(float(row["VBGFM7"] or 0), float(base["VBGFM7"] or 0)),
                    }
            elif lay == 8:
                base = _find_common_size_base(grp_rows, 8, bln, rln)
                if base:
                    vals = {
                        "YPCFM8": _as400_pct(float(row["YATFM8"] or 0), float(base["YATFM8"] or 0)),
                        "YLCFM8": _as400_pct(float(row["YLPFM8"] or 0), float(base["YLPFM8"] or 0)),
                        "YPBFM8": _as400_pct(float(row["YBGFM8"] or 0), float(base["YBGFM8"] or 0)),
                        "PVRFM8": _as400_pct(float(row["VARFM8"] or 0), float(base["VARFM8"] or 0)),
                        "VPBFM8": _as400_pct(float(row["VBGFM8"] or 0), float(base["VBGFM8"] or 0)),
                    }
            elif lay == 9:
                base = _find_common_size_base(grp_rows, 9, bln, rln)
                if base:
                    vals = {
                        "CPCFM9": _as400_pct(float(row["CATFM9"] or 0), float(base["CATFM9"] or 0)),
                        "CLCFM9": _as400_pct(float(row["CLPFM9"] or 0), float(base["CLPFM9"] or 0)),
                        "CPBFM9": _as400_pct(float(row["CBGFM9"] or 0), float(base["CBGFM9"] or 0)),
                        "PVRFM9": _as400_pct(float(row["VARFM9"] or 0), float(base["VARFM9"] or 0)),
                        "VPBFM9": _as400_pct(float(row["VBGFM9"] or 0), float(base["VBGFM9"] or 0)),
                    }
            _update_fm_row(db, lay, org, rcd, rln, vals)


def calculate_financial_reports(db: Session, year: int, period: int) -> Dict[str, Any]:
    """FNP230C: 4-pass (SUBFMx in 3,2,1,N) x 3-stage pipeline across GSKFM1..GSKFM9."""
    if period < 1 or period > 12:
        raise HTTPException(status_code=400, detail="งวดบัญชีต้องอยู่ระหว่าง 1 ถึง 12")
    if year < 0 or year > 99:
        raise HTTPException(status_code=400, detail="กรุณาระบุปีบัญชี 2 หลัก (เช่น 26)")

    fm_total = 0
    for lay in range(1, 10):
        fm_total += db.execute(text(f'SELECT count(*) FROM iszdta."GSKFM{lay}" WHERE "YARFM{lay}" = :yr'), {"yr": year}).scalar() or 0
    if fm_total == 0:
        raise HTTPException(status_code=400, detail=f"ไม่พบข้อมูลในแฟ้มเตรียมการคำนวณสำหรับปี {year:02d} กรุณารันขั้นตอนเตรียมแฟ้มคำนวณก่อน")

    tmm_cnt = db.execute(text('SELECT count(*) FROM iszdta."GSKTMM" WHERE "YARTMM" = :yr'), {"yr": year}).scalar() or 0
    if tmm_cnt == 0:
        raise HTTPException(status_code=400, detail=f"ไม่พบข้อมูลในกระดาษทำการสำหรับปี {year:02d} กรุณารันขั้นตอนคัดลอกกระดาษทำการก่อน")

    updated_by_format: Dict[str, int] = {str(i): 0 for i in range(1, 10)}
    try:
        src = _preload_calc_sources(db, year)
        with db.begin_nested():
            for sub_pass in ("3", "2", "1", "N"):
                for lay in range(1, 10):
                    cnt = _run_stage1_layout(db, lay, sub_pass, year, period, src)
                    updated_by_format[str(lay)] += cnt
                for lay in range(1, 10):
                    _run_stage2_layout(db, lay, sub_pass, year, src)
                for lay in range(1, 10):
                    _run_stage3_layout(db, lay, sub_pass, year, src)
        db.commit()
    except HTTPException:
        db.rollback()
        raise
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"เกิดข้อผิดพลาดในการคำนวณรายงานงบการเงิน: {str(exc)}")

    total_updated = sum(updated_by_format.values())
    return {
        "status": "success",
        "year": year,
        "period": period,
        "updated_by_format": updated_by_format,
        "total_updated": total_updated,
        "message": f"คำนวณงบการเงินประจำปี {year:02d} งวดที่ {period} ครบทั้ง 9 เลย์เอาต์ ({total_updated:,} บรรทัด) เรียบร้อยแล้ว",
    }
