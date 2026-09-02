import sys
import json
import re

sys.stdout.reconfigure(encoding='utf-8')

with open(r'c:\opSoft\scratch\full_menu_tree.json', 'r', encoding='utf-8') as f:
    full_tree = json.load(f)

print("=" * 80)
print("สรุปโครงสร้าง 18 ระบบจาก Menu-App (CL).xlsx")
print("=" * 80)

total_systems = 0
total_categories = 0
total_items = 0

report_lines = []

for sys_name, sys_data in full_tree.items():
    total_systems += 1
    num = sys_data["number"]
    key = sys_data["key"]
    cats = sys_data["categories"]
    
    header = f"\nระบบที่ {num}: {sys_name} (key: {key})"
    report_lines.append(header)
    report_lines.append("-" * len(header))
    
    for cat_name, cat_data in cats.items():
        total_categories += 1
        items = cat_data["items"]
        report_lines.append(f"  [หมวด] {cat_name} ({len(items)} รายการ)")
        for item in items:
            total_items += 1
            item_name = item["name"]
            subitems = item["subitems"]
            # Extract program code if any like (APM110), (PUR110C)
            prog_match = re.search(r'\(([^)]+)\)', item_name)
            prog_code = prog_match.group(1) if prog_match else "-"
            
            sub_str = ""
            if subitems:
                sub_str = " -> [" + ", ".join(subitems) + "]"
            report_lines.append(f"    - {item_name}{sub_str}")

summary_header = f"รวมทั้งหมด: {total_systems} ระบบ, {total_categories} หมวดย่อย, {total_items} รายการเมนู\n"
full_report = summary_header + "\n".join(report_lines)

print(full_report[:3000])

with open(r'c:\opSoft\scratch\menu_18_systems_report.txt', 'w', encoding='utf-8') as f:
    f.write(full_report)

print(f"\nSaved full report to c:\\opSoft\\scratch\\menu_18_systems_report.txt")
