import os
import re

search_dir = "c:/opSoft/as400/iszlib_source"
pattern = re.compile(r'SSM\d{3}')

results = {}

for root, dirs, files in os.walk(search_dir):
    for file in files:
        if file.endswith(".src"):
            path = os.path.join(root, file)
            try:
                with open(path, mode="rb") as f:
                    content_bytes = f.read()
                content = content_bytes.decode("cp874", errors="ignore")
                matches = pattern.findall(content)
                if matches:
                    results[file] = list(set(matches))
            except Exception as e:
                pass

print("SSM references found in source files:")
for k, v in results.items():
    print(f"  File {k}: {v}")
