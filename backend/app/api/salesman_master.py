"""
Unified Salesman / Employee Master Service (Single Source of Truth)
- แหล่งข้อมูลพนักงานขายกลางทั้งระบบ: iszdta."PAYMAS" (480 รายการจาก AS/400 ISZDTA1/PAYMAS)
- รองรับรหัสพนักงานสูงสุด 7 หลัก (ขยายคอลัมน์ DTLOM1/DTLOT1/DTLST3/DTLAM1/DTLAM3/DTLCM1/CDIIT1/CDIIM2 เป็น VARCHAR(7))
"""
import csv
import json
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session


SALESMAN_CHAR_COLUMNS: List[Tuple[str, str]] = [
    ("BIKOM1", "DTLOM1"),
    ("BIKOT1", "DTLOT1"),
    ("BIKST3", "DTLST3"),
    ("BIKAM1", "DTLAM1"),
    ("BIKAM3", "DTLAM3"),
    ("BIKCM1", "DTLCM1"),
    ("BIKIT1", "CDIIT1"),
    ("BIKIM2", "CDIIM2"),
]


def format_salesman_code(epn: Any) -> str:
    try:
        n = int(float(epn or 0))
    except (ValueError, TypeError):
        return str(epn or "").strip()[:7]
    if n <= 0:
        return ""
    s = str(n)
    return s.zfill(6) if len(s) < 6 else s[:7]


def sync_paymas_and_widen_columns(engine: Engine) -> None:
    """
    Idempotent startup migration:
    1. Widen CHAR(4) salesman columns in iszdta to VARCHAR(7) so 6-7 digit PAYMAS codes never truncate.
    2. If iszdta."PAYMAS" is empty or only contains old mock rows (< 50 rows / MASCMP='01'),
       reload real 480 employee rows from seed_data/PAYMAS.csv.
    """
    with engine.begin() as conn:
        for tbl, col in SALESMAN_CHAR_COLUMNS:
            try:
                cur_len = conn.execute(
                    text("""
                        SELECT character_maximum_length
                        FROM information_schema.columns
                        WHERE table_schema = 'iszdta' AND table_name = :t AND column_name = :c
                    """),
                    {"t": tbl, "c": col},
                ).scalar()
                if cur_len is not None and int(cur_len) < 7:
                    conn.execute(
                        text(f'ALTER TABLE iszdta."{tbl}" ALTER COLUMN "{col}" TYPE VARCHAR(7)')
                    )
                    print(f"[salesman_master] Widened iszdta.{tbl}.{col} -> VARCHAR(7)")
            except Exception as e:
                print(f"[salesman_master] Skip widen {tbl}.{col}: {e}")

    seed_dir = Path(__file__).resolve().parent.parent / "seed_data"
    csv_file = seed_dir / "PAYMAS.csv"
    schema_file = seed_dir / "PAYMAS.schema.json"
    if not csv_file.exists() or not schema_file.exists():
        return

    with engine.begin() as conn:
        cnt = conn.execute(text('SELECT COUNT(*) FROM iszdta."PAYMAS"')).scalar() or 0
        has_mock = conn.execute(
            text('SELECT COUNT(*) FROM iszdta."PAYMAS" WHERE TRIM(COALESCE("MASFNM", \'\')) = \'Somchai\' AND TRIM(COALESCE("MASCMP", \'\')) = \'01\'')
        ).scalar() or 0
        if cnt >= 100 and has_mock == 0:
            return

        db_cols = {
            r[0].upper(): r[1].upper()
            for r in conn.execute(
                text("""
                    SELECT column_name, data_type
                    FROM information_schema.columns
                    WHERE table_schema = 'iszdta' AND table_name = 'PAYMAS'
                """)
            ).fetchall()
        }
        with open(schema_file, encoding="utf-8") as f:
            schema_cols = json.load(f)
        target_cols = [c["column_name"] for c in schema_cols if c["column_name"].upper() in db_cols]
        if not target_cols:
            return

        with open(csv_file, encoding="utf-8-sig", errors="replace") as f:
            rows = list(csv.DictReader(f))
        if not rows:
            return

        conn.execute(text('TRUNCATE TABLE iszdta."PAYMAS"'))
        insert_cols = ", ".join(f'"{c}"' for c in target_cols)
        placeholders = ", ".join(f":{c}" for c in target_cols)
        insert_sql = text(f'INSERT INTO iszdta."PAYMAS" ({insert_cols}) VALUES ({placeholders})')

        batch = []
        for row in rows:
            rec: Dict[str, Any] = {}
            for col in target_cols:
                raw = row.get(col)
                val = str(raw).strip() if raw is not None else ""
                dtype = db_cols.get(col.upper(), "")
                if val == "":
                    rec[col] = None
                elif any(k in dtype for k in ("INT", "NUMERIC", "DECIMAL", "DOUBLE", "REAL")):
                    try:
                        rec[col] = float(val) if "." in val else int(val)
                    except (ValueError, TypeError):
                        rec[col] = None
                else:
                    rec[col] = val
            batch.append(rec)

        for i in range(0, len(batch), 250):
            conn.execute(insert_sql, batch[i : i + 250])
        print(f"[salesman_master] Loaded {len(batch)} real PAYMAS employee records into iszdta.PAYMAS")


