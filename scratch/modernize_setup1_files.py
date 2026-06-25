import os
import re

files_to_modernize = [
    "ssm170", "ssm180", "ssm200", "ssm210", "ssm220", "ssm230", "ssm250"
]

base_dir = "c:/opSoft/frontend/app/(dashboard)/setup1"

def update_file(folder):
    filepath = os.path.join(base_dir, folder, "page.tsx")
    if not os.path.exists(filepath):
        print(f"File {filepath} not found.")
        return
        
    print(f"Processing: {filepath}")
    with open(filepath, "r", encoding="utf-8") as f:
        content = f.read()

    # 1. Add useRouter import if not present
    if "useRouter" not in content:
        content = re.sub(
            r'import\s+\{\s*useState,\s*useEffect,\s*useCallback\s*\}\s*from\s*"react"',
            'import { useState, useEffect, useCallback } from "react"\nimport { useRouter } from "next/navigation"',
            content
        )

    # 2. Inside export default function SSMXXXPage()
    # Add const router = useRouter() and selected state
    model_name = {
        "ssm170": "OpeningInventory",
        "ssm180": "FrameNumber",
        "ssm200": "ArOutstanding",
        "ssm210": "ArPayment",
        "ssm220": "ApOutstanding",
        "ssm230": "ApPayment",
        "ssm250": "InputTax"
    }[folder]

    # Find the function declaration
    func_decl = re.search(r'export\s+default\s+function\s+SSM\d+Page\s*\(\)\s*\{', content)
    if func_decl:
        decl_str = func_decl.group(0)
        selected_state_code = f"""
  const router = useRouter()
  const [selected, setSelected] = useState<{model_name} | null>(null)"""
        
        if "const router = useRouter()" not in content:
            content = content.replace(decl_str, decl_str + selected_state_code)

    # 3. Add keyboard shortcuts useEffect hook before "const totalPages = " or "const handleSave = "
    # Let's find a good spot to insert keyboard shortcuts hook
    # We can inject it after "useEffect(() => { fetchData() }, [fetchData])" or similar
    hook_to_inject = f"""
  // Keyboard Shortcuts Listener (F1, F3, F5, F12)
  useEffect(() => {{
    const handleKeyDown = (e: KeyboardEvent) => {{
      if (e.key === "F1") {{
        e.preventDefault()
        openAdd()
      }} else if (e.key === "F3") {{
        e.preventDefault()
        router.push("/setup1")
      }} else if (e.key === "F5") {{
        e.preventDefault()
        if (selected) {{
          openEdit(selected)
        }} else {{
          fetchData()
        }}
      }} else if (e.key === "F12") {{
        e.preventDefault()
        setDialogOpen(false)
      }}
    }}
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }}, [selected, router, fetchData])
"""

    if "Keyboard Shortcuts Listener" not in content:
        # Insert after useEffect(() => { fetchData() }, [fetchData])
        pattern = r'useEffect\(\(\)\s*=>\s*\{\s*fetchData\(\)\s*\}\s*,\s*\[fetchData\]\)'
        if re.search(pattern, content):
            content = re.sub(pattern, lambda m: m.group(0) + hook_to_inject, content)
        else:
            # Fallback: insert after useEffect(() => { load() }, [load]) or similar
            pattern2 = r'useEffect\(\(\)\s*=>\s*\{\s*fetchData\(\)\s*\}\s*,\s*\[\s*\]\)'
            if re.search(pattern2, content):
                content = re.sub(pattern2, lambda m: m.group(0) + hook_to_inject, content)
            else:
                # Try inserting before totalPages
                content = content.replace("const totalPages", hook_to_inject + "\n  const totalPages")

    # 4. Modify TableRow to support selected highlight & click & double-click
    # We need to find the TableRow map loop and update it
    # We can search for: items.map((t, idx) => ( or items.map((t, i) => (
    # Let's replace the className of TableRow to include selection styles
    
    # 5. Add Bottom Panel with F1=Add, F5=Edit, F3=Exit
    # Let's inspect each file first to see if we can do this safely via script.
    
    with open(filepath, "w", encoding="utf-8") as f:
        f.write(content)
    print(f"Successfully processed {folder}")

for f in files_to_modernize:
    update_file(f)
print("Done!")
