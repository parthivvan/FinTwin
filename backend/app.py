import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI, Depends, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from typing import Optional
import uuid as _uuid

from config import settings
from database import init_db, close_db, get_db_session, save_chat_message, create_conversation, get_conversation, update_conversation_title
from database.models import User
from sqlalchemy.ext.asyncio import AsyncSession
from auth.jwt import get_current_user
from auth.routes import router as auth_router
from api.financial import router as financial_router
from api.chat import router as chat_router
from agents.collaborative_graph import collaborative_system
from core.digital_twin_engine import FinancialDigitalTwinEngine
from core.explainability_engine import ExplainabilityEngine
from core.forecasting_engine import ForecastingScenarioEngine
from core.currency import ensure_inr
from schemas import ChatRequest, FinancialMonth, ScenarioRequest, TwinProfileRequest
from services.model_service import PersonalizedFinanceModelService
from training.dataset_registry import dataset_summary
from core.grounded_chat_handler import build_grounded_response
from starlette.responses import StreamingResponse
from pydantic import BaseModel

logger = logging.getLogger("FinTwin.App")


class ChatStreamRequest(BaseModel):
    question: str
    months: list
    model: str = "xgboost"
    scenario: str = "baseline"
    horizon: int = 12
    conversation_id: Optional[str] = None


@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_db()
    yield
    await close_db()


