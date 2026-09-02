import json
import sys

sys.stdout.reconfigure(encoding='utf-8')

with open(r'c:\opSoft\scratch\system_blueprint_audit.json', 'r', encoding='utf-8') as f:
    audit = json.load(f)

print("=" * 80)
print("สรุปผลการตรวจสอบ Blueprint AS/400 สำหรับทุกระบบ (2 - 18)")
print("=" * 80)

for sys_num in range(2, 19):
    sys_data = audit[str(sys_num)]
    name = sys_data["name"]
    key = sys_data["key"]
    cats = sys_data["categories"]
    
    total_items = sum(len(items) for items in cats.values())
    found_blueprints = 0
    all_tables = set()
    
    for cat_name, items in cats.items():
        for item in items:
            analysis = item["analysis"]
            if analysis.get("files_count", 0) > 0:
                found_blueprints += 1
            for tbl in analysis.get("tables", []):
                all_tables.add(tbl)
                
    print(f"\nระบบที่ {sys_num:2d}: {name} ({key})")
    print(f"  - เมนูทั้งหมด: {total_items} รายการ (พบ Blueprint ตรง: {found_blueprints}/{total_items})")
    print(f"  - ตาราง AS/400 หลัก: {', '.join(sorted(list(all_tables))[:8])}")
    print(f"  - หมวดหมู่ ({len(cats)} หมวด):")
    for cat_name, items in cats.items():
        prog_list = [f"{it['code'] or it['label'][:10]}" for it in items[:6]]
        print(f"      • {cat_name} ({len(items)} รายการ) -> [{', '.join(prog_list)}...]")

