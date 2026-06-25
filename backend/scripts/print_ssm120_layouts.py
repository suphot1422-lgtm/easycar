import openpyxl

wb = openpyxl.load_workbook(r"c:\opSoft\layout.xlsx")

def print_sheet(sheet_name):
    print(f"\n=======================================================")
    print(f" SHEET: {sheet_name}")
    print(f"=======================================================")
    ws = wb[sheet_name]
    print(f"{'Field ID':<8} | {'Field Name':<20} | {'Data Type':<15} | {'English Comment':<40} | {'Thai Comment'}")
    print("-" * 110)
    for row in ws.iter_rows(min_row=5, max_row=60):
        vals = [cell.value for cell in row]
        if not any(vals):
            continue
        fid = vals[0] if vals[0] is not None else ""
        fname = vals[1] if vals[1] is not None else ""
        dtype = vals[2] if vals[2] is not None else ""
        comment_en = vals[3] if vals[3] is not None else ""
        comment_th = vals[4] if vals[4] is not None else ""
        
        try:
            if isinstance(comment_th, str):
                comment_th_cleaned = comment_th.encode('cp1252').decode('cp874')
            else:
                comment_th_cleaned = str(comment_th)
        except:
            comment_th_cleaned = str(comment_th)

        try:
            if isinstance(comment_en, str):
                comment_en_cleaned = comment_en.encode('cp1252').decode('cp874')
            else:
                comment_en_cleaned = str(comment_en)
        except:
            comment_en_cleaned = str(comment_en)
            
        print(f"{str(fid):<8} | {str(fname):<20} | {str(dtype):<15} | {comment_en_cleaned[:40]:<40} | {comment_th_cleaned}")

print_sheet("Set_Vend.Master")
print_sheet("Set_Cust.Master")

wb.close()
