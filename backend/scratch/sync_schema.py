import sys
sys.path.insert(0, '/app')
from app.database import engine, Base
import app.models
from sqlalchemy import text
from sqlalchemy.engine import reflection
from sqlalchemy.schema import CreateColumn
from sqlalchemy.dialects import postgresql

inspector = reflection.Inspector.from_engine(engine)
with engine.begin() as conn:
    for table_name, table in Base.metadata.tables.items():
        schema = table.schema or 'public'
        if not inspector.has_table(table.name, schema=schema):
            continue
        db_cols = {c['name'].upper() for c in inspector.get_columns(table.name, schema=schema)}
        for col in table.columns:
            if col.name.upper() not in db_cols:
                col_spec = str(CreateColumn(col).compile(dialect=postgresql.dialect()))
                col_spec = col_spec.replace('NOT NULL', '')
                sql = f'ALTER TABLE "{schema}"."{table.name}" ADD COLUMN IF NOT EXISTS {col_spec}'
                print(f'Running: {sql}')
                conn.execute(text(sql))
print('Database synchronization complete!')
