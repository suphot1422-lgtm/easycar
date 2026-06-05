"""
Automated Database Schema Review Script.
Analyzes SQLAlchemy models against best practices to detect:
1. Missing indexes on foreign keys (critical for JOIN performance).
2. AS400 legacy fields (FILLER, TEMP, dummy columns).
3. Circular dependencies in relationships/foreign keys.
4. Missing primary keys.
5. Large VARCHAR or unconstrained columns.
"""
import sys
import os
from collections import defaultdict

# Add parent directory to path to load app modules
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from sqlalchemy import inspect
from app.database import engine, Base
# Import all models to ensure they are registered with Base.metadata
from app.models import (
    SetupCode,
    MainCodeCategory,
    SetupDocumentNumber,
    SetupProduct,
    SetupVendor,
    SetupCustomer,
    SetupRedPlate
)


def review_schema():
    print("=========================================================")
    print("           OP_SOFT DATABASE SCHEMA REVIEW TOOL           ")
    print("=========================================================")
    
    metadata = Base.metadata
    tables = metadata.tables
    
    print(f"Total defined tables in SQLAlchemy: {len(tables)}\n")
    
    warnings_count = 0
    recommendations = []
    
    # 1. Inspect tables & columns
    for table_name, table in tables.items():
        print(f"Auditing Table: '{table_name}'")
        
        # Track primary keys
        pks = [c.name for c in table.primary_key.columns]
        if not pks:
            print(f"  [WARNING] Table '{table_name}' has NO primary key defined.")
            warnings_count += 1
            recommendations.append(f"Add a primary key to table '{table_name}'.")
        else:
            print(f"  - Primary Key: {', '.join(pks)}")
            
        # 2. Check for missing indexes on Foreign Keys
        # Collect existing index column sets
        indexed_columns = set()
        for idx in table.indexes:
            for col in idx.columns:
                indexed_columns.add(col.name)
        # Also primary keys are implicitly indexed
        for pk in pks:
            indexed_columns.add(pk)
            
        for fk in table.foreign_keys:
            fk_col_name = fk.parent.name
            target_table = fk.column.table.name
            target_col = fk.column.name
            print(f"  - Foreign Key: {fk_col_name} -> {target_table}({target_col})")
            
            if fk_col_name not in indexed_columns:
                print(f"  [WARNING] Foreign Key '{fk_col_name}' on table '{table_name}' is NOT indexed.")
                warnings_count += 1
                recommendations.append(
                    f"Create an index on foreign key column '{table_name}.{fk_col_name}' to optimize JOINs and referential checks."
                )

        # 3. Check for legacy FILLER/unused columns from AS400
        suspicious_keywords = ["filler", "temp", "dummy", "unused", "va1", "va2", "dt1", "dt2"]
        for col in table.columns:
            col_name_lower = col.name.lower()
            
            # Check for filler/temp words
            for kw in suspicious_keywords[:4]:
                if kw in col_name_lower:
                    print(f"  [NOTE] Legacy column name detected: '{table_name}.{col.name}'")
                    recommendations.append(
                        f"Verify if legacy column '{table_name}.{col.name}' is still in use. Prune if unused."
                    )
            
            # Check generic context value columns (e.g. value1, value2)
            if col_name_lower in ["value1", "value2", "date1", "date2", "account1", "account2"]:
                print(f"  [NOTE] Generic context column detected: '{table_name}.{col.name}'")
                recommendations.append(
                    f"Consider renaming generic column '{table_name}.{col.name}' to a domain-specific name (e.g. 'withholding_tax_percent')."
                )
                
            # Check large Varchar columns
            from sqlalchemy.sql.sqltypes import String
            if isinstance(col.type, String) and getattr(col.type, "length", None) is None:
                print(f"  [WARNING] Unconstrained String/VARCHAR column: '{table_name}.{col.name}'")
                warnings_count += 1
                recommendations.append(
                    f"Define a length limit for string column '{table_name}.{col.name}' to prevent memory exhaustion / Denial of Service."
                )
                
        print()

    # 4. Check for Circular Dependencies
    # Simple dependency graph construction
    adjacency = defaultdict(list)
    for table_name, table in tables.items():
        for fk in table.foreign_keys:
            target_table = fk.column.table.name
            if target_table != table_name:  # ignore self-referential
                adjacency[table_name].append(target_table)
                
    # Detect cycles (DFS)
    visited = {}
    path = []
    cycles = []
    
    def dfs(node):
        visited[node] = 1 # visiting
        path.append(node)
        for neighbor in adjacency[node]:
            if visited.get(neighbor, 0) == 1:
                # Cycle detected
                cycle_start = path.index(neighbor)
                cycles.append(path[cycle_start:] + [neighbor])
            elif visited.get(neighbor, 0) == 0:
                dfs(neighbor)
        path.pop()
        visited[node] = 2 # visited

    for node in list(tables.keys()):
        if visited.get(node, 0) == 0:
            dfs(node)
            
    if cycles:
        print("=========================================================")
        print("          [ALERT] CIRCULAR DEPENDENCIES FOUND            ")
        print("=========================================================")
        for c in cycles:
            print(f"  Cycle: {' -> '.join(c)}")
            warnings_count += 1
            recommendations.append(
                f"Break circular dependency cycle: {' -> '.join(c)} by introducing a junction table or making a foreign key nullable/optional."
            )
        print()
    else:
        print("No circular dependencies detected between tables.\n")

    # Final summary
    print("=========================================================")
    print("                     AUDIT SUMMARY                       ")
    print("=========================================================")
    print(f"Total Warnings/Notes Flagged: {warnings_count}")
    print(f"Total Recommendations Generated: {len(recommendations)}")
    print("---------------------------------------------------------")
    for i, rec in enumerate(recommendations, 1):
        print(f"{i}. {rec}")
    print("=========================================================")


if __name__ == "__main__":
    review_schema()
