import sys
import json
import re

sys.stdout.reconfigure(encoding='utf-8')

with open(r'c:\opSoft\scratch\menu_app_cl_dump.json', 'r', encoding='utf-8') as f:
    sheets = json.load(f)

# Let's inspect each sheet:
# In each sheet, which system is expanded?
# For example, if Menu.01 is the top level:
# Menu.02 might expand system 1 (กำหนดค่าเริ่มต้นระบบ)
# Let's write an algorithm to see which system is expanded in each sheet and build the complete tree.

expanded_map = {}

for sheet_name, rows in sheets.items():
    # Find which rows have children (column > 1)
    # The hierarchy in rows is indicated by which column has text:
    # col 1: Top-level system
    # col 2: Sub-category (e.g. บันทึกข้อมูล, ประมวลผล, รายงาน, สอบถามข้อมูล)
    # col 3: Menu Item / Screen (e.g. ปรับปรุงรหัสเริ่มต้นของระบบ (SSM110), บันทึกและพิมพ์ใบสั่งซื้อ...)
    # col 4: Sub-item / Filter / Option (e.g. เรียงตามรหัส..., etc.)
    print(f"--- Sheet: {sheet_name} ---")
    current_sys = None
    current_sub = None
    for r in rows:
        non_empty = [(i, v) for i, v in enumerate(r) if v.strip()]
        if not non_empty:
            continue
        c_idx, c_val = non_empty[0]
        # Let's see what's in the row
        row_str = " | ".join([f"c{i}:{v}" for i, v in non_empty])
        # print if it has sub-levels
        if c_idx > 1 or len(non_empty) > 1:
            print(f"  {row_str}")