app = FastAPI(title="FinTwinAI Backend", version="0.1.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

from api.decisions import router as decision_router

app.include_router(decision_router)
app.include_router(auth_router)
app.include_router(financial_router)
app.include_router(chat_router)

twin_engine = FinancialDigitalTwinEngine()
forecasting_engine = ForecastingScenarioEngine()
explainability_engine = ExplainabilityEngine()
model_service = PersonalizedFinanceModelService()


@app.get("/health")
def health_check():
    return {"status": "ok", "service": "FinTwinAI Backend"}


@app.get("/datasets/summary")
def datasets_overview():
    return {"datasets": dataset_summary()}


@app.post("/twin/profile")
def create_financial_twin(
    request: TwinProfileRequest,
    current_user: User = Depends(get_current_user),
):
    result = collaborative_system.run(
        months=request.months,
        user_question=request.question,
        max_rounds=request.max_rounds or 4,
    )

    agents = result["agent_outputs"]
    for agent_data in agents.values():
        if "signal" in agent_data and isinstance(agent_data["signal"], str):
            agent_data["signal"] = ensure_inr(agent_data["signal"])

    return {
        "profile": result["profile"],
        "agents": agents,
        "final_answer": ensure_inr(result["final_answer"]),
        "explainability": result["explanation"],
        "forecast": result["forecast"],
        "collaboration_rounds": result["collaboration_rounds"],
        "collaboration_log": result.get("messages", []),
    }


@app.post("/agents/collaborate")
def run_agents_collaboration(
    request: TwinProfileRequest,
    current_user: User = Depends(get_current_user),
):
    result = collaborative_system.run(
        months=request.months,
        user_question=request.question,
        max_rounds=request.max_rounds or 4,
    )

    agents = result["agent_outputs"]
    for agent_data in agents.values():
        if "signal" in agent_data and isinstance(agent_data["signal"], str):
            agent_data["signal"] = ensure_inr(agent_data["signal"])

    return {
        "agents": agents,
        "final_answer": ensure_inr(result["final_answer"]),
        "profile": result["profile"],
        "forecast": result["forecast"],
        "explainability": result["explanation"],
        "collaboration_rounds": result["collaboration_rounds"],
        "collaboration_log": result.get("messages", []),
    }


@app.post("/forecast/scenario")
def simulate_scenario(
    request: ScenarioRequest,
    current_user: User = Depends(get_current_user),
):
    profile = twin_engine.build_profile(request.months)
    forecast = forecasting_engine.simulate(
        profile=profile,
        months=request.months,
        model=request.model,
        scenario=request.scenario,
        horizon=request.horizon,
    )
    explanation = explainability_engine.explain(profile)

    return {
        "profile": profile,
        "forecast": forecast,
        "explainability": explanation,
    }


@app.post("/chat")
def chat_with_twin(
    request: ChatRequest,
    current_user: User = Depends(get_current_user),
):
    result = collaborative_system.run(
        months=request.months,
        user_question=request.question,
        max_rounds=4,
    )

    fallback_answer = twin_engine.answer_question(
        question=request.question,
        profile=result["profile"],
        forecast=result["forecast"],
        explanation=result["explanation"],
    )
    model_answer = model_service.answer(
        question=request.question,
        profile=result["profile"],
        forecast=result["forecast"],
        explanation=result["explanation"],
        fallback_answer=fallback_answer,
        agent_outputs=list(result["agent_outputs"].values()),
    )

    grounded = build_grounded_response(
        question=request.question,
        profile=result["profile"],
        months=request.months,
        raw_answer=model_answer.get("answer"),
        source=model_answer.get("answer_source", "ensemble"),
    )

    agents = result["agent_outputs"]
    for agent_data in agents.values():
        if "signal" in agent_data and isinstance(agent_data["signal"], str):
            agent_data["signal"] = ensure_inr(agent_data["signal"])

    return {
        "answer": ensure_inr(grounded["answer"]),
        "answer_source": model_answer.get("answer_source", "ensemble"),
        "model_name": model_answer.get("model_name"),
        "verdict": grounded["verdict"],
        "verdict_tone": grounded["verdict_tone"],
        "key_figures": grounded["key_figures"],
        "assumptions": grounded["assumptions"],
        "confidence": grounded["confidence"],
        "math_steps": grounded["math_steps"],
        "viz_payload": grounded["viz_payload"],
        "disclaimer": grounded["disclaimer"],
        "profile": result["profile"],
        "agents": agents,
        "final_answer": ensure_inr(result["final_answer"]),
        "forecast": result["forecast"],
        "explainability": result["explanation"],
        "collaboration_rounds": result["collaboration_rounds"],
        "collaboration_log": result.get("messages", []),
    }


@app.post("/chat/stream")
async def chat_stream_with_twin(
    request: ChatStreamRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db_session),
):
    import asyncio
    import json as _json
    from schemas import FinancialMonth as FMSchema

    months_parsed = []
    for m in request.months:
        if isinstance(m, dict):
            try:
                months_parsed.append(FMSchema(**m))
            except Exception:
                pass
        else:
            months_parsed.append(m)

    from starlette.concurrency import run_in_threadpool
    result = await run_in_threadpool(collaborative_system.run,
        months=months_parsed,
        user_question=request.question,
        max_rounds=4,
    )

    fallback_answer = await run_in_threadpool(twin_engine.answer_question,
        question=request.question,
        profile=result["profile"],
        forecast=result["forecast"],
        explanation=result["explanation"],
    )
    model_answer = await run_in_threadpool(model_service.answer,
        question=request.question,
        profile=result["profile"],
        forecast=result["forecast"],
        explanation=result["explanation"],
        fallback_answer=fallback_answer,
        agent_outputs=list(result["agent_outputs"].values()),
    )

    grounded = build_grounded_response(
        question=request.question,
        profile=result["profile"],
        months=months_parsed,
        raw_answer=model_answer.get("answer"),
        source=model_answer.get("answer_source", "ensemble"),
    )

    agents = result["agent_outputs"]
    for agent_data in agents.values():
        if "signal" in agent_data and isinstance(agent_data["signal"], str):
            agent_data["signal"] = ensure_inr(agent_data["signal"])

    full_answer = ensure_inr(grounded["answer"])

    # Resolve or auto-create conversation for DB persistence with ownership validation
    conv_id = None
    if request.conversation_id:
        try:
            c_uuid = _uuid.UUID(str(request.conversation_id))
        except (ValueError, TypeError):
            raise HTTPException(status_code=400, detail="Invalid conversation ID")
        conv = await get_conversation(db, c_uuid, current_user.id)
        if not conv:
            raise HTTPException(status_code=404, detail="Conversation not found or not owned by user")
        conv_id = conv.id
    else:
        first_words = " ".join(request.question.split()[:6])
        new_conv = await create_conversation(db, current_user.id, title=first_words or "New Chat")
        conv_id = new_conv.id

    try:
        await save_chat_message(db, current_user.id, "user", request.question, conversation_id=conv_id)
        await db.commit()
    except Exception as err:
        logger.error(
            "Failed to persist user chat message to database",
            extra={"user_id": str(current_user.id), "conversation_id": str(conv_id), "error": str(err)},
            exc_info=True,
        )
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to persist chat message to history",
        )

    async def event_generator():
        start_evt = _json.dumps({
            "type": "start",
            "source": model_answer.get("answer_source", "ensemble"),
            "title": "Multi-Agent Consensus",
            "conversation_id": str(conv_id) if conv_id else None,
        })
        yield f"data: {start_evt}\n\n"

        words = full_answer.split(" ")
        for i, word in enumerate(words):
            token = word + (" " if i < len(words) - 1 else "")
            yield f"data: {_json.dumps({'type': 'token', 'token': token})}\n\n"
            await asyncio.sleep(0)

        meta_payload = {
            "type": "metadata",
            "verdict": grounded["verdict"],
            "verdict_tone": grounded["verdict_tone"],
            "key_figures": grounded["key_figures"],
            "assumptions": grounded["assumptions"],
            "confidence": grounded["confidence"],
            "math_steps": grounded["math_steps"],
            "viz_payload": grounded["viz_payload"],
            "disclaimer": grounded["disclaimer"],
            "agents": agents,
            "collaboration_log": result.get("messages", []),
            "collaboration_rounds": result["collaboration_rounds"],
        }
        yield f"data: {_json.dumps(meta_payload)}\n\n"

        # Persist assistant message after stream completes using a fresh session
        try:
            from database import get_db_session
            db_gen = app.dependency_overrides.get(get_db_session, get_db_session)()
            async for session in db_gen:
                metric = (grounded.get("viz_payload") or {}).get("metric")
                await save_chat_message(
                    session,
                    current_user.id,
                    "assistant",
                    full_answer,
                    metric=metric,
                    conversation_id=conv_id,
                )
                first_words = " ".join(request.question.split()[:6])
                await update_conversation_title(session, conv_id, current_user.id, first_words)
                await session.commit()
        except Exception as err:
            logger.error(
                "Failed to persist assistant chat message to database",
                extra={"user_id": str(current_user.id), "conversation_id": str(conv_id), "error": str(err)},
                exc_info=True,
            )
            err_payload = _json.dumps({
                "type": "error",
                "error": "Failed to persist chat message to history",
                "can_retry": True,
            })
            yield f"data: {err_payload}\n\n"
            return
        yield 'data: {"type": "done"}\n\n'

    return StreamingResponse(event_generator(), media_type="text/event-stream")