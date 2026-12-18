import pytest
import os
import uuid
from pathlib import Path
from httpx import AsyncClient
from unittest.mock import patch

from config import settings
from cli.export_training import export_user_training_data

pytestmark = pytest.mark.asyncio


async def test_all_financial_endpoints_require_auth(async_client: AsyncClient):
    """Every endpoint performing financial compute, chat, or ingestion returns 401 without Bearer token."""
    sample_month = [{
        "month": "2024-01",
        "active_income": 100000,
        "passive_income": 5000,
        "credit_score": 750,
        "loans_outstanding": 0,
        "emi_monthly": 0,
        "miscellaneous_charges": 0,
        "money_spent": 30000,
    }]

    # 1. /twin/profile
    r1 = await async_client.post("/twin/profile", json={"months": sample_month, "question": "test"})
    assert r1.status_code == 401

    # 2. /agents/collaborate
    r2 = await async_client.post("/agents/collaborate", json={"months": sample_month, "question": "test"})
    assert r2.status_code == 401

    # 3. /forecast/scenario
    r3 = await async_client.post("/forecast/scenario", json={"months": sample_month, "model": "xgboost", "scenario": "baseline"})
    assert r3.status_code == 401

    # 4. /chat
    r4 = await async_client.post("/chat", json={"question": "test", "months": sample_month})
    assert r4.status_code == 401

    # 5. /chat/stream
    r5 = await async_client.post("/chat/stream", json={"question": "test", "months": sample_month})
    assert r5.status_code == 401

    # 6. /chat/suggested-prompts
    r6 = await async_client.post("/chat/suggested-prompts", json=sample_month)
    assert r6.status_code == 401

    # 7. /financial/ingest
    r7 = await async_client.post("/financial/ingest", files={"file": ("test.csv", b"Date,Narration,Amount\n2024-01-01,Test,100", "text/csv")})
    assert r7.status_code == 401

    # 8. /financial/categorize/feedback
    r8 = await async_client.post("/financial/categorize/feedback", json={"merchant": "SHOP", "category": "money_spent"})
    assert r8.status_code == 401


async def test_chat_stream_rejects_cross_user_conversation(user_a: dict, user_b: dict, async_client: AsyncClient):
    """User B cannot stream messages into User A's conversation."""
    # User A creates a conversation
    c_resp = await async_client.post(
        "/chat/conversations",
        json={"title": "Private Chat User A"},
        headers=user_a["headers"],
    )
    assert c_resp.status_code == 200
    conv_id = c_resp.json()["id"]

    # User B attempts to stream into User A's conversation
    payload = {
        "question": "Can I hack into this?",
        "months": [],
        "conversation_id": conv_id,
    }
    hack_resp = await async_client.post("/chat/stream", json=payload, headers=user_b["headers"])
    assert hack_resp.status_code == 404
    assert "not owned" in hack_resp.json()["detail"].lower() or "not found" in hack_resp.json()["detail"].lower()


async def test_chat_stream_forged_user_id_ignored(user_a: dict, user_b: dict, async_client: AsyncClient):
    """Providing a forged user_id in /chat/stream payload is ignored; identity is strictly derived from token."""
    payload = {
        "question": "Checking my net surplus for retirement",
        "months": [{
            "month": "2024-01",
            "active_income": 100000,
            "passive_income": 0,
            "credit_score": 750,
            "loans_outstanding": 0,
            "emi_monthly": 0,
            "miscellaneous_charges": 0,
            "money_spent": 40000,
        }],
        "user_id": str(user_b["id"]),  # Forged identity attempt
    }
    resp = await async_client.post("/chat/stream", json=payload, headers=user_a["headers"])
    assert resp.status_code == 200

    # Verify messages belong to User A, not User B
    msgs_a = await async_client.get("/chat/messages", headers=user_a["headers"])
    assert msgs_a.status_code == 200
    assert any("net surplus" in m["content"] for m in msgs_a.json())

    msgs_b = await async_client.get("/chat/messages", headers=user_b["headers"])
    assert msgs_b.status_code == 200
    assert not any("net surplus" in m["content"] for m in msgs_b.json())


