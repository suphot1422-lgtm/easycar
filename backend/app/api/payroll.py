"""
Payroll & Employee Compensation (PAY) API Router
Blueprint: AS/400 Library ISZLIB/PAYSRC (PRM110, PRM120, PRC201, PRQ110, PRR110)
Database: PostgreSQL schema iszdta (PAYMAS, PAYTAB, PAYORG, PAYTRN, PAYSAL)
"""
from typing import Any, Dict, List, Optional
from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.database import get_db

router = APIRouter()


class EmployeeCreateRequest(BaseModel):
    emp_no: int
    prefix_code: str = "1"  # 1: นาย, 2: นาง, 3: นางสาว
    first_name: str
    last_name: str
    department: str = "SAL"
    position_code: str = "STF"
    salary: float = 25000.0
    bank_code: Optional[str] = "004"
    bank_account: Optional[str] = ""


class PayrollCalcRequest(BaseModel):
    period_year: int = 2026
    period_month: int = 1
    overtime_rate: float = 1.5


PREFIX_MAP = {
    "1": "นาย",
    "2": "นาง",
    "3": "นางสาว",
    "M": "Mr.",
    "F": "Ms.",
}


# Auto-seed mock employees in PAYMAS if empty
def ensure_sample_employees(db: Session):
    cnt = db.execute(text('SELECT COUNT(*) FROM iszdta."PAYMAS"')).scalar() or 0
    if cnt == 0:
        sample_emps = [
            (1001, "1", "Somchai", "Jaidee", "01", "SAL", "MGR", 45000.0, "004", "1234567890"),
            (1002, "3", "Somsri", "Raksangob", "01", "ACC", "MGR", 38000.0, "004", "2345678901"),
            (1003, "1", "Anucha", "Mankhong", "01", "IT ", "SUP", 35000.0, "014", "3456789012"),
            (1004, "1", "Wichai", "Charoenporn", "01", "SER", "ENG", 28000.0, "004", "4567890123"),
            (1005, "3", "Kanya", "Meesap", "01", "SAL", "STF", 22000.0, "004", "5678901234"),
            (1006, "1", "Thanakorn", "Chokdee", "01", "WAR", "STF", 20000.0, "014", "6789012345"),
        ]
        for e in sample_emps:
            db.execute(text("""
                INSERT INTO iszdta."PAYMAS" 
                    ("MASSTS", "MASEPN", "MASPRE", "MASFNM", "MASLNM", "MASCMP", "MASDPT", "MASPST", "MASSPM", "MASBKC", "MASBKN")
                VALUES 
                    ('A', :epn, :pre, :fnm, :lnm, :cmp, :dpt, :pst, :spm, :bkc, :bkn)
            """), {
                "epn": e[0], "pre": e[1], "fnm": e[2][:15], "lnm": e[3][:25], "cmp": e[4],
                "dpt": e[5][:3], "pst": e[6][:3], "spm": e[7], "bkc": e[8][:3], "bkn": e[9][:10]
            })
        db.commit()


