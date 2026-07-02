"""
SQLAlchemy 2.0 models for CT_ERPCDE (Main Codes / Sub Codes registry)
Maps to the legacy Firebird CT_ERPCDE table which stores all reference/setup codes.
"""
from datetime import datetime
from sqlalchemy import String, DateTime, Float, Integer, Numeric, func, literal
from sqlalchemy.orm import Mapped, mapped_column, column_property, relationship
from app.database import Base


def parse_as400_date(v: int | None) -> datetime | None:
    if not v or v == 0:
        return None
    s = str(int(v))
    try:
        if len(s) == 6:  # YYMMDD
            yy = int(s[0:2])
            mm = int(s[2:4])
            dd = int(s[4:6])
            yyyy = 2000 + yy if yy < 50 else 1900 + yy
            return datetime(yyyy, mm, dd)
        elif len(s) == 8:  # YYYYMMDD
            return datetime(int(s[0:4]), int(s[4:6]), int(s[6:8]))
    except Exception:
        return None
    return None



class SetupCode(Base):
    """
    Main reference code table (CT_ERPCDE equivalent).
    Each row is a sub-code entry under a main code category.
    Maps to iszdta.BIKCDE in PostgreSQL (migrated from AS/400 BIKCDE).
    """
    __tablename__ = "BIKCDE"
    __table_args__ = {"schema": "iszdta", "extend_existing": True}

    main_code: Mapped[str] = mapped_column("CIDCDE", String(2), primary_key=True, index=True, comment="Main category code (CIDCDE)")
    sub_code: Mapped[str] = mapped_column("CNOCDE", String(5), primary_key=True, index=True, comment="Sub code value (CNOCDE)")
    fmt_code: Mapped[str | None] = mapped_column("FMTCDE", String(1), default="1", server_default="1", comment="Format indicator (FMTCDE)")

    status: Mapped[str] = mapped_column("STSCDE", String(1), default="A", index=True, comment="Status A/I (STSCDE)")
    thai_name: Mapped[str | None] = mapped_column("TNMCDE", String(30), comment="Thai description (TNMCDE)")
    eng_name: Mapped[str | None] = mapped_column("ENMCDE", String(25), comment="English description (ENMCDE)")
    abbreviation: Mapped[str | None] = mapped_column("ABBCDE", String(3), comment="Abbreviation (ABBCDE)")

    # Numeric columns in DB
    va1_numeric: Mapped[float | None] = mapped_column("VA1CDE", Float, nullable=True, comment="Value 1 numeric (VA1CDE)")
    va2_numeric: Mapped[float | None] = mapped_column("VA2CDE", Float, nullable=True, comment="Value 2 numeric (VA2CDE)")

    @property
    def value1(self) -> str | None:
        if self.va1_numeric is None:
            return None
        val = float(self.va1_numeric)
        if val.is_integer():
            return str(int(val))
        return str(val)

    @value1.setter
    def value1(self, val: str | None) -> None:
        if val is None or str(val).strip() == "":
            self.va1_numeric = None
        else:
            try:
                self.va1_numeric = float(val)
            except ValueError:
                self.va1_numeric = 0.0

    @property
    def value2(self) -> str | None:
        if self.va2_numeric is None:
            return None
        val = float(self.va2_numeric)
        if val.is_integer():
            return str(int(val))
        return str(val)

    @value2.setter
    def value2(self, val: str | None) -> None:
        if val is None or str(val).strip() == "":
            self.va2_numeric = None
        else:
            try:
                self.va2_numeric = float(val)
            except ValueError:
                self.va2_numeric = 0.0

    # Dummy properties for columns not present in AS/400 BIKCDE
    @property
    def description(self) -> str | None:
        return None

    @description.setter
    def description(self, val) -> None:
        pass

    @property
    def account1(self) -> str | None:
        return None

    @account1.setter
    def account1(self, val) -> None:
        pass

    @property
    def account2(self) -> str | None:
        return None

    @account2.setter
    def account2(self, val) -> None:
        pass

    @property
    def date1(self) -> datetime | None:
        return None

    @date1.setter
    def date1(self, val) -> None:
        pass

    @property
    def date2(self) -> datetime | None:
        return None

    @date2.setter
    def date2(self, val) -> None:
        pass

    @property
    def seq_no(self) -> str | None:
        return self.sub_code

    @seq_no.setter
    def seq_no(self, val) -> None:
        pass

    @property
    def created_by(self) -> str | None:
        return "SYSTEM"

    @created_by.setter
    def created_by(self, val) -> None:
        pass

    @property
    def created_date(self) -> datetime | None:
        return getattr(self, "_created_date_val", None) or datetime.now()

    @created_date.setter
    def created_date(self, val) -> None:
        self._created_date_val = val

    @property
    def modified_by(self) -> str | None:
        return "SYSTEM"

    @modified_by.setter
    def modified_by(self, val) -> None:
        pass

    @property
    def modified_date(self) -> datetime | None:
        return getattr(self, "_modified_date_val", None) or datetime.now()

    @modified_date.setter
    def modified_date(self, val) -> None:
        self._modified_date_val = val

    def __repr__(self) -> str:
        return f"<SetupCode main={self.main_code!r} sub={self.sub_code!r} thai={self.thai_name!r}>"


class MainCodeCategory(Base):
    """
    Master list of main code categories (e.g., 'BN'=สาขา, 'DC'=เอกสาร, 'DP'=แผนก).
    Maps to iszdta.BIKCDE in PostgreSQL (rows with FMTCDE = None or empty).
    """
    __tablename__ = "BIKCDE"
    __table_args__ = {"schema": "iszdta", "extend_existing": True}

    main_code: Mapped[str] = mapped_column("CIDCDE", String(2), primary_key=True)
    sub_code_dummy: Mapped[str | None] = mapped_column("CNOCDE", String(5), primary_key=True, default=" ", server_default=" ")
    thai_name: Mapped[str | None] = mapped_column("TNMCDE", String(30))
    eng_name: Mapped[str | None] = mapped_column("ENMCDE", String(25))
    fmt_code: Mapped[str | None] = mapped_column("FMTCDE", String(1), default=" ", server_default=" ")

    _sub_count_val: int = 0

    @property
    def sub_count(self) -> int:
        return getattr(self, "_sub_count_val", 0)

    @sub_count.setter
    def sub_count(self, value: int) -> None:
        self._sub_count_val = value

    def __repr__(self) -> str:
        return f"<MainCodeCategory code={self.main_code!r} thai={self.thai_name!r}>"


class SetupDocumentNumber(Base):
    """
    Registry for automatic document monthly numbering (migrated from AS/400 BIKNB1 table).
    Primary Key: company + branch + doc_code + year
    """
    __tablename__ = "BIKNB1"
    __table_args__ = {"schema": "iszdta"}

    company: Mapped[str] = mapped_column("CMPNB1", String(2), primary_key=True)
    branch: Mapped[str | None] = mapped_column("BRNNB1", String(2), primary_key=True, nullable=True)
    doc_code: Mapped[str] = mapped_column("DCDNB1", String(3), primary_key=True)
    _year: Mapped[int] = mapped_column("YARNB1", Integer, primary_key=True)

    status: Mapped[str] = mapped_column("STSNB1", String(1), default="A")

    n01: Mapped[int] = mapped_column("N01NB1", Integer, default=0)
    n02: Mapped[int] = mapped_column("N02NB1", Integer, default=0)
    n03: Mapped[int] = mapped_column("N03NB1", Integer, default=0)
    n04: Mapped[int] = mapped_column("N04NB1", Integer, default=0)
    n05: Mapped[int] = mapped_column("N05NB1", Integer, default=0)
    n06: Mapped[int] = mapped_column("N06NB1", Integer, default=0)
    n07: Mapped[int] = mapped_column("N07NB1", Integer, default=0)
    n08: Mapped[int] = mapped_column("N08NB1", Integer, default=0)
    n09: Mapped[int] = mapped_column("N09NB1", Integer, default=0)
    n10: Mapped[int] = mapped_column("N10NB1", Integer, default=0)
    n11: Mapped[int] = mapped_column("N11NB1", Integer, default=0)
    n12: Mapped[int] = mapped_column("N12NB1", Integer, default=0)

    from sqlalchemy.ext.hybrid import hybrid_property

    @hybrid_property
    def year(self) -> int:
        return 2000 + self._year

    @year.setter
    def year(self, value: int):
        self._year = value - 2000 if value >= 2000 else value

    @year.expression
    def year(cls):
        return 2000 + cls._year

    @property
    def created_by(self) -> str:
        return "SYSTEM"

    @created_by.setter
    def created_by(self, value):
        pass

    @property
    def created_date(self) -> None:
        return None

    @created_date.setter
    def created_date(self, value):
        pass

    @property
    def modified_by(self) -> str:
        return "SYSTEM"

    @modified_by.setter
    def modified_by(self, value):
        pass

    @property
    def modified_date(self) -> None:
        return None

    @modified_date.setter
    def modified_date(self, value):
        pass

    def __repr__(self) -> str:
        return f"<SetupDocumentNumber comp={self.company!r} brn={self.branch!r} code={self.doc_code!r} year={self.year!r}>"


