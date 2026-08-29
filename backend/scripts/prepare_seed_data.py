import os
import sys
import glob
import shutil

def main():
    src_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "as400", "iszdta"))
    dst_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "app", "seed_data"))
    os.makedirs(dst_dir, exist_ok=True)
    
    csv_files = glob.glob(os.path.join(src_dir, "*.csv"))
    print(f"Source CSV files in {src_dir}: {len(csv_files)}")
    
    copied_count = 0
    for csv_path in csv_files:
        base_name = os.path.splitext(os.path.basename(csv_path))[0].upper()
        # Find schema json
        schema_path = os.path.join(src_dir, f"{base_name}.schema.json")
        if not os.path.exists(schema_path):
            schema_path = os.path.join(src_dir, f"{base_name.lower()}.schema.json")
            
        if os.path.exists(csv_path) and os.path.exists(schema_path):
            # Only copy non-huge files (skip > 10MB to keep docker image lightweight)
            if os.path.getsize(csv_path) < 15 * 1024 * 1024:
                shutil.copy2(csv_path, os.path.join(dst_dir, f"{base_name}.csv"))
                shutil.copy2(schema_path, os.path.join(dst_dir, f"{base_name}.schema.json"))
                copied_count += 1
                
    print(f"Successfully copied {copied_count} table datasets (.csv + .schema.json) to {dst_dir}")

if __name__ == "__main__":
    main()
