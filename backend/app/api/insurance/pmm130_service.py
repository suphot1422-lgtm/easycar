"""
PMM130 Service — กำหนดส่วนลดบริษัทประกันให้กับบริษัท / ชื่อค่าบริการ (PAYCDE)
Blueprint: AS/400 ISZLIB/PMTSRC (PMM130 / PMM130C / PMM130S)
Tables: iszdta."PAYCDE" (U), iszdta."BIKCDE" (I), iszdta."BIKCM1" (I)
"""
from datetime import datetime
from typing import Any, Dict, List, Optional
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session


def _thai_yymmdd_and_hhmmss() -> tuple[int, int]:
    now = datetime.now()
    yy = (now.year + 543) % 100
    ymd = int(f"{yy:02d}{now.month:02d}{now.day:02d}")
    hms = int(f"{now.hour:02d}{now.minute:02d}{now.second:02d}")
    return ymd, hms


def list_pmm130_headers(db: Session, search: Optional[str] = None) -> Dict[str, Any]:
    rows = db.execute(
        text('''
            SELECT
                TRIM(COALESCE(h."CDESTS", 'A')) AS status,
                TRIM(COALESCE(h."CDECID", '')) AS branch_code,
                TRIM(COALESCE(h."CDEENM", '')) AS eng_name,
                TRIM(COALESCE(h."CDETNM", '')) AS thai_name,
                (
                    SELECT COUNT(*)
                    FROM iszdta."PAYCDE" d
                    WHERE TRIM(COALESCE(d."CDEFMT", '')) = '2'
                      AND TRIM(COALESCE(d."CDECID", '')) = TRIM(COALESCE(h."CDECID", ''))
                      AND TRIM(COALESCE(d."CDECNO", '')) <> ''
                ) AS detail_count
            FROM iszdta."PAYCDE" h
            WHERE TRIM(COALESCE(h."CDEFMT", '')) = ''
              AND TRIM(COALESCE(h."CDECNO", '')) = ''
              AND COALESCE(h."CDESEQ", 0) = 0
              AND TRIM(COALESCE(h."CDECID", '')) <> ''
            ORDER BY TRIM(h."CDECID") ASC
        ''')
    ).mappings().fetchall()

    items = [
        {
            "status": r["status"] or "A",
            "branch_code": r["branch_code"],
            "eng_name": r["eng_name"],
            "thai_name": r["thai_name"],
            "detail_count": int(r["detail_count"] or 0),
            "is_fin": r["branch_code"].upper() == "FIN",
        }
        for r in rows
    ]
    if search and search.strip():
        q = search.strip().lower()
        items = [
            it for it in items
            if q in it["branch_code"].lower() or q in it["thai_name"].lower() or q in it["eng_name"].lower()
        ]
    return {"items": items, "total": len(items)}


