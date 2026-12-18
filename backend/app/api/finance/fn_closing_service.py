"""
Finance Closing & Backup Service (Categories 4-5)
Blueprint: FNP310 (Monthly History Archive), FNP320 (Yearly History Archive), FNP330 (GSK* Backup)
"""
from datetime import datetime, timezone
from decimal import Decimal
import json
from typing import Any, Dict, List, Optional, Tuple
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.api.finance.fn_reports_service import get_company_names


BACKUP_TABLES: List[Tuple[str, str]] = [
    ("GSKR11", "หัวข้อรายงานทางการเงิน"),
    ("GSKR12", "รายละเอียดบรรทัดรายงานทางการเงิน"),
    ("GSKRM2", "สูตรช่วงรหัสบัญชี"),
    ("GSKRM3", "สูตรรวมยอดระหว่างบรรทัด"),
    ("GSKRM4", "คำอธิบายหัวคอลัมน์รายงาน"),
    ("GSKRB1", "ผังรายงานประจำบริษัทและหน่วยงาน"),
    ("GSKDTB", "ตารางปันส่วนบัญชีตามหน่วยงาน"),
]


def _serialize_val(v: Any) -> Any:
    if isinstance(v, Decimal):
        return float(v)
    if isinstance(v, str):
        return v.rstrip()
    if isinstance(v, datetime):
        return v.isoformat()
    return v


def _serialize_rows(rows: Any) -> List[Dict[str, Any]]:
    return [{k: _serialize_val(v) for k, v in dict(r).items()} for r in rows]


def ensure_history_archive_table(db: Session) -> None:
    db.execute(text('''
        CREATE TABLE IF NOT EXISTS iszdta."FN_HISTORY_ARCHIVE" (
            id SERIAL PRIMARY KEY,
            archive_type VARCHAR(1) NOT NULL,
            target_file VARCHAR(20) NOT NULL,
            company_code VARCHAR(4) NOT NULL,
            prefix_code VARCHAR(6) NOT NULL,
            period_or_year VARCHAR(6) NOT NULL,
            source_table VARCHAR(20) NOT NULL,
            row_count INTEGER NOT NULL DEFAULT 0,
            total_debit NUMERIC(18, 2) NOT NULL DEFAULT 0,
            total_credit NUMERIC(18, 2) NOT NULL DEFAULT 0,
            snapshot_data JSONB,
            created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
        )
    '''))
    db.commit()


def _fetch_work_or_yearly_rows(
    db: Session, company_code: str, amount_month: Optional[int] = None
) -> Tuple[str, List[Dict[str, Any]], float, float]:
    tmm_rows = db.execute(
        text('''
            SELECT * FROM iszdta."GSKTMM"
            WHERE TRIM(COALESCE("CMPTMM", '')) = :cmp
              AND COALESCE(TRIM("STSTMM"), '') != 'I'
            ORDER BY "AGPTMM", "ASGTMM", "ATPTMM", "ARNTMM", "PFXTMM"
        '''),
        {"cmp": company_code},
    ).mappings().fetchall()

    if tmm_rows:
        source_table = "GSKTMM"
        serialized = _serialize_rows(tmm_rows)
        amt_col = f"A{str(amount_month).zfill(2)}TMM" if amount_month and 1 <= amount_month <= 12 else "A12TMM"
    else:
        tyy_rows = db.execute(
            text('''
                SELECT * FROM iszdta."GSKTYY"
                WHERE TRIM(COALESCE("CMPTYY", '')) = :cmp
                  AND COALESCE(TRIM("STSTYY"), '') != 'I'
                ORDER BY "AGPTYY", "ASGTYY", "ATPTYY", "ARNTYY", "PFXTYY"
            '''),
            {"cmp": company_code},
        ).mappings().fetchall()
        source_table = "GSKTYY"
        serialized = _serialize_rows(tyy_rows)
        amt_col = f"A{str(amount_month).zfill(2)}TYY" if amount_month and 1 <= amount_month <= 12 else "A12TYY"

    tot_dr = 0.0
    tot_cr = 0.0
    for row in serialized:
        val = float(row.get(amt_col) or 0.0)
        if val > 0:
            tot_dr += val
        elif val < 0:
            tot_cr += abs(val)
    return source_table, serialized, round(tot_dr, 2), round(tot_cr, 2)


