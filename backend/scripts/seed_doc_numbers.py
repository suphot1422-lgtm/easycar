import sys
import os

# Add backend directory and root scripts directory to python path
backend_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, backend_dir)
sys.path.insert(0, "c:/opSoft/backend")

try:
    from scripts.import_legacy_doc_numbers import import_doc_numbers
except ImportError:
    # If run from within scripts folder
    from import_legacy_doc_numbers import import_doc_numbers

if __name__ == "__main__":
    print("Executing document numbers legacy import...")
    import_doc_numbers()