def save_pmm130_header(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
    cid = str(payload.get("branch_code") or "").strip().upper()[:3]
    if not cid:
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสสาขา / รหัสกลุ่ม")

    thai_name = str(payload.get("thai_name") or "").strip()[:40]
    eng_name = str(payload.get("eng_name") or "").strip()[:35]

    if cid != "FIN":
        brn_row = db.execute(
            text('''
                SELECT TRIM(COALESCE("TNMCDE", '')) AS tnm, TRIM(COALESCE("ENMCDE", '')) AS enm
                FROM iszdta."BIKCDE"
                WHERE TRIM(COALESCE("FMTCDE", '1')) = '1'
                  AND TRIM("CIDCDE") = 'BN'
                  AND TRIM("CNOCDE") = :cno
                LIMIT 1
            '''),
            {"cno": f"99{cid}"},
        ).mappings().first()
        if not brn_row:
            raise HTTPException(status_code=400, detail=f"ไม่พบรหัสสาขา {cid} ในฐานข้อมูลสาขาของบริษัท 99")
        thai_name = brn_row["tnm"] or thai_name
        eng_name = brn_row["enm"] or eng_name

    ymd, hms = _thai_yymmdd_and_hhmmss()
    user_id = str(payload.get("user_id") or "ADMIN").strip()[:10]
    exists = db.execute(
        text('''
            SELECT COUNT(*) FROM iszdta."PAYCDE"
            WHERE TRIM(COALESCE("CDEFMT", '')) = ''
              AND TRIM(COALESCE("CDECID", '')) = :cid
              AND TRIM(COALESCE("CDECNO", '')) = ''
              AND COALESCE("CDESEQ", 0) = 0
        '''),
        {"cid": cid},
    ).scalar()

    try:
        if exists and exists > 0:
            db.execute(
                text('''
                    UPDATE iszdta."PAYCDE"
                    SET "CDESTS" = 'A', "CDEENM" = :enm, "CDETNM" = :tnm,
                        "CDEUPD" = :ymd, "CDEUPT" = :hms, "CDEUSR" = :usr
                    WHERE TRIM(COALESCE("CDEFMT", '')) = ''
                      AND TRIM(COALESCE("CDECID", '')) = :cid
                      AND TRIM(COALESCE("CDECNO", '')) = ''
                      AND COALESCE("CDESEQ", 0) = 0
                '''),
                {"enm": eng_name, "tnm": thai_name, "ymd": ymd, "hms": hms, "usr": user_id, "cid": cid},
            )
        else:
            db.execute(
                text('''
                    INSERT INTO iszdta."PAYCDE" (
                        "CDESTS", "CDEFMT", "CDECID", "CDECNO", "CDESEQ",
                        "CDEENM", "CDETNM", "CDEVA1", "CDEVA2", "CDEPCT",
                        "CDEOPT", "CDEUPD", "CDEUPT", "CDEUSR"
                    ) VALUES (
                        'A', '', :cid, '', 0,
                        :enm, :tnm, 0, 0, 0,
                        '', :ymd, :hms, :usr
                    )
                '''),
                {"cid": cid, "enm": eng_name, "tnm": thai_name, "ymd": ymd, "hms": hms, "usr": user_id},
            )
        db.commit()
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"ไม่สามารถบันทึกข้อมูลสาขาได้: {str(exc)}")

    return {"status": "success", "message": f"บันทึกข้อมูลสาขา {cid} ({thai_name}) เรียบร้อยแล้ว"}


def delete_pmm130_header(db: Session, branch_code: str) -> Dict[str, Any]:
    cid = branch_code.strip().upper()
    child_cnt = db.execute(
        text('''
            SELECT COUNT(*) FROM iszdta."PAYCDE"
            WHERE TRIM(COALESCE("CDEFMT", '')) = '2'
              AND TRIM(COALESCE("CDECID", '')) = :cid
              AND TRIM(COALESCE("CDECNO", '')) <> ''
        '''),
        {"cid": cid},
    ).scalar()
    if child_cnt and child_cnt > 0:
        raise HTTPException(
            status_code=400,
            detail=f"ไม่สามารถลบสาขา {cid} ได้ เนื่องจากยังมีรายการส่วนลดบริษัทประกันผูกอยู่ ({child_cnt} รายการ)",
        )
    try:
        db.execute(
            text('''
                DELETE FROM iszdta."PAYCDE"
                WHERE TRIM(COALESCE("CDEFMT", '')) = ''
                  AND TRIM(COALESCE("CDECID", '')) = :cid
                  AND TRIM(COALESCE("CDECNO", '')) = ''
                  AND COALESCE("CDESEQ", 0) = 0
            '''),
            {"cid": cid},
        )
        db.commit()
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"ไม่สามารถลบข้อมูลสาขาได้: {str(exc)}")
    return {"status": "success", "message": f"ลบข้อมูลสาขา {cid} เรียบร้อยแล้ว"}


