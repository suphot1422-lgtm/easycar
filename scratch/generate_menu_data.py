import sys
import json
import re

sys.stdout.reconfigure(encoding='utf-8')

with open(r'c:\opSoft\scratch\full_menu_tree.json', 'r', encoding='utf-8') as f:
    full_tree = json.load(f)

# Icon mapping for each of the 18 systems
system_icons = {
    1: "Settings2",      # กำหนดค่าเริ่มต้นระบบ
    2: "ShoppingCart",   # ระบบจัดซื้อและรับสินค้า
    3: "CreditCard",     # ระบบตั้งเบิกและจ่ายเงิน
    4: "Users",          # ระบบเจ้าหนี้การค้า
    5: "TrendingUp",     # ระบบวิเคราะห์จัดซื้อ
    6: "Package",        # ระบบสินค้าคงคลัง
    7: "Car",            # ระบบขายรถยนต์
    8: "ShoppingBag",    # ระบบขายสินค้าทั่วไป
    9: "Receipt",        # ระบบรับเงิน
    10: "FileCheck2",    # ระบบทะเบียน
    11: "Tag",           # ระบบป้ายแดง
    12: "UserCheck",     # ระบบลูกหนี้การค้า
    13: "BarChart2",     # ระบบวิเคราะห์ขาย
    14: "BookOpen",      # ระบบบัญชี
    15: "Landmark",      # ระบบการเงิน
    16: "Building2",     # ระบบทรัพย์สิน
    17: "Calculator",    # ระบบภาษี
    18: "ShieldCheck",   # กำหนดสิทธิผู้ใช้โปรแกรม
}

# System base routes
system_routes = {
    1: "/setup1",
    2: "/purchasing",
    3: "/disbursement",
    4: "/ap",
    5: "/purchase-analysis",
    6: "/inventory",
    7: "/car-sales",
    8: "/general-sales",
    9: "/receipts",
    10: "/registration",
    11: "/red-plates",
    12: "/ar",
    13: "/sales-analysis",
    14: "/gl",
    15: "/finance",
    16: "/assets",
    17: "/tax",
    18: "/security",
}

# For System 1 (Setup1), we have existing specific routes:
# SSM110 -> /setup1/ssm110
# SSM111 -> /setup1/ssm111
# SSM120 (Customer) -> /setup1/ssm120?tab=customer
# SSM120 (Vendor) -> /setup1/ssm120?tab=vendor
# SSM130 -> /setup1/ssm130
# SSM160 -> /setup1/ssm160
# SSM170 -> /setup1/ssm170
# SSM180 -> /setup1/ssm180
# SSM200 -> /setup1/ssm200
# SSM210 -> /setup1/ssm210
# SSM220 -> /setup1/ssm220
# SSM230 -> /setup1/ssm230
# SSM250 -> /setup1/ssm250
# SSM260 -> /setup1/ssm260
# Reports -> /setup1/reports?r=ssr...

def get_item_code(item_name):
    m = re.search(r'\(([^)]+)\)', item_name)
    if m:
        return m.group(1).strip()
    return ""

def clean_item_label(item_name):
    return re.sub(r'\s*\([^)]+\)', '', item_name).strip()

def get_item_route(sys_num, base_route, item_name, code, cat_name):
    # Setup 1 existing pages
    if sys_num == 1:
        if "SSM110" in code: return "/setup1/ssm110"
        if "SSM111" in code: return "/setup1/ssm111"
        if "SSM120" in code:
            if "เจ้าหนี้" in item_name: return "/setup1/ssm120?tab=vendor"
            return "/setup1/ssm120?tab=customer"
        if "SSM130" in code: return "/setup1/ssm130"
        if "SSM160" in code: return "/setup1/ssm160"
        if "SSM170" in code: return "/setup1/ssm170"
        if "SSM180" in code: return "/setup1/ssm180"
        if "SSM200" in code: return "/setup1/ssm200"
        if "SSM210" in code: return "/setup1/ssm210"
        if "SSM220" in code: return "/setup1/ssm220"
        if "SSM230" in code: return "/setup1/ssm230"
        if "SSM250" in code: return "/setup1/ssm250"
        if "SSM260" in code: return "/setup1/ssm260"
        if "SSR" in code or "ICR" in code:
            clean_code = code.lower().replace("c", "")
            return f"/setup1/reports?r={clean_code}"
    
    # Generic route mapping
    if code:
        code_slug = re.sub(r'[^a-zA-Z0-9]', '', code).lower()
        return f"{base_route}/{code_slug}"
    else:
        # Generate slug from label
        slug = re.sub(r'\s+', '-', clean_item_label(item_name))[:30]
        return f"{base_route}?action={slug}"

