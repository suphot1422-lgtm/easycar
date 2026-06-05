"""
SQLAlchemy 2.0 models for CT_ERPCDE (Main Codes / Sub Codes registry)
Maps to the legacy Firebird CT_ERPCDE table which stores all reference/setup codes.
"""
from datetime import datetime
from sqlalchemy import String, DateTime, Float, Integer, func
from sqlalchemy.orm import Mapped, mapped_column
from app.database import Base


class SetupCode(Base):
    """
    Main reference code table (CT_ERPCDE equivalent).
    Each row is a sub-code entry under a main code category.
    
    Legacy columns mapped:
    - FMTCDE = main_code (category code, e.g., 'BN', 'DC', 'DP')
    - CIDCDE = sub_code (the actual code value)
    - CNOCDE = seq_no (sequence/sort order)  
    - TNMCDE = thai_name
    - ENMCDE = eng_name
    - ABBCDE = abbreviation
    - VA1CDE = value1 (numeric context value)
    - VA2CDE = value2 (numeric context value)
    - DT1CDE = date1 (date context value)
    - DT2CDE = date2 (date context value)
    - AC1CDE = account1 (account code reference)
    - AC2CDE = account2 (secondary account reference)
    - STSCDE = status ('A'=Active, 'I'=Inactive)
    - DESCDE = description
    - ENTUSR = created_by
    - ENTDTE = created_date
    - EDTUSR = modified_by
    - EDTDTE = modified_date
    """
    __tablename__ = "setup_codes"

    # Primary key: main_code + sub_code
    main_code: Mapped[str] = mapped_column(String(20), primary_key=True, index=True, comment="Main category code (FMTCDE)")
    sub_code: Mapped[str] = mapped_column(String(20), primary_key=True, index=True, comment="Sub code value (CIDCDE)")

    # Names
    thai_name: Mapped[str | None] = mapped_column(String(255), comment="Thai description (TNMCDE)")
    eng_name: Mapped[str | None] = mapped_column(String(255), comment="English description (ENMCDE)")
    abbreviation: Mapped[str | None] = mapped_column(String(30), comment="Abbreviation (ABBCDE)")
    description: Mapped[str | None] = mapped_column(String(500), comment="Full description (DESCDE)")

    # Numeric values
    value1: Mapped[str | None] = mapped_column(String(50), comment="Value 1 (VA1CDE)")
    value2: Mapped[str | None] = mapped_column(String(50), comment="Value 2 (VA2CDE)")
    account1: Mapped[str | None] = mapped_column(String(50), comment="Account 1 (AC1CDE)")
    account2: Mapped[str | None] = mapped_column(String(50), comment="Account 2 (AC2CDE)")

    # Date values
    date1: Mapped[datetime | None] = mapped_column(DateTime, comment="Date 1 (DT1CDE)")
    date2: Mapped[datetime | None] = mapped_column(DateTime, comment="Date 2 (DT2CDE)")

    # Sort order
    seq_no: Mapped[str | None] = mapped_column(String(20), comment="Sequence number (CNOCDE)")

    # Status: A=Active, I=Inactive
    status: Mapped[str] = mapped_column(String(1), default="A", index=True, comment="Status A/I (STSCDE)")

    # Audit fields
    created_by: Mapped[str | None] = mapped_column(String(20), comment="Created by user (ENTUSR)")
    created_date: Mapped[datetime | None] = mapped_column(DateTime, server_default=func.now(), comment="Created date (ENTDTE)")
    modified_by: Mapped[str | None] = mapped_column(String(20), comment="Modified by user (EDTUSR)")
    modified_date: Mapped[datetime | None] = mapped_column(DateTime, onupdate=func.now(), comment="Modified date (EDTDTE)")

    def __repr__(self) -> str:
        return f"<SetupCode main={self.main_code!r} sub={self.sub_code!r} thai={self.thai_name!r}>"


class MainCodeCategory(Base):
    """
    Master list of main code categories (e.g., 'BN'=สาขา, 'DC'=เอกสาร, 'DP'=แผนก).
    This is derived/seeded from the source data, not a native Firebird table.
    """
    __tablename__ = "main_code_categories"

    main_code: Mapped[str] = mapped_column(String(20), primary_key=True, index=True)
    thai_name: Mapped[str | None] = mapped_column(String(255))
    eng_name: Mapped[str | None] = mapped_column(String(255))
    sub_count: Mapped[int] = mapped_column(default=0, comment="Number of active sub codes")

    def __repr__(self) -> str:
        return f"<MainCodeCategory code={self.main_code!r} thai={self.thai_name!r}>"