def list_pmm130_details(db: Session, branch_code: str, search: Optional[str] = None) -> Dict[str, Any]:
    cid = branch_code.strip().upper()
    rows = db.execute(
        text('''
            SELECT
                TRIM(COALESCE("CDESTS", 'A')) AS status,
                TRIM(COALESCE("CDECID", '')) AS branch_code,
                TRIM(COALESCE("CDECNO", '')) AS seq_code,
                COALESCE("CDESEQ", 0) AS seq_no,
                TRIM(COALESCE("CDEENM", '')) AS insurer_code,
                TRIM(COALESCE("CDETNM", '')) AS insurer_name,
                COALESCE("CDEVA1", 0) AS ins_discount_pct,
                COALESCE("CDEVA2", 0) AS prb_discount_pct,
                COALESCE("CDEPCT", 0) AS multiplier_pct,
                TRIM(COALESCE("CDEOPT", '')) AS opt_flag
            FROM iszdta."PAYCDE"
            WHERE TRIM(COALESCE("CDEFMT", '')) = '2'
              AND TRIM(COALESCE("CDECID", '')) = :cid
              AND TRIM(COALESCE("CDECNO", '')) <> ''
            ORDER BY TRIM("CDECNO") ASC, COALESCE("CDESEQ", 0) ASC
        '''),
        {"cid": cid},
    ).mappings().fetchall()

    items = [
        {
            "status": r["status"] or "A",
            "branch_code": r["branch_code"],
            "seq_code": r["seq_code"],
            "seq_no": int(r["seq_no"] or 0),
            "insurer_code": r["insurer_code"],
            "insurer_name": r["insurer_name"],
            "ins_discount_pct": float(r["ins_discount_pct"] or 0),
            "prb_discount_pct": float(r["prb_discount_pct"] or 0),
            "multiplier_pct": float(r["multiplier_pct"] or 0),
            "opt_flag": r["opt_flag"],
        }
        for r in rows
    ]
    if search and search.strip():
        q = search.strip().lower()
        items = [
            it for it in items
            if q in it["seq_code"].lower() or q in it["insurer_code"].lower() or q in it["insurer_name"].lower()
        ]
    return {"branch_code": cid, "is_fin": cid == "FIN", "items": items, "total": len(items)}


def save_pmm130_detail(db: Session, branch_code: str, payload: Dict[str, Any]) -> Dict[str, Any]:
    cid = branch_code.strip().upper()[:3]
    seq_code = str(payload.get("seq_code") or "").strip()[:5]
    if not seq_code:
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสลำดับรายการ")
    seq_no = int(payload.get("seq_no") or 0)
    opt_flag = str(payload.get("opt_flag") or "").strip()[:1]
    val1 = float(payload.get("ins_discount_pct") or 0)
    val2 = float(payload.get("prb_discount_pct") or 0)
    pct = float(payload.get("multiplier_pct") or 0)

    if cid == "FIN":
        enm = str(payload.get("insurer_code") or "").strip()[:35]
        tnm = str(payload.get("insurer_name") or "").strip()[:40]
        if not tnm:
            raise HTTPException(status_code=400, detail="กรุณาระบุชื่อรายการภาษาไทย")
        if opt_flag and opt_flag not in {"+", "-"}:
            raise HTTPException(status_code=400, detail="เครื่องหมายต้องเป็น + หรือ -")
        if pct <= 0:
            pct = 1.0
    else:
        enm = str(payload.get("insurer_code") or "").strip().upper()[:35]
        if not enm:
            raise HTTPException(status_code=400, detail="กรุณาระบุรหัสบริษัทประกัน")
        ins_row = db.execute(
            text('SELECT TRIM(COALESCE("TNMCM1", \'\')) AS tnm FROM iszdta."BIKCM1" WHERE TRIM("CNOCM1") = :cno LIMIT 1'),
            {"cno": enm},
        ).mappings().first()
        if not ins_row:
            raise HTTPException(status_code=400, detail=f"ไม่พบรหัสบริษัทประกัน {enm} ในฐานข้อมูล")
        tnm = ins_row["tnm"] or str(payload.get("insurer_name") or "").strip()[:40]

    ymd, hms = _thai_yymmdd_and_hhmmss()
    user_id = str(payload.get("user_id") or "ADMIN").strip()[:10]
    exists = db.execute(
        text('''
            SELECT COUNT(*) FROM iszdta."PAYCDE"
            WHERE TRIM(COALESCE("CDEFMT", '')) = '2'
              AND TRIM(COALESCE("CDECID", '')) = :cid
              AND TRIM(COALESCE("CDECNO", '')) = :cno
              AND COALESCE("CDESEQ", 0) = :seq
        '''),
        {"cid": cid, "cno": seq_code, "seq": seq_no},
    ).scalar()

    try:
        params = {
            "cid": cid, "cno": seq_code, "seq": seq_no, "enm": enm, "tnm": tnm,
            "v1": val1, "v2": val2, "pct": pct, "opt": opt_flag,
            "ymd": ymd, "hms": hms, "usr": user_id,
        }
        if exists and exists > 0:
            db.execute(
                text('''
                    UPDATE iszdta."PAYCDE"
                    SET "CDESTS" = 'A', "CDEENM" = :enm, "CDETNM" = :tnm,
                        "CDEVA1" = :v1, "CDEVA2" = :v2, "CDEPCT" = :pct,
                        "CDEOPT" = :opt, "CDEUPD" = :ymd, "CDEUPT" = :hms, "CDEUSR" = :usr
                    WHERE TRIM(COALESCE("CDEFMT", '')) = '2'
                      AND TRIM(COALESCE("CDECID", '')) = :cid
                      AND TRIM(COALESCE("CDECNO", '')) = :cno
                      AND COALESCE("CDESEQ", 0) = :seq
                '''),
                params,
            )
        else:
            db.execute(
                text('''
                    INSERT INTO iszdta."PAYCDE" (
                        "CDESTS", "CDEFMT", "CDECID", "CDECNO", "CDESEQ",
                        "CDEENM", "CDETNM", "CDEVA1", "CDEVA2", "CDEPCT",
                        "CDEOPT", "CDEUPD", "CDEUPT", "CDEUSR"
                    ) VALUES (
                        'A', '2', :cid, :cno, :seq,
                        :enm, :tnm, :v1, :v2, :pct,
                        :opt, :ymd, :hms, :usr
                    )
                '''),
                params,
            )
        db.commit()
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"ไม่สามารถบันทึกรายการส่วนลดได้: {str(exc)}")

    return {"status": "success", "message": f"บันทึกรายการ {seq_code} ({tnm}) เรียบร้อยแล้ว"}