async def test_chat_message_role_whitelist(user_a: dict, async_client: AsyncClient):
    """Only 'user' and 'assistant' roles are permitted when creating messages."""
    for invalid_role in ["system", "admin", "moderator", "root", ""]:
        resp = await async_client.post(
            "/chat/messages",
            json={"role": invalid_role, "content": "Hello"},
            headers=user_a["headers"],
        )
        assert resp.status_code == 422

    for valid_role in ["user", "assistant"]:
        resp = await async_client.post(
            "/chat/messages",
            json={"role": valid_role, "content": f"Valid {valid_role} message"},
            headers=user_a["headers"],
        )
        assert resp.status_code == 200
        assert resp.json()["role"] == valid_role


async def test_chat_message_rejects_cross_user_conversation(user_a: dict, user_b: dict, async_client: AsyncClient):
    """User B cannot write a message into User A's conversation."""
    c_resp = await async_client.post(
        "/chat/conversations",
        json={"title": "A's Private Chat"},
        headers=user_a["headers"],
    )
    assert c_resp.status_code == 200
    conv_id = c_resp.json()["id"]

    msg_resp = await async_client.post(
        "/chat/messages",
        json={"role": "user", "content": "Intrusion", "conversation_id": conv_id},
        headers=user_b["headers"],
    )
    assert msg_resp.status_code == 404


async def test_chat_persistence_failure_event(user_a: dict, async_client: AsyncClient):
    """When DB persistence fails after stream completes, an SSE error event is emitted."""
    payload = {
        "question": "What is my emergency fund status?",
        "months": [],
    }

    # Simulate DB persistence error when saving the assistant message
    with patch("app.save_chat_message", side_effect=[None, RuntimeError("Simulated DB Disk Failure")]):
        resp = await async_client.post("/chat/stream", json=payload, headers=user_a["headers"])
        assert resp.status_code == 200
        body = resp.text
        assert '{"type": "error"' in body
        assert "can_retry" in body


async def test_chat_user_persistence_failure_raises_500(user_a: dict, async_client: AsyncClient):
    """When DB persistence fails for the initial user message, an explicit 500 error is returned rather than silently failing."""
    payload = {
        "question": "What is my emergency fund status?",
        "months": [],
    }

    # Simulate DB persistence error when saving the initial user message
    with patch("app.save_chat_message", side_effect=RuntimeError("Simulated Disk Failure")):
        resp = await async_client.post("/chat/stream", json=payload, headers=user_a["headers"])
        assert resp.status_code == 500
        assert "failed to persist" in resp.json()["detail"].lower()


async def test_upload_missing_auth(async_client: AsyncClient):
    """Upload without Authorization header is rejected with 401."""
    files = {"file": ("statement.csv", b"Date,Narration,Amount\n2024-01-01,Test,100", "text/csv")}
    resp = await async_client.post("/financial/ingest", files=files)
    assert resp.status_code == 401


async def test_upload_oversized_file(user_a: dict, async_client: AsyncClient):
    """File exceeding settings.max_upload_size_bytes is rejected with 413."""
    oversized_data = b"0" * (settings.max_upload_size_bytes + 1024)
    files = {"file": ("huge_statement.csv", oversized_data, "text/csv")}
    resp = await async_client.post("/financial/ingest", files=files, headers=user_a["headers"])
    assert resp.status_code == 413


async def test_upload_signature_mismatch(user_a: dict, async_client: AsyncClient):
    """Fake PDF or binary file is rejected with 400 Bad Request."""
    # 1. Fake PDF (not starting with %PDF-)
    fake_pdf = b"This is just plain text masquerading as a PDF document."
    files = {"file": ("statement.pdf", fake_pdf, "application/pdf")}
    resp = await async_client.post("/financial/ingest", files=files, headers=user_a["headers"])
    assert resp.status_code == 400
    assert "signature" in resp.json()["detail"].lower()

    # 2. Binary content in CSV (null bytes)
    binary_csv = b"Date,Narration,Amount\n2024-01-01,Malformed\x00Binary,500\n"
    files2 = {"file": ("statement.csv", binary_csv, "text/csv")}
    resp2 = await async_client.post("/financial/ingest", files=files2, headers=user_a["headers"])
    assert resp2.status_code == 400
    assert "null bytes" in resp2.json()["detail"].lower() or "binary" in resp2.json()["detail"].lower()

    # 3. Disallowed extension
    files3 = {"file": ("malicious.exe", b"MZ\x90\x00", "application/octet-stream")}
    resp3 = await async_client.post("/financial/ingest", files=files3, headers=user_a["headers"])
    assert resp3.status_code == 400


