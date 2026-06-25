import csv

with open("c:/opSoft/as400/iszdta/BIKAUT.csv", mode="r", encoding="utf-8", errors="ignore") as f:
    reader = csv.reader(f)
    for row in reader:
        row_str = ",".join(row)
        if "SSM250" in row_str or "ถอนจอง" in row_str or "จองน้ำ" in row_str:
            print(row)
