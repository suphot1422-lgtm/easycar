import sys

encodings = ['utf-8', 'utf-16', 'tis-620', 'cp874', 'latin-1']
content = None

for enc in encodings:
    try:
        with open("c:/opSoft/all_main_codes_details.txt", mode="r", encoding=enc) as f:
            data = f.read()
            print(f"Successfully read with {enc}: first 150 chars:")
            print(data[:150])
            content = data
            break
    except Exception as e:
        print(f"Failed with {enc}: {e}")

if content:
    # Search for date or วันที่ in the content
    lines = content.splitlines()
    print("\nSearch results for 'วัน':")
    found = 0
    for idx, line in enumerate(lines):
        if "วัน" in line or "date" in line.lower() or "ssm110" in line.lower():
            print(f"Line {idx+1}: {line}")
            found += 1
            if found > 15:
                print("... truncated ...")
                break
