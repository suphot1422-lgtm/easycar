import openpyxl

wb = openpyxl.load_workbook("c:/opSoft/layout.xlsx", data_only=True)

results = []

for sheet in wb.sheetnames:
    ws = wb[sheet]
    for row_idx, row in enumerate(ws.iter_rows(values_only=True), 1):
        for col_idx, val in enumerate(row, 1):
            if val is not None:
                val_str = str(val)
                if any(x in val_str for x in ["SSM", "250", "260", "ถอนจอง", "ภาษีซื้อ"]):
                    results.append((sheet, row_idx, col_idx, val_str))

print(f"Found {len(results)} matches in layout.xlsx:")
for r in results[:50]:
    print(f"  Sheet: {r[0]}, Row: {r[1]}, Col: {r[2]} -> {r[3]}")
