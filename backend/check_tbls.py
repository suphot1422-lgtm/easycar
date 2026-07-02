import sys
sys.path.insert(0, r'c:\opSoft\backend')
import os
os.chdir(r'c:\opSoft\backend')

from app.database import engine
from sqlalchemy import text

with engine.connect() as conn:
    for tbl in ['BIKCM3', 'BIKOM3', 'BIKAM1', 'BIKYM1', 'BIKAM3']:
        try:
            cnt = conn.execute(text(f'SELECT COUNT(*) FROM iszdta."{tbl}"')).scalar()
            print(f'  {tbl}: {cnt} rows - OK')
        except Exception as e:
            print(f'  {tbl}: ERROR - {str(e)[:100]}')