def _create_archive_snapshot(
    db: Session,
    archive_type: str,
    company_code: str,
    prefix_code: str,
    period_or_year: str,
    amount_month: Optional[int] = None,
) -> Dict[str, Any]:
    ensure_history_archive_table(db)
    cmp_c = (company_code or "").strip()
    pfx_c = (prefix_code or "0").strip()[:6] or "0"
    py_c = (period_or_year or "").strip()
    if not cmp_c:
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสบริษัท")
    if not py_c:
        raise HTTPException(
            status_code=400,
            detail="กรุณาระบุงวดบัญชี" if archive_type == "M" else "กรุณาระบุปีบัญชี",
        )

    target_file = f"TMM{cmp_c}{pfx_c}{py_c}"
    source_table, rows, tot_dr, tot_cr = _fetch_work_or_yearly_rows(db, cmp_c, amount_month)
    row_count = len(rows)

    inserted = db.execute(
        text('''
            INSERT INTO iszdta."FN_HISTORY_ARCHIVE" (
                archive_type, target_file, company_code, prefix_code,
                period_or_year, source_table, row_count, total_debit, total_credit, snapshot_data
            ) VALUES (
                :atype, :tfile, :cmp, :pfx, :py, :src, :rcnt, :tdr, :tcr, CAST(:sdata AS JSONB)
            )
            RETURNING id, created_at
        '''),
        {
            "atype": archive_type,
            "tfile": target_file,
            "cmp": cmp_c,
            "pfx": pfx_c,
            "py": py_c,
            "src": source_table,
            "rcnt": row_count,
            "tdr": tot_dr,
            "tcr": tot_cr,
            "sdata": json.dumps(rows, ensure_ascii=False),
        },
    ).mappings().first()
    db.commit()

    cmp_th, _ = get_company_names(db, cmp_c)
    created_at = inserted["created_at"].isoformat() if inserted and inserted["created_at"] else datetime.now(timezone.utc).isoformat()
    archive_id = int(inserted["id"]) if inserted else 0

    return {
        "status": "success",
        "archive_id": archive_id,
        "archive_type": archive_type,
        "target_file": target_file,
        "company_code": cmp_c,
        "company_name": cmp_th,
        "prefix_code": pfx_c,
        "period_or_year": py_c,
        "row_count": row_count,
        "total_debit": tot_dr,
        "total_credit": tot_cr,
        "created_at": created_at,
    }


def close_month_archive(
    db: Session, company_code: str, prefix_code: str, period: str
) -> Dict[str, Any]:
    per_c = str(period or "").strip()
    if len(per_c) > 4 or not per_c:
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสงวดบัญชี 1-4 หลัก (เช่น 0126)")
    month_num = None
    if len(per_c) >= 2 and per_c[:2].isdigit():
        m = int(per_c[:2])
        if 1 <= m <= 12:
            month_num = m
    res = _create_archive_snapshot(
        db=db,
        archive_type="M",
        company_code=company_code,
        prefix_code=prefix_code,
        period_or_year=per_c,
        amount_month=month_num,
    )
    res["period"] = per_c
    res["message"] = (
        f"จัดเก็บข้อมูลประวัติงบการเงินประจำงวด {per_c} (ชุดแฟ้ม {res['target_file']}) "
        f"จำนวน {res['row_count']:,} รายการ เรียบร้อยแล้ว"
    )
    return res


