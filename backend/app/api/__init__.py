"""
API package init - include all routers
"""
from app.api.legacy.codes import router as codes_router

__all__ = ["codes_router"]