class SetupDocumentNumber(Base):
    """
    Registry for automatic document monthly numbering (CT_ERPNB1 equivalent).
    Primary Key: company + branch + doc_code + year
    """
    __tablename__ = "setup_document_numbers"

    company: Mapped[str] = mapped_column(String(20), primary_key=True, index=True, comment="Company code (CMPNB1)")
    branch: Mapped[str] = mapped_column(String(20), primary_key=True, index=True, comment="Branch code (BRNNB1)")
    doc_code: Mapped[str] = mapped_column(String(20), primary_key=True, index=True, comment="Document code (DCDNB1)")
    year: Mapped[int] = mapped_column(primary_key=True, index=True, comment="Calendar/fiscal year (YARNB1)")

    prefix1: Mapped[str | None] = mapped_column(String(50), comment="Prefix part 1 (PR1NB1)")
    prefix2: Mapped[str | None] = mapped_column(String(50), comment="Prefix part 2 (PR2NB1)")
    
    # Status: A=Active, I=Inactive
    status: Mapped[str] = mapped_column(String(1), default="A", index=True, comment="Status A/I (STSNB1)")

    # Monthly running numbers (N01NB1 through N12NB1)
    n01: Mapped[int] = mapped_column(default=0, comment="Running number for January (N01NB1)")
    n02: Mapped[int] = mapped_column(default=0, comment="Running number for February (N02NB1)")
    n03: Mapped[int] = mapped_column(default=0, comment="Running number for March (N03NB1)")
    n04: Mapped[int] = mapped_column(default=0, comment="Running number for April (N04NB1)")
    n05: Mapped[int] = mapped_column(default=0, comment="Running number for May (N05NB1)")
    n06: Mapped[int] = mapped_column(default=0, comment="Running number for June (N06NB1)")
    n07: Mapped[int] = mapped_column(default=0, comment="Running number for July (N07NB1)")
    n08: Mapped[int] = mapped_column(default=0, comment="Running number for August (N08NB1)")
    n09: Mapped[int] = mapped_column(default=0, comment="Running number for September (N09NB1)")
    n10: Mapped[int] = mapped_column(default=0, comment="Running number for October (N10NB1)")
    n11: Mapped[int] = mapped_column(default=0, comment="Running number for November (N11NB1)")
    n12: Mapped[int] = mapped_column(default=0, comment="Running number for December (N12NB1)")

    # Audit fields
    created_by: Mapped[str | None] = mapped_column(String(20), comment="Created by user (ENTUSR)")
    created_date: Mapped[datetime | None] = mapped_column(DateTime, server_default=func.now(), comment="Created date (ENTDTE)")
    modified_by: Mapped[str | None] = mapped_column(String(20), comment="Modified by user (EDTUSR)")
    modified_date: Mapped[datetime | None] = mapped_column(DateTime, onupdate=func.now(), comment="Modified date (EDTDTE)")

    def __repr__(self) -> str:
        return f"<SetupDocumentNumber comp={self.company!r} brn={self.branch!r} code={self.doc_code!r} year={self.year!r}>"


