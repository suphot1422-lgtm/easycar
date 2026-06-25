import csv

with open("c:/opSoft/as400/iszdta/BIKAUT.csv", mode="r", encoding="utf-8", errors="ignore") as f:
    reader = csv.reader(f)
    for row in reader:
        row_str = ",".join(row)
        if any(x in row_str for x in ["250", "SSM", "SE1"]):
            print(row)
