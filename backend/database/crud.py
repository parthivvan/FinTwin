from sqlalchemy import select, delete
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload
from typing import Optional, List
import uuid
import hashlib
import secrets
import json

from database.models import User, FinancialMonth, ChatMessage, Conversation, CategoryFeedback


def hash_password(password: str) -> str:
    """Hash password using PBKDF2 with SHA-256"""
    salt = secrets.token_bytes(16)
    pwdhash = hashlib.pbkdf2_hmac('sha256', password.encode('utf-8'), salt, 100000)
    return salt.hex() + ':' + pwdhash.hex()


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verify password against hash"""
    try:
        salt_hex, pwdhash_hex = hashed_password.split(':')
        salt = bytes.fromhex(salt_hex)
        pwdhash = bytes.fromhex(pwdhash_hex)
        new_hash = hashlib.pbkdf2_hmac('sha256', plain_password.encode('utf-8'), salt, 100000)
        return secrets.compare_digest(pwdhash, new_hash)
    except Exception:
        return False


async def create_user(db: AsyncSession, email: str, name: str, password: str) -> User:
    user = User(
        email=email,
        name=name,
        password_hash=hash_password(password),
    )
    db.add(user)
    await db.flush()
    await db.refresh(user)
    return user


async def get_user_by_email(db: AsyncSession, email: str) -> Optional[User]:
    result = await db.execute(select(User).where(User.email == email))
    return result.scalar_one_or_none()


async def get_user_by_id(db: AsyncSession, user_id: uuid.UUID) -> Optional[User]:
    result = await db.execute(select(User).where(User.id == user_id))
    return result.scalar_one_or_none()


async def authenticate_user(db: AsyncSession, email: str, password: str) -> Optional[User]:
    user = await get_user_by_email(db, email)
    if not user:
        return None
    if not verify_password(password, user.password_hash):
        return None
    return user


async def add_financial_month(db: AsyncSession, user_id: uuid.UUID, month_data: dict) -> FinancialMonth:
    dialect = db.get_bind().dialect.name
    if dialect == "sqlite":
        from sqlalchemy.dialects.sqlite import insert
    elif dialect == "postgresql":
        from sqlalchemy.dialects.postgresql import insert
    else:
        raise ValueError(f"Unsupported financial ledger database: {dialect}")
    values = dict(month_data)
    if values.get("transactions") is not None:
        values["transactions"] = json.dumps(values["transactions"])
    else:
        values.pop("transactions", None)
    statement = insert(FinancialMonth).values(user_id=user_id, **values)
    updates = {key: getattr(statement.excluded, key) for key in values if key != "month"}
    from datetime import datetime
    updates["updated_at"] = datetime.utcnow()
    statement = statement.on_conflict_do_update(index_elements=["user_id", "month"], set_=updates)
    await db.execute(statement)
    return await db.scalar(select(FinancialMonth).where(
        FinancialMonth.user_id == user_id, FinancialMonth.month == values["month"]
    ).execution_options(populate_existing=True))


async def get_financial_months(db: AsyncSession, user_id: uuid.UUID) -> List[FinancialMonth]:
    result = await db.execute(
        select(FinancialMonth)
        .where(FinancialMonth.user_id == user_id)
        .order_by(FinancialMonth.month.desc())
    )
    return list(result.scalars().all())


async def delete_financial_month(db: AsyncSession, user_id: uuid.UUID, month: str) -> bool:
    result = await db.execute(
        delete(FinancialMonth).where(
            FinancialMonth.user_id == user_id,
            FinancialMonth.month == month
        )
    )
    return result.rowcount > 0


async def create_conversation(
    db: AsyncSession,
    user_id: uuid.UUID,
    title: str = "New Conversation"
) -> Conversation:
    conv = Conversation(user_id=user_id, title=title)
    db.add(conv)
    await db.flush()
    await db.refresh(conv)
    return conv


async def get_user_conversations(db: AsyncSession, user_id: uuid.UUID) -> List[Conversation]:
    result = await db.execute(
        select(Conversation)
        .where(Conversation.user_id == user_id)
        .order_by(Conversation.updated_at.desc())
    )
    return list(result.scalars().all())


async def get_conversation(
    db: AsyncSession,
    conversation_id: uuid.UUID,
    user_id: uuid.UUID
) -> Optional[Conversation]:
    result = await db.execute(
        select(Conversation)
        .where(Conversation.id == conversation_id, Conversation.user_id == user_id)
    )
    return result.scalar_one_or_none()


async def update_conversation_title(
    db: AsyncSession,
    conversation_id: uuid.UUID,
    user_id: uuid.UUID,
    title: str
) -> Optional[Conversation]:
    conv = await get_conversation(db, conversation_id, user_id)
    if conv:
        conv.title = title
        await db.flush()
        await db.refresh(conv)
    return conv


async def delete_conversation(
    db: AsyncSession,
    conversation_id: uuid.UUID,
    user_id: uuid.UUID
) -> bool:
    result = await db.execute(
        delete(Conversation).where(
            Conversation.id == conversation_id,
            Conversation.user_id == user_id
        )
    )
    return result.rowcount > 0


async def save_chat_message(
    db: AsyncSession,
    user_id: uuid.UUID,
    role: str,
    content: str,
    metric: Optional[str] = None,
    title: Optional[str] = None,
    conversation_id: Optional[uuid.UUID] = None
) -> ChatMessage:
    message = ChatMessage(
        user_id=user_id,
        role=role,
        content=content,
        metric=metric,
        title=title,
        conversation_id=conversation_id,
    )
    db.add(message)
    if conversation_id:
        conv = await db.execute(
            select(Conversation).where(Conversation.id == conversation_id, Conversation.user_id == user_id)
        )
        c = conv.scalar_one_or_none()
        if c:
            from datetime import datetime
            c.updated_at = datetime.utcnow()
    await db.flush()
    await db.refresh(message)
    return message


async def get_conversation_messages(
    db: AsyncSession,
    conversation_id: uuid.UUID,
    user_id: uuid.UUID
) -> List[ChatMessage]:
    result = await db.execute(
        select(ChatMessage)
        .where(ChatMessage.conversation_id == conversation_id, ChatMessage.user_id == user_id)
        .order_by(ChatMessage.created_at.asc())
    )
    return list(result.scalars().all())


async def get_chat_history(db: AsyncSession, user_id: uuid.UUID, limit: int = 50) -> List[ChatMessage]:
    result = await db.execute(
        select(ChatMessage)
        .where(ChatMessage.user_id == user_id)
        .order_by(ChatMessage.created_at.desc())
        .limit(limit)
    )
    return list(result.scalars().all())


async def clear_chat_history(db: AsyncSession, user_id: uuid.UUID) -> int:
    result = await db.execute(
        delete(ChatMessage).where(ChatMessage.user_id == user_id)
    )
    return result.rowcount


async def save_category_feedback(
    db: AsyncSession,
    user_id: uuid.UUID,
    merchant_pattern: str,
    category: str,
    subcategory: Optional[str] = None
) -> CategoryFeedback:
    from datetime import datetime
    merchant_pattern_norm = merchant_pattern.strip().lower()
    result = await db.execute(
        select(CategoryFeedback).where(
            CategoryFeedback.user_id == user_id,
            CategoryFeedback.merchant_pattern == merchant_pattern_norm
        )
    )
    existing = result.scalar_one_or_none()
    if existing:
        existing.category = category
        existing.subcategory = subcategory
        existing.updated_at = datetime.utcnow()
        await db.flush()
        await db.refresh(existing)
        return existing
    else:
        feedback = CategoryFeedback(
            user_id=user_id,
            merchant_pattern=merchant_pattern_norm,
            category=category,
            subcategory=subcategory
        )
        db.add(feedback)
        await db.flush()
        await db.refresh(feedback)
        return feedback


async def get_user_category_feedbacks(
    db: AsyncSession,
    user_id: uuid.UUID
) -> List[CategoryFeedback]:
    result = await db.execute(
        select(CategoryFeedback)
        .where(CategoryFeedback.user_id == user_id)
        .order_by(CategoryFeedback.created_at.desc())
    )
    return list(result.scalars().all())