class SetupProduct(Base):
    """
    Setup Product Master table (MT_ERPPM1 equivalent).
    Primary Key: company + item_no
    """
    __tablename__ = "setup_products"

    company: Mapped[str] = mapped_column(String(20), primary_key=True, index=True, comment="Company code (Comp_SET5)")
    item_no: Mapped[str] = mapped_column(String(20), primary_key=True, index=True, comment="Item Number (ItemNo_SET5)")

    # Name Strings
    thai_name_line1: Mapped[str | None] = mapped_column(String(100), comment="Thai Name Line 1 (ItemTN1_SET5)")
    thai_name_line2: Mapped[str | None] = mapped_column(String(100), comment="Thai Name Line 2 (ItemTN2_SET5)")
    eng_name_line1: Mapped[str | None] = mapped_column(String(80), comment="English Name Line 1 (ItemEN1_SET5)")
    eng_name_line2: Mapped[str | None] = mapped_column(String(80), comment="English Name Line 2 (ItemEN2_SET5)")

    # Unit Packings (Thai / English)
    unit_name_th1: Mapped[str | None] = mapped_column(String(10), comment="Unit Packing Name Level 1 Thai (UPckTN1_SET5)")
    unit_name_th2: Mapped[str | None] = mapped_column(String(10), comment="Unit Packing Name Level 2 Thai (UPckTN2_SET5)")
    unit_name_th3: Mapped[str | None] = mapped_column(String(10), comment="Unit Packing Name Level 3 Thai (UPckTN3_SET5)")
    unit_name_en1: Mapped[str | None] = mapped_column(String(10), comment="Unit Packing Name Level 1 Eng (UPckEN1_SET5)")
    unit_name_en2: Mapped[str | None] = mapped_column(String(10), comment="Unit Packing Name Level 2 Eng (UPckEN2_SET5)")
    unit_name_en3: Mapped[str | None] = mapped_column(String(10), comment="Unit Packing Name Level 3 Eng (UPckEN3_SET5)")

    # Conversions
    conv_qty1: Mapped[float] = mapped_column(Float, default=1.0, comment="Conversion Ratio Level 1 to 2 (ConvQt1_SET5)")
    conv_qty2: Mapped[float] = mapped_column(Float, default=1.0, comment="Conversion Ratio Level 2 to 3 (ConvQt2_SET5)")

    # Standard Costs
    std_cost1: Mapped[float] = mapped_column(Float, default=0.0, comment="Unit Standard Cost Level 1 (UStdCst1_SET5)")
    std_cost2: Mapped[float] = mapped_column(Float, default=0.0, comment="Unit Standard Cost Level 2 (UStdCst2_SET5)")
    std_cost3: Mapped[float] = mapped_column(Float, default=0.0, comment="Unit Standard Cost Level 3 (UStdCst3_SET5)")

    # Average Costs
    avg_cost1: Mapped[float] = mapped_column(Float, default=0.0, comment="Unit Average Cost Level 1 (UAvrCst1_SET5)")
    avg_cost2: Mapped[float] = mapped_column(Float, default=0.0, comment="Unit Average Cost Level 2 (UAvrCst2_SET5)")
    avg_cost3: Mapped[float] = mapped_column(Float, default=0.0, comment="Unit Average Cost Level 3 (UAvrCst3_SET5)")

    # Prices
    price1: Mapped[float] = mapped_column(Float, default=0.0, comment="Unit Selling Price Level 1 (UPrice1_SET5)")
    price2: Mapped[float] = mapped_column(Float, default=0.0, comment="Unit Selling Price Level 2 (UPrice2_SET5)")
    price3: Mapped[float] = mapped_column(Float, default=0.0, comment="Unit Selling Price Level 3 (UPrice3_SET5)")

    # Stock Limits & Warehouse
    crit_stock1: Mapped[int] = mapped_column(Integer, default=0, comment="Critical Minimum Stock Level 1 (CritStk1_SET5)")
    crit_stock2: Mapped[int] = mapped_column(Integer, default=0, comment="Critical Minimum Stock Level 2 (CritStk2_SET5)")
    crit_stock3: Mapped[int] = mapped_column(Integer, default=0, comment="Critical Minimum Stock Level 3 (CritStk3_SET5)")
    def_whs: Mapped[str | None] = mapped_column(String(3), comment="Default Warehouse (DefWhs_SET5)")

    # Commission & Parameters
    pct_commission: Mapped[float] = mapped_column(Float, default=0.0, comment="Salesman Commission % (PctSale_SET5)")
    discount_code: Mapped[str | None] = mapped_column(String(3), comment="Discount Code (DisCode_SET5)")
    bom_level: Mapped[int] = mapped_column(Integer, default=0, comment="B.O.M. Level (BOMLvl_SET5)")
    cal_depreciation: Mapped[str] = mapped_column(String(1), default="N", comment="Calculate Depreciation Y/N (CalDepre_SET5)")
    depreciation_years: Mapped[int] = mapped_column(Integer, default=0, comment="Year No Of Depreciation (YarDepre_SET5)")

    # Classifications
    item_class: Mapped[str | None] = mapped_column(String(2), comment="Item Class (ItmClas_SET5)")
    sub_item_class: Mapped[str | None] = mapped_column(String(2), comment="Sub Item Class (SItmCls_SET5)")
    item_series: Mapped[str | None] = mapped_column(String(3), comment="Item Series (ItmSeri_SET5)")
    acc_code: Mapped[str | None] = mapped_column(String(7), comment="Account Code (AccCde_SET5)")

    # Flags
    lot_process: Mapped[str] = mapped_column(String(1), default="N", comment="Lot Process Y/N (LotProc_SET5)")
    lot_calculation_method: Mapped[str] = mapped_column(String(1), default="1", comment="Calculate Lot Type 1=FIFO 2=LIFO 3=Ident (LotCal_SET5)")
    update_stock: Mapped[str] = mapped_column(String(1), default="Y", comment="Update Stock Action Y/N (UpdStk_SET5)")

    # Status: A=Active, I=Inactive
    status: Mapped[str] = mapped_column(String(1), default="A", index=True, comment="Status A/I (Active_SET5)")

    # Audit fields
    created_by: Mapped[str | None] = mapped_column(String(20), comment="Created by user (ENTUSR)")
    created_date: Mapped[datetime | None] = mapped_column(DateTime, server_default=func.now(), comment="Created date (ENTDTE)")
    modified_by: Mapped[str | None] = mapped_column(String(20), comment="Modified by user (EDTUSR)")
    modified_date: Mapped[datetime | None] = mapped_column(DateTime, onupdate=func.now(), comment="Modified date (EDTDTE)")

    def __repr__(self) -> str:
        return f"<SetupProduct comp={self.company!r} item_no={self.item_no!r} thai={self.thai_name_line1!r}>"