def delete_pmm130_detail(db: Session, branch_code: str, seq_code: str, seq_no: int = 0) -> Dict[str, Any]:
    cid = branch_code.strip().upper()
    cno = seq_code.strip()
    try:
        db.execute(
            text('''
                DELETE FROM iszdta."PAYCDE"
                WHERE TRIM(COALESCE("CDEFMT", '')) = '2'
                  AND TRIM(COALESCE("CDECID", '')) = :cid
                  AND TRIM(COALESCE("CDECNO", '')) = :cno
                  AND COALESCE("CDESEQ", 0) = :seq
            '''),
            {"cid": cid, "cno": cno, "seq": int(seq_no)},
        )
        db.commit()
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"ไม่สามารถลบรายการส่วนลดได้: {str(exc)}")
    return {"status": "success", "message": f"ลบรายการ {cno} เรียบร้อยแล้ว"}


def lookup_pmm130_branches(db: Session, search: Optional[str] = None) -> List[Dict[str, str]]:
    rows = db.execute(
        text('''
            SELECT SUBSTR(TRIM("CNOCDE"), 3, 2) AS branch_code,
                   TRIM(COALESCE("TNMCDE", '')) AS thai_name,
                   TRIM(COALESCE("ENMCDE", '')) AS eng_name
            FROM iszdta."BIKCDE"
            WHERE TRIM(COALESCE("FMTCDE", '1')) = '1'
              AND TRIM("CIDCDE") = 'BN'
              AND TRIM("CNOCDE") LIKE '99%'
              AND COALESCE(TRIM("STSCDE"), 'A') <> 'I'
            ORDER BY 1 ASC
        ''')
    ).mappings().fetchall()
    out = [dict(r) for r in rows if r["branch_code"]]
    if search and search.strip():
        q = search.strip().lower()
        out = [r for r in out if q in r["branch_code"].lower() or q in r["thai_name"].lower()]
    return out


def lookup_pmm130_insurers(db: Session, search: Optional[str] = None) -> List[Dict[str, str]]:
    rows = db.execute(
        text('''
            SELECT TRIM("CNOCM1") AS code,
                   TRIM(COALESCE("TNMCM1", '')) AS name_th,
                   TRIM(COALESCE("ENMCM1", '')) AS name_en
            FROM iszdta."BIKCM1"
            WHERE TRIM(COALESCE("CTPCM1", '')) = '61'
              AND COALESCE(TRIM("STSCM1"), 'A') <> 'I'
            ORDER BY 1 ASC
        ''')
    ).mappings().fetchall()
    out = [dict(r) for r in rows]
    if search and search.strip():
        q = search.strip().lower()
        out = [r for r in out if q in r["code"].lower() or q in r["name_th"].lower() or q in r["name_en"].lower()]
    return out
