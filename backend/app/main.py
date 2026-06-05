"""
FastAPI main application entry point.
"""
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.config import settings
from app.database import Base, engine, check_db_connection
from app.api.codes import router as codes_router
from app.api.doc_numbers import router as doc_numbers_router
from app.api.products import router as products_router
from app.api.partners import router as partners_router
from app.api.red_plates import router as red_plates_router
from app.api.company_tax import router as company_tax_router
from app.schemas import HealthResponse


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Create tables on startup"""
    Base.metadata.create_all(bind=engine)
    yield


app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    description="OpSoft Accounting & Production System - Backend REST API",
    lifespan=lifespan,
)

# CORS - allow Next.js frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Routers
app.include_router(codes_router, prefix="/api/v1")
app.include_router(doc_numbers_router, prefix="/api/v1")
app.include_router(products_router, prefix="/api/v1")
app.include_router(partners_router, prefix="/api/v1")
app.include_router(red_plates_router, prefix="/api/v1")
app.include_router(company_tax_router, prefix="/api/v1")



@app.get("/health", response_model=HealthResponse, tags=["System"])
def health_check():
    """Health check endpoint"""
    return HealthResponse(
        status="ok",
        db_connected=check_db_connection(),
        version=settings.APP_VERSION,
    )


@app.get("/", tags=["System"])
def root():
    return {
        "app": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "docs": "/docs",
        "health": "/health",
    }