async def test_upload_malformed_files(user_a: dict, async_client: AsyncClient):
    """Corrupted PDF and malformed non-financial CSV are rejected with 400 Bad Request."""
    # 1. Corrupted PDF that starts with %PDF- header but contains unparseable binary garbage
    corrupt_pdf = b"%PDF-1.4\n%MalformedGarbageDataNoObjectsTrailer\n"
    files_pdf = {"file": ("corrupt.pdf", corrupt_pdf, "application/pdf")}
    resp_pdf = await async_client.post("/financial/ingest", files=files_pdf, headers=user_a["headers"])
    assert resp_pdf.status_code == 400

    # 2. Malformed CSV containing random text without any financial transactions
    nonsense_csv = b"Hello world\nThis is just a random notes file with no transaction records.\nFooter notes\n"
    files_csv = {"file": ("notes.csv", nonsense_csv, "text/csv")}
    resp_csv = await async_client.post("/financial/ingest", files=files_csv, headers=user_a["headers"])
    assert resp_csv.status_code == 400
    assert "no valid financial transactions" in resp_csv.json()["detail"].lower() or "failed" in resp_csv.json()["detail"].lower()


async def test_upload_page_row_limits(user_a: dict, async_client: AsyncClient):
    """Excessive CSV row count exceeding settings.max_upload_csv_rows is rejected with 400."""
    csv_header = "Date,Narration,Type,Amount\n"
    excessive_csv = csv_header + ("2024-05-01,UPI/SWIGGY/123,debit,500\n" * (settings.max_upload_csv_rows + 5))
    files = {"file": ("huge_statement.csv", excessive_csv.encode("utf-8"), "text/csv")}
    resp = await async_client.post("/financial/ingest", files=files, headers=user_a["headers"])
    assert resp.status_code == 400
    assert "row limit" in resp.json()["detail"].lower()


async def test_upload_rate_limiting(async_client: AsyncClient):
    """More than allowed uploads per minute triggers 429 Too Many Requests."""
    # Register fresh user for rate limit testing
    email = f"rate_limit_{uuid.uuid4().hex[:6]}@example.com"
    pwd = "RateLimitPassword1!"
    reg_resp = await async_client.post("/auth/register", json={"email": email, "name": "Rate User", "password": pwd})
    headers = {"Authorization": f"Bearer {reg_resp.json()['access_token']}"}

    valid_csv = b"Date,Narration,Type,Amount\n2024-05-01,UPI/SWIGGY/FOOD,debit,150\n"
    files = {"file": ("test.csv", valid_csv, "text/csv")}

    limit = settings.upload_rate_limit_per_minute
    for _ in range(limit):
        r = await async_client.post("/financial/ingest", files=files, headers=headers)
        assert r.status_code == 200

    # The (limit + 1)-th request must fail with 429
    r_exceeded = await async_client.post("/financial/ingest", files=files, headers=headers)
    assert r_exceeded.status_code == 429
    assert "rate limit exceeded" in r_exceeded.json()["detail"].lower()


async def test_category_feedback_user_isolation(user_a: dict, user_b: dict, async_client: AsyncClient):
    """User A's category feedback does not affect User B's categorization."""
    mystery_merchant = f"MYSTERY_STORE_{uuid.uuid4().hex[:6].upper()}"

    # User A corrects category to active_income
    fb_resp = await async_client.post(
        "/financial/categorize/feedback",
        json={"merchant": mystery_merchant, "category": "active_income", "subcategory": "Consulting Salary"},
        headers=user_a["headers"],
    )
    assert fb_resp.status_code == 200

    csv_content = f"Date,Narration,Type,Amount\n2024-05-01,UPI/{mystery_merchant}/1234,credit,50000\n".encode("utf-8")

    # User A ingests -> Should be active_income
    r_a = await async_client.post(
        "/financial/ingest",
        files={"file": ("stmt.csv", csv_content, "text/csv")},
        headers=user_a["headers"],
    )
    assert r_a.status_code == 200
    txns_a = r_a.json()["transactions"]
    assert len(txns_a) == 1
    assert txns_a[0]["category"] == "active_income"

    # User B ingests the identical statement -> Should NOT be active_income (falls back to default heuristics/other)
    # Since narration has no salary keywords, heuristic for credit >= 25k is 'active_income' with 'Unclassified Credit' or generic
    # Let's test with a debit transaction so default is money_spent
    debit_merchant = f"SPECIAL_CAFE_{uuid.uuid4().hex[:6].upper()}"
    await async_client.post(
        "/financial/categorize/feedback",
        json={"merchant": debit_merchant, "category": "investment", "subcategory": "Gold Purchase"},
        headers=user_a["headers"],
    )

    debit_csv = f"Date,Narration,Type,Amount\n2024-05-02,UPI/{debit_merchant}/999,debit,1500\n".encode("utf-8")

    # User A -> investment
    r_a_debit = await async_client.post(
        "/financial/ingest",
        files={"file": ("stmt_a.csv", debit_csv, "text/csv")},
        headers=user_a["headers"],
    )
    assert r_a_debit.status_code == 200
    assert r_a_debit.json()["transactions"][0]["category"] == "investment"

    # User B -> money_spent (default), definitely NOT investment!
    r_b_debit = await async_client.post(
        "/financial/ingest",
        files={"file": ("stmt_b.csv", debit_csv, "text/csv")},
        headers=user_b["headers"],
    )
    assert r_b_debit.status_code == 200
    assert r_b_debit.json()["transactions"][0]["category"] == "money_spent"