def close_year_archive(
    db: Session, company_code: str, prefix_code: str, year: str
) -> Dict[str, Any]:
    yr_c = str(year or "").strip()
    if len(yr_c) > 2 or not yr_c:
        raise HTTPException(status_code=400, detail="กรุณาระบุปีบัญชี 2 หลัก (เช่น 26)")
    res = _create_archive_snapshot(
        db=db,
        archive_type="Y",
        company_code=company_code,
        prefix_code=prefix_code,
        period_or_year=yr_c,
        amount_month=12,
    )
    res["year"] = yr_c
    res["message"] = (
        f"จัดเก็บข้อมูลประวัติงบการเงินประจำปี {yr_c} (ชุดแฟ้ม {res['target_file']}) "
        f"จำนวน {res['row_count']:,} รายการ เรียบร้อยแล้ว"
    )
    return res


def list_history_archives(
    db: Session,
    archive_type: Optional[str] = None,
    company_code: Optional[str] = None,
    limit: int = 50,
) -> Dict[str, Any]:
    ensure_history_archive_table(db)
    where_parts = ["1=1"]
    params: Dict[str, Any] = {"limit": limit}
    if archive_type and archive_type.strip().upper() in ("M", "Y"):
        where_parts.append("h.archive_type = :atype")
        params["atype"] = archive_type.strip().upper()
    if company_code and company_code.strip():
        where_parts.append("h.company_code = :cmp")
        params["cmp"] = company_code.strip()

    rows = db.execute(
        text(f'''
            SELECT h.id, h.archive_type, h.target_file, h.company_code,
                   h.prefix_code, h.period_or_year, h.row_count,
                   h.total_debit, h.total_credit, h.created_at,
                   COALESCE(o."TNMORG", '') AS company_name
            FROM iszdta."FN_HISTORY_ARCHIVE" h
            LEFT JOIN iszdta."GSKORG" o
                ON TRIM(COALESCE(o."CMPORG", '')) = h.company_code
               AND NULLIF(TRIM(COALESCE(o."DIVORG", '')), '') IS NULL
            WHERE {" AND ".join(where_parts)}
            ORDER BY h.created_at DESC, h.id DESC
            LIMIT :limit
        '''),
        params,
    ).mappings().fetchall()

    items = [
        {
            "id": int(r["id"]),
            "archive_type": str(r["archive_type"]),
            "target_file": str(r["target_file"]),
            "company_code": str(r["company_code"]),
            "company_name": str(r["company_name"] or "").strip() or f"บริษัท {r['company_code']}",
            "prefix_code": str(r["prefix_code"]),
            "period_or_year": str(r["period_or_year"]),
            "row_count": int(r["row_count"] or 0),
            "total_debit": float(r["total_debit"] or 0),
            "total_credit": float(r["total_credit"] or 0),
            "created_at": r["created_at"].isoformat() if r["created_at"] else "",
        }
        for r in rows
    ]
    return {"total": len(items), "items": items}


def backup_gsk_tables(db: Session, include_data: bool = True) -> Dict[str, Any]:
    summary: List[Dict[str, Any]] = []
    table_counts: Dict[str, int] = {}
    data: Dict[str, List[Dict[str, Any]]] = {}
    total_rows = 0

    for tbl_name, label in BACKUP_TABLES:
        if include_data:
            rows = db.execute(text(f'SELECT * FROM iszdta."{tbl_name}"')).mappings().fetchall()
            serialized = _serialize_rows(rows)
            cnt = len(serialized)
            data[tbl_name] = serialized
        else:
            cnt = int(db.execute(text(f'SELECT COUNT(*) FROM iszdta."{tbl_name}"')).scalar() or 0)

        table_counts[tbl_name] = cnt
        total_rows += cnt
        summary.append({
            "key": tbl_name,
            "label": label,
            "row_count": cnt,
        })

    generated_at = datetime.now(timezone.utc).isoformat()
    result: Dict[str, Any] = {
        "status": "success",
        "generated_at": generated_at,
        "total_rows": total_rows,
        "summary": summary,
        "table_counts": table_counts,
        "message": f"สำรองข้อมูลโครงสร้างและสูตรรายงานการเงินทั้งสิ้น {total_rows:,} รายการเรียบร้อยแล้ว",
    }
    if include_data:
        result["data"] = data
    return result