# ─── 1. PRM110: List Employees & Salary Master (PAYMAS) ─────────────────────
@router.get("/employees")
def list_employees(
    search: Optional[str] = Query(None, description="Search by Emp No, Name, or Department"),
    department: Optional[str] = Query(None),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    List Employees & Salary Master (PRM110 - PAYMAS)
    """
    ensure_sample_employees(db)

    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if department:
        conditions.append('TRIM("MASDPT") = :dpt')
        params["dpt"] = department.strip()

    if search:
        s = f"%{search.strip()}%"
        conditions.append("""
            (CAST("MASEPN" AS TEXT) ILIKE :s 
             OR "MASFNM" ILIKE :s 
             OR "MASLNM" ILIKE :s 
             OR "MASDPT" ILIKE :s)
        """)
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql_count = text(f'SELECT COUNT(*) FROM iszdta."PAYMAS" WHERE {where_clause}')
    total = db.execute(sql_count, params).scalar() or 0

    sql = text(f"""
        SELECT 
            "MASSTS" AS status,
            "MASEPN" AS emp_no,
            TRIM("MASPRE") AS prefix_code,
            TRIM("MASFNM") AS first_name,
            TRIM("MASLNM") AS last_name,
            TRIM("MASCMP") AS company_code,
            TRIM("MASDPT") AS department,
            TRIM("MASPST") AS position_code,
            COALESCE("MASSPM", 0) AS basic_salary,
            TRIM("MASBKC") AS bank_code,
            TRIM("MASBKN") AS bank_account
        FROM iszdta."PAYMAS"
        WHERE {where_clause}
        ORDER BY "MASEPN" ASC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    total_salary = 0.0

    for r in rows:
        item = dict(r)
        item["emp_no"] = int(item["emp_no"])
        item["basic_salary"] = float(item["basic_salary"])
        prefix_title = PREFIX_MAP.get(item["prefix_code"], "")
        item["full_name"] = f"{prefix_title} {item['first_name']} {item['last_name']}".strip()
        total_salary += item["basic_salary"]
        items.append(item)

    return {
        "total": total,
        "total_basic_salary": round(total_salary, 2),
        "items": items,
        "limit": limit,
        "offset": offset,
    }


# ─── 2. PRM110: Add New Employee ────────────────────────────────────────────
@router.post("/employees")
def add_employee(req: EmployeeCreateRequest, db: Session = Depends(get_db)):
    """
    Create New Employee Record (PRM110)
    """
    sql_check = text('SELECT COUNT(*) FROM iszdta."PAYMAS" WHERE "MASEPN" = :epn')
    cnt = db.execute(sql_check, {"epn": req.emp_no}).scalar() or 0
    if cnt > 0:
        raise HTTPException(status_code=400, detail=f"Employee No #{req.emp_no} already exists")

    sql_insert = text("""
        INSERT INTO iszdta."PAYMAS" 
            ("MASSTS", "MASEPN", "MASPRE", "MASFNM", "MASLNM", "MASCMP", "MASDPT", "MASPST", "MASSPM", "MASBKC", "MASBKN")
        VALUES 
            ('A', :epn, :pre, :fnm, :lnm, '01', :dpt, :pst, :spm, :bkc, :bkn)
    """)
    db.execute(sql_insert, {
        "epn": req.emp_no,
        "pre": req.prefix_code[:1],
        "fnm": req.first_name[:15],
        "lnm": req.last_name[:25],
        "dpt": req.department[:3],
        "pst": req.position_code[:3],
        "spm": req.salary,
        "bkc": (req.bank_code or "004")[:3],
        "bkn": (req.bank_account or "")[:10],
    })
    db.commit()

    return {"message": f"Successfully created employee #{req.emp_no}", "emp_no": req.emp_no}


# ─── 3. PRM120: List Payroll Deductions & Tax Tables (PAYTAB) ────────────────
@router.get("/pay-tables")
def list_pay_tables(
    format_type: Optional[str] = Query(None, description="Format code"),
    limit: int = Query(100, ge=1, le=500),
    db: Session = Depends(get_db),
):
    """
    List Payroll Reference Tables & Tax Rates (PAYTAB)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit}

    if format_type:
        conditions.append('TRIM("TABFMT") = :fmt')
        params["fmt"] = format_type.strip()

    where_clause = " AND ".join(conditions)

    sql = text(f"""
        SELECT 
            "TABSTS" AS status,
            TRIM("TABFMT") AS format_code,
            TRIM("TABCID") AS code_id,
            TRIM("TABCNO") AS code_no,
            "TABSEQ" AS seq_no,
            TRIM("TABTNM") AS thai_desc,
            TRIM("TABENM") AS eng_desc,
            COALESCE("TABVA1", 0) AS value_1,
            COALESCE("TABPCT", 0) AS percentage
        FROM iszdta."PAYTAB"
        WHERE {where_clause}
        ORDER BY "TABFMT" ASC, "TABSEQ" ASC
        LIMIT :limit
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []

    for r in rows:
        item = dict(r)
        item["value_1"] = float(item["value_1"])
        item["percentage"] = float(item["percentage"])
        items.append(item)

    return {
        "total": len(items),
        "items": items,
    }


# ─── 4. PRC201: Run Monthly Payroll Calculation Batch ────────────────────────
@router.post("/calculate")
def run_payroll_calculation(req: PayrollCalcRequest, db: Session = Depends(get_db)):
    """
    Execute Monthly Payroll Calculation Batch (PRC201)
    """
    ensure_sample_employees(db)

    sql_emps = text("""
        SELECT "MASEPN" AS emp_no, "MASPRE" AS prefix_code, "MASFNM" AS first_name, "MASLNM" AS last_name, 
               "MASDPT" AS department, "MASSPM" AS basic_salary
        FROM iszdta."PAYMAS"
        ORDER BY "MASEPN" ASC
    """)
    rows = db.execute(sql_emps).mappings().fetchall()

    payroll_lines = []
    total_gross = 0.0
    total_tax = 0.0
    total_sso = 0.0
    total_net = 0.0

    for r in rows:
        sal = float(r["basic_salary"])
        sso = min(sal * 0.05, 750.0)  # Social Security 5% max 750
        tax = max((sal - 20000.0) * 0.05, 0.0) if sal > 20000.0 else 0.0
        net = sal - sso - tax

        total_gross += sal
        total_tax += tax
        total_sso += sso
        total_net += net

        p_code = str(r["prefix_code"]).strip()
        prefix_title = PREFIX_MAP.get(p_code, "")

        payroll_lines.append({
            "emp_no": int(r["emp_no"]),
            "emp_name": f"{prefix_title} {r['first_name']} {r['last_name']}".strip(),
            "department": str(r["department"]).strip(),
            "basic_salary": sal,
            "social_security": round(sso, 2),
            "withholding_tax": round(tax, 2),
            "net_payable": round(net, 2),
        })

    return {
        "period": f"{req.period_year}/{req.period_month:02d}",
        "total_employees": len(payroll_lines),
        "total_gross_salary": round(total_gross, 2),
        "total_social_security": round(total_sso, 2),
        "total_withholding_tax": round(total_tax, 2),
        "total_net_payable": round(total_net, 2),
        "calculated_at": datetime.now().isoformat(),
        "lines": payroll_lines,
    }


# ─── 5. PRR110: Department Payroll Summary ───────────────────────────────────
@router.get("/summary")
def get_payroll_summary(db: Session = Depends(get_db)):
    """
    Department Payroll Summary and Bank Transfer Overview (PRR110)
    """
    ensure_sample_employees(db)

    sql = text("""
        SELECT 
            TRIM("MASDPT") AS department,
            COUNT(*) AS total_employees,
            COALESCE(SUM("MASSPM"), 0) AS total_department_salary
        FROM iszdta."PAYMAS"
        GROUP BY TRIM("MASDPT")
        ORDER BY total_department_salary DESC
    """)
    rows = db.execute(sql).mappings().fetchall()

    return {
        "departments": [
            {
                "department": r["department"] or "GENERAL",
                "total_employees": int(r["total_employees"]),
                "total_department_salary": round(float(r["total_department_salary"]), 2),
            }
            for r in rows
        ]
    }