# Generate TypeScript code
ts_lines = [
    '// ===================================================================',
    '// 18 ระบบหลักตามโครงสร้าง AS/400 จาก Menu-App (CL).xlsx',
    '// (ไม่มีระบบเงินเดือนและระบบบริการ)',
    '// ===================================================================',
    '',
    'export interface MenuItem {',
    '  id: string',
    '  label: string',
    '  fullLabel: string',
    '  code: string',
    '  href: string',
    '  subitems?: string[]',
    '}',
    '',
    'export interface MenuCategory {',
    '  id: string',
    '  name: string',
    '  items: MenuItem[]',
    '}',
    '',
    'export interface SystemSection {',
    '  number: number',
    '  id: string',
    '  name: string',
    '  key: string',
    '  iconName: string',
    '  href: string',
    '  categories: MenuCategory[]',
    '}',
    '',
    'export const MENU_SYSTEMS: SystemSection[] = ['
]

for sys_name, sys_data in full_tree.items():
    num = sys_data["number"]
    key = sys_data["key"]
    base_route = system_routes.get(num, f"/{key}")
    icon = system_icons.get(num, "Layers")
    
    ts_lines.append('  {')
    ts_lines.append(f'    number: {num},')
    ts_lines.append(f'    id: "{key}",')
    ts_lines.append(f'    name: "{sys_name}",')
    ts_lines.append(f'    key: "{key}",')
    ts_lines.append(f'    iconName: "{icon}",')
    ts_lines.append(f'    href: "{base_route}",')
    ts_lines.append('    categories: [')
    
    cat_idx = 0
    for cat_name, cat_data in sys_data["categories"].items():
        cat_idx += 1
        cat_id = f"{key}-cat-{cat_idx}"
        ts_lines.append('      {')
        ts_lines.append(f'        id: "{cat_id}",')
        ts_lines.append(f'        name: "{cat_name}",')
        ts_lines.append('        items: [')
        
        item_idx = 0
        for item in cat_data["items"]:
            item_idx += 1
            raw_name = item["name"]
            code = get_item_code(raw_name)
            label = clean_item_label(raw_name)
            href = get_item_route(num, base_route, raw_name, code, cat_name)
            subitems = item["subitems"]
            item_id = f"{cat_id}-item-{item_idx}"
            
            # Escape strings
            label_escaped = label.replace('"', '\\"')
            full_escaped = raw_name.replace('"', '\\"')
            sub_json = json.dumps(subitems, ensure_ascii=False)
            
            ts_lines.append('          {')
            ts_lines.append(f'            id: "{item_id}",')
            ts_lines.append(f'            label: "{label_escaped}",')
            ts_lines.append(f'            fullLabel: "{full_escaped}",')
            ts_lines.append(f'            code: "{code}",')
            ts_lines.append(f'            href: "{href}",')
            if subitems:
                ts_lines.append(f'            subitems: {sub_json},')
            ts_lines.append('          },')
            
        ts_lines.append('        ],')
        ts_lines.append('      },')
        
    ts_lines.append('    ],')
    ts_lines.append('  },')

ts_lines.append('];')
ts_lines.append('')

with open(r'c:\opSoft\frontend\lib\menu-data.ts', 'w', encoding='utf-8') as f:
    f.write('\n'.join(ts_lines))

print("Created c:\\opSoft\\frontend\\lib\\menu-data.ts successfully!")
