import os

search_dir = "c:/opSoft/as400"
keywords = ["SSM250", "SSM260", "SSR250", "SSR260"]

results = []

for root, dirs, files in os.walk(search_dir):
    for file in files:
        path = os.path.join(root, file)
        # Skip large binary or csv files if needed, but let's read them carefully
        if file.endswith(".csv") or file.endswith(".src") or file.endswith(".py") or file.endswith(".txt") or file.endswith(".json"):
            try:
                with open(path, mode="rb") as f:
                    content_bytes = f.read()
                content = content_bytes.decode("utf-8", errors="ignore")
                for kw in keywords:
                    if kw in content:
                        lines = content.splitlines()
                        for idx, line in enumerate(lines):
                            if kw in line:
                                results.append((file, idx+1, kw, line.strip()))
            except Exception as e:
                pass

print(f"Found {len(results)} occurrences:")
for r in results[:100]:
    print(f"File: {r[0]}, Line: {r[1]}, Keyword: {r[2]} -> {r[3]}")