def fetch_master_salesmen(
    db: Session,
    search: Optional[str] = None,
    company_code: Optional[str] = "99",
    limit: int = 500,
) -> List[Dict[str, Any]]:
    """
    Single Source of Truth for Salesmen / Employees from iszdta."PAYMAS".
    """
    cmp_val = (company_code or "99").strip()[:2]
    q = (search or "").strip().lower()
    rows = db.execute(
        text("""
            SELECT
                CAST(m."MASEPN" AS BIGINT) AS epn,
                TRIM(COALESCE(pe."TNMCDE", '')) AS prefix_th,
                TRIM(COALESCE(m."MASFNM", '')) AS fnm,
                TRIM(COALESCE(m."MASLNM", '')) AS lnm,
                TRIM(COALESCE(m."MASCMP", '99')) AS company_code,
                TRIM(COALESCE(m."MASDPT", '')) AS department_code,
                TRIM(COALESCE(m."MASDIV", '')) AS division_code,
                TRIM(COALESCE(m."MASPHN", '')) AS phone
            FROM iszdta."PAYMAS" m
            LEFT JOIN LATERAL (
                SELECT p."TNMCDE" FROM iszdta."BIKCDE" p
                WHERE TRIM(p."CIDCDE") = 'PE' AND TRIM(p."CNOCDE") = TRIM(m."MASPRE")
                LIMIT 1
            ) pe ON TRUE
            WHERE m."MASEPN" IS NOT NULL
              AND COALESCE(NULLIF(TRIM(m."MASSTS"), ''), 'A') != 'I'
            ORDER BY CASE WHEN TRIM(COALESCE(m."MASCMP", '')) = :cmp THEN 0 ELSE 1 END, m."MASEPN" ASC
        """),
        {"cmp": cmp_val},
    ).mappings().all()

    out: List[Dict[str, Any]] = []
    seen: set = set()
    for r in rows:
        epn = int(r["epn"] or 0)
        if epn <= 0 or epn in seen:
            continue
        seen.add(epn)
        code = format_salesman_code(epn)
        pre = (r["prefix_th"] or "").strip()
        fnm = (r["fnm"] or "").strip()
        lnm = (r["lnm"] or "").strip()
        full_name = " ".join(part for part in (pre, fnm, lnm) if part).strip() or code
        if q:
            hay = f"{code} {epn} {full_name} {r['department_code']}".lower()
            if q not in hay:
                continue
        out.append({
            "code": code,
            "epn": epn,
            "name": full_name,
            "department_code": r["department_code"] or "",
            "company_code": r["company_code"] or "99",
            "division_code": r["division_code"] or "",
            "phone": r["phone"] or "",
        })
        if len(out) >= max(1, int(limit or 500)):
            break
    return out


def resolve_master_salesman(
    db: Session,
    sal_raw: Optional[str],
    company_code: str = "99",
    strict: bool = False,
) -> Tuple[int, str, str]:
    """
    Resolve a salesman code strictly against iszdta."PAYMAS" (with legacy BIKCDE CID='DT' fallback when strict=False).
    Returns (epn_int, formatted_code, full_name).
    """
    raw = str(sal_raw or "").strip()
    if not raw:
        return 0, "", ""
    digits = "".join(ch for ch in raw if ch.isdigit())
    if digits and int(digits) > 0:
        epn = int(digits[-7:])
        row = db.execute(
            text("""
                SELECT CAST(m."MASEPN" AS BIGINT) AS epn,
                       TRIM(COALESCE(pe."TNMCDE", '')) AS pre,
                       TRIM(COALESCE(m."MASFNM", '')) AS fnm,
                       TRIM(COALESCE(m."MASLNM", '')) AS lnm
                FROM iszdta."PAYMAS" m
                LEFT JOIN LATERAL (
                    SELECT p."TNMCDE" FROM iszdta."BIKCDE" p
                    WHERE TRIM(p."CIDCDE") = 'PE' AND TRIM(p."CNOCDE") = TRIM(m."MASPRE")
                    LIMIT 1
                ) pe ON TRUE
                WHERE m."MASEPN" = :epn
                  AND COALESCE(NULLIF(TRIM(m."MASSTS"), ''), 'A') != 'I'
                ORDER BY CASE WHEN TRIM(COALESCE(m."MASCMP", '')) = :cmp THEN 0 ELSE 1 END
                LIMIT 1
            """),
            {"epn": epn, "cmp": (company_code or "99").strip()[:2]},
        ).mappings().first()
        if row:
            name = " ".join(p for p in (row["pre"], row["fnm"], row["lnm"]) if p).strip()
            return int(row["epn"]), format_salesman_code(row["epn"]), name

    if not strict:
        cde_nm = db.execute(
            text('SELECT TRIM("TNMCDE") FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE") = \'DT\' AND TRIM("CNOCDE") = :c LIMIT 1'),
            {"c": raw[:7]},
        ).scalar()
        if cde_nm:
            return (int(digits) if digits else 0), raw[:7], cde_nm
        return (int(digits) if digits else 0), raw[:7], ""

    raise HTTPException(status_code=400, detail=f"ไม่พบรหัสพนักงานขาย {raw} ในทะเบียนพนักงาน (PAYMAS)")