class SetupVendor(Base):
    """
    Setup Vendor/Creditor Master table (MT_ERPVM1 equivalent).
    Primary Key: company + branch + vend_no
    """
    __tablename__ = "setup_vendors"

    company: Mapped[str] = mapped_column(String(20), primary_key=True, index=True, comment="Company code")
    branch: Mapped[str] = mapped_column(String(20), primary_key=True, index=True, comment="Branch code")
    vend_no: Mapped[str] = mapped_column(String(10), primary_key=True, index=True, comment="Vendor number")

    vend_name_en: Mapped[str | None] = mapped_column(String(100), comment="English Name")
    vend_name_th: Mapped[str | None] = mapped_column(String(100), comment="Thai Name")

    # Address 1 (Tax Address)
    addr1_line1: Mapped[str | None] = mapped_column(String(80))
    addr1_line2: Mapped[str | None] = mapped_column(String(80))
    addr1_line3: Mapped[str | None] = mapped_column(String(80))
    zip_code1: Mapped[str | None] = mapped_column(String(5))
    tel_no1: Mapped[str | None] = mapped_column(String(20))

    # Address 2 (Current Address)
    addr2_line1: Mapped[str | None] = mapped_column(String(80))
    addr2_line2: Mapped[str | None] = mapped_column(String(80))
    addr2_line3: Mapped[str | None] = mapped_column(String(80))
    zip_code2: Mapped[str | None] = mapped_column(String(5))
    tel_no2: Mapped[str | None] = mapped_column(String(20))

    # Address 3 (Other Address)
    addr3_line1: Mapped[str | None] = mapped_column(String(80))
    addr3_line2: Mapped[str | None] = mapped_column(String(80))
    addr3_line3: Mapped[str | None] = mapped_column(String(80))
    zip_code3: Mapped[str | None] = mapped_column(String(5))
    tel_no3: Mapped[str | None] = mapped_column(String(20))

    region_code: Mapped[str | None] = mapped_column(String(1))
    area_code: Mapped[str | None] = mapped_column(String(2))
    sub_area_code: Mapped[str | None] = mapped_column(String(2))
    divided_sub_area_code: Mapped[str | None] = mapped_column(String(2))
    
    vend_type: Mapped[str | None] = mapped_column(String(3))
    contact_person1: Mapped[str | None] = mapped_column(String(10))
    contact_person2: Mapped[str | None] = mapped_column(String(10))
    order_type: Mapped[str | None] = mapped_column(String(1))
    
    tax_id: Mapped[str | None] = mapped_column(String(20))
    withholding_tax_type: Mapped[str | None] = mapped_column(String(1))
    type_income: Mapped[str | None] = mapped_column(String(2))
    pct_tax: Mapped[float] = mapped_column(Float, default=0.0)
    
    bank_code: Mapped[str | None] = mapped_column(String(10))
    bank_acc_no: Mapped[str | None] = mapped_column(String(20))
    beneficiary_charge: Mapped[str | None] = mapped_column(String(1))
    head_office: Mapped[str | None] = mapped_column(String(1), default="Y")
    branch_no: Mapped[str | None] = mapped_column(String(5))
    acc_code: Mapped[str | None] = mapped_column(String(7))
    start_date: Mapped[datetime | None] = mapped_column(DateTime)
    
    status: Mapped[str] = mapped_column(String(1), default="A", index=True)

    # Audit fields
    created_by: Mapped[str | None] = mapped_column(String(20))
    created_date: Mapped[datetime | None] = mapped_column(DateTime, server_default=func.now())
    modified_by: Mapped[str | None] = mapped_column(String(20))
    modified_date: Mapped[datetime | None] = mapped_column(DateTime, onupdate=func.now())

    def __repr__(self) -> str:
        return f"<SetupVendor comp={self.company!r} branch={self.branch!r} vend_no={self.vend_no!r} name={self.vend_name_th!r}>"


