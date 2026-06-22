from datetime import datetime
from typing import Optional
from pydantic import BaseModel, Field

class SetupProductBase(BaseModel):
    thai_name_line1: Optional[str] = Field(None, max_length=100)
    thai_name_line2: Optional[str] = Field(None, max_length=100)
    eng_name_line1: Optional[str] = Field(None, max_length=80)
    eng_name_line2: Optional[str] = Field(None, max_length=80)

    unit_name_th1: Optional[str] = Field(None, max_length=10)
    unit_name_th2: Optional[str] = Field(None, max_length=10)
    unit_name_th3: Optional[str] = Field(None, max_length=10)
    unit_name_en1: Optional[str] = Field(None, max_length=10)
    unit_name_en2: Optional[str] = Field(None, max_length=10)
    unit_name_en3: Optional[str] = Field(None, max_length=10)

    conv_qty1: float = 1.0
    conv_qty2: float = 1.0

    std_cost1: float = 0.0
    std_cost2: float = 0.0
    std_cost3: float = 0.0

    avg_cost1: float = 0.0
    avg_cost2: float = 0.0
    avg_cost3: float = 0.0

    price1: float = 0.0
    price2: float = 0.0
    price3: float = 0.0

    crit_stock1: int = 0
    crit_stock2: int = 0
    crit_stock3: int = 0
    def_whs: Optional[str] = Field(None, max_length=3)

    pct_commission: float = 0.0
    discount_code: Optional[str] = Field(None, max_length=3)
    bom_level: int = 0
    cal_depreciation: str = Field("N", pattern="^[YN]$")
    depreciation_years: int = 0

    item_class: Optional[str] = Field(None, max_length=2)
    sub_item_class: Optional[str] = Field(None, max_length=2)
    item_series: Optional[str] = Field(None, max_length=3)
    acc_code: Optional[str] = Field(None, max_length=7)
    frame_format: Optional[str] = Field(None, max_length=50)
    model_group: Optional[str] = Field(None, max_length=10)
    item_type: Optional[str] = Field("V", max_length=1)

    lot_process: str = Field("N", pattern="^[YN]$")
    lot_calculation_method: str = Field("1", pattern="^[123]$")
    update_stock: str = Field("Y", pattern="^[YN]$")
    status: str = Field("A", pattern="^[AI]$")

class SetupProductCreate(SetupProductBase):
    company: str = Field(..., max_length=20)
    item_no: str = Field(..., max_length=20)

class SetupProductUpdate(BaseModel):
    thai_name_line1: Optional[str] = Field(None, max_length=100)
    thai_name_line2: Optional[str] = Field(None, max_length=100)
    eng_name_line1: Optional[str] = Field(None, max_length=80)
    eng_name_line2: Optional[str] = Field(None, max_length=80)

    unit_name_th1: Optional[str] = Field(None, max_length=10)
    unit_name_th2: Optional[str] = Field(None, max_length=10)
    unit_name_th3: Optional[str] = Field(None, max_length=10)
    unit_name_en1: Optional[str] = Field(None, max_length=10)
    unit_name_en2: Optional[str] = Field(None, max_length=10)
    unit_name_en3: Optional[str] = Field(None, max_length=10)

    conv_qty1: Optional[float] = None
    conv_qty2: Optional[float] = None

    std_cost1: Optional[float] = None
    std_cost2: Optional[float] = None
    std_cost3: Optional[float] = None

    avg_cost1: Optional[float] = None
    avg_cost2: Optional[float] = None
    avg_cost3: Optional[float] = None

    price1: Optional[float] = None
    price2: Optional[float] = None
    price3: Optional[float] = None

    crit_stock1: Optional[int] = None
    crit_stock2: Optional[int] = None
    crit_stock3: Optional[int] = None
    def_whs: Optional[str] = Field(None, max_length=3)

    pct_commission: Optional[float] = None
    discount_code: Optional[str] = Field(None, max_length=3)
    bom_level: Optional[int] = None
    cal_depreciation: Optional[str] = Field(None, pattern="^[YN]$")
    depreciation_years: Optional[int] = None

    item_class: Optional[str] = Field(None, max_length=2)
    sub_item_class: Optional[str] = Field(None, max_length=2)
    item_series: Optional[str] = Field(None, max_length=3)
    acc_code: Optional[str] = Field(None, max_length=7)
    frame_format: Optional[str] = Field(None, max_length=50)
    model_group: Optional[str] = Field(None, max_length=10)
    item_type: Optional[str] = Field(None, max_length=1)

    lot_process: Optional[str] = Field(None, pattern="^[YN]$")
    lot_calculation_method: Optional[str] = Field(None, pattern="^[123]$")
    update_stock: Optional[str] = Field(None, pattern="^[YN]$")
    status: Optional[str] = Field(None, pattern="^[AI]$")

class SetupProductResponse(SetupProductBase):
    company: str
    item_no: str
    # No pattern — Response allows any value (AS/400 migration may have non-standard status)
    status: Optional[str] = None
    cal_depreciation: Optional[str] = None
    lot_process: Optional[str] = None
    lot_calculation_method: Optional[str] = None
    update_stock: Optional[str] = None
    created_by: Optional[str] = None
    created_date: Optional[datetime] = None
    modified_by: Optional[str] = None
    modified_date: Optional[datetime] = None

    model_config = {"from_attributes": True}

class SetupProductListResponse(BaseModel):
    total: int
    page: int
    page_size: int
    items: list[SetupProductResponse]
