"""
Idempotent PostgreSQL index builder for iszdta schema tables.
Each statement runs in its own transaction so a missing table/column never aborts startup.
"""
import logging
from sqlalchemy import text
from sqlalchemy.engine import Engine

logger = logging.getLogger("opensoft.indexes")

INDEX_DDLS = [
    'CREATE INDEX IF NOT EXISTS ix_iszdta_bikmas_epnmas ON iszdta."BIKMAS" ("EPNMAS")',
    'CREATE INDEX IF NOT EXISTS ix_iszdta_bikmas_lookup ON iszdta."BIKMAS" (TRIM("CMPMAS"), TRIM("DIVMAS"), TRIM("ETYMAS"), "EPNMAS")',
    'CREATE INDEX IF NOT EXISTS ix_iszdta_bikot5_list ON iszdta."BIKOT5" ("SEQOT5", "ODTOT5" DESC, "ORDOT5" DESC)',
    'CREATE INDEX IF NOT EXISTS ix_iszdta_bikot5_key ON iszdta."BIKOT5" ("YAROT5", TRIM("CMPOT5"), TRIM("BRNOT5"), "ORDOT5", "SEQOT5")',
    'CREATE INDEX IF NOT EXISTS ix_iszdta_bikom5_list ON iszdta."BIKOM5" ("SEQOM5", "ODTOM5" DESC, "ORDOM5" DESC)',
    'CREATE INDEX IF NOT EXISTS ix_iszdta_bikom5_key ON iszdta."BIKOM5" ("YAROM5", TRIM("CMPOM5"), TRIM("BRNOM5"), "ORDOM5", "SEQOM5")',
    'CREATE INDEX IF NOT EXISTS ix_iszdta_bikrt4_list ON iszdta."BIKRT4" ("DCDRT4", "IDTRT4" DESC, "DNORT4" DESC)',
    'CREATE INDEX IF NOT EXISTS ix_iszdta_bikrt4_cno ON iszdta."BIKRT4" (TRIM("CNORT4"))',
    'CREATE INDEX IF NOT EXISTS ix_iszdta_bikam4_dno ON iszdta."BIKAM4" ("DNOAM4")',
    'CREATE INDEX IF NOT EXISTS ix_iszdta_bikdc1_frm ON iszdta."BIKDC1" (TRIM("FRMDC1"))',
    'CREATE INDEX IF NOT EXISTS ix_iszdta_bikcm1_cno ON iszdta."BIKCM1" (TRIM("CNOCM1"))',
    'CREATE INDEX IF NOT EXISTS ix_iszdta_bikpm1_itn ON iszdta."BIKPM1" (TRIM("ITNPM1"))',
    'CREATE INDEX IF NOT EXISTS ix_iszdta_paymas_epn ON iszdta."PAYMAS" ("MASEPN")',
    'CREATE INDEX IF NOT EXISTS ix_iszdta_bikeci_epn ON iszdta."BIKECI" ("EPNECI")',
    'CREATE INDEX IF NOT EXISTS ix_iszdta_bikexp_key ON iszdta."BIKEXP" ("YAREXP", "ORDEXP")',
    'CREATE INDEX IF NOT EXISTS ix_iszdta_biknar_key ON iszdta."BIKNAR" ("YARNAR", "ORDNAR")',
    'CREATE INDEX IF NOT EXISTS ix_iszdta_gskac1_cmp ON iszdta."GSKAC1" (TRIM("CMPAC1"), "AGPAC1", "ASGAC1", "ATPAC1", "ARNAC1")',
    'CREATE INDEX IF NOT EXISTS ix_iszdta_gskgt1_doc ON iszdta."GSKGT1" ("YARGT1", "DCDGT1", "DNOGT1")',
]

ANALYZE_TABLES = [
    'iszdta."BIKMAS"',
    'iszdta."BIKOT5"',
    'iszdta."BIKOM5"',
    'iszdta."BIKRT4"',
    'iszdta."BIKAM4"',
]


def ensure_iszdta_indexes(engine: Engine) -> int:
    """Create missing performance indexes on iszdta schema and analyze hot tables."""
    ok = 0
    for ddl in INDEX_DDLS:
        try:
            with engine.begin() as conn:
                conn.execute(text(ddl))
            ok += 1
        except Exception as exc:
            logger.warning("Skipping index DDL (%s): %s", ddl, exc)

    for tbl in ANALYZE_TABLES:
        try:
            with engine.begin() as conn:
                conn.execute(text(f"ANALYZE {tbl}"))
        except Exception as exc:
            logger.warning("Skipping ANALYZE %s: %s", tbl, exc)

    logger.info("ensure_iszdta_indexes finished: %d/%d indexes ready", ok, len(INDEX_DDLS))
    return ok
