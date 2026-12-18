from fastapi import APIRouter, Depends, HTTPException, status, UploadFile, File, Form
from sqlalchemy.ext.asyncio import AsyncSession
from pydantic import BaseModel, Field
from typing import List, Optional, Any, Dict
import uuid
import json
from datetime import datetime

import time
import io
from pypdf import PdfReader
from config import settings
from database import (
    get_db_session,
    add_financial_month,
    get_financial_months,
    delete_financial_month,
    save_category_feedback,
    get_user_category_feedbacks,
)
from auth.jwt import get_current_user, get_current_user_optional
from database.models import User, FinancialMonth
from services.bank_statement_parser import bank_statement_parser

router = APIRouter(prefix="/financial", tags=["financial"])

_upload_rate_tracker: Dict[uuid.UUID, List[float]] = {}


class FinancialMonthCreate(BaseModel):
    month: str = Field(..., pattern=r"^\d{4}-(0[1-9]|1[0-2])$")
    active_income: float = Field(default=0, ge=0)
    passive_income: float = Field(default=0, ge=0)
    credit_score: int = Field(default=0, ge=0, le=900)
    loans_outstanding: float = Field(default=0, ge=0)
    emi_monthly: float = Field(default=0, ge=0)
    miscellaneous_charges: float = Field(default=0, ge=0)
    money_spent: float = Field(default=0, ge=0)
    transactions: Optional[List[Dict[str, Any]]] = None


class FinancialMonthResponse(BaseModel):
    id: str
    month: str
    active_income: float
    passive_income: float
    credit_score: int
    loans_outstanding: float
    emi_monthly: float
    miscellaneous_charges: float
    money_spent: float
    transactions: Optional[List[Dict[str, Any]]] = None
    created_at: str
    updated_at: str

    class Config:
        from_attributes = True

    @classmethod
    def from_orm(cls, obj):
        raw_txns = getattr(obj, "transactions", "[]")
        parsed_txns = []
        if isinstance(raw_txns, str):
            try:
                parsed_txns = json.loads(raw_txns)
            except Exception:
                parsed_txns = []
        elif isinstance(raw_txns, list):
            parsed_txns = raw_txns

        return cls(
            id=str(obj.id),
            month=obj.month,
            active_income=float(obj.active_income),
            passive_income=float(obj.passive_income),
            credit_score=obj.credit_score,
            loans_outstanding=float(obj.loans_outstanding),
            emi_monthly=float(obj.emi_monthly),
            miscellaneous_charges=float(obj.miscellaneous_charges),
            money_spent=float(obj.money_spent),
            transactions=parsed_txns,
            created_at=obj.created_at.isoformat() if obj.created_at else "",
            updated_at=obj.updated_at.isoformat() if obj.updated_at else "",
        )


@router.post("/months", response_model=FinancialMonthResponse)
async def create_or_update_month(
    month_data: FinancialMonthCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db_session)
):
    month = await add_financial_month(db, current_user.id, month_data.model_dump())
    response = FinancialMonthResponse.from_orm(month)
    await db.commit()
    return response


@router.post("/months/batch")
async def commit_statement(months: List[FinancialMonthCreate],
                           current_user: User = Depends(get_current_user),
                           db: AsyncSession = Depends(get_db_session)):
    if len(months) > 600 or len({m.month for m in months}) != len(months):
        raise HTTPException(422, "Use at most 600 distinct ledger months")
    for month in sorted(months, key=lambda m: m.month):
        await add_financial_month(db, current_user.id, month.model_dump())
    await db.commit()
    return {"saved": len(months)}


@router.get("/months", response_model=List[FinancialMonthResponse])
async def get_months(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db_session)
):
    months = await get_financial_months(db, current_user.id)
    return [FinancialMonthResponse.from_orm(m) for m in months]


@router.delete("/months/{month}")
async def delete_month(
    month: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db_session)
):
    deleted = await delete_financial_month(db, current_user.id, month)
    if not deleted:
        raise HTTPException(status_code=404, detail="Month not found")
    return {"status": "ok", "message": f"Month {month} deleted"}


