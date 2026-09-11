"""
SQLAlchemy model for iszdta.setup_products
Consolidated Product Master table sourced from AS/400 library ISZDTA.
Combines vehicle pricing (BIKACC) and spare parts (BIKPM2) logic.
"""
from datetime import datetime
from sqlalchemy import String, Float, Integer, DateTime, func
from sqlalchemy.orm import Mapped, mapped_column
from app.database import Base


class IszdtaProduct(Base):
    """
    AS/400-sourced Consolidated Product Master table — iszdta.setup_products
    Primary Key: company + item_no
    """
    __tablename__ = "setup_products"
    __table_args__ = {"schema": "iszdta", "extend_existing": True}

    company: Mapped[str] = mapped_column(
        String(20), primary_key=True, index=True,
        comment="Company code"
    )
    item_no: Mapped[str] = mapped_column(
        String(20), primary_key=True, index=True,
        comment="Item Number"
    )

    # Name Strings
    thai_name_line1: Mapped[str | None] = mapped_column(String(100), comment="Thai Name Line 1")
    thai_name_line2: Mapped[str | None] = mapped_column(String(100), comment="Thai Name Line 2")
    eng_name_line1: Mapped[str | None] = mapped_column(String(80), comment="English Name Line 1")
    eng_name_line2: Mapped[str | None] = mapped_column(String(80), comment="English Name Line 2")

    # Unit Packings (Thai / English)
    unit_name_th1: Mapped[str | None] = mapped_column(String(10), comment="Unit Level 1 Thai")
    unit_name_th2: Mapped[str | None] = mapped_column(String(10), comment="Unit Level 2 Thai")
    unit_name_th3: Mapped[str | None] = mapped_column(String(10), comment="Unit Level 3 Thai")
    unit_name_en1: Mapped[str | None] = mapped_column(String(10), comment="Unit Level 1 Eng")
    unit_name_en2: Mapped[str | None] = mapped_column(String(10), comment="Unit Level 2 Eng")
    unit_name_en3: Mapped[str | None] = mapped_column(String(10), comment="Unit Level 3 Eng")

    # Conversions
    conv_qty1: Mapped[float] = mapped_column(Float, default=1.0, comment="Conversion Ratio Level 1 to 2")
    conv_qty2: Mapped[float] = mapped_column(Float, default=1.0, comment="Conversion Ratio Level 2 to 3")

    # Standard Costs
    std_cost1: Mapped[float] = mapped_column(Float, default=0.0)
    std_cost2: Mapped[float] = mapped_column(Float, default=0.0)
    std_cost3: Mapped[float] = mapped_column(Float, default=0.0)

    # Average Costs
    avg_cost1: Mapped[float] = mapped_column(Float, default=0.0)
    avg_cost2: Mapped[float] = mapped_column(Float, default=0.0)
    avg_cost3: Mapped[float] = mapped_column(Float, default=0.0)

    # Prices
    price1: Mapped[float] = mapped_column(Float, default=0.0)
    price2: Mapped[float] = mapped_column(Float, default=0.0)
    price3: Mapped[float] = mapped_column(Float, default=0.0)

    # Stock Limits & Warehouse
    crit_stock1: Mapped[int] = mapped_column(Integer, default=0)
    crit_stock2: Mapped[int] = mapped_column(Integer, default=0)
    crit_stock3: Mapped[int] = mapped_column(Integer, default=0)
    def_whs: Mapped[str | None] = mapped_column(String(3))

    # Commission & Parameters
    pct_commission: Mapped[float] = mapped_column(Float, default=0.0)
    discount_code: Mapped[str | None] = mapped_column(String(3))
    bom_level: Mapped[int] = mapped_column(Integer, default=0)
    cal_depreciation: Mapped[str] = mapped_column(String(1), default="N")
    depreciation_years: Mapped[int] = mapped_column(Integer, default=0)

    # Classifications
    item_class: Mapped[str | None] = mapped_column(String(2))
    sub_item_class: Mapped[str | None] = mapped_column(String(2))
    item_series: Mapped[str | None] = mapped_column(String(3))
    acc_code: Mapped[str | None] = mapped_column(String(7))

    # Flags
    lot_process: Mapped[str] = mapped_column(String(1), default="N")
    lot_calculation_method: Mapped[str] = mapped_column(String(1), default="1")
    update_stock: Mapped[str] = mapped_column(String(1), default="Y")

    # AS/400 BIKPM1 specific fields
    brand_code: Mapped[str | None] = mapped_column(String(10), default="")
    cylinder_capacity: Mapped[int] = mapped_column(Integer, default=0)
    insurance_code: Mapped[int] = mapped_column(Integer, default=0)
    insurance_amount1: Mapped[float] = mapped_column(Float, default=0.0)
    insurance_amount2: Mapped[float] = mapped_column(Float, default=0.0)
    abb_code: Mapped[str | None] = mapped_column(String(10), default="")

    # Extra columns for AS/400 mapping
    frame_format: Mapped[str | None] = mapped_column(String(50), comment="Frame format for vehicles")
    model_group: Mapped[str | None] = mapped_column(String(10), comment="Model group for spare parts")
    item_type: Mapped[str | None] = mapped_column(String(1), default="V", comment="V=Vehicle, S=Spare parts")
    image_url: Mapped[str | None] = mapped_column(String(255), default="", nullable=True, comment="Product image URL")

    # Status: A=Active, I=Inactive
    status: Mapped[str] = mapped_column(String(1), default="A", index=True)

    # Audit fields
    created_by: Mapped[str | None] = mapped_column(String(20), default="SYSTEM")
    created_date: Mapped[datetime | None] = mapped_column(DateTime, server_default=func.now())
    modified_by: Mapped[str | None] = mapped_column(String(20))
    modified_date: Mapped[datetime | None] = mapped_column(DateTime, onupdate=func.now())

    def __repr__(self) -> str:
        return f"<IszdtaProduct comp={self.company!r} item_no={self.item_no!r} thai={self.thai_name_line1!r}>"