class SetupCustomer(Base):
    """
    Setup Customer/Debtor Master table (MT_ERPCSM equivalent).
    Primary Key: company + branch + cust_no
    """
    __tablename__ = "setup_customers"

    company: Mapped[str] = mapped_column(String(20), primary_key=True, index=True, comment="Company code")
    branch: Mapped[str] = mapped_column(String(20), primary_key=True, index=True, comment="Branch code")
    cust_no: Mapped[str] = mapped_column(String(10), primary_key=True, index=True, comment="Customer number")

    cust_name_en: Mapped[str | None] = mapped_column(String(100), comment="English Name")
    cust_name_th: Mapped[str | None] = mapped_column(String(100), comment="Thai Name")

    # Address 1 (Tax Address)
    addr1_th_line1: Mapped[str | None] = mapped_column(String(80))
    addr1_th_line2: Mapped[str | None] = mapped_column(String(80))
    addr1_en_line1: Mapped[str | None] = mapped_column(String(80))
    addr1_en_line2: Mapped[str | None] = mapped_column(String(80))
    zip_code1: Mapped[str | None] = mapped_column(String(5))
    tel_no1: Mapped[str | None] = mapped_column(String(20))

    # Address 2 (Current Address)
    addr2_th_line1: Mapped[str | None] = mapped_column(String(80))
    addr2_th_line2: Mapped[str | None] = mapped_column(String(80))
    addr2_en_line1: Mapped[str | None] = mapped_column(String(80))
    addr2_en_line2: Mapped[str | None] = mapped_column(String(80))
    zip_code2: Mapped[str | None] = mapped_column(String(5))
    tel_no2: Mapped[str | None] = mapped_column(String(20))

    # Address 3 (Other Address)
    addr3_th_line1: Mapped[str | None] = mapped_column(String(80))
    addr3_th_line2: Mapped[str | None] = mapped_column(String(80))
    addr3_en_line1: Mapped[str | None] = mapped_column(String(80))
    addr3_en_line2: Mapped[str | None] = mapped_column(String(80))
    zip_code3: Mapped[str | None] = mapped_column(String(5))
    tel_no3: Mapped[str | None] = mapped_column(String(20))

    product_ship_to: Mapped[str | None] = mapped_column(String(1))
    document_ship_to: Mapped[str | None] = mapped_column(String(1))

    region_code: Mapped[str | None] = mapped_column(String(1))
    area_code: Mapped[str | None] = mapped_column(String(2))
    sub_area_code: Mapped[str | None] = mapped_column(String(2))
    divided_sub_area_code: Mapped[str | None] = mapped_column(String(2))
    
    cust_type: Mapped[str | None] = mapped_column(String(3))
    salesman_code: Mapped[str | None] = mapped_column(String(10))
    contact_person: Mapped[str | None] = mapped_column(String(10))
    currency_type: Mapped[str | None] = mapped_column(String(3))
    ship_to_cust: Mapped[str | None] = mapped_column(String(10))
    ship_by: Mapped[str | None] = mapped_column(String(1))
    
    tax_id: Mapped[str | None] = mapped_column(String(20))
    head_office: Mapped[str | None] = mapped_column(String(1), default="Y")
    branch_no: Mapped[str | None] = mapped_column(String(5))
    acc_code: Mapped[str | None] = mapped_column(String(7))
    start_date: Mapped[datetime | None] = mapped_column(DateTime)
    
    status: Mapped[str] = mapped_column(String(1), default="A", index=True)

    # Audit fields
    created_by: Mapped[str | None] = mapped_column(String(20))
    created_date: Mapped[datetime | None] = mapped_column(DateTime, server_default=func.now())
    modified_by: Mapped[str | None] = mapped_column(String(20))
    modified_date: Mapped[datetime | None] = mapped_column(DateTime, onupdate=func.now())

    def __repr__(self) -> str:
        return f"<SetupCustomer comp={self.company!r} branch={self.branch!r} cust_no={self.cust_no!r} name={self.cust_name_th!r}>"


