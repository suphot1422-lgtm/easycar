import os

search_dir = "c:/opSoft/as400/iszlib_source"
keywords = ["SSM250", "BIKIT1", "BIKIT2", "ถอนจอง", "ภาษีซื้อ", "250"]

results = []

for root, dirs, files in os.walk(search_dir):
    for file in files:
        if file.endswith(".src"):
            path = os.path.join(root, file)
            try:
                with open(path, mode="rb") as f:
                    content_bytes = f.read()
                # Try decoding with tis-620 or cp874
                content = content_bytes.decode("cp874", errors="ignore")
                for kw in keywords:
                    if kw in content:
                        # Find line numbers
                        lines = content.splitlines()
                        for idx, line in enumerate(lines):
                            if kw in line:
                                results.append((file, idx+1, kw, line.strip()))
            except Exception as e:
                pass

print(f"Found {len(results)} occurrences:")
for r in results[:50]:
    print(f"File: {r[0]}, Line: {r[1]}, Keyword: {r[2]} -> {r[3]}")