async def test_personalization_export_route_404(async_client: AsyncClient):
    """The HTTP endpoint /training/personalization-export is completely removed and returns 404."""
    resp = await async_client.post("/training/personalization-export", json={"months": []})
    assert resp.status_code == 404


async def test_export_cli_directory_containment(user_a: dict):
    """The export CLI rejects directory traversal and confines files strictly to export_dir."""
    # 1. Directory traversal attempt
    with pytest.raises(ValueError, match="forbidden|outside"):
        await export_user_training_data(str(user_a["id"]), filename="../../traversal_attack.jsonl")

    # 2. Valid export within export directory
    safe_filename = f"user_{uuid.uuid4().hex[:6]}_export.jsonl"
    out_path = await export_user_training_data(str(user_a["id"]), filename=safe_filename)
    assert os.path.exists(out_path)
    assert Path(out_path).resolve().is_relative_to(Path(settings.export_dir).resolve())


async def test_authenticated_end_to_end_journey(async_client: AsyncClient):
    """Full authenticated flow: register -> save records -> ingest statement -> stream chat -> reload conversation."""
    email = f"e2e_{uuid.uuid4().hex[:8]}@example.com"
    pwd = "E2EPassword123!"
    reg_resp = await async_client.post("/auth/register", json={"email": email, "name": "E2E User", "password": pwd})
    assert reg_resp.status_code == 200
    headers = {"Authorization": f"Bearer {reg_resp.json()['access_token']}"}

    # 1. Save monthly record
    month_resp = await async_client.post("/financial/months", json={
        "month": "2024-05",
        "active_income": 120000,
        "passive_income": 5000,
        "credit_score": 780,
        "loans_outstanding": 200000,
        "emi_monthly": 15000,
        "miscellaneous_charges": 1000,
        "money_spent": 35000,
    }, headers=headers)
    assert month_resp.status_code == 200

    # 2. Ingest statement
    csv_bytes = b"Date,Narration,Type,Amount\n2024-05-01,ACH/INFOSYS LTD/SALARY,credit,120000\n2024-05-02,NACH/HDFC LOAN/EMI,debit,15000\n"
    ingest_resp = await async_client.post(
        "/financial/ingest",
        files={"file": ("statement.csv", csv_bytes, "text/csv")},
        headers=headers,
    )
    assert ingest_resp.status_code == 200
    assert ingest_resp.json()["transaction_count"] == 2

    # 3. Stream chat
    stream_resp = await async_client.post("/chat/stream", json={
        "question": "Can I afford a ₹15,000 monthly SIP?",
        "months": [month_resp.json()],
    }, headers=headers)
    assert stream_resp.status_code == 200
    assert "data: " in stream_resp.text

    # 4. List user conversations and reload messages
    convs_resp = await async_client.get("/chat/conversations", headers=headers)
    assert convs_resp.status_code == 200
    convs = convs_resp.json()
    assert len(convs) >= 1
    conv_id = convs[0]["id"]

    msgs_resp = await async_client.get(f"/chat/conversations/{conv_id}/messages", headers=headers)
    assert msgs_resp.status_code == 200
    msgs = msgs_resp.json()
    assert len(msgs) == 2, f"Expected exactly 2 messages (1 user, 1 assistant) without duplicates, found {len(msgs)}"
    assert msgs[0]["role"] == "user"
    assert msgs[0]["content"] == "Can I afford a ₹15,000 monthly SIP?"
    assert msgs[1]["role"] == "assistant"
    assert len(msgs[1]["content"]) > 0
