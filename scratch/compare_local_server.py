import subprocess
import os
import sys
import json

sys.stdout.reconfigure(encoding='utf-8')

# Run git diff stat between HEAD and origin/main
def run_git(cmd):
    p = subprocess.Popen(cmd, shell=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE, cwd=r'c:\opSoft')
    out, err = p.communicate()
    return out.decode('utf-8', errors='ignore')

print("=== GIT DIFF STAT (Local HEAD vs origin/main) ===")
print(run_git("git diff --stat HEAD origin/main"))

print("\n=== COMMIT LOG ON SERVER (origin/main) ===")
print(run_git("git log -n 15 --oneline origin/main"))

# Check specific key files on origin/main using git show origin/main:path
def get_origin_file(path):
    return run_git(f"git show origin/main:{path}")

# Check menu in origin/main
sidebar_origin = get_origin_file("frontend/components/Sidebar.tsx")
print("\n=== ORIGIN/MAIN SIDEBAR ANALYSIS ===")
print(f"Sidebar length: {len(sidebar_origin)} chars")
has_payroll = "payroll" in sidebar_origin.lower() or "เงินเดือน" in sidebar_origin
has_service = "service" in sidebar_origin.lower() or "ศูนย์บริการ" in sidebar_origin or "ระบบบริการ" in sidebar_origin
print(f"Has Payroll on origin: {has_payroll}")
print(f"Has Service on origin: {has_service}")

# Check if origin has 18 systems
import re
sys_matches = re.findall(r'(\d+)\.\s*([^\n\r]+)', sidebar_origin)
print(f"Systems found in origin sidebar: {len(sys_matches)}")
for m in sys_matches[:10]:
    print(f"  {m[0]}. {m[1]}")

