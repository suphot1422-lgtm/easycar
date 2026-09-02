import sys
import json

sys.stdout.reconfigure(encoding='utf-8')

with open(r'c:\opSoft\scratch\full_menu_tree.json', 'r', encoding='utf-8') as f:
    full_tree = json.load(f)

# Current sidebar systems in Sidebar.tsx
current_sidebar_systems = [
    {"num": "1", "code": "SETSRC", "id": "setup1", "label": "กำหนดค่าเริ่มต้นระบบ", "href": "/setup1"},
    {"num": "2", "code": "APSRC", "id": "accpay", "label": "ระบบเจ้าหนี้การค้า", "href": "/ap/apq110"},
    {"num": "3", "code": "ARSRC", "id": "accrec", "label": "ระบบลูกหนี้การค้า", "href": "/ar/arq110"},
    {"num": "4", "code": "AUTSRC", "id": "usrset", "label": "ระบบสิทธิ์และผู้ใช้งาน", "href": "/aut"},
    {"num": "5", "code": "CARSRC", "id": "carsal", "label": "ระบบงานขายรถยนต์", "href": "/car-sales/crm110"},
    {"num": "6", "code": "CUSSRC", "id": "gensale", "label": "ระบบวางบิลและลูกค้า", "href": "/billing/arm110"},
    {"num": "7", "code": "DAYSRC", "id": "dayops", "label": "งานประจำวัน & ปิดสิ้นวัน", "href": "/daily"},
    {"num": "8", "code": "GLSRC", "id": "glmain", "label": "ระบบบัญชีแยกประเภท", "href": "/gl/glm110"},
    {"num": "9", "code": "IDEASRC", "id": "ideasrc", "label": "ศูนย์บริการ & ผู้รับเหมา", "href": "/idea"},
    {"num": "10", "code": "INVSRC", "id": "invent", "label": "ระบบสินค้าคงคลัง", "href": "/inventory/icm110"},
    {"num": "11", "code": "KBSRC", "id": "kbsrc", "label": "เงินคืน & คอมมิชชั่น", "href": "/kickback/kbm110"},
    {"num": "12", "code": "MONSRC", "id": "monsrc", "label": "งานประจำเดือน & ปิดงวด", "href": "/monthly/icm200"},
    {"num": "13", "code": "PAYSRC", "id": "paysrc", "label": "เงินเดือน & ค่าตอบแทน", "href": "/payroll/prm110"},
    {"num": "14", "code": "PMTSRC", "id": "pmtsrc", "label": "โปรโมชั่น & รับชำระ", "href": "/promotions/pmm110"},
    {"num": "15", "code": "PURSRC", "id": "pursrc", "label": "ระบบจัดซื้อ & ตรวจรับ", "href": "/purchasing/pur210"},
    {"num": "16", "code": "RECSRC", "id": "recsrc", "label": "วิเคราะห์การรับสินค้า", "href": "/receipts/paq110"},
    {"num": "17", "code": "REDSRC", "id": "redsrc", "label": "ระบบทะเบียนป้ายแดง", "href": "/red-plates/rpm110"},
    {"num": "18", "code": "REGSRC", "id": "regsrc", "label": "ระบบงานทะเบียน & พ.ร.บ.", "href": "/registration/rgm210"},
    {"num": "19", "code": "SALSRC", "id": "salsrc", "label": "ระบบวิเคราะห์การขาย", "href": "/sales-analysis/saq110"},
    {"num": "20", "code": "SERVSRC", "id": "servsrc", "label": "ศูนย์บริการ & อะไหล่", "href": "/service/mrm110"},
]

# Map between the 18 excel systems and the current codebase
mapping_analysis = []

for sys_name, sys_data in full_tree.items():
    s_num = sys_data["number"]
    s_key = sys_data["key"]
    cats = sys_data["categories"]
    total_items = sum(len(c["items"]) for c in cats.values())
    
    # Check matching in current sidebar
    matched = None
    for cur in current_sidebar_systems:
        if cur["label"] == sys_name or (s_key in cur["href"]) or (s_key in cur["id"]):
            matched = cur
            break
    
    mapping_analysis.append({
        "number": s_num,
        "name": sys_name,
        "key": s_key,
        "total_categories": len(cats),
        "total_items": total_items,
        "categories": {c_name: [it["name"] for it in c_data["items"]] for c_name, c_data in cats.items()},
        "current_match": matched
    })

with open(r'c:\opSoft\scratch\mapping_analysis.json', 'w', encoding='utf-8') as f:
    json.dump(mapping_analysis, f, ensure_ascii=False, indent=2)

print("Mapping analysis generated successfully.")
