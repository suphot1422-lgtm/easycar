"""
Compatibility shim re-exporting split MRP110-MRP140 batch processing services.
"""
from app.api.service_center.mrp110_service import process_mrp110
from app.api.service_center.mrp120_service import process_mrp120
from app.api.service_center.mrp130_service import process_mrp130
from app.api.service_center.mrp140_service import process_mrp140

__all__ = [
    "process_mrp110",
    "process_mrp120",
    "process_mrp130",
    "process_mrp140",
]
