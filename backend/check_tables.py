from app.database import engine
from sqlalchemy import text

with engine.connect() as conn:
    result = conn.execute(text(
        "SELECT table_name FROM information_schema.tables WHERE table_schema='public' ORDER BY table_name"
    ))
    tables = [r[0] for r in result]
    print("=== Tables in public schema ===")
    for t in tables:
        print(f"  {t}")
    print(f"\nTotal: {len(tables)} tables")
    
    # Check if setup_document_numbers exists
    if 'setup_document_numbers' in tables:
        cnt = conn.execute(text("SELECT COUNT(*) FROM setup_document_numbers")).scalar()
        print(f"\nsetup_document_numbers rows: {cnt}")
    else:
        print("\n❌ setup_document_numbers NOT FOUND!")
