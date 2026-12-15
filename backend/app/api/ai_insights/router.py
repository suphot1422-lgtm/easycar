"""
AI Insights & 3-Layer NIA ARI Tech Blueprint Router (100% Read-Only on iszdta)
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
    stock_category: str = Query("VEHICLE"),
    warehouse: str = Query("ALL"),
    risk_tier: str = Query("ALL"),
    search: Optional[str] = Query(None),
    carrying_rate_pct: float = Query(12.0, ge=0.0, le=50.0),
    sort_by: str = Query("risk_desc"),
    as_of_date: Optional[str] = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(10, ge=1, le=50),
    db: Session = Depends(get_db),
):
    return analyze_dead_stock(
        db=db,
        company_code=company_code,
        stock_category=stock_category,
        warehouse=warehouse,
        risk_tier=risk_tier,
        search=search,
        carrying_rate_pct=carrying_rate_pct,
        sort_by=sort_by,
        as_of_date=as_of_date,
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
    budget_mode: str = Query("lean"),
    internal_salary_ratio_pct: float = Query(70.0, ge=0.0, le=90.0),
    db: Session = Depends(get_db),
):
    """Return 3-Layer Unified AI Blueprint (Front HealthScale + Back OpSoft + Year-2 Production) & 2-Category 75/25 NIA Budget."""
    ds_all = analyze_dead_stock(db=db, company_code=company_code, stock_category="ALL", page=1, page_size=1)
    cf = analyze_cashflow(db=db, company_code=company_code)

    cat_map = {c["key"]: c for c in ds_all.get("category_counts", [])}
    veh_val = float(cat_map.get("VEHICLE", {}).get("value", 0.0))
    parts_val = float(cat_map.get("PARTS", {}).get("value", 0.0))

    mode_clean = "full" if (budget_mode or "").strip().lower() == "full" else "lean"
    if mode_clean == "full":
        team_l1, gpu_l1 = 2_600_000.0, 1_050_000.0
        team_l2, gpu_l2 = 1_700_000.0, 650_000.0
    else:
        team_l1, gpu_l1 = 1_750_000.0, 650_000.0
        team_l2, gpu_l2 = 1_150_000.0, 450_000.0

    budget_rows = [
        {
            "part": "แกนหลักขอทุน (ชั้น 1 ↔ ชั้น 2: Front-Office ขาย-การตลาด AI เชื่อม ERP)",
            "category": "ค่าจ้างทีมวิจัย AI / Data Scientist / IoT & Full-stack Developer + System Architect",
            "scope_note": "พัฒนา Event Bus เชื่อมแอด/แชทปิดการขาย-OCR สลิป เข้าบัญชี/สต็อก OpSoft แบบ Real-Time + Financial & Stock Guardrails + Multi-tenant SaaS",
            "total_thb": team_l1,
            "nia_75_thb": round(team_l1 * 0.75, 2),
            "company_25_thb": round(team_l1 * 0.25, 2),
        },
        {
            "part": "แกนหลักขอทุน (ชั้น 1 ↔ ชั้น 2: Front-Office ขาย-การตลาด AI เชื่อม ERP)",
            "category": "ค่า GPU/Cloud สำหรับ Train Model และสร้าง Dataset",
            "scope_note": "Cloud GPU เทรนและประเมินโมเดล OCR สลิป-ที่อยู่ไทย, โมเดลคำนวณ POAS/สต็อก-กระแสเงินสด และจัดทำชุดข้อมูลธุรกรรมแบบปกปิดตัวตน",
            "total_thb": gpu_l1,
            "nia_75_thb": round(gpu_l1 * 0.75, 2),
            "company_25_thb": round(gpu_l1 * 0.25, 2),
        },
        {
            "part": "เตรียมเชื่อมสู่ปีหน้า (ชั้นที่ 3: สะพานเชื่อมระบบ Production 2570)",
            "category": "ค่าจ้างทีมวิจัย AI / Data Scientist / IoT & Full-stack Developer + System Architect",
            "scope_note": "ออกแบบสัญญาข้อมูล (API Contract), โมเดลพยากรณ์ Demand-to-MRP ล่วงหน้า 15–30 วัน และ Cascading Kill-Switch ร่วมกับนักออกแบบระบบมืออาชีพ",
            "total_thb": team_l2,
            "nia_75_thb": round(team_l2 * 0.75, 2),
            "company_25_thb": round(team_l2 * 0.25, 2),
        },
        {
            "part": "เตรียมเชื่อมสู่ปีหน้า (ชั้นที่ 3: สะพานเชื่อมระบบ Production 2570)",
            "category": "ค่า GPU/Cloud สำหรับ Train Model และสร้าง Dataset",
            "scope_note": "Sandbox Cloud & Event Bus จำลองโหลดระบบผลิต/MRP และสร้างชุดข้อมูลพยากรณ์ความต้องการวัตถุดิบ-สินค้าสำเร็จรูป",
            "total_thb": gpu_l2,
            "nia_75_thb": round(gpu_l2 * 0.75, 2),
            "company_25_thb": round(gpu_l2 * 0.25, 2),
        },
    ]

    total_budget = sum(r["total_thb"] for r in budget_rows)
    total_nia = sum(r["nia_75_thb"] for r in budget_rows)
    total_company = sum(r["company_25_thb"] for r in budget_rows)
    ratio = max(0.0, min(90.0, float(internal_salary_ratio_pct))) / 100.0
    covered_payroll = round(total_company * ratio, 2)
    net_new_cash = round(total_company - covered_payroll, 2)

    return {
        "company_code": ds_all["company_code"],
        "budget_mode": mode_clean,
        "nia_track": "ARI Tech — ด้านพาณิชย์ บริการ และการเงิน (E-Commerce & FinTech) + สะพานเชื่อม Industrial Tech",
        "living_lab_baseline": {
            "total_sku": ds_all["summary"]["total_sku"],
            "total_stock_value": ds_all["summary"]["total_stock_value"],
            "vehicle_stock_value": veh_val,
            "parts_stock_value": parts_val,
            "dead_stock_value": ds_all["summary"]["dead_stock_value"],
            "dead_stock_pct": ds_all["summary"]["dead_stock_pct"],
            "ar_open_total": cf["ar"]["total_open"],
            "ap_open_total": cf["ap"]["total_open"],
            "gl_cash_net": cf["gl_cash"]["gl_cash_net"],
        },
        "layers": [
            {
                "id": "front",
                "layer_no": "ชั้นที่ 1",
                "title": "Front-Office AI ช่วยขายและการตลาด (HealthScale Orchestrator)",
                "status": "ใช้งานจริงแล้ว — เตรียมเชื่อมสะพานเข้าบัญชีและสต็อก",
                "role_summary": "เครื่องจักรสร้างรายได้และปิดการขายอัตโนมัติ 24 ชั่วโมง",
                "capabilities": [
                    "สมองกล Multi-Agent แยกโหมดหาลูกค้าใหม่ vs กระตุ้นซื้อซ้ำ พร้อมงบจำกัดรายวัน",
                    "คุมแอด Meta + ยิงข้อมูลยอดขายจริงกลับ Pixel ตามกำไรสุทธิต่อชิ้น (POAS)",
                    "บอทปิดการขายแชท/LINE + AI อ่านสลิปโอนเงิน/ที่อยู่ + ป้องกันการตอบมั่วเรื่องพัสดุ",
                ],
                "connects_to": "ส่งออเดอร์ที่ตรวจสลิปแล้วเข้า ERP และรับขีดจำกัดสต็อก/กำไรจริงมาคุมแอด",
            },
            {
                "id": "back",
                "layer_no": "ชั้นที่ 2",
                "title": "Back-Office ศูนย์ความจริงบัญชี-การเงิน-สต็อก (OpSoft ERP)",
                "status": "ครบ 20 ระบบพร้อมฐานข้อมูลจริง — กำลังขัดเกลาศูนย์ AI อัจฉริยะ",
                "role_summary": "แหล่งความจริงเดียวด้านต้นทุน สต็อก เงินสด ลูกหนี้-เจ้าหนี้ และภาษี",
                "capabilities": [
                    "คุมสต็อกจริงแยกหมวดรถยนต์/อะไหล่/ระหว่างขนส่ง/ค่าใช้จ่าย + เตือนสต็อกค้างนาน",
                    "ออกเอกสารบัญชีคู่ คุมเลขงวดรายเดือน ลูกหนี้-เจ้าหนี้-กระแสเงินสด 90 วัน",
                    "ส่งกฎ Financial & Stock Guardrails ขึ้นไปเบรกแอดสินค้าใกล้หมดหรือเร่งระบายสต็อกค้าง",
                ],
                "connects_to": "รับออเดอร์จากชั้น 1 ลงบัญชีอัตโนมัติ และส่ง Demand จริงลงสู่ระบบ Production",
            },
            {
                "id": "production",
                "layer_no": "ชั้นที่ 3",
                "title": "ระบบ Production & Supply Chain ปีหน้า 2570 (นักออกแบบระบบมืออาชีพ)",
                "status": "แผนพัฒนาปี 2570 — ออกแบบ API Contract รอเสียบตั้งแต่เฟสนี้",
                "role_summary": "วางแผนผลิต/ซ่อมบำรุง จัดคิวโรงงาน คุมต้นทุนจริง และ QC + IoT",
                "capabilities": [
                    "รับสัญญาณความต้องการล่วงหน้า 15–30 วันจากแคมเปญขายและกลุ่มลูกค้าซื้อซ้ำ",
                    "วางแผนสั่งวัตถุดิบ (MRP/BOM), จัดตารางผลิต/ซ่อม, และติดตามคุณภาพ + IoT หน้างาน",
                    "ส่งต้นทุนผลิตจริง สินค้าเข้าคลัง และสวิตช์หยุดฉุกเฉิน (Recall Kill-Switch) กลับชั้น 2–1",
                ],
                "connects_to": "ปิดวงจร Closed-Loop ให้ทีมขาย-บัญชี-ผลิตทำงานเป็นเนื้อเดียวกัน 100%",
            },
        ],
        "budget_rows": budget_rows,
        "budget_summary": {
            "total_budget": total_budget,
            "nia_75_total": total_nia,
            "company_25_total": total_company,
            "internal_salary_ratio_pct": internal_salary_ratio_pct,
            "covered_by_existing_payroll": covered_payroll,
            "net_new_cash_required": net_new_cash,
            "net_new_cash_pct_of_project": round(net_new_cash / total_budget * 100.0, 1) if total_budget > 0 else 0.0,
        },
    }
