"""
AI Insights & NIA 2-Part Blueprint Router (100% Read-Only on iszdta)
"""
from typing import Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from app.database import get_db
from app.api.ai_insights.dead_stock_service import analyze_dead_stock
from app.api.ai_insights.cashflow_service import analyze_cashflow

router = APIRouter()


@router.get("/companies")
def list_ai_companies():
    return [
        {"code": "99", "name": "บ.ระยองอีซูซุเซลส์ จก."},
        {"code": "77", "name": "บ.ระยองอีซูซุ บอดี้แอนด์เพ้นท์ จก."},
        {"code": "88", "name": "บัญชีผู้บริหาร"},
        {"code": "ALL", "name": "รวมทุกบริษัท"},
    ]


@router.get("/dead-stock")
def get_dead_stock_analysis(
    company_code: str = Query("99"),
    warehouse: str = Query("ALL"),
    risk_tier: str = Query("ALL"),
    search: Optional[str] = Query(None),
    carrying_rate_pct: float = Query(12.0, ge=0.0, le=50.0),
    sort_by: str = Query("risk_desc"),
    page: int = Query(1, ge=1),
    page_size: int = Query(10, ge=1, le=50),
    db: Session = Depends(get_db),
):
    return analyze_dead_stock(
        db=db,
        company_code=company_code,
        warehouse=warehouse,
        risk_tier=risk_tier,
        search=search,
        carrying_rate_pct=carrying_rate_pct,
        sort_by=sort_by,
        page=page,
        page_size=page_size,
    )


@router.get("/cashflow")
def get_cashflow_analysis(
    company_code: str = Query("99"),
    dead_stock_clearance_pct: float = Query(30.0, ge=0.0, le=100.0),
    ar_acceleration_pct: float = Query(40.0, ge=0.0, le=100.0),
    discount_pct: float = Query(15.0, ge=0.0, le=60.0),
    db: Session = Depends(get_db),
):
    return analyze_cashflow(
        db=db,
        company_code=company_code,
        dead_stock_clearance_pct=dead_stock_clearance_pct,
        ar_acceleration_pct=ar_acceleration_pct,
        discount_pct=discount_pct,
    )