# -------------------------------------------------------------
# Bank Statement & UPI Ingestion Endpoints
# -------------------------------------------------------------
@router.post("/ingest")
async def ingest_statement(
    file: UploadFile = File(...),
    password: Optional[str] = Form(None),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db_session),
):
    """Parse and categorize PDF, CSV or Excel statements for review."""
    # 1. Rate limiting
    now = time.time()
    user_timestamps = _upload_rate_tracker.get(current_user.id, [])
    user_timestamps = [t for t in user_timestamps if now - t < 60.0]
    if len(user_timestamps) >= settings.upload_rate_limit_per_minute:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Upload rate limit exceeded. Maximum {settings.upload_rate_limit_per_minute} uploads per minute.",
        )
    user_timestamps.append(now)
    _upload_rate_tracker[current_user.id] = user_timestamps

    # 2. File empty check
    file_bytes = await file.read()
    if not file_bytes:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")

    # 3. File size limit
    if len(file_bytes) > settings.max_upload_size_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"File exceeds maximum allowed size of {settings.max_upload_size_bytes} bytes.",
        )

    # 4. Extension & signature verification
    filename = file.filename or "statement.pdf"
    lower_fname = filename.lower()
    is_pdf = lower_fname.endswith(".pdf")
    is_csv = lower_fname.endswith(".csv") or lower_fname.endswith(".txt")

    if not (is_pdf or is_csv or lower_fname.endswith((".xlsx", ".xls"))):
        raise HTTPException(
            status_code=400,
            detail="Unsupported file extension. Upload .pdf, .csv, .txt, .xlsx or .xls.",
        )

    if is_pdf:
        if not file_bytes.startswith(b"%PDF-"):
            raise HTTPException(status_code=400, detail="File signature does not match PDF format.")
        try:
            pdf_reader = PdfReader(io.BytesIO(file_bytes))
            if not pdf_reader.is_encrypted:
                page_count = len(pdf_reader.pages)
                if page_count > settings.max_upload_pdf_pages:
                    raise HTTPException(
                        status_code=400,
                        detail=f"PDF exceeds maximum page limit of {settings.max_upload_pdf_pages} pages (found {page_count}).",
                    )
            else:
                if password:
                    pdf_reader.decrypt(password)
                    try:
                        page_count = len(pdf_reader.pages)
                        if page_count > settings.max_upload_pdf_pages:
                            raise HTTPException(
                                status_code=400,
                                detail=f"PDF exceeds maximum page limit of {settings.max_upload_pdf_pages} pages (found {page_count}).",
                            )
                    except HTTPException:
                        raise
                    except Exception:
                        pass
        except HTTPException:
            raise
        except Exception as e:
            if b"/Encrypt" not in file_bytes:
                raise HTTPException(status_code=400, detail=f"Invalid or corrupted PDF file: {e}")

    elif is_csv:
        if b"\x00" in file_bytes:
            raise HTTPException(status_code=400, detail="Invalid CSV text file: contains null bytes or binary characters.")
        try:
            text_content = file_bytes.decode("utf-8")
        except UnicodeDecodeError:
            try:
                text_content = file_bytes.decode("latin-1")
            except Exception:
                raise HTTPException(status_code=400, detail="Cannot decode CSV file as text.")
        rows = [r for r in text_content.splitlines() if r.strip()]
        if len(rows) > settings.max_upload_csv_rows:
            raise HTTPException(
                status_code=400,
                detail=f"CSV exceeds maximum row limit of {settings.max_upload_csv_rows} rows (found {len(rows)}).",
            )

    # 5. Load user category feedback rules
    user_feedbacks = await get_user_category_feedbacks(db, current_user.id)
    user_adaptive_rules = {}
    for fb in user_feedbacks:
        user_adaptive_rules[fb.merchant_pattern.strip().upper()] = {
            "category": fb.category,
            "subcategory": fb.subcategory,
            "confidence": 0.99,
            "method": "user_feedback",
        }

    # 6. Parse and aggregate
    result = await bank_statement_parser.ingest_file(
        file_bytes=file_bytes,
        filename=filename,
        password=password,
        user_adaptive_rules=user_adaptive_rules,
    )
    if result.get("status") == "error":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=result.get("message", "Failed to parse uploaded statement."),
        )
    return result


@router.get("/sample-statements/{statement_type}")
async def get_sample_statement(statement_type: str):
    """Returns authentic sample parsed data for HDFC statement or PhonePe UPI export."""
    s_type = statement_type.lower().strip()
    if s_type in ["hdfc", "bank", "pdf"]:
        return bank_statement_parser.get_sample_hdfc_statement()
    elif s_type in ["phonepe", "upi", "csv"]:
        return bank_statement_parser.get_sample_phonepe_csv()
    else:
        raise HTTPException(
            status_code=400,
            detail=f"Unknown statement type '{statement_type}'. Supported types: 'hdfc', 'phonepe'",
        )


class CategoryFeedbackRequest(BaseModel):
    merchant: str = Field(..., min_length=1)
    category: str = Field(..., min_length=1)
    subcategory: Optional[str] = None


@router.post("/categorize/feedback")
async def record_category_feedback(
    payload: CategoryFeedbackRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db_session),
):
    """Registers user category correction into user-scoped database table."""
    fb = await save_category_feedback(
        db=db,
        user_id=current_user.id,
        merchant_pattern=payload.merchant,
        category=payload.category,
        subcategory=payload.subcategory,
    )
    return {
        "status": "success",
        "pattern": fb.merchant_pattern,
        "category": fb.category,
        "subcategory": fb.subcategory,
        "rule": {
            "category": fb.category,
            "subcategory": fb.subcategory,
            "confidence": 0.99,
            "method": "adaptive_user_rule",
        },
    }
