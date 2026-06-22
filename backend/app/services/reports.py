import os
from io import BytesIO
from datetime import datetime
from sqlalchemy import select, or_
from sqlalchemy.orm import Session
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter

from app.models import (
    SetupOpeningInventory,
    SetupFrameNumber,
    SetupArOutstanding,
    SetupArPayment,
    SetupApOutstanding,
    SetupApPayment,
    SetupInputTaxOutstanding
)

def generate_excel_report(report_type: str, filters: dict, db: Session) -> BytesIO:
    wb = Workbook()
    ws = wb.active
    ws.title = "Report"
    
    # Enable grid lines explicitly
    ws.views.sheetView[0].showGridLines = True
    
    # 1. Define styling rules
    font_title = Font(name="Aptos", size=16, bold=True, color="1F2937") # gray-800
    font_subtitle = Font(name="Aptos", size=10, italic=True, color="4B5563") # gray-600
    font_header = Font(name="Aptos", size=10, bold=True, color="FFFFFF")
    font_data = Font(name="Aptos", size=10, color="000000")
    font_total = Font(name="Aptos", size=10, bold=True, color="000000")
    
    fill_header = PatternFill(start_color="374151", end_color="374151", fill_type="solid") # gray-700
    fill_total = PatternFill(start_color="F3F4F6", end_color="F3F4F6", fill_type="solid") # gray-100
    
    border_thin = Side(style="thin", color="D1D5DB") # gray-300
    border_double = Side(style="double", color="374151") # gray-700
    border_top_thin = Side(style="thin", color="374151")
    
    cell_border = Border(left=border_thin, right=border_thin, top=border_thin, bottom=border_thin)
    header_border = Border(left=border_thin, right=border_thin, top=border_thin, bottom=border_thin)
    total_border = Border(top=border_top_thin, bottom=border_double)
    
    align_center = Alignment(horizontal="center", vertical="center")
    align_left = Alignment(horizontal="left", vertical="center")
    align_right = Alignment(horizontal="right", vertical="center")
    
    # 2. Gather headers, fields, and numerical formatting based on report_type
    headers = []
    field_keys = []
    alignments = []
    formats = []
    sum_cols = [] # 1-indexed column indices
    
    title_text = ""
    query_stmt = None
    
    company = filters.get("company")
    branch = filters.get("branch")
    claimed = filters.get("claimed")
    search = filters.get("search")
    
    if report_type == "opening-inventory":
        title_text = "รายงานมูลค่าเริ่มต้นสินค้าคงคลังยกมา (SSM170)"
        headers = ["รหัสสินค้า", "ชื่อสินค้า (ไทย)", "หน่วยนับ", "เลขที่ล็อต", "คลังสินค้า", "จำนวน", "ต้นทุน/หน่วย", "มูลค่ารวม", "สถานะ"]
        field_keys = ["item_no", "item_name", "unit_name", "lot_no", "whs_code", "qty", "unit_cost", "total_cost", "status"]
        alignments = [align_center, align_left, align_center, align_center, align_center, align_right, align_right, align_right, align_center]
        formats = ["@", "@", "@", "@", "@", "#,##0.00", "#,##0.00", "#,##0.00", "@"]
        sum_cols = [6, 8] # Qty and Total Cost
        
        stmt = select(SetupOpeningInventory)
        if company: stmt = stmt.where(SetupOpeningInventory.company == company)
        if branch: stmt = stmt.where(SetupOpeningInventory.branch == branch)
        if search:
            stmt = stmt.where(
                or_(
                    SetupOpeningInventory.item_no.ilike(f"%{search}%"),
                    SetupOpeningInventory.item_name.ilike(f"%{search}%"),
                    SetupOpeningInventory.lot_no.ilike(f"%{search}%")
                )
            )
        query_stmt = stmt.order_by(SetupOpeningInventory.item_no)
        
    elif report_type == "frame-numbers":
        title_text = "รายงานทะเบียน Frame No. รถยนต์ (SSM180)"
        headers = ["เลขเครื่อง/ตัวถัง", "รหัสสินค้า", "ชื่อรุ่นรถยนต์", "สีรถยนต์", "เลขเครื่องยนต์", "วันที่นำเข้า", "สถานะ"]
        field_keys = ["frame_no", "item_no", "model_name", "color_name", "engine_no", "import_date", "status"]
        alignments = [align_center, align_center, align_left, align_center, align_center, align_center, align_center]
        formats = ["@", "@", "@", "@", "@", "yyyy-mm-dd", "@"]
        sum_cols = []
        
        stmt = select(SetupFrameNumber)
        if company: stmt = stmt.where(SetupFrameNumber.company == company)
        if branch: stmt = stmt.where(SetupFrameNumber.branch == branch)
        if search:
            stmt = stmt.where(
                or_(
                    SetupFrameNumber.frame_no.ilike(f"%{search}%"),
                    SetupFrameNumber.item_no.ilike(f"%{search}%"),
                    SetupFrameNumber.model_name.ilike(f"%{search}%"),
                    SetupFrameNumber.engine_no.ilike(f"%{search}%")
                )
            )
        query_stmt = stmt.order_by(SetupFrameNumber.frame_no)
        
    elif report_type == "ar-outstanding":
        title_text = "รายงานยอดลูกหนี้คงค้างยกมา (SSM200)"
        headers = ["รหัสลูกหนี้", "ชื่อลูกค้า/ลูกหนี้", "เลขที่ใบกำกับ", "วันที่เอกสาร", "วันครบกำหนด", "ยอดหนี้เริ่มต้น", "ชำระแล้ว", "ยอดคงเหลือ", "สถานะ"]
        field_keys = ["cust_no", "cust_name", "doc_no", "doc_date", "due_date", "orig_amt", "paid_amt", "balance", "status"]
        alignments = [align_center, align_left, align_center, align_center, align_center, align_right, align_right, align_right, align_center]
        formats = ["@", "@", "@", "yyyy-mm-dd", "yyyy-mm-dd", "#,##0.00", "#,##0.00", "#,##0.00", "@"]
        sum_cols = [6, 7, 8]
        
        stmt = select(SetupArOutstanding)
        if company: stmt = stmt.where(SetupArOutstanding.company == company)
        if branch: stmt = stmt.where(SetupArOutstanding.branch == branch)
        if search:
            stmt = stmt.where(
                or_(
                    SetupArOutstanding.cust_no.ilike(f"%{search}%"),
                    SetupArOutstanding.cust_name.ilike(f"%{search}%"),
                    SetupArOutstanding.doc_no.ilike(f"%{search}%")
                )
            )
        query_stmt = stmt.order_by(SetupArOutstanding.doc_date.desc(), SetupArOutstanding.doc_no)
        
    elif report_type == "ar-payments":
        title_text = "รายงานประวัติการชำระเงินลูกหนี้ (SSM210)"
        headers = ["เลขที่เอกสาร AR", "เลขที่ใบรับเงิน", "รหัสลูกหนี้", "วันที่ชำระ", "วิธีชำระ", "ยอดเงินชำระ", "เลขที่เช็ค/อ้างอิง", "ธนาคาร", "สถานะ"]
        field_keys = ["doc_no", "pay_doc_no", "cust_no", "pay_date", "pay_method", "pay_amt", "cheque_no", "bank_code", "status"]
        alignments = [align_center, align_center, align_center, align_center, align_center, align_right, align_center, align_center, align_center]
        formats = ["@", "@", "@", "yyyy-mm-dd", "@", "#,##0.00", "@", "@", "@"]
        sum_cols = [6]
        
        stmt = select(SetupArPayment)
        if company: stmt = stmt.where(SetupArPayment.company == company)
        if branch: stmt = stmt.where(SetupArPayment.branch == branch)
        if search:
            stmt = stmt.where(
                or_(
                    SetupArPayment.doc_no.ilike(f"%{search}%"),
                    SetupArPayment.pay_doc_no.ilike(f"%{search}%"),
                    SetupArPayment.cust_no.ilike(f"%{search}%"),
                    SetupArPayment.pay_method.ilike(f"%{search}%")
                )
            )
        query_stmt = stmt.order_by(SetupArPayment.pay_date.desc())
        
    elif report_type == "ap-outstanding":
        title_text = "รายงานยอดเจ้าหนี้คงค้างยกมา (SSM220)"
        headers = ["รหัสเจ้าหนี้", "ชื่อบริษัทคู่ค้า", "เลขที่เอกสาร", "วันที่เอกสาร", "วันครบกำหนด", "ยอดหนี้เริ่มต้น", "ชำระแล้ว", "ยอดคงเหลือ", "สถานะ"]
        field_keys = ["vend_no", "vend_name", "doc_no", "doc_date", "due_date", "orig_amt", "paid_amt", "balance", "status"]
        alignments = [align_center, align_left, align_center, align_center, align_center, align_right, align_right, align_right, align_center]
        formats = ["@", "@", "@", "yyyy-mm-dd", "yyyy-mm-dd", "#,##0.00", "#,##0.00", "#,##0.00", "@"]
        sum_cols = [6, 7, 8]
        
        stmt = select(SetupApOutstanding)
        if company: stmt = stmt.where(SetupApOutstanding.company == company)
        if branch: stmt = stmt.where(SetupApOutstanding.branch == branch)
        if search:
            stmt = stmt.where(
                or_(
                    SetupApOutstanding.vend_no.ilike(f"%{search}%"),
                    SetupApOutstanding.vend_name.ilike(f"%{search}%"),
                    SetupApOutstanding.doc_no.ilike(f"%{search}%")
                )
            )
        query_stmt = stmt.order_by(SetupApOutstanding.doc_date.desc(), SetupApOutstanding.doc_no)
        
    elif report_type == "ap-payments":
        title_text = "รายงานประวัติการชำระเงินเจ้าหนี้ (SSM230)"
        headers = ["เลขที่เอกสาร AP", "เลขที่ใบชำระเงิน", "รหัสเจ้าหนี้", "วันที่ชำระ", "วิธีชำระ", "ยอดเงินชำระ", "เลขที่เช็ค/อ้างอิง", "ธนาคาร", "สถานะ"]
        field_keys = ["doc_no", "pay_doc_no", "vend_no", "pay_date", "pay_method", "pay_amt", "cheque_no", "bank_code", "status"]
        alignments = [align_center, align_center, align_center, align_center, align_center, align_right, align_center, align_center, align_center]
        formats = ["@", "@", "@", "yyyy-mm-dd", "@", "#,##0.00", "@", "@", "@"]
        sum_cols = [6]
        
        stmt = select(SetupApPayment)
        if company: stmt = stmt.where(SetupApPayment.company == company)
        if branch: stmt = stmt.where(SetupApPayment.branch == branch)
        if search:
            stmt = stmt.where(
                or_(
                    SetupApPayment.doc_no.ilike(f"%{search}%"),
                    SetupApPayment.pay_doc_no.ilike(f"%{search}%"),
                    SetupApPayment.vend_no.ilike(f"%{search}%"),
                    SetupApPayment.pay_method.ilike(f"%{search}%")
                )
            )
        query_stmt = stmt.order_by(SetupApPayment.pay_date.desc())
        
    elif report_type == "input-tax-outstanding":
        title_text = "รายงานยอดค้างภาษีซื้อยกมา (SSM250)"
        headers = ["รหัสผู้ขาย", "ชื่อผู้ขาย", "เลขที่เอกสาร", "เลขที่ใบกำกับภาษี", "วันที่เอกสาร", "ยอดฐานภาษี", "ยอด VAT", "ยอดรวม", "ใช้สิทธิ์", "วันที่ใช้สิทธิ์"]
        field_keys = ["vend_no", "vend_name", "doc_no", "tax_inv_no", "doc_date", "base_amt", "tax_amt", "total_amt", "claimed", "claim_date"]
        alignments = [align_center, align_left, align_center, align_center, align_center, align_right, align_right, align_right, align_center, align_center]
        formats = ["@", "@", "@", "@", "yyyy-mm-dd", "#,##0.00", "#,##0.00", "#,##0.00", "@", "yyyy-mm-dd"]
        sum_cols = [6, 7, 8]
        
        stmt = select(SetupInputTaxOutstanding)
        if company: stmt = stmt.where(SetupInputTaxOutstanding.company == company)
        if branch: stmt = stmt.where(SetupInputTaxOutstanding.branch == branch)
        if claimed: stmt = stmt.where(SetupInputTaxOutstanding.claimed == claimed)
        if search:
            stmt = stmt.where(
                or_(
                    SetupInputTaxOutstanding.vend_no.ilike(f"%{search}%"),
                    SetupInputTaxOutstanding.vend_name.ilike(f"%{search}%"),
                    SetupInputTaxOutstanding.doc_no.ilike(f"%{search}%"),
                    SetupInputTaxOutstanding.tax_inv_no.ilike(f"%{search}%")
                )
            )
        query_stmt = stmt.order_by(SetupInputTaxOutstanding.doc_date.desc(), SetupInputTaxOutstanding.doc_no)
        
    else:
        raise ValueError(f"Unknown report type: {report_type}")
        
    # Execute query
    db_items = db.scalars(query_stmt).all()
    num_cols = len(headers)
    
    # 3. Create Title Blocks
    # Row 1: Title
    ws.merge_cells(start_row=1, start_column=1, end_row=1, end_column=num_cols)
    cell_title = ws.cell(row=1, column=1, value=title_text)
    cell_title.font = font_title
    cell_title.alignment = align_center
    ws.row_dimensions[1].height = 40
    
    # Row 2: Subtitle/Filters
    filter_desc = f"ตัวกรอง: บริษัท={company or 'ทั้งหมด'} | สาขา={branch or 'ทั้งหมด'}"
    if claimed: filter_desc += f" | สถานะใช้สิทธิ์={claimed}"
    if search: filter_desc += f" | คำค้นหา='{search}'"
    filter_desc += f"  (พิมพ์เมื่อวันที่: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')})"
    
    ws.merge_cells(start_row=2, start_column=1, end_row=2, end_column=num_cols)
    cell_subtitle = ws.cell(row=2, column=1, value=filter_desc)
    cell_subtitle.font = font_subtitle
    cell_subtitle.alignment = align_center
    ws.row_dimensions[2].height = 20
    
    # Row 3: Blank spacing row
    ws.row_dimensions[3].height = 10
    
    # Row 4: Column Headers
    ws.row_dimensions[4].height = 28
    for col_idx, header in enumerate(headers, 1):
        cell = ws.cell(row=4, column=col_idx, value=header)
        cell.font = font_header
        cell.fill = fill_header
        cell.alignment = align_center
        cell.border = header_border
        
    # 4. Populate Data Rows
    start_data_row = 5
    current_row = start_data_row
    
    for item in db_items:
        ws.row_dimensions[current_row].height = 20
        for col_idx, key in enumerate(field_keys, 1):
            val = getattr(item, key, None)
            
            # Format/clean output values
            if isinstance(val, datetime):
                # Only extract date string
                val_formatted = val.strftime("%Y-%m-%d")
            else:
                val_formatted = val
                
            cell = ws.cell(row=current_row, column=col_idx, value=val_formatted)
            cell.font = font_data
            cell.alignment = alignments[col_idx - 1]
            cell.border = cell_border
            
            # Numeric/Currency Format
            if isinstance(val, (int, float)):
                cell.number_format = formats[col_idx - 1]
            # Special Date Format
            elif isinstance(val, datetime):
                cell.number_format = formats[col_idx - 1]
                
        current_row += 1
        
    # 5. Populate Sum/Total Row
    if len(db_items) > 0 and len(sum_cols) > 0:
        ws.row_dimensions[current_row].height = 24
        
        # Label total cell
        label_cell = ws.cell(row=current_row, column=1, value="ยอดรวมทั้งสิ้น")
        label_cell.font = font_total
        label_cell.alignment = align_left
        label_cell.fill = fill_total
        label_cell.border = total_border
        
        for c in range(2, num_cols + 1):
            cell = ws.cell(row=current_row, column=c)
            cell.fill = fill_total
            cell.border = total_border
            
            if c in sum_cols:
                col_letter = get_column_letter(c)
                formula = f"=SUM({col_letter}{start_data_row}:{col_letter}{current_row - 1})"
                cell.value = formula
                cell.font = font_total
                cell.alignment = align_right
                cell.number_format = formats[c - 1]
            else:
                cell.value = ""
                
    # 6. Auto-fit column widths
    for col in ws.columns:
        max_len = 0
        col_letter = get_column_letter(col[0].column)
        
        # Read items from row 4 (Header) and downwards to measure width
        for cell in col:
            if cell.row < 4:
                continue # Skip title blocks for width measurement
            val_str = str(cell.value or "")
            if cell.number_format and ('#,##0' in cell.number_format or '0.00' in cell.number_format):
                # Pad for currency separators and symbols
                val_str = val_str + "    "
            max_len = max(max_len, len(val_str))
            
        ws.column_dimensions[col_letter].width = max(max_len + 4, 12)
        
    # 7. Write workbook to memory stream
    stream = BytesIO()
    wb.save(stream)
    stream.seek(0)
    return stream