from app.models.iszdta_products import IszdtaProduct as SetupProduct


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
    Setup Customer/Debtor Master table.
    Maps to iszdta.BIKCMY in PostgreSQL (migrated from AS/400 BIKCMY).
    """
    __tablename__ = "BIKCMY"
    __table_args__ = {"schema": "iszdta", "extend_existing": True}

    # Map primary key
    cust_no: Mapped[str] = mapped_column("CNOCMX", String(10), primary_key=True, index=True, comment="Customer number (CNOCMX)")

    # Columns present in BIKCMY
    cust_name_th: Mapped[str | None] = mapped_column("TNMCMX", String(100), comment="Thai Name (TNMCMX)")
    addr1_th_line1: Mapped[str | None] = mapped_column("TA1CMX", String(80), comment="Address Line 1 (TA1CMX)")
    addr1_th_line2: Mapped[str | None] = mapped_column("TA2CMX", String(80), comment="Address Line 2 (TA2CMX)")
    cust_type: Mapped[str | None] = mapped_column("CUSCMX", String(10), comment="Customer Type (CUSCMX)")
    salesman_code: Mapped[str | None] = mapped_column("PSCCMX", String(15), comment="Salesperson Code (PSCCMX)")
    tax_id: Mapped[str | None] = mapped_column("TAXCMX", String(20), comment="Tax ID (TAXCMX)")
    branch_code: Mapped[str | None] = mapped_column("BRNCMX", String(5), comment="Branch Code (BRNCMX)")
    tel_no1: Mapped[str | None] = mapped_column("TELCMX", String(20), comment="Telephone (TELCMX)")
    status: Mapped[str] = mapped_column("STSCMX", String(1), default="A", index=True, comment="Status (STSCMX)")

    # Virtual/Property columns
    company = column_property(literal("99"))

    @property
    def branch(self) -> str:
        return self.branch_code or "9901"

    @branch.setter
    def branch(self, val) -> None:
        self.branch_code = val

    # Dummy properties for other columns not present in BIKCMY
    @property
    def cust_name_en(self) -> str | None:
        return None

    @cust_name_en.setter
    def cust_name_en(self, val) -> None:
        pass

    @property
    def addr1_en_line1(self) -> str | None:
        return None

    @addr1_en_line1.setter
    def addr1_en_line1(self, val) -> None:
        pass

    @property
    def addr1_en_line2(self) -> str | None:
        return None

    @addr1_en_line2.setter
    def addr1_en_line2(self, val) -> None:
        pass

    @property
    def zip_code1(self) -> str | None:
        return None

    @zip_code1.setter
    def zip_code1(self, val) -> None:
        pass

    @property
    def addr2_th_line1(self) -> str | None:
        return None

    @addr2_th_line1.setter
    def addr2_th_line1(self, val) -> None:
        pass

    @property
    def addr2_th_line2(self) -> str | None:
        return None

    @addr2_th_line2.setter
    def addr2_th_line2(self, val) -> None:
        pass

    @property
    def addr2_en_line1(self) -> str | None:
        return None

    @addr2_en_line1.setter
    def addr2_en_line1(self, val) -> None:
        pass

    @property
    def addr2_en_line2(self) -> str | None:
        return None

    @addr2_en_line2.setter
    def addr2_en_line2(self, val) -> None:
        pass

    @property
    def zip_code2(self) -> str | None:
        return None

    @zip_code2.setter
    def zip_code2(self, val) -> None:
        pass

    @property
    def tel_no2(self) -> str | None:
        return None

    @tel_no2.setter
    def tel_no2(self, val) -> None:
        pass

    @property
    def addr3_th_line1(self) -> str | None:
        return None

    @addr3_th_line1.setter
    def addr3_th_line1(self, val) -> None:
        pass

    @property
    def addr3_th_line2(self) -> str | None:
        return None

    @addr3_th_line2.setter
    def addr3_th_line2(self, val) -> None:
        pass

    @property
    def addr3_en_line1(self) -> str | None:
        return None

    @addr3_en_line1.setter
    def addr3_en_line1(self, val) -> None:
        pass

    @property
    def addr3_en_line2(self) -> str | None:
        return None

    @addr3_en_line2.setter
    def addr3_en_line2(self, val) -> None:
        pass

    @property
    def zip_code3(self) -> str | None:
        return None

    @zip_code3.setter
    def zip_code3(self, val) -> None:
        pass

    @property
    def tel_no3(self) -> str | None:
        return None

    @tel_no3.setter
    def tel_no3(self, val) -> None:
        pass

    @property
    def product_ship_to(self) -> str | None:
        return None

    @product_ship_to.setter
    def product_ship_to(self, val) -> None:
        pass

    @property
    def document_ship_to(self) -> str | None:
        return None

    @document_ship_to.setter
    def document_ship_to(self, val) -> None:
        pass

    @property
    def region_code(self) -> str | None:
        return None

    @region_code.setter
    def region_code(self, val) -> None:
        pass

    @property
    def area_code(self) -> str | None:
        return None

    @area_code.setter
    def area_code(self, val) -> None:
        pass

    @property
    def sub_area_code(self) -> str | None:
        return None

    @sub_area_code.setter
    def sub_area_code(self, val) -> None:
        pass

    @property
    def divided_sub_area_code(self) -> str | None:
        return None

    @divided_sub_area_code.setter
    def divided_sub_area_code(self, val) -> None:
        pass

    @property
    def contact_person(self) -> str | None:
        return None

    @contact_person.setter
    def contact_person(self, val) -> None:
        pass

    @property
    def currency_type(self) -> str | None:
        return None

    @currency_type.setter
    def currency_type(self, val) -> None:
        pass

    @property
    def ship_to_cust(self) -> str | None:
        return None

    @ship_to_cust.setter
    def ship_to_cust(self, val) -> None:
        pass

    @property
    def ship_by(self) -> str | None:
        return None

    @ship_by.setter
    def ship_by(self, val) -> None:
        pass

    @property
    def head_office(self) -> str:
        return "Y"

    @head_office.setter
    def head_office(self, val) -> None:
        pass

    @property
    def branch_no(self) -> str | None:
        return None

    @branch_no.setter
    def branch_no(self, val) -> None:
        pass

    @property
    def acc_code(self) -> str | None:
        return None

    @acc_code.setter
    def acc_code(self, val) -> None:
        pass

    @property
    def start_date(self) -> datetime | None:
        return None

    @start_date.setter
    def start_date(self, val) -> None:
        pass

    @property
    def created_by(self) -> str | None:
        return "SYSTEM"

    @created_by.setter
    def created_by(self, val) -> None:
        pass

    @property
    def created_date(self) -> datetime | None:
        return getattr(self, "_created_date_val", None) or datetime.now()

    @created_date.setter
    def created_date(self, val) -> None:
        self._created_date_val = val

    @property
    def modified_by(self) -> str | None:
        return "SYSTEM"

    @modified_by.setter
    def modified_by(self, val) -> None:
        pass

    @property
    def modified_date(self) -> datetime | None:
        return getattr(self, "_modified_date_val", None) or datetime.now()

    @modified_date.setter
    def modified_date(self, val) -> None:
        self._modified_date_val = val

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


# ── SSM160: Sales Targets ─────────────────────────────────────────────────────
class SetupSalesTarget(Base):
    """
    SSM160 — Monthly sales target per branch/product type.
    AS/400 source: BIKBG1 in iszdta schema (ISZDTA1 migrated).
    """
    __tablename__ = "BIKBG1"
    __table_args__ = {"schema": "iszdta", "extend_existing": True}

    company:      Mapped[str] = mapped_column("CMPBG1", String(2), primary_key=True)
    branch:       Mapped[str] = mapped_column("BRNBG1", String(2), primary_key=True)
    product_type: Mapped[str] = mapped_column("PRDBG1", String(20), primary_key=True)

    # Monthly targets (units) Q01-Q12
    qty01: Mapped[int] = mapped_column("Q01BG1", Integer, default=0); qty02: Mapped[int] = mapped_column("Q02BG1", Integer, default=0)
    qty03: Mapped[int] = mapped_column("Q03BG1", Integer, default=0); qty04: Mapped[int] = mapped_column("Q04BG1", Integer, default=0)
    qty05: Mapped[int] = mapped_column("Q05BG1", Integer, default=0); qty06: Mapped[int] = mapped_column("Q06BG1", Integer, default=0)
    qty07: Mapped[int] = mapped_column("Q07BG1", Integer, default=0); qty08: Mapped[int] = mapped_column("Q08BG1", Integer, default=0)
    qty09: Mapped[int] = mapped_column("Q09BG1", Integer, default=0); qty10: Mapped[int] = mapped_column("Q10BG1", Integer, default=0)
    qty11: Mapped[int] = mapped_column("Q11BG1", Integer, default=0); qty12: Mapped[int] = mapped_column("Q12BG1", Integer, default=0)

    # Monthly targets (amount/value) A01-A12
    amt01: Mapped[float] = mapped_column("A01BG1", Float, default=0.0); amt02: Mapped[float] = mapped_column("A02BG1", Float, default=0.0)
    amt03: Mapped[float] = mapped_column("A03BG1", Float, default=0.0); amt04: Mapped[float] = mapped_column("A04BG1", Float, default=0.0)
    amt05: Mapped[float] = mapped_column("A05BG1", Float, default=0.0); amt06: Mapped[float] = mapped_column("A06BG1", Float, default=0.0)
    amt07: Mapped[float] = mapped_column("A07BG1", Float, default=0.0); amt08: Mapped[float] = mapped_column("A08BG1", Float, default=0.0)
    amt09: Mapped[float] = mapped_column("A09BG1", Float, default=0.0); amt10: Mapped[float] = mapped_column("A10BG1", Float, default=0.0)
    amt11: Mapped[float] = mapped_column("A11BG1", Float, default=0.0); amt12: Mapped[float] = mapped_column("A12BG1", Float, default=0.0)

    status: Mapped[str] = mapped_column("STSBG1", String(1), default="A", index=True)

    from sqlalchemy.ext.hybrid import hybrid_property

    @hybrid_property
    def year(self) -> int:
        return getattr(self, "_year_val", 2568)

    @year.setter
    def year(self, value: int) -> None:
        self._year_val = value

    @year.expression
    def year(cls):
        return literal(2568)


    @property
    def created_by(self) -> str:
        return getattr(self, "_created_by_val", "SYSTEM")

    @created_by.setter
    def created_by(self, value: str) -> None:
        self._created_by_val = value

    @property
    def created_date(self) -> datetime | None:
        return getattr(self, "_created_date_val", None) or datetime.now()

    @created_date.setter
    def created_date(self, value: datetime | None) -> None:
        self._created_date_val = value

    @property
    def modified_by(self) -> str:
        return getattr(self, "_modified_by_val", "SYSTEM")

    @modified_by.setter
    def modified_by(self, value: str) -> None:
        self._modified_by_val = value

    @property
    def modified_date(self) -> datetime | None:
        return getattr(self, "_modified_date_val", None) or datetime.now()

    @modified_date.setter
    def modified_date(self, value: datetime | None) -> None:
        self._modified_date_val = value

    @property
    def description(self) -> str | None:
        return getattr(self, "_description_val", None)

    @description.setter
    def description(self, value: str | None) -> None:
        self._description_val = value

    @property
    def target_qty(self) -> float:
        return float(sum(filter(None, [self.qty01, self.qty02, self.qty03, self.qty04,
                                       self.qty05, self.qty06, self.qty07, self.qty08,
                                       self.qty09, self.qty10, self.qty11, self.qty12])))

    @property
    def target_amt(self) -> float:
        return float(sum(filter(None, [self.amt01, self.amt02, self.amt03, self.amt04,
                                       self.amt05, self.amt06, self.amt07, self.amt08,
                                       self.amt09, self.amt10, self.amt11, self.amt12])))


class SetupCustomerSalesTarget(Base):
    """
    SSM160 — Monthly sales target per branch/product type/customer.
    AS/400 source: BIKBG2 in iszdta schema.
    """
    __tablename__ = "BIKBG2"
    __table_args__ = {"schema": "iszdta", "extend_existing": True}

    company:      Mapped[str] = mapped_column("CMPBG2", String(2), primary_key=True)
    branch:       Mapped[str] = mapped_column("BRNBG2", String(2), primary_key=True)
    product_type: Mapped[str] = mapped_column("PRDBG2", String(20), primary_key=True)
    customer_no:  Mapped[str] = mapped_column("CNOBG2", String(7), primary_key=True)

    # Monthly targets (units) Q01-Q12
    qty01: Mapped[int] = mapped_column("Q01BG2", Integer, default=0); qty02: Mapped[int] = mapped_column("Q02BG2", Integer, default=0)
    qty03: Mapped[int] = mapped_column("Q03BG2", Integer, default=0); qty04: Mapped[int] = mapped_column("Q04BG2", Integer, default=0)
    qty05: Mapped[int] = mapped_column("Q05BG2", Integer, default=0); qty06: Mapped[int] = mapped_column("Q06BG2", Integer, default=0)
    qty07: Mapped[int] = mapped_column("Q07BG2", Integer, default=0); qty08: Mapped[int] = mapped_column("Q08BG2", Integer, default=0)
    qty09: Mapped[int] = mapped_column("Q09BG2", Integer, default=0); qty10: Mapped[int] = mapped_column("Q10BG2", Integer, default=0)
    qty11: Mapped[int] = mapped_column("Q11BG2", Integer, default=0); qty12: Mapped[int] = mapped_column("Q12BG2", Integer, default=0)

    # Monthly targets (amount/value) A01-A12
    amt01: Mapped[float] = mapped_column("A01BG2", Float, default=0.0); amt02: Mapped[float] = mapped_column("A02BG2", Float, default=0.0)
    amt03: Mapped[float] = mapped_column("A03BG2", Float, default=0.0); amt04: Mapped[float] = mapped_column("A04BG2", Float, default=0.0)
    amt05: Mapped[float] = mapped_column("A05BG2", Float, default=0.0); amt06: Mapped[float] = mapped_column("A06BG2", Float, default=0.0)
    amt07: Mapped[float] = mapped_column("A07BG2", Float, default=0.0); amt08: Mapped[float] = mapped_column("A08BG2", Float, default=0.0)
    amt09: Mapped[float] = mapped_column("A09BG2", Float, default=0.0); amt10: Mapped[float] = mapped_column("A10BG2", Float, default=0.0)
    amt11: Mapped[float] = mapped_column("A11BG2", Float, default=0.0); amt12: Mapped[float] = mapped_column("A12BG2", Float, default=0.0)

    status: Mapped[str] = mapped_column("STSBG2", String(1), default="A", index=True)

    from sqlalchemy.ext.hybrid import hybrid_property

    @hybrid_property
    def year(self) -> int:
        return getattr(self, "_year_val", 2568)

    @year.setter
    def year(self, value: int) -> None:
        self._year_val = value

    @year.expression
    def year(cls):
        return literal(2568)

    @property
    def created_by(self) -> str:
        return getattr(self, "_created_by_val", "SYSTEM")

    @created_by.setter
    def created_by(self, value: str) -> None:
        self._created_by_val = value

    @property
    def created_date(self) -> datetime | None:
        return getattr(self, "_created_date_val", None) or datetime.now()

    @created_date.setter
    def created_date(self, value: datetime | None) -> None:
        self._created_date_val = value

    @property
    def modified_by(self) -> str:
        return getattr(self, "_modified_by_val", "SYSTEM")

    @modified_by.setter
    def modified_by(self, value: str) -> None:
        self._modified_by_val = value

    @property
    def modified_date(self) -> datetime | None:
        return getattr(self, "_modified_date_val", None) or datetime.now()

    @modified_date.setter
    def modified_date(self, value: datetime | None) -> None:
        self._modified_date_val = value

    @property
    def description(self) -> str | None:
        return getattr(self, "_description_val", None)

    @description.setter
    def description(self, value: str | None) -> None:
        self._description_val = value

    @property
    def target_qty(self) -> float:
        return float(sum(filter(None, [self.qty01, self.qty02, self.qty03, self.qty04,
                                       self.qty05, self.qty06, self.qty07, self.qty08,
                                       self.qty09, self.qty10, self.qty11, self.qty12])))

    @property
    def target_amt(self) -> float:
        return float(sum(filter(None, [self.amt01, self.amt02, self.amt03, self.amt04,
                                       self.amt05, self.amt06, self.amt07, self.amt08,
                                       self.amt09, self.amt10, self.amt11, self.amt12])))


# ── SSM170: Opening Inventory → AS/400 BIKKB3 ────────────────────────────────
class SetupOpeningInventory(Base):
    """
    SSM170 — Opening stock quantity/value.
    AS/400 source: BIKKB3 in iszdta schema (ISZDTA1 migrated).
    Columns: STSKB3,CMPKB3,BRNKB3,YARKB3,DCDKB3,SEQKB3,TWHKB3,ITNKB3,QO1KB3,UC1KB3,AMTKB3,DESKB3
    """
    __tablename__ = "BIKKB3"
    __table_args__ = {"schema": "iszdta", "extend_existing": True}

    # Composite PK — company+branch+year+doc_code+seq uniquely identifies each record
    company:   Mapped[str] = mapped_column("CMPKB3", String(2), primary_key=True)
    branch:    Mapped[str] = mapped_column("BRNKB3", String(2), primary_key=True)
    year:      Mapped[int] = mapped_column("YARKB3", Integer,   primary_key=True)
    doc_code:  Mapped[str] = mapped_column("DCDKB3", String(3), primary_key=True)
    seq:       Mapped[int] = mapped_column("SEQKB3", Integer,   primary_key=True)

    whs_code:  Mapped[str | None] = mapped_column("TWHKB3", String(3))
    item_no:   Mapped[str | None] = mapped_column("ITNKB3", String(20), index=True)
    lot_no:    Mapped[str | None] = mapped_column("SERKB3", String(20))   # serial/lot
    item_name: Mapped[str | None] = mapped_column("DESKB3", String(85))
    qty:       Mapped[float]      = mapped_column("QO1KB3", Numeric(7),     default=0)
    unit_cost: Mapped[float]      = mapped_column("UC1KB3", Numeric(11, 2), default=0)
    total_amt: Mapped[float]      = mapped_column("AMTKB3", Numeric(9, 2),  default=0)
    status:    Mapped[str]        = mapped_column("STSKB3", String(1), default="A", index=True)

    @property
    def unit(self) -> str:
        return ""  # BIKKB3 has no unit column; join BIKMAS if needed later


# ── SSM180: Frame Number Registry → AS/400 BIKSTY ───────────────────────────
class SetupFrameNumber(Base):
    """
    SSM180 — Frame No. (Chassis/Serial) registry.
    AS/400 source: BIKSTY in iszdta schema (ISZDTA1 migrated).
    Columns: STSSTY, SERSTY, EATSTY, TATSTY, ECUSTY, TCUSTY, CNOSTY, ACCSTY, SNOSTY
    """
    __tablename__ = "BIKSTY"
    __table_args__ = {"schema": "iszdta", "extend_existing": True}

    # BIKSTY has no single unique key — use SERSTY (serial/frame no) as PK
    frame_no:   Mapped[str] = mapped_column("SERSTY", String(20), primary_key=True, index=True, comment="Serial/Frame number (SERSTY)")

    status:     Mapped[str | None] = mapped_column("STSSTY", String(1), default="A", index=True, comment="Status A/I (STSSTY)")
    model_name: Mapped[str | None] = mapped_column("EATSTY", String(30), comment="English model/attribute (EATSTY)")
    model_name_th: Mapped[str | None] = mapped_column("TATSTY", String(40), comment="Thai model/attribute (TATSTY)")
    cust_name:  Mapped[str | None] = mapped_column("ECUSTY", String(30), comment="English customer name (ECUSTY)")
    cust_name_th: Mapped[str | None] = mapped_column("TCUSTY", String(40), comment="Thai customer name (TCUSTY)")
    cust_no:    Mapped[str | None] = mapped_column("CNOSTY", String(7), index=True, comment="Customer number (CNOSTY)")
    acc_code:   Mapped[str | None] = mapped_column("ACCSTY", String(4), comment="Account code (ACCSTY)")
    reg_plate:  Mapped[str | None] = mapped_column("SNOSTY", String(20), comment="Registration plate (SNOSTY)")

    # Synthetic properties for API compatibility
    @property
    def company(self) -> str:
        return "99"

    @property
    def branch(self) -> str:
        return "9901"

    @property
    def item_no(self) -> str | None:
        return None  # BIKSTY has no item_no — join BIKMAS if needed

    @property
    def color_code(self) -> str | None:
        return None

    @property
    def color_name(self) -> str | None:
        return None

    @property
    def engine_no(self) -> str | None:
        return None

    @property
    def year_model(self) -> str | None:
        return None

    @property
    def receive_date(self) -> None:
        return None

    @property
    def allocated(self) -> str:
        return "N"

    @property
    def sold(self) -> str:
        return "N"

    @property
    def created_by(self) -> str:
        return "SYSTEM"

    @property
    def created_date(self) -> None:
        return None

    @property
    def modified_by(self) -> str:
        return "SYSTEM"

    @property
    def modified_date(self) -> None:
        return None


# ── SSM200: AR Outstanding → AS/400 BIKAM1 ──────────────────────────────────────────────
class SetupArOutstanding(Base):
    """
    SSM200 — AR outstanding (Accounts Receivable) transactions.
    AS/400 source: BIKAM1 in iszdta schema (ISZDTA1 migrated).
    All BIKAM1 columns included for correct copy to BIKAM2/BIKRT2.
    """
    __tablename__ = "BIKAM1"
    __table_args__ = {"schema": "iszdta", "extend_existing": True}

    # Composite PK (matches KAM12 key in SSM210 RPGLE)
    company:    Mapped[str] = mapped_column("CMPAM1", String(2),  primary_key=True)
    branch:     Mapped[str] = mapped_column("BRNAM1", String(2),  primary_key=True)
    year_as400: Mapped[int] = mapped_column("YARAM1", Integer,    primary_key=True)
    cust_no:    Mapped[str] = mapped_column("CNOAM1", String(7),  primary_key=True)
    doc_type:   Mapped[str] = mapped_column("DCDAM1", String(3),  primary_key=True)
    doc_no:     Mapped[str] = mapped_column("DNOAM1", String(30), primary_key=True)
    seq:        Mapped[int] = mapped_column("SEQAM1", Integer,    primary_key=True)

    # Core financial fields
    status:     Mapped[str]        = mapped_column("STSAM1", String(1),      default="A", index=True)
    orig_amt:   Mapped[float]      = mapped_column("AMTAM1", Numeric(11, 2), default=0)
    adj_amt:    Mapped[float]      = mapped_column("ACYAM1", Numeric(11, 2), default=0)
    balance:    Mapped[float]      = mapped_column("BALAM1", Numeric(11, 2), default=0)
    bal_cy:     Mapped[float]      = mapped_column("BCYAM1", Numeric(11, 2), default=0)
    doc_date_n: Mapped[int | None] = mapped_column("IDTAM1", Integer)   # YYMMDD
    due_date_n: Mapped[int | None] = mapped_column("DDTAM1", Integer)   # YYMMDD
    currency:   Mapped[str | None] = mapped_column("CYTAM1", String(3))
    proc_flag:  Mapped[str | None] = mapped_column("PRCAM1", String(1))  # P=Paid U=Unpaid
    mod_flag:   Mapped[str | None] = mapped_column("FLGAM1", String(1))  # Y = modified

    # Classification / routing fields (all needed for copy to BIKAM2/BIKRT2)
    dep_code:   Mapped[str | None] = mapped_column("DEPAM1", String(2))
    part_type:  Mapped[str | None] = mapped_column("PRTAM1", String(1))
    acc_type:   Mapped[str | None] = mapped_column("ATPAM1", String(1))
    reg_code:   Mapped[str | None] = mapped_column("REGAM1", String(1))
    area_code:  Mapped[str | None] = mapped_column("AREAM1", String(1))
    sub_code:   Mapped[str | None] = mapped_column("SUBAM1", String(1))
    amp_code:   Mapped[str | None] = mapped_column("AMPAM1", String(2))
    ctp_code:   Mapped[str | None] = mapped_column("CTPAM1", String(2))
    dtl_code:   Mapped[str | None] = mapped_column("DTLAM1", String(4))
    bil_code:   Mapped[str | None] = mapped_column("BILAM1", String(3))
    cdt_date_n: Mapped[int | None] = mapped_column("CDTAM1", Integer)   # credit date YYMMDD
    pay_method: Mapped[str | None] = mapped_column("PAYAM1", String(1))
    bank_code:  Mapped[str | None] = mapped_column("BNKAM1", String(3))
    note:       Mapped[str | None] = mapped_column("NTEAM1", String(8))
    note_type:  Mapped[str | None] = mapped_column("NTYAM1", String(1))
    abb_code:   Mapped[str | None] = mapped_column("ABBAM1", String(3))
    serial_no:  Mapped[str | None] = mapped_column("SERAM1", String(20))
    ship_no:    Mapped[str | None] = mapped_column("SHPAM1", String(7))
    cert_no:    Mapped[int | None] = mapped_column("CRTAM1", Integer)
    inv_no:     Mapped[int | None] = mapped_column("INVAM1", Integer)

    @property
    def paid_amt(self) -> float:
        return float((self.orig_amt or 0) - (self.balance or 0))

    @property
    def doc_date(self) -> datetime | None:
        return parse_as400_date(self.doc_date_n)

    @doc_date.setter
    def doc_date(self, val: datetime | None) -> None:
        if val is None:
            self.doc_date_n = None
        else:
            yy = val.year % 100
            self.doc_date_n = yy * 10000 + val.month * 100 + val.day

    @property
    def due_date(self) -> datetime | None:
        return parse_as400_date(self.due_date_n)

    @due_date.setter
    def due_date(self, val: datetime | None) -> None:
        if val is None:
            self.due_date_n = None
        else:
            yy = val.year % 100
            self.due_date_n = yy * 10000 + val.month * 100 + val.day


# ── SSM210: AR Payment → AS/400 BIKAM2 ──────────────────────────────────────────────
class SetupArPayment(Base):
    """
    SSM210 — AR Payment detail records.
    AS/400 source: BIKAM2 in iszdta schema (ISZDTA1 migrated).
    PK = PAYMENT document key: (YARAM2, CMPAM2, BRNAM2, DCDAM2, DNOAM2, SEQAM2)
    BIKAM2 links back to invoice via: RDCAM2/RDNAM2/RSQAM2
    """
    __tablename__ = "BIKAM2"
    __table_args__ = {"schema": "iszdta", "extend_existing": True}

    # Composite PK — PAYMENT document key (matches KAM2 KLIST in SSM210)
    year_as400:   Mapped[int] = mapped_column("YARAM2", Integer,    primary_key=True)
    company:      Mapped[str] = mapped_column("CMPAM2", String(2),  primary_key=True)
    branch:       Mapped[str] = mapped_column("BRNAM2", String(2),  primary_key=True)
    pay_doc_type: Mapped[str] = mapped_column("DCDAM2", String(3),  primary_key=True)
    pay_doc_no_n: Mapped[int] = mapped_column("DNOAM2", Integer,    primary_key=True)
    seq:          Mapped[int] = mapped_column("SEQAM2", Integer,    primary_key=True)

    # Status & type
    status:       Mapped[str]        = mapped_column("STSAM2", String(1), default="A", index=True)
    acc_type:     Mapped[str | None] = mapped_column("ATPAM2", String(1), comment="D=Debit C=Credit")

    # Customer
    cust_no:      Mapped[str | None] = mapped_column("CNOAM2", String(7), index=True)

    # Dates (YYMMDD numeric)
    pay_date_n:     Mapped[int | None] = mapped_column("IDTAM2", Integer)
    due_date_n:     Mapped[int | None] = mapped_column("DDTAM2", Integer)
    receipt_date_n: Mapped[int | None] = mapped_column("RDTAM2", Integer)

    # Financials
    pay_amt:      Mapped[float]      = mapped_column("AMTAM2", Numeric(11, 2), default=0.0)
    adj_amt:      Mapped[float]      = mapped_column("ACYAM2", Numeric(11, 2), default=0.0)

    # Invoice Reference (links back to BIKAM1)
    inv_doc_type: Mapped[str | None] = mapped_column("RDCAM2", String(3))
    inv_doc_no:   Mapped[str | None] = mapped_column("RDNAM2", String(30))
    inv_seq:      Mapped[int | None] = mapped_column("RSQAM2", Integer)

    # Classification & routing (copied from BIKAM1)
    dep_code:     Mapped[str | None] = mapped_column("DEPAM2", String(2))
    part_type:    Mapped[str | None] = mapped_column("PRTAM2", String(1))
    reg_code:     Mapped[str | None] = mapped_column("REGAM2", String(1))
    area_code:    Mapped[str | None] = mapped_column("AREAM2", String(1))
    sub_code:     Mapped[str | None] = mapped_column("SUBAM2", String(1))
    amp_code:     Mapped[str | None] = mapped_column("AMPAM2", String(2))
    ctp_code:     Mapped[str | None] = mapped_column("CTPAM2", String(2))
    dtl_code:     Mapped[str | None] = mapped_column("DTLAM2", String(4))
    bil_code:     Mapped[str | None] = mapped_column("BILAM2", String(3))
    cdt_date_n:   Mapped[int | None] = mapped_column("CDTAM2", Integer)

    # Payment details
    pay_method:   Mapped[str | None] = mapped_column("PAYAM2", String(1))
    bank_code:    Mapped[str | None] = mapped_column("BNKAM2", String(3))
    note:         Mapped[str | None] = mapped_column("NTEAM2", String(8))
    note_type:    Mapped[str | None] = mapped_column("NTPAM2", String(1))
    abb_code:     Mapped[str | None] = mapped_column("ABBAM2", String(3))
    cheque_no:    Mapped[str | None] = mapped_column("SERAM2", String(20))

    # Helper property for frontend API compatibility
    @property
    def id(self) -> str:
        """Composite ID representation for frontend routing."""
        return f"{self.year_as400}-{self.company}-{self.branch}-{self.pay_doc_type}-{self.pay_doc_no_n}-{self.seq}"

    @property
    def created_date(self) -> None:
        return None

    @property
    def modified_by(self) -> str:
        return "SYSTEM"

    @property
    def modified_date(self) -> None:
        return None


# ── SSM210: AR Receipt Master → AS/400 BIKRT2 ────────────────────────────────────────────
class ArReceipt(Base):
    """
    SSM210 — AR Receipt Master (เขียนพร้อมกับ BIKAM2).
    AS/400 source: BIKRT2 in iszdta schema.
    PK = PAYMENT document key same as BIKAM2: (YARRT2, CMPRT2, BRNRT2, DCDRT2, DNORT2, SEQRT2)
    Written by SSM210 subroutine WRTRT2.
    """
    __tablename__ = "BIKRT2"
    __table_args__ = {"schema": "iszdta", "extend_existing": True}

    # Composite PK (same key structure as BIKAM2)
    year_as400:   Mapped[int] = mapped_column("YARRT2", Integer,    primary_key=True)
    company:      Mapped[str] = mapped_column("CMPRT2", String(2),  primary_key=True)
    branch:       Mapped[str] = mapped_column("BRNRT2", String(2),  primary_key=True)
    pay_doc_type: Mapped[str] = mapped_column("DCDRT2", String(3),  primary_key=True)
    pay_doc_no_n: Mapped[int] = mapped_column("DNORT2", Integer,    primary_key=True)
    seq:          Mapped[int] = mapped_column("SEQRT2", Integer,    primary_key=True)

    # Status
    status:       Mapped[str]        = mapped_column("STSRT2", String(1), default="A", index=True)
    acc_type:     Mapped[str | None] = mapped_column("ATPRT2", String(1),
                                                     comment="D=Debit C=Credit")

    # Customer & routing
    cust_no:      Mapped[str | None] = mapped_column("CNORT2", String(7), index=True)
    dep_code:     Mapped[str | None] = mapped_column("DEPRT2", String(2))

    # Invoice reference (original AR doc)
    inv_doc_type: Mapped[str | None] = mapped_column("RDCRT2", String(3))
    inv_doc_no:   Mapped[str | None] = mapped_column("RDNRT2", String(30))
    inv_seq:      Mapped[int | None] = mapped_column("RSQRT2", Integer)
    inv_date_n:   Mapped[int | None] = mapped_column("RDTRT2", Integer)  # YYMMDD

    # Payment date
    pay_date_n:   Mapped[int | None] = mapped_column("IDTRT2", Integer)  # YYMMDD

    # Financial
    pay_amt:      Mapped[float]      = mapped_column("AMTRT2", Numeric(11, 2), default=0)
    cat_amt:      Mapped[float]      = mapped_column("CATRT2", Numeric(11, 2), default=0)
    cy_rate:      Mapped[float]      = mapped_column("CYRRT2", Numeric(7,  4), default=0)
    currency:     Mapped[str | None] = mapped_column("CYTRT2", String(3))

    # Classification (copied from BIKAM1 — WRTRT2 subroutine)
    reg_code:     Mapped[str | None] = mapped_column("REGRT2", String(1))
    area_code:    Mapped[str | None] = mapped_column("ARERT2", String(1))
    sub_code:     Mapped[str | None] = mapped_column("SUBRT2", String(1))
    amp_code:     Mapped[str | None] = mapped_column("AMPRT2", String(2))
    ctp_code:     Mapped[str | None] = mapped_column("CTPRT2", String(2))
    pay_method:   Mapped[str | None] = mapped_column("PINRT2", String(1),
                                                     comment="PAYAM1 → PINRT2")
    bank_code:    Mapped[str | None] = mapped_column("BAKRT2", String(3),
                                                     comment="BNKAM1 → BAKRT2")
    note:         Mapped[str | None] = mapped_column("NOTRT2", String(8),
                                                     comment="NTEAM1 → NOTRT2")
    note_type:    Mapped[str | None] = mapped_column("NTYRT2", String(1))
    due_date_n:   Mapped[int | None] = mapped_column("DDTRT2", Integer)
    cps_code:     Mapped[str | None] = mapped_column("CPSRT2", String(3))
    tgl_flag:     Mapped[str | None] = mapped_column("TGLRT2", String(1))
    rgc_code:     Mapped[str | None] = mapped_column("RGCRT2", String(3))
    rgd_date_n:   Mapped[int | None] = mapped_column("RGDRT2", Integer)
    rgs_seq:      Mapped[int | None] = mapped_column("RGSRT2", Integer)
    tcf_flag:     Mapped[str | None] = mapped_column("TCFRT2", String(1))
    narrative:    Mapped[str | None] = mapped_column("NARRT2", String(60))
    rrc_no:       Mapped[str | None] = mapped_column("RRCRT2", String(15))
    ptp_type:     Mapped[str | None] = mapped_column("PTPRT2", String(1))

    @property
    def id(self) -> str:
        return f"{self.company}-{self.year_as400}-{self.pay_doc_type}-{self.pay_doc_no_n}-{self.seq}"

    @property
    def pay_date(self) -> datetime | None:
        return parse_as400_date(self.pay_date_n)


# ── SSM220: AP Outstanding → AS/400 BIKYM1 ───────────────────────────────────
class SetupApOutstanding(Base):
    """
    SSM220 — AP (Accounts Payable) outstanding balances.
    AS/400 source: BIKYM1 in iszdta schema (ISZDTA1 migrated).
    Columns: STSYM1, YARYM1, VNOYM1, CMPYM1, BRNYM1, IDTYM1, DCDYM1, DNOYM1, SEQYM1, AMTYM1, BALYM1, SERYM1, DDTYM1, POYM1
    """
    __tablename__ = "BIKYM1"
    __table_args__ = {"schema": "iszdta", "extend_existing": True}

    # Composite PK
    company:    Mapped[str] = mapped_column("CMPYM1", String(2),  primary_key=True)
    branch:     Mapped[str] = mapped_column("BRNYM1", String(2),  primary_key=True)
    year_as400: Mapped[int] = mapped_column("YARYM1", Integer,    primary_key=True)
    vend_no:    Mapped[str] = mapped_column("VNOYM1", String(5),  primary_key=True)
    doc_type:   Mapped[str] = mapped_column("DCDYM1", String(3),  primary_key=True)
    doc_no:     Mapped[str] = mapped_column("DNOYM1", String(15), primary_key=True)
    seq:        Mapped[int] = mapped_column("SEQYM1", Integer,    primary_key=True)

    status:     Mapped[str]        = mapped_column("STSYM1", String(1),      default="A", index=True)
    doc_date_n: Mapped[int | None] = mapped_column("IDTYM1", Integer)        # YYMMDD
    due_date_n: Mapped[int | None] = mapped_column("DDTYM1", Integer)        # YYMMDD
    orig_amt:   Mapped[float]      = mapped_column("AMTYM1", Numeric(11, 2), default=0)
    balance:    Mapped[float]      = mapped_column("BALYM1", Numeric(11, 2), default=0)

    # Additional AS/400 fields for matching SCRN02
    dep_code:   Mapped[str | None] = mapped_column("DEPYM1", String(2))
    vtp_code:   Mapped[str | None] = mapped_column("VTPYM1", String(2))      # Vendor Type
    po_no:      Mapped[int | None] = mapped_column("POYM1", Integer)
    chassis_no: Mapped[str | None] = mapped_column("SERYM1", String(20))     # Frame No / Chassis No

    @property
    def paid_amt(self) -> float:
        return float((self.orig_amt or 0) - (self.balance or 0))

    @property
    def vend_name(self) -> str:
        return ""  # join with BIKVM1 if needed

    @property
    def doc_date(self) -> datetime | None:
        return parse_as400_date(self.doc_date_n)

    @doc_date.setter
    def doc_date(self, val: datetime | None) -> None:
        if val is None:
            self.doc_date_n = None
        else:
            yy = val.year % 100
            self.doc_date_n = yy * 10000 + val.month * 100 + val.day

    @property
    def due_date(self) -> datetime | None:
        return parse_as400_date(self.due_date_n)

    @due_date.setter
    def due_date(self, val: datetime | None) -> None:
        if val is None:
            self.due_date_n = None
        else:
            yy = val.year % 100
            self.due_date_n = yy * 10000 + val.month * 100 + val.day

    @property
    def currency(self) -> str:
        return "THB"


# ── SSM230: AP Payment allocation → AS/400 BIKKYM2 ───────────────────────────
class SetupApPayment(Base):
    """
    SSM230 — AP Payment allocation detail records.
    AS/400 source: BIKYM2 in iszdta schema (ISZDTA1 migrated).
    PK = (YARYM2, CMPYM2, BRNYM2, DCDYM2, DNOYM2, SEQYM2)
    """
    __tablename__ = "BIKYM2"
    __table_args__ = {"schema": "iszdta", "extend_existing": True}

    # Composite PK
    year_as400:   Mapped[int] = mapped_column("YARYM2", Integer,    primary_key=True)
    company:      Mapped[str] = mapped_column("CMPYM2", String(2),  primary_key=True)
    branch:       Mapped[str] = mapped_column("BRNYM2", String(2),  primary_key=True)
    pay_doc_type: Mapped[str] = mapped_column("DCDYM2", String(3),  primary_key=True)
    pay_doc_no_n: Mapped[int] = mapped_column("DNOYM2", Integer,    primary_key=True)
    seq:          Mapped[int] = mapped_column("SEQYM2", Integer,    primary_key=True, default=0)

    # Status
    status:       Mapped[str]        = mapped_column("STSYM2", String(1), default="A", index=True)
    acc_type:     Mapped[str | None] = mapped_column("ATPYM2", String(1))

    # Vendor & department
    vend_no:      Mapped[str | None] = mapped_column("VNOYM2", String(5), index=True)
    dep_code:     Mapped[str | None] = mapped_column("DEPYM2", String(2))

    # Reference to original Invoice (BIKYM1)
    inv_doc_type: Mapped[str | None] = mapped_column("RDCYM2", String(3))
    inv_doc_no:   Mapped[str | None] = mapped_column("RDNYM2", String(15))
    inv_seq:      Mapped[int | None] = mapped_column("RSQYM2", Integer)
    inv_date_n:   Mapped[int | None] = mapped_column("RDTYM2", Integer)

    # Payment details
    pay_date_n:   Mapped[int | None] = mapped_column("IDTYM2", Integer)
    pay_amt:      Mapped[float]      = mapped_column("AMTYM2", Numeric(11, 2), default=0)
    adj_amt:      Mapped[float]      = mapped_column("ACYYM2", Numeric(11, 2), default=0)

    # Extra legacy columns mapped from BIKYM2 schema
    reg_code:     Mapped[str | None] = mapped_column("REGYM2", String(1))
    area_code:    Mapped[str | None] = mapped_column("AREYM2", String(1))
    sub_code:     Mapped[str | None] = mapped_column("SUBYM2", String(1))
    amp_code:     Mapped[str | None] = mapped_column("AMPYM2", String(2))
    vtp_code:     Mapped[str | None] = mapped_column("VTPYM2", String(2))
    cps_code:     Mapped[str | None] = mapped_column("CPSYM2", String(4))
    pay_method:   Mapped[str | None] = mapped_column("PINYM2", String(1))
    bank_code:    Mapped[str | None] = mapped_column("BNKYM2", String(3))
    note:         Mapped[str | None] = mapped_column("NTEYM2", String(8))
    note_type:    Mapped[str | None] = mapped_column("NTPYM2", String(1))
    due_date_n:   Mapped[int | None] = mapped_column("DDTYM2", Integer)
    abb_code:     Mapped[str | None] = mapped_column("ABBYM2", String(3))
    cqd_date_n:   Mapped[int | None] = mapped_column("CQDYM2", Integer)

    @property
    def id(self) -> str:
        return f"{self.company}-{self.year_as400}-{self.pay_doc_type}-{self.pay_doc_no_n}-{self.seq}"

    @property
    def doc_no(self) -> str:
        return str(self.pay_doc_no_n or "")

    @property
    def pay_doc_no(self) -> str:
        return self.doc_no

    @property
    def pay_date(self) -> datetime | None:
        return parse_as400_date(self.pay_date_n)

    @property
    def created_date(self) -> None:
        return None

    @property
    def modified_by(self) -> str:
        return "SYSTEM"

    @property
    def modified_date(self) -> None:
        return None


# ── SSM230: AP Payment Voucher Master → AS/400 BIKST2 ───────────────────────
class SetupApPaymentHeader(Base):
    """
    SSM230 — AP Payment Master Voucher.
    AS/400 source: BIKST2 in iszdta schema.
    PK = (company, branch, pay_doc_type, pay_doc_no_n, seq)
    """
    __tablename__ = "BIKST2"
    __table_args__ = {"schema": "iszdta", "extend_existing": True}

    company:      Mapped[str] = mapped_column("CMPST2", String(2),  primary_key=True)
    branch:       Mapped[str] = mapped_column("BRNST2", String(2),  primary_key=True)
    pay_doc_type: Mapped[str] = mapped_column("DCDST2", String(3),  primary_key=True)
    pay_doc_no_n: Mapped[int] = mapped_column("DNOST2", Integer,    primary_key=True)
    seq:          Mapped[int] = mapped_column("SEQST2", Integer,    primary_key=True, default=0)

    # Status
    status:       Mapped[str]        = mapped_column("STSST2", String(1), default="A", index=True)
    acc_type:     Mapped[str | None] = mapped_column("ATPST2", String(1))

    # Vendor & Department
    vend_no:      Mapped[str | None] = mapped_column("VNOST2", String(5), index=True)
    dep_code:     Mapped[str | None] = mapped_column("DEPST2", String(2))

    # Payment info
    pay_date_n:   Mapped[int | None] = mapped_column("IDTST2", Integer)
    pay_amt:      Mapped[float]      = mapped_column("AMTST2", Numeric(11, 2), default=0)
    pay_method:   Mapped[str | None] = mapped_column("PINST2", String(1))
    bank_code:    Mapped[str | None] = mapped_column("BNKST2", String(3))
    note:         Mapped[str | None] = mapped_column("NTEST2", String(8))
    note_type:    Mapped[str | None] = mapped_column("NTPST2", String(1))
    cheque_date_n:Mapped[int | None] = mapped_column("CQDST2", Integer)

    # Extra columns mapped from BIKST2 schema
    chassis_no:   Mapped[str | None] = mapped_column("SERST2", String(20))
    reg_code:     Mapped[str | None] = mapped_column("REGST2", String(1))
    area_code:    Mapped[str | None] = mapped_column("AREST2", String(1))
    sub_code:     Mapped[str | None] = mapped_column("SUBST2", String(1))
    amp_code:     Mapped[str | None] = mapped_column("AMPST2", String(1))
    vtp_code:     Mapped[str | None] = mapped_column("VTPST2", String(2))
    cps_code:     Mapped[str | None] = mapped_column("CPSST2", String(4))
    crt_code:     Mapped[int | None] = mapped_column("CRTST2", Integer)
    due_date_n:   Mapped[int | None] = mapped_column("DDTST2", Integer)
    inv_date_n:   Mapped[int | None] = mapped_column("RDTST2", Integer)
    inv_doc_type: Mapped[str | None] = mapped_column("RDCST2", String(3))
    inv_doc_no:   Mapped[str | None] = mapped_column("RDNST2", String(15))
    rde_date_n:   Mapped[int | None] = mapped_column("RDEST2", Integer)
    abb_code:     Mapped[str | None] = mapped_column("ABBST2", String(3))

    @property
    def id(self) -> str:
        return f"{self.company}-{self.pay_doc_type}-{self.pay_doc_no_n}-{self.seq}"

    @property
    def pay_date(self) -> datetime | None:
        return parse_as400_date(self.pay_date_n)


# ── SSM250: Input Tax Outstanding → AS/400 BIKIT1 ────────────────────────────
class SetupInputTaxOutstanding(Base):
    """
    SSM250 — Input VAT / inventory tax transaction records.
    AS/400 source: BIKIT1 in iszdta schema (ISZDTA1 migrated).
    Columns: STSIT1,CMPIT1,BRNIT1,DCDIT1,DNOIT1,SEQIT1,IDTIT1,CNOIT1,AT1IT1,VAMIT1,AT2IT1,VPCIT1,RDNIT1
    """
    __tablename__ = "BIKIT1"
    __table_args__ = {"schema": "iszdta", "extend_existing": True}

    # Composite PK
    company:    Mapped[str] = mapped_column("CMPIT1", String(2),  primary_key=True)
    branch:     Mapped[str] = mapped_column("BRNIT1", String(2),  primary_key=True)
    doc_type:   Mapped[str] = mapped_column("DCDIT1", String(3),  primary_key=True)
    doc_no_n:   Mapped[int] = mapped_column("DNOIT1", Integer,    primary_key=True)
    seq:        Mapped[int] = mapped_column("SEQIT1", Integer,    primary_key=True)

    vend_no:    Mapped[str | None] = mapped_column("CNOIT1", String(7), index=True)
    tax_inv_no: Mapped[str | None] = mapped_column("RDNIT1", String(15))  # reference doc no
    doc_date_n: Mapped[int | None] = mapped_column("IDTIT1", Integer)      # YYMMDD
    base_amt:   Mapped[float]      = mapped_column("AT1IT1", Numeric(11, 2), default=0)
    tax_amt:    Mapped[float]      = mapped_column("VAMIT1", Numeric(9, 2),  default=0)
    total_amt:  Mapped[float]      = mapped_column("AT2IT1", Numeric(11, 2), default=0)
    tax_pct:    Mapped[int]        = mapped_column("VPCIT1", Integer, default=7)
    status:     Mapped[str]        = mapped_column("STSIT1", String(1), default="A", index=True)

    @property
    def doc_no(self) -> str:
        return str(self.doc_no_n or "")

    @property
    def vend_name(self) -> str:
        return ""  # join with BIKCMX if needed

    @property
    def doc_date(self) -> datetime | None:
        return parse_as400_date(self.doc_date_n)


    @property
    def claimed(self) -> str:
        return "N"

    @property
    def claim_date(self):
        return None

    @property
    def acc_code(self) -> str:
        return ""


# ── SSM230: AP Outstanding (BIKYM1) ────────────────────────────────────────
class SetupApOutstanding(Base):
    """
    AP Outstanding balance — BIKYM1
    Stores AP invoices with outstanding balance for vendor payments (SSM230).
    Composite PK: (CMPYM1, BRNYM1, YARYM1, VNOYM1, DCDYM1, DNOYM1, SEQYM1)
    """
    __tablename__ = "BIKYM1"
    __table_args__ = {"schema": "iszdta", "extend_existing": True}

    # Composite Primary Key
    company:    Mapped[str] = mapped_column("CMPYM1", String(2),  primary_key=True)
    branch:     Mapped[str] = mapped_column("BRNYM1", String(2),  primary_key=True)
    year_as400: Mapped[int] = mapped_column("YARYM1", Integer,    primary_key=True)
    vend_no:    Mapped[str] = mapped_column("VNOYM1", String(5),  primary_key=True)
    doc_type:   Mapped[str] = mapped_column("DCDYM1", String(3),  primary_key=True)
    doc_no:     Mapped[str] = mapped_column("DNOYM1", String(15), primary_key=True)
    seq:        Mapped[int] = mapped_column("SEQYM1", Integer,    primary_key=True)

    # Status & process fields
    status:     Mapped[str] = mapped_column("STSYM1", String(1),  default="A", index=True)
    proc_flag:  Mapped[str | None] = mapped_column("PRCYM1", String(1))   # P=Paid, U=Unpaid
    flag:       Mapped[str | None] = mapped_column("FLGYM1", String(1))

    # Dates (YYMMDD numeric)
    doc_date_n: Mapped[int | None] = mapped_column("IDTYM1", Integer)
    due_date_n: Mapped[int | None] = mapped_column("DDTYM1", Integer)

    # Department & Account
    dep_code:   Mapped[str | None] = mapped_column("DEPYM1", String(2))
    acc_type:   Mapped[str | None] = mapped_column("ATPYM1", String(1))   # C=Credit, D=Debit

    # Amounts
    orig_amt:   Mapped[float] = mapped_column("AMTYM1", Numeric(11, 2), default=0.0)
    balance:    Mapped[float] = mapped_column("BALYM1", Numeric(11, 2), default=0.0)
    accy_amt:   Mapped[float] = mapped_column("ACYYM1", Numeric(11, 2), default=0.0)
    bcy_amt:    Mapped[float] = mapped_column("BCYYM1", Numeric(11, 2), default=0.0)
    avc_amt:    Mapped[float] = mapped_column("AVCYM1", Numeric(11, 2), default=0.0)
    avb_amt:    Mapped[float] = mapped_column("AVBYM1", Numeric(11, 2), default=0.0)

    # Classification
    reg_code:   Mapped[str | None] = mapped_column("REGYM1", String(1))
    area_code:  Mapped[str | None] = mapped_column("AREYM1", String(1))
    sub_code:   Mapped[str | None] = mapped_column("SUBYM1", String(1))
    amp_code:   Mapped[str | None] = mapped_column("AMPYM1", String(2))
    vtp_code:   Mapped[str | None] = mapped_column("VTPYM1", String(2))
    cps_code:   Mapped[str | None] = mapped_column("CPSYM1", String(4))
    crt_code:   Mapped[int | None] = mapped_column("CRTYM1", Integer)
    prt_flag:   Mapped[str | None] = mapped_column("PRTYM1", String(1))
    abb_code:   Mapped[str | None] = mapped_column("ABBYM1", String(3))
    serial_no:  Mapped[str | None] = mapped_column("SERYM1", String(20))
    inv_no:     Mapped[str | None] = mapped_column("INVYM1", String(6))
    inv_type:   Mapped[str | None] = mapped_column("ITPYM1", String(1))

    # Payment fields
    bank_code:  Mapped[str | None] = mapped_column("BNKYM1", String(3))
    note:       Mapped[str | None] = mapped_column("NTEYM1", String(8))
    pin_type:   Mapped[str | None] = mapped_column("PINYM1", String(1))
    ntp_type:   Mapped[str | None] = mapped_column("NTPYM1", String(1))
    cqp_flag:   Mapped[str | None] = mapped_column("CQPYM1", String(1))
    cqs_flag:   Mapped[str | None] = mapped_column("CQSYM1", String(1))
    cqd_date_n: Mapped[int | None] = mapped_column("CQDYM1", Integer)
    po_no:      Mapped[int | None] = mapped_column("POYM1",  Integer)
    currency:   Mapped[str | None] = mapped_column("CYTYM1", String(3))
    cur_rate:   Mapped[int | None] = mapped_column("CYRYM1", Integer)
    cdt_date_n: Mapped[int | None] = mapped_column("CDTYM1", Integer)

    @property
    def doc_date(self) -> datetime | None:
        return parse_as400_date(self.doc_date_n)

    @property
    def due_date(self) -> datetime | None:
        return parse_as400_date(self.due_date_n)


# ── SSM230: AP Payment Detail (BIKYM2) ────────────────────────────────────
class SetupApPaymentDetail(Base):
    """
    AP Payment Detail — BIKYM2
    Written by WRTYM2 subroutine in SSM230.
    Composite PK: (YARYM2, CMPYM2, BRNYM2, DCDYM2, DNOYM2, SEQYM2)
    """
    __tablename__ = "BIKYM2"
    __table_args__ = {"schema": "iszdta", "extend_existing": True}

    year_as400: Mapped[int] = mapped_column("YARYM2", Integer,   primary_key=True)
    company:    Mapped[str] = mapped_column("CMPYM2", String(2), primary_key=True)
    branch:     Mapped[str] = mapped_column("BRNYM2", String(2), primary_key=True)
    doc_type:   Mapped[str] = mapped_column("DCDYM2", String(3), primary_key=True)
    doc_no_n:   Mapped[int] = mapped_column("DNOYM2", Integer,   primary_key=True)
    seq:        Mapped[int] = mapped_column("SEQYM2", Integer,   primary_key=True)

    status:     Mapped[str] = mapped_column("STSYM2", String(1), default="A", index=True)
    acc_type:   Mapped[str | None] = mapped_column("ATPYM2", String(1))
    vend_no:    Mapped[str | None] = mapped_column("VNOYM2", String(5), index=True)
    dep_code:   Mapped[str | None] = mapped_column("DEPYM2", String(2))

    # Invoice reference (BIKYM1)
    inv_doc_type: Mapped[str | None] = mapped_column("RDCYM2", String(3))
    inv_doc_no:   Mapped[str | None] = mapped_column("RDNYM2", String(15))
    inv_seq:      Mapped[int | None] = mapped_column("RSQYM2", Integer)
    inv_date_n:   Mapped[int | None] = mapped_column("RDTYM2", Integer)

    doc_date_n: Mapped[int | None] = mapped_column("IDTYM2", Integer)
    due_date_n: Mapped[int | None] = mapped_column("DDTYM2", Integer)

    pay_amt:    Mapped[float] = mapped_column("AMTYM2", Numeric(11, 2), default=0.0)
    accy_amt:   Mapped[float] = mapped_column("ACYYM2", Numeric(11, 2), default=0.0)

    reg_code:   Mapped[str | None] = mapped_column("REGYM2", String(1))
    area_code:  Mapped[str | None] = mapped_column("AREYM2", String(1))
    sub_code:   Mapped[str | None] = mapped_column("SUBYM2", String(1))
    amp_code:   Mapped[str | None] = mapped_column("AMPYM2", String(2))
    vtp_code:   Mapped[str | None] = mapped_column("VTPYM2", String(2))
    cps_code:   Mapped[str | None] = mapped_column("CPSYM2", String(4))

    pin_type:   Mapped[str | None] = mapped_column("PINYM2", String(1))
    bank_code:  Mapped[str | None] = mapped_column("BNKYM2", String(3))
    cheque_no:  Mapped[str | None] = mapped_column("NTEYM2", String(8))
    pay_type:   Mapped[str | None] = mapped_column("NTPYM2", String(1))
    abb_code:   Mapped[str | None] = mapped_column("ABBYM2", String(3))
    cqd_date_n: Mapped[int | None] = mapped_column("CQDYM2", Integer)

    @property
    def doc_no(self) -> str:
        return str(self.doc_no_n or "")


# ── SSM230: AP Payment Summary (BIKST2) ───────────────────────────────────
class SetupApPaymentSummary(Base):
    """
    AP Payment Summary — BIKST2
    Written by WRTST2 subroutine in SSM230.
    Composite PK: (CMPST2, BRNST2, DCDST2, DNOST2, SEQST2)
    """
    __tablename__ = "BIKST2"
    __table_args__ = {"schema": "iszdta", "extend_existing": True}

    company:    Mapped[str] = mapped_column("CMPST2", String(2), primary_key=True)
    branch:     Mapped[str] = mapped_column("BRNST2", String(2), primary_key=True)
    doc_type:   Mapped[str] = mapped_column("DCDST2", String(3), primary_key=True)
    doc_no_n:   Mapped[int] = mapped_column("DNOST2", Integer,   primary_key=True)
    seq:        Mapped[int] = mapped_column("SEQST2", Integer,   primary_key=True)

    status:     Mapped[str] = mapped_column("STSST2", String(1), default="A", index=True)
    acc_type:   Mapped[str | None] = mapped_column("ATPST2", String(1))
    vend_no:    Mapped[str | None] = mapped_column("VNOST2", String(5), index=True)
    dep_code:   Mapped[str | None] = mapped_column("DEPST2", String(2))
    doc_date_n: Mapped[int | None] = mapped_column("IDTST2", Integer)
    pay_amt:    Mapped[float] = mapped_column("AMTST2", Numeric(11, 2), default=0.0)

    pay_type:   Mapped[str | None] = mapped_column("PINST2", String(1))
    bank_code:  Mapped[str | None] = mapped_column("BNKST2", String(3))
    cheque_no:  Mapped[str | None] = mapped_column("NTEST2", String(8))
    ntp_type:   Mapped[str | None] = mapped_column("NTPST2", String(1))
    cqd_date_n: Mapped[int | None] = mapped_column("CQDST2", Integer)

    reg_code:   Mapped[str | None] = mapped_column("REGST2", String(1))
    area_code:  Mapped[str | None] = mapped_column("AREST2", String(1))
    sub_code:   Mapped[str | None] = mapped_column("SUBST2", String(1))
    amp_code:   Mapped[str | None] = mapped_column("AMPST2", String(1))
    vtp_code:   Mapped[str | None] = mapped_column("VTPST2", String(2))
    cps_code:   Mapped[str | None] = mapped_column("CPSST2", String(4))

    crt_code:   Mapped[int | None] = mapped_column("CRTST2", Integer)
    due_date_n: Mapped[int | None] = mapped_column("DDTST2", Integer)
    ref_date_n: Mapped[int | None] = mapped_column("RDTST2", Integer)
    inv_doc_type: Mapped[str | None] = mapped_column("RDCST2", String(3))
    inv_doc_no:   Mapped[str | None] = mapped_column("RDNST2", String(15))
    inv_year:     Mapped[int | None] = mapped_column("RDEST2", Integer)
    abb_code:   Mapped[str | None] = mapped_column("ABBST2", String(3))

    @property
    def doc_no(self) -> str:
        return str(self.doc_no_n or "")

    @property
    def doc_date(self) -> datetime | None:
        return parse_as400_date(self.doc_date_n)


# ── SSM230: AP Ledger Balance (BIKYM3) ────────────────────────────────────
class SetupApLedger(Base):
    """
    AP Ledger Balance — BIKYM3
    Updated by UPDYM3 subroutine in SSM230.
    PK: (CNOYM3, ACCYM3)
    """
    __tablename__ = "BIKYM3"
    __table_args__ = {"schema": "iszdta", "extend_existing": True}

    vend_no:    Mapped[str] = mapped_column("CNOYM3", String(5), primary_key=True)
    acc_type:   Mapped[str] = mapped_column("ACCYM3", String(4), primary_key=True)

    dep_code:   Mapped[str | None] = mapped_column("DEPYM3", String(2))
    reg_code:   Mapped[str | None] = mapped_column("REGYM3", String(1))
    area_code:  Mapped[str | None] = mapped_column("AREYM3", String(1))
    sub_code:   Mapped[str | None] = mapped_column("SUBYM3", String(1))
    amp_code:   Mapped[str | None] = mapped_column("AMPYM3", String(2))
    vtp_code:   Mapped[str | None] = mapped_column("VTPYM3", String(2))
    cps_code:   Mapped[str | None] = mapped_column("CPSYM3", String(4))

    # Running balance fields
    acny_amt:   Mapped[float] = mapped_column("ACNYM3", Numeric(11, 2), default=0.0)
    mcny_amt:   Mapped[float] = mapped_column("MCNYM3", Numeric(11, 2), default=0.0)
    adny_amt:   Mapped[float] = mapped_column("ADNYM3", Numeric(11, 2), default=0.0)
    mdny_amt:   Mapped[float] = mapped_column("MDNYM3", Numeric(11, 2), default=0.0)

