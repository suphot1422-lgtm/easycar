import sys
import json

sys.stdout.reconfigure(encoding='utf-8')

with open(r'c:\opSoft\scratch\menu_app_cl_dump.json', 'r', encoding='utf-8') as f:
    sheets = json.load(f)

# System sheet groups
system_sheet_ranges = [
    (1, "กำหนดค่าเริ่มต้นระบบ", "setup", ["Menu.02", "Menu.03", "Menu.04"]),
    (2, "ระบบจัดซื้อและรับสินค้า", "purchasing", ["Menu.05", "Menu.06", "Menu.07", "Menu.08", "Menu.09"]),
    (3, "ระบบตั้งเบิกและจ่ายเงิน", "payment_disbursement", ["Menu.10", "Menu.11", "Menu.12"]),
    (4, "ระบบเจ้าหนี้การค้า", "ap", ["Menu.13", "Menu.14", "Menu.15"]),
    (5, "ระบบวิเคราะห์จัดซื้อ", "purchase_analysis", ["Menu.16", "Menu.17", "Menu.18"]),
    (6, "ระบบสินค้าคงคลัง", "inventory", ["Menu.19", "Menu.20", "Menu.21", "Menu.22", "Menu.23"]),
    (7, "ระบบขายรถยนต์", "car_sales", ["Menu.24", "Menu.25", "Menu.26", "Menu.27"]),
    (8, "ระบบขายสินค้าทั่วไป", "general_sales", ["Menu.28", "Menu.29", "Menu.30", "Menu.31", "Menu.32"]),
    (9, "ระบบรับเงิน", "receipts", ["Menu.33", "Menu.34", "Menu.35"]),
    (10, "ระบบทะเบียน", "registration", ["Menu.36", "Menu.37", "Menu.38"]),
    (11, "ระบบป้ายแดง", "red_plates", ["Menu.39", "Menu.40", "Menu.41"]),
    (12, "ระบบลูกหนี้การค้า", "ar", ["Menu.42", "Menu.43", "Menu.44"]),
    (13, "ระบบวิเคราะห์ขาย", "sales_analysis", ["Menu.45", "Menu.46"]),
    (14, "ระบบบัญชี", "gl", ["Menu.47", "Menu.48", "Menu.49", "Menu.50", "Menu.51", "Menu.52", "Menu.53", "Menu.54"]),
    (15, "ระบบการเงิน", "finance", ["Menu.55", "Menu.56", "Menu.57", "Menu.58", "Menu.59", "Menu.60"]),
    (16, "ระบบทรัพย์สิน", "assets", ["Menu.61", "Menu.62", "Menu.63"]),
    (17, "ระบบภาษี", "tax", ["Menu.64", "Menu.65", "Menu.66", "Menu.67"]),
    (18, "กำหนดสิทธิผู้ใช้โปรแกรม", "security", ["Menu.68", "Menu.69"]),
]

full_tree = {}

for sys_num, sys_name, sys_key, sheet_list in system_sheet_ranges:
    sys_tree = {
        "number": sys_num,
        "name": sys_name,
        "key": sys_key,
        "categories": {}
    }
    
    # Process each sheet in the system's group
    for s_name in sheet_list:
        rows = sheets[s_name]
        
        # Track state
        current_cat = None
        current_subcat = None
        
        # We only want the items belonging to sys_name
        is_in_system = False
        
        for r in rows:
            items = [(i, val.strip()) for i, val in enumerate(r) if val.strip()]
            if not items:
                continue
            col, val = items[0]
            
            if col == 1:
                if val == sys_name:
                    is_in_system = True
                else:
                    is_in_system = False
                continue
            
            if not is_in_system:
                continue
            
            # col == 2: Category (e.g. บันทึกข้อมูล, ประมวลผล, รายงาน, สอบถามข้อมูล)
            if col == 2:
                current_cat = val
                if current_cat not in sys_tree["categories"]:
                    sys_tree["categories"][current_cat] = {
                        "name": current_cat,
                        "items": []
                    }
                current_subcat = None
            
            # col == 3: Menu Item / Screen
            elif col == 3:
                if current_cat:
                    # Check if already added
                    existing = [it for it in sys_tree["categories"][current_cat]["items"] if it["name"] == val]
                    if not existing:
                        item_obj = {"name": val, "subitems": []}
                        sys_tree["categories"][current_cat]["items"].append(item_obj)
                        current_subcat = item_obj
                    else:
                        current_subcat = existing[0]
            
            # col == 4: Sub-item / Filter / Option
            elif col == 4:
                if current_subcat:
                    if val not in current_subcat["subitems"]:
                        current_subcat["subitems"].append(val)
    
    full_tree[sys_name] = sys_tree

with open(r'c:\opSoft\scratch\full_menu_tree.json', 'w', encoding='utf-8') as f:
    json.dump(full_tree, f, ensure_ascii=False, indent=2)

print("Successfully generated c:\\opSoft\\scratch\\full_menu_tree.json")