@router.get("/nia-blueprint")
def get_nia_blueprint(
    company_code: str = Query("99"),
    internal_salary_ratio_pct: float = Query(70.0, ge=0.0, le=90.0),
    db: Session = Depends(get_db),
):
    """Return 2-Part AI Development Blueprint (Office vs Production) & 2-Category 75/25 NIA Budget."""
    ds = analyze_dead_stock(db=db, company_code=company_code, page=1, page_size=1)
    cf = analyze_cashflow(db=db, company_code=company_code)

    office_team_total = 1_500_000.0
    office_gpu_total = 500_000.0
    prod_team_total = 1_650_000.0
    prod_gpu_total = 750_000.0

    budget_rows = [
        {
            "part": "ส่วนที่ 1: ออฟฟิศ",
            "category": "ค่าจ้างทีมวิจัย AI / Data Scientist / IoT & Full-stack Developer (เฉพาะส่วนพัฒนา Core AI + Multi-tenant SaaS)",
            "scope_note": "พัฒนา AI วิเคราะห์ Dead Stock, พยากรณ์กระแสเงินสด/AR-AP Auto-Reconcile และโครงสร้าง Multi-tenant SaaS",
            "total_thb": office_team_total,
            "nia_75_thb": round(office_team_total * 0.75, 2),
            "company_25_thb": round(office_team_total * 0.25, 2),
        },
        {
            "part": "ส่วนที่ 1: ออฟฟิศ",
            "category": "ค่า GPU/Cloud สำหรับ Train Model และสร้าง Dataset",
            "scope_note": "ค่าเช่า GPU/Cloud เทรนโมเดล Time-Series พยากรณ์สต็อก-เงินสด และจัดทำชุดข้อมูลบัญชี/อะไหล่ดีลเลอร์ไทย",
            "total_thb": office_gpu_total,
            "nia_75_thb": round(office_gpu_total * 0.75, 2),
            "company_25_thb": round(office_gpu_total * 0.25, 2),
        },
        {
            "part": "ส่วนที่ 2: Production",
            "category": "ค่าจ้างทีมวิจัย AI / Data Scientist / IoT & Full-stack Developer (เฉพาะส่วนพัฒนา Core AI + Multi-tenant SaaS)",
            "scope_note": "พัฒนาโมเดล Computer Vision ประเมินแผลรถชน-เชื่อมราคาอะไหล่จริง และสถาปัตยกรรม Multi-tenant หน้างานศูนย์/อู่",
            "total_thb": prod_team_total,
            "nia_75_thb": round(prod_team_total * 0.75, 2),
            "company_25_thb": round(prod_team_total * 0.25, 2),
        },
        {
            "part": "ส่วนที่ 2: Production",
            "category": "ค่า GPU/Cloud สำหรับ Train Model และสร้าง Dataset",
            "scope_note": "ค่าเช่า GPU Cloud ความเร็วสูง + สร้างและติดป้ายชุดข้อมูลภาพความเสียหายตัวถัง-สีรถยนต์ในไทย 5,000–10,000 ภาพ",
            "total_thb": prod_gpu_total,
            "nia_75_thb": round(prod_gpu_total * 0.75, 2),
            "company_25_thb": round(prod_gpu_total * 0.25, 2),
        },
    ]

    total_budget = sum(r["total_thb"] for r in budget_rows)
    total_nia = sum(r["nia_75_thb"] for r in budget_rows)
    total_company = sum(r["company_25_thb"] for r in budget_rows)
    ratio = max(0.0, min(90.0, float(internal_salary_ratio_pct))) / 100.0
    covered_by_existing_payroll = round(total_company * ratio, 2)
    net_new_cash = round(total_company - covered_by_existing_payroll, 2)

    return {
        "company_code": ds["company_code"],
        "living_lab_baseline": {
            "total_sku": ds["summary"]["total_sku"],
            "total_stock_value": ds["summary"]["total_stock_value"],
            "dead_stock_value": ds["summary"]["dead_stock_value"],
            "dead_stock_pct": ds["summary"]["dead_stock_pct"],
            "carrying_cost_day": ds["summary"]["carrying_cost_day"],
            "ar_open_total": cf["ar"]["total_open"],
            "ap_open_total": cf["ap"]["total_open"],
            "gl_cash_net": cf["gl_cash"]["gl_cash_net"],
        },
        "parts": [
            {
                "id": "office",
                "title": "ส่วนที่ 1: ออฟฟิศ (Back-Office & FinTech AI)",
                "status": "ต้นแบบพร้อมทดสอบบนข้อมูลจริงแล้ว",
                "target_track": "E-Commerce & FinTech (NIA ARI Tech)",
                "deliverables": [
                    "AI จัดอันดับความเสี่ยง Dead Stock ราย SKU และคำนวณต้นทุนจมบาท/วัน",
                    "AI พยากรณ์กระแสเงินสด 90 วัน + จำลองแผนระบายสต็อกและเร่งเก็บลูกหนี้",
                    "FinTech Auto-Reconcile จับคู่ยอดโอน/เช็ค/เคลมประกันเข้าลูกหนี้และ GL + Anomaly Alert",
                ],
                "ai_dev_accelerator": "ใช้ AI ช่วยเขียน ETL Pipeline, สร้าง Feature อนุกรมเวลา และจำลอง Scenario การเงินจากข้อมูลจริงได้เร็วขึ้น 3 เท่า",
                "budget_total": office_team_total + office_gpu_total,
                "nia_75": round((office_team_total + office_gpu_total) * 0.75, 2),
                "company_25": round((office_team_total + office_gpu_total) * 0.25, 2),
            },
            {
                "id": "production",
                "title": "ส่วนที่ 2: Production (หน้างานศูนย์บริการ & ซ่อมสี-ตัวถัง)",
                "status": "เตรียมพัฒนาต่อยอดเป็น Core IP ยื่นขอทุน",
                "target_track": "ARI Tech (Computer Vision + Multi-tenant SaaS)",
                "deliverables": [
                    "AI Vision ประเมินความเสียหายตัวถัง-สีจากภาพถ่าย + ดึงราคาอะไหล่และค่าแรงจริง",
                    "Thai Auto-Damage Dataset ชุดภาพความเสียหายรถในไทย (กรรมสิทธิ์ของเรา 100%)",
                    "แพลตฟอร์ม Multi-tenant SaaS เชื่อมข้อมูลระหว่างสาขา/อู่นอก และลิงก์อนุมัติซ่อมสำหรับลูกค้า",
                ],
                "ai_dev_accelerator": "ใช้ AI Pre-Labeling และ Synthetic Data Augmentation ลดต้นทุนและเวลาสร้างชุดข้อมูลภาพลง 60–70%",
                "budget_total": prod_team_total + prod_gpu_total,
                "nia_75": round((prod_team_total + prod_gpu_total) * 0.75, 2),
                "company_25": round((prod_team_total + prod_gpu_total) * 0.25, 2),
            },
        ],
        "budget_rows": budget_rows,
        "budget_summary": {
            "total_budget": total_budget,
            "nia_75_total": total_nia,
            "company_25_total": total_company,
            "internal_salary_ratio_pct": internal_salary_ratio_pct,
            "covered_by_existing_payroll": covered_by_existing_payroll,
            "net_new_cash_required": net_new_cash,
            "net_new_cash_pct_of_project": round(net_new_cash / total_budget * 100.0, 1) if total_budget > 0 else 0.0,
        },
    }
