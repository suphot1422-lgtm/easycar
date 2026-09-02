import openpyxl
import json

wb = openpyxl.load_workbook(r"C:\opSoft\Menu-App (CL).xlsx", data_only=True)
print("Sheet names:", wb.sheetnames)

for sheetname in wb.sheetnames:
    ws = wb[sheetname]
    print(f"\n==========================================")
    print(f"=== Sheet: {sheetname} ({ws.max_row} rows, {ws.max_column} cols) ===")
    print(f"==========================================")
    rows = list(ws.iter_rows(values_only=True))
    for i, row in enumerate(rows[:30]):
        if any(row):
            print(f"Row {i+1}: {row}")
