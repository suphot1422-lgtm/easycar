import sys
import json
import os
import re

sys.stdout.reconfigure(encoding='utf-8')

with open(r'c:\opSoft\scratch\full_menu_tree.json', 'r', encoding='utf-8') as f:
    excel_systems = json.load(f)

# Read Sidebar.tsx
with open(r'c:\opSoft\frontend\components\Sidebar.tsx', 'r', encoding='utf-8') as f:
    sidebar_content = f.read()

# Read dashboard directory
dashboard_dir = r'c:\opSoft\frontend\app\(dashboard)'
dashboard_subdirs = [d for d in os.listdir(dashboard_dir) if os.path.isdir(os.path.join(dashboard_dir, d))]

print("=" * 80)
print("เปรียบเทียบ 18 ระบบจาก Menu-App (CL).xlsx กับ ระบบปัจจุบันใน Sidebar.tsx และ โฟลเดอร์ใน frontend")
print("=" * 80)

print("\n1. รายชื่อ 18 ระบบจาก Excel (Menu-App (CL).xlsx):")
for idx, (sys_name, sys_data) in enumerate(excel_systems.items(), 1):
    num = sys_data["number"]
    key = sys_data["key"]
    cats = list(sys_data["categories"].keys())
    total_items = sum(len(c["items"]) for c in sys_data["categories"].values())
    print(f"  {num}. {sys_name} ({key}) - {len(cats)} หมวด, {total_items} รายการ -> หมวด: {', '.join(cats)}")

print("\n2. โฟลเดอร์ใน frontend/app/(dashboard):")
for d in sorted(dashboard_subdirs):
    print(f"  - {d}")

print("\n3. ระบบที่อยู่ใน Sidebar ปัจจุบัน แต่ไม่มีใน 18 ระบบ (ต้องตัดออกตามคำสั่งผู้ใช้):")
unwanted = ["payroll (ระบบเงินเดือน)", "service (ระบบบริการ)", "idea (ศูนย์บริการ & ผู้รับเหมา)", "kickback (เงินคืน & คอมมิชชั่น)", "monthly (งานประจำเดือน & ปิดงวด)", "daily (งานประจำวัน & ปิดสิ้นวัน)"]
for u in unwanted:
    print(f"  - {u}")

