"""
SQLAlchemy model for iszdta.vendors
Migrated from AS/400 ISZDTA library:
  BIKVM1 = Vendor Master (name, address, type)
  BIKVMP = Pre-name extension
  BIKVM3 = Tax + Bank info
"""
from datetime import datetime
from sqlalchemy import String, Numeric, DateTime, Integer, func
from sqlalchemy.orm import Mapped, mapped_column
from app.database import Base


class IszdtaVendor(Base):
    """
    AS/400-sourced Vendor Master — iszdta.vendors
    PK: vend_no (AS/400 VNOVM1 — 5 chars)
    """
    __tablename__ = "vendors"
    __table_args__ = {"schema": "iszdta"}

    # ── Keys ──────────────────────────────────────────────────
    vend_no: Mapped[str] = mapped_column(
        String(5), primary_key=True,
        comment="Vendor Number (VNOVM1)"
    )

    # ── Status ────────────────────────────────────────────────
    status: Mapped[str | None] = mapped_column(
        String(1), index=True,
        comment="Record Activity A=Active I=Inactive (STSVM1)"
    )

    # ── Names ─────────────────────────────────────────────────
    vend_name_en: Mapped[str | None] = mapped_column(
        String(35), comment="Vendor English Name (ENMVM1)"
    )
    vend_name_th: Mapped[str | None] = mapped_column(
        String(50), comment="Vendor Thai Name (TNMVM1)"
    )
    pre_name: Mapped[str | None] = mapped_column(
        String(14), comment="Pre Name (PREVM1 from BIKVMP)"
    )

    # ── Address ───────────────────────────────────────────────
    addr1: Mapped[str | None] = mapped_column(String(50), comment="Thai Address Line 1 (TA1VM1)")
    addr2: Mapped[str | None] = mapped_column(String(50), comment="Thai Address Line 2 (TA2VM1)")
    addr3: Mapped[str | None] = mapped_column(String(50), comment="Thai Address Line 3 (TA3VM1)")
    region_code: Mapped[str | None] = mapped_column(
        String(1), comment="Region: 1=Bangkok 2=Upcountry 3=Overseas (REGVM1)"
    )
    area_code: Mapped[str | None] = mapped_column(String(1), comment="Area Code (AREVM1)")
    sub_area_code: Mapped[str | None] = mapped_column(String(1), comment="Sub Area Code (SUBVM1)")
    amphur_code: Mapped[str | None] = mapped_column(String(2), comment="Amphur/Changwat/Country (AMPVM1)")
    zip_code: Mapped[str | None] = mapped_column(String(5), comment="Zip Code (ZIPVM1)")

    # ── Classification ────────────────────────────────────────
    vend_type: Mapped[str | None] = mapped_column(String(2), comment="Vendor Type (VTPVM1)")
    contact1: Mapped[str | None] = mapped_column(String(4), comment="Contact Person 1 (CPSVM1)")
    order_type: Mapped[str | None] = mapped_column(
        String(1), comment="Order Type P=Phone T=Tel S=Sales L=... (OTPVM1)"
    )
    start_date_raw: Mapped[int | None] = mapped_column(
        Integer, comment="Start Date YYMMDD numeric (SDTVM1)"
    )

    # ── Tax ───────────────────────────────────────────────────
    tax_id: Mapped[str | None] = mapped_column(String(13), comment="Tax ID Number (TAXVM3)")
    tax_type: Mapped[str | None] = mapped_column(
        String(1), comment="Tax Type: 1=ภ.ง.ด.3 2=ภ.ง.ด.53 (TTXVM3)"
    )
    type_income: Mapped[str | None] = mapped_column(String(2), comment="Type Income (TPIVM3)")
    type_income2: Mapped[str | None] = mapped_column(String(2), comment="Type Income 2 (TP1VM3)")
    pct_tax: Mapped[float | None] = mapped_column(
        Numeric(3, 0), comment="Withholding Tax % (VPCVM3)"
    )
    contact2: Mapped[str | None] = mapped_column(String(5), comment="Contact Person 2 (CP2VM3 from BIKVM3)")

    # ── Bank ──────────────────────────────────────────────────
    bank_code: Mapped[str | None] = mapped_column(String(3), comment="Bank Code (BNKVM3)")
    bank_acc_no: Mapped[str | None] = mapped_column(String(15), comment="Bank Account No (BNOVM3)")
    beneficiary_chg: Mapped[str | None] = mapped_column(
        String(1), comment="Beneficiary Charge Y/N (BNFVM3)"
    )

    # ── Audit ─────────────────────────────────────────────────
    migrated_at: Mapped[datetime | None] = mapped_column(
        DateTime, server_default=func.now(), comment="Migration timestamp"
    )

    def __repr__(self) -> str:
        return f"<IszdtaVendor vend_no={self.vend_no!r} name={self.vend_name_th!r}>"
