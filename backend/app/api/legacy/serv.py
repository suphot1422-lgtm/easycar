"""
Parts & Service / Maintenance & Repair (SERV) API Router
Blueprint: AS/400 Library ISZLIB/SERVSRC (MRM110, MRM120, MRM130, MRM210, MRR210)
Database: PostgreSQL schema iszdta (BIKSV1, BIKPT1, BIKCM1, BIKPM1)
"""
from typing import Any, Dict, List, Optional
from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.database import get_db

router = APIRouter()


def format_as400_date(num_date: Optional[int]) -> str:
    """Format YYMMDD or YYYYMMDD to DD/MM/YYYY string"""
    if not num_date or num_date == 0:
        return ""
    s = str(int(num_date)).zfill(6)
    if len(s) == 6:
        yy, mm, dd = s[0:2], s[2:4], s[4:6]
        y_int = int(yy)
        full_year = 1900 + y_int if y_int >= 70 else 2000 + y_int
        return f"{dd}/{mm}/{full_year}"
    elif len(s) == 8:
        yyyy, mm, dd = s[0:4], s[4:6], s[6:8]
        return f"{dd}/{mm}/{yyyy}"
    return str(num_date)


class ServiceJobCreateRequest(BaseModel):
    customer_no: str
    plate_no: str
    series_code: str = "SER01"
    repair_date: int = 260115
    labor_charge: float = 850.0
    parts_charge: float = 1650.0
    description: Optional[str] = "Periodic Maintenance & Oil Change"
    branch_code: str = "00"


