import sys
import json

sys.stdout.reconfigure(encoding='utf-8')

with open(r'c:\opSoft\scratch\mapping_analysis.json', 'r', encoding='utf-8') as f:
    data = json.load(f)

for item in data:
    cur = item['current_match']
    if cur:
        cur_str = f"Match: #{cur['num']} {cur['label']} ({cur['href']})"
    else:
        cur_str = "NEW / NOT IN OLD SIDEBAR"
    print(f"{item['number']:2d}. {item['name']} ({item['key']}) -> {item['total_categories']} หมวด, {item['total_items']} เมนู [{cur_str}]")
