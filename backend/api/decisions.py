"""Immutable, account-owned decision runs and a stateless local preview."""
import hashlib
import json
import uuid

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from starlette.concurrency import run_in_threadpool

from auth.jwt import get_current_user
from core.decision import DecisionInputs, LedgerBasis, evaluate
from database import get_db_session, get_financial_months
from database.models import DecisionRun, User

router = APIRouter(prefix="/decisions", tags=["Decisions"])


class Draft(BaseModel):
    basis: LedgerBasis
    inputs: DecisionInputs


def snapshot(draft):
    basis = draft.basis.model_dump(mode="json")
    revision = hashlib.sha256(json.dumps(basis, sort_keys=True).encode()).hexdigest()
    return dict(basis=basis, inputs=draft.inputs.model_dump(mode="json"), ledger_revision=revision,
                result=evaluate(draft.basis, draft.inputs))


@router.post("/preview")
def preview(draft: Draft):
    return snapshot(draft)


@router.post("")
async def save(draft: Draft, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db_session)):
    records = await get_financial_months(db, user.id)
    if not records:
        raise HTTPException(409, "Save a ledger month before saving a decision")
    latest = records[0]
    observed = LedgerBasis(month=latest.month, income=latest.active_income+latest.passive_income,
                           passive=latest.passive_income, spending=latest.money_spent,
                           fees=latest.miscellaneous_charges, emi=latest.emi_monthly, debt=latest.loans_outstanding)
    if draft.basis != observed:
        raise HTTPException(409, "Ledger changed. Reload the latest month and review the inputs.")
    payload = await run_in_threadpool(snapshot, draft)
    record = DecisionRun(user_id=user.id, payload=json.dumps(payload))
    db.add(record)
    await db.commit()
    return dict(id=str(record.id), **payload)


@router.get("")
async def list_runs(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db_session)):
    records = (await db.execute(select(DecisionRun.id, DecisionRun.created_at)
               .where(DecisionRun.user_id == user.id).order_by(DecisionRun.created_at.desc()))).all()
    return [dict(id=str(key), created_at=date.isoformat()+"Z") for key,date in records]


@router.get("/{run_id}")
async def read_run(run_id: uuid.UUID, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db_session)):
    obj = await db.scalar(select(DecisionRun).where(DecisionRun.id == run_id, DecisionRun.user_id == user.id))
    if obj is None:
        raise HTTPException(404, "Decision unavailable")
    return dict(id=str(obj.id), **json.loads(obj.payload))