# ─── 1. MRM110: List Service Repair Orders (BIKSV1) ──────────────────────────
@router.get("/jobs")
def list_service_jobs(
    search: Optional[str] = Query(None, description="Search by Job No, Customer, Plate, or Description"),
    status: Optional[str] = Query(None, description="A or C"),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    List Service Work Orders & Repair Jobs (MRM110 - BIKSV1 + BIKCM1)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if status:
        conditions.append('v."STSSV1" = :st')
        params["st"] = status.strip().upper()

    if search:
        s = f"%{search.strip()}%"
        conditions.append("""
            (TRIM(v."RNOSV1") ILIKE :s 
             OR TRIM(v."CNOSV1") ILIKE :s 
             OR TRIM(c."TNMCM1") ILIKE :s 
             OR TRIM(v."REGSV1") ILIKE :s
             OR TRIM(v."PRDSV1") ILIKE :s)
        """)
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql_count = text(f"""
        SELECT COUNT(*) 
        FROM iszdta."BIKSV1" v
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(v."CNOSV1") = TRIM(c."CNOCM1")
        WHERE {where_clause}
    """)
    total = db.execute(sql_count, params).scalar() or 0

    sql = text(f"""
        SELECT 
            v."STSSV1" AS status,
            v."YARSV1" AS fiscal_year,
            TRIM(v."CMPSV1") AS company_code,
            TRIM(v."BRNSV1") AS branch_code,
            TRIM(v."DEPSV1") AS department,
            TRIM(v."RNOSV1") AS job_no,
            v."RSQSV1" AS seq_no,
            v."RDVSV1" AS repair_date,
            TRIM(v."SERSV1") AS series_code,
            TRIM(v."CNOSV1") AS customer_no,
            COALESCE(TRIM(v."TNMSV1"), TRIM(c."TNMCM1")) AS customer_name,
            TRIM(v."REGSV1") AS plate_no,
            TRIM(v."PRDSV1") AS job_description,
            COALESCE(v."AC1SV1", 0) AS labor_amount,
            COALESCE(v."AT1SV1", 0) AS total_amount,
            COALESCE(v."VAMSV1", 0) AS vat_amount
        FROM iszdta."BIKSV1" v
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(v."CNOSV1") = TRIM(c."CNOCM1")
        WHERE {where_clause}
        ORDER BY v."RDVSV1" DESC, v."RNOSV1" DESC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    total_service_revenue = 0.0

    for r in rows:
        item = dict(r)
        item["repair_date_formatted"] = format_as400_date(item.get("repair_date"))
        item["labor_amount"] = float(item["labor_amount"])
        item["total_amount"] = float(item["total_amount"])
        item["vat_amount"] = float(item["vat_amount"])
        item["parts_amount"] = max(0.0, round(item["total_amount"] - item["labor_amount"], 2))
        item["customer_name"] = item.get("customer_name") or f"Customer {item['customer_no']}"
        total_service_revenue += item["total_amount"]
        items.append(item)

    return {
        "total": total,
        "total_revenue_value": round(total_service_revenue, 2),
        "items": items,
        "limit": limit,
        "offset": offset,
    }


# ─── 2. MRM110: Open New Service Repair Order ────────────────────────────────
@router.post("/jobs")
def create_service_job(req: ServiceJobCreateRequest, db: Session = Depends(get_db)):
    """
    Open New Service Repair Order & Work Order (MRM110)
    """
    sql_max = text('SELECT COALESCE(MAX(CAST(NULLIF(regexp_replace("RNOSV1", \'\\D\', \'\', \'g\'), \'\') AS INTEGER)), 90000) + 1 FROM iszdta."BIKSV1"')
    new_job_num = db.execute(sql_max).scalar() or 90001
    new_job_no = f"RO{new_job_num}"
    total_amt = req.labor_charge + req.parts_charge
    vat_amt = round(total_amt * 0.07, 2)

    sql_insert = text("""
        INSERT INTO iszdta."BIKSV1" 
            ("STSSV1", "YARSV1", "CMPSV1", "BRNSV1", "DEPSV1", "RNOSV1", "RSQSV1", "RDVSV1", "SERSV1", "CNOSV1", "REGSV1", "PRDSV1", "AC1SV1", "AT1SV1", "VAMSV1")
        VALUES 
            ('A', 2026, '01', :brn, 'SRV', :jno, 1, :dt, :ser, :cno, :rno, :dsc, :lab, :tot, :vat)
    """)
    db.execute(sql_insert, {
        "brn": req.branch_code,
        "jno": new_job_no,
        "dt": req.repair_date,
        "ser": req.series_code[:5],
        "cno": req.customer_no[:30],
        "rno": req.plate_no[:15],
        "dsc": (req.description or "General Service")[:30],
        "lab": req.labor_charge,
        "tot": total_amt,
        "vat": vat_amt,
    })
    db.commit()

    return {
        "message": f"Successfully opened Service Work Order #{new_job_no}",
        "job_no": new_job_no,
        "total_amount": total_amt,
    }


# ─── 3. MRM210: Complete & Close Repair Job ──────────────────────────────────
@router.post("/jobs/{job_no}/complete")
def complete_service_job(job_no: str, db: Session = Depends(get_db)):
    """
    Complete Repair Order & Issue Service Invoice (MRM210)
    """
    sql_check = text('SELECT COUNT(*) FROM iszdta."BIKSV1" WHERE TRIM("RNOSV1") = :jno')
    cnt = db.execute(sql_check, {"jno": job_no.strip()}).scalar() or 0
    if cnt == 0:
        raise HTTPException(status_code=404, detail=f"Service Job #{job_no} not found")

    sql_update = text('UPDATE iszdta."BIKSV1" SET "STSSV1" = \'C\' WHERE TRIM("RNOSV1") = :jno')
    db.execute(sql_update, {"jno": job_no.strip()})
    db.commit()

    return {
        "message": f"Successfully closed Service Work Order #{job_no}",
        "job_no": job_no,
        "completed_at": datetime.now().isoformat(),
    }


# ─── 4. MRM130: Parts Requisitions for Service Orders (BIKPT1) ───────────────
@router.get("/parts-requisitions")
def list_parts_requisitions(
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
):
    """
    List Parts Requisition & Workshop Materials Issued (MRM130 - BIKPT1)
    """
    sql = text("""
        SELECT 
            p."STSPT1" AS status,
            p."YARPT1" AS fiscal_year,
            TRIM(p."CMPPT1") AS company_code,
            TRIM(p."BRNPT1") AS branch_code,
            TRIM(p."DCDPT1") AS doc_code,
            p."DNOPT1" AS doc_no,
            p."SEQPT1" AS seq_no,
            p."DODPT1" AS trans_date,
            TRIM(p."PRDPT1") AS part_no,
            COALESCE(p."QR1PT1", 1) AS issue_qty,
            COALESCE(p."UC1PT1", 0) AS unit_price,
            COALESCE(p."AT1PT1", 0) AS total_amount
        FROM iszdta."BIKPT1" p
        ORDER BY p."DODPT1" DESC, p."DNOPT1" DESC
        LIMIT :limit
    """)
    rows = db.execute(sql, {"limit": limit}).mappings().fetchall()
    items = []

    for r in rows:
        item = dict(r)
        item["trans_date_formatted"] = format_as400_date(item.get("trans_date"))
        item["issue_qty"] = int(item["issue_qty"])
        item["unit_price"] = float(item["unit_price"])
        item["total_amount"] = float(item["total_amount"])
        items.append(item)

    return {"total": len(items), "items": items}


# ─── 5. MRR210: Service Center KPI & Summary ─────────────────────────────────
@router.get("/summary")
def get_service_summary(db: Session = Depends(get_db)):
    """
    Service Center Operations Summary & Revenue KPI (MRR210)
    """
    sql = text("""
        SELECT 
            COUNT(*) AS total_jobs,
            COUNT(CASE WHEN "STSSV1" = 'C' THEN 1 END) AS completed_jobs,
            COUNT(CASE WHEN "STSSV1" = 'A' THEN 1 END) AS in_progress_jobs,
            COALESCE(SUM("AT1SV1"), 0) AS total_revenue,
            COALESCE(SUM("AC1SV1"), 0) AS total_labor_revenue,
            COALESCE(SUM("VAMSV1"), 0) AS total_vat
        FROM iszdta."BIKSV1"
    """)
    row = db.execute(sql).mappings().fetchone()

    tot_rev = float(row["total_revenue"] if row and row["total_revenue"] else 0)
    lab_rev = float(row["total_labor_revenue"] if row and row["total_labor_revenue"] else 0)
    parts_rev = max(0.0, tot_rev - lab_rev)

    return {
        "total_jobs": int(row["total_jobs"] if row else 0),
        "completed_jobs": int(row["completed_jobs"] if row else 0),
        "in_progress_jobs": int(row["in_progress_jobs"] if row else 0),
        "total_revenue": round(tot_rev, 2),
        "labor_revenue": round(lab_rev, 2),
        "parts_revenue": round(parts_rev, 2),
        "vat_revenue": round(float(row["total_vat"] if row and row["total_vat"] else 0), 2),
    }