class SetupRedPlate(Base):
    """
    Registry for Dealer's Red License Plates (MT_ERPRM1 equivalent).
    Primary Key: company + branch + plate_no
    """
    __tablename__ = "setup_red_plates"

    company: Mapped[str] = mapped_column(String(20), primary_key=True, index=True, comment="Company code (CMPRM1)")
    branch: Mapped[str] = mapped_column(String(20), primary_key=True, index=True, comment="Branch code (BRNRM1)")
    plate_no: Mapped[str] = mapped_column(String(20), primary_key=True, index=True, comment="Red Plate Number (REGRM1)")
    province: Mapped[str] = mapped_column(String(100), primary_key=True, comment="Province (PRVRM1)")
    region: Mapped[str | None] = mapped_column(String(50), comment="Region (RGNRM1)")
    book_no: Mapped[str | None] = mapped_column(String(50), comment="Book Number (PDTRM1)")
    plate_status: Mapped[str | None] = mapped_column(String(20), comment="Plate status details (PATRM1)")
    
    # Available: Y/N
    available: Mapped[str] = mapped_column(String(1), default="Y", index=True, comment="Available Y/N (AVLRM1)")
    memo: Mapped[str | None] = mapped_column(String(500), comment="Memo/Narrative (NARRM1)")
    
    # Status: A=Active, I=Inactive
    status: Mapped[str] = mapped_column(String(1), default="A", index=True, comment="Status A/I (STSRM1)")

    # Audit fields
    created_by: Mapped[str | None] = mapped_column(String(20))
    created_date: Mapped[datetime | None] = mapped_column(DateTime, server_default=func.now())
    modified_by: Mapped[str | None] = mapped_column(String(20))
    modified_date: Mapped[datetime | None] = mapped_column(DateTime, onupdate=func.now())

    def __repr__(self) -> str:
        return f"<SetupRedPlate comp={self.company!r} brn={self.branch!r} plate={self.plate_no!r} available={self.available!r}>"


class SetupCompanyTax(Base):
    """
    Company Tax Registry (MT_ERPCM3 equivalent).
    Primary Key: company + branch
    """
    __tablename__ = "setup_company_tax"

    company: Mapped[str] = mapped_column(String(20), primary_key=True, index=True, comment="Company code (CMPCM3)")
    branch: Mapped[str] = mapped_column(String(20), primary_key=True, index=True, comment="Branch code (BRNCM3)")

    company_name_th: Mapped[str | None] = mapped_column(String(255), comment="Company name Thai (TNMCM3)")
    company_name_en: Mapped[str | None] = mapped_column(String(255), comment="Company name English (ENMCM3)")

    tax_addr1: Mapped[str | None] = mapped_column(String(255), comment="Tax Address Line 1 (TA1CM3)")
    tax_addr2: Mapped[str | None] = mapped_column(String(255), comment="Tax Address Line 2 (TA2CM3)")

    tax_id: Mapped[str | None] = mapped_column(String(20), comment="Tax Identification Number (TIDCM3)")

    # Status: A=Active, I=Inactive
    status: Mapped[str] = mapped_column(String(1), default="A", index=True, comment="Status A/I (STSCM3)")

    # Audit fields
    created_by: Mapped[str | None] = mapped_column(String(20))
    created_date: Mapped[datetime | None] = mapped_column(DateTime, server_default=func.now())
    modified_by: Mapped[str | None] = mapped_column(String(20))
    modified_date: Mapped[datetime | None] = mapped_column(DateTime, onupdate=func.now())

    def __repr__(self) -> str:
        return f"<SetupCompanyTax comp={self.company!r} brn={self.branch!r} name={self.company_name_th!r}>"



