import zipfile
import re
import openpyxl
import json

# Read shared strings
with zipfile.ZipFile(r'C:\opSoft\package-lock.xlsx', 'r') as z:
    with z.open('xl/sharedStrings.xml') as f:
        raw = f.read()
        text = raw.decode('utf-8')
        strings = []
        for m in re.finditer(r'<si>(.*?)</si>', text, re.DOTALL):
            si = m.group(1)
            parts = re.findall(r'<t[^>]*>([^<]*)</t>', si)
            combined = ''.join(parts)
            strings.append(combined)

print(f'Total shared strings: {len(strings)}')

# Load workbook to read cell values
wb = openpyxl.load_workbook(r'C:\opSoft\package-lock.xlsx')

output_lines = []

for sheet_name in wb.sheetnames:
    ws = wb[sheet_name]
    sheet_data = []
    for row in ws.iter_rows(min_row=1, max_row=ws.max_row, values_only=True):
        non_none = [v for v in row if v is not None and str(v).strip()]
        if non_none:
            sheet_data.append([str(v).strip() for v in row if v is not None and str(v).strip()])
    
    if sheet_data:
        output_lines.append(f'\n=== {sheet_name} ===')
        for row in sheet_data:
            output_lines.append('  |  '.join(row))

with open(r'C:\opSoft\menu_structure.txt', 'w', encoding='utf-8') as f:
    f.write('\n'.join(output_lines))

print('Done! Saved to menu_structure.txt')
