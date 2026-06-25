import openpyxl

wb = openpyxl.load_workbook("c:/opSoft/layout.xlsx", read_only=True)
print("Sheet names:", wb.sheetnames)
