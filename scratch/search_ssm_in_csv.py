import os
import csv

search_dir = "c:/opSoft/as400"
keywords = ["ssm110", "ssm111"]

print("Searching for ssm110 and ssm111 in CSV source files:")

for f in os.listdir(search_dir):
    if f.endswith(".csv"):
        path = os.path.join(search_dir, f)
        try:
            with open(path, mode="r", encoding="utf-8", errors="ignore") as file:
                reader = csv.reader(file)
                # Check headers
                headers = next(reader, None)
                if not headers:
                    continue
                # Find index of SRCDTA or column with the actual code
                srcdta_idx = -1
                for idx, h in enumerate(headers):
                    if "SRCDTA" in h.upper() or "DATA" in h.upper() or "TEXT" in h.upper():
                        srcdta_idx = idx
                        break
                
                # If no specific header, check all columns
                row_count = 0
                for row in reader:
                    row_count += 1
                    row_str = " ".join(row)
                    row_str_lower = row_str.lower()
                    for kw in keywords:
                        if kw in row_str_lower:
                            line_content = row[srcdta_idx] if srcdta_idx != -1 else row_str
                            print(f"File: {f}, Row: {row_count}, Keyword: {kw} -> {line_content.strip()}")
        except Exception as e:
            print(f"Error reading {f}: {e}")
