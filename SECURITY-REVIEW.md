# Security Review

Date: 2026-10-11

## Findings

| # | Severity | File | Lines | Vulnerability | Confidence |
|---|----------|------|-------|---------------|------------|
| 1 | 🔴 CRITICAL | `backend/app.py` | 197-277 | Unauthenticated streaming chat accepts caller-controlled `user_id` and `conversation_id`, allowing cross-user conversation tampering and insertion of assistant-generated content. | 9/10 |
| 2 | 🟠 HIGH | `backend/app.py` | 321-330 | Unauthenticated personalization export accepts a caller-controlled output directory and can overwrite files at any writable service-account path. | 9/10 |
| 3 | 🟠 HIGH | `backend/api/financial.py` | 147-159 | Unauthenticated category feedback persists global merchant/category rules, enabling categorization-rule poisoning for all users. | 9/10 |
| 4 | 🟠 HIGH | `backend/api/financial.py` | 108-124 | Unauthenticated statement ingestion has no upload-size, content, parser-work, or request-rate limits, enabling resource exhaustion. | 8/10 |
| 5 | 🟡 MEDIUM | `backend/api/chat.py` | 187-209; `backend/database/crud.py` | Message creation accepts unrestricted roles and does not verify that a supplied conversation belongs to the authenticated user, allowing cross-tenant association and conversation-integrity corruption. | 8/10 |
| 6 | 🟡 MEDIUM | `backend/app.py` | 294-315 | Broad exception handlers silently discard user and assistant chat messages when persistence fails while returning a successful stream. | 9/10 |

## Recommended Remediation

1. Require authentication for streaming chat, derive the user identity from the authenticated principal, and verify conversation ownership before reading or writing.
2. Restrict personalization export to authenticated administrative or training roles, remove the client-controlled output path, and enforce canonical-path containment beneath a server-owned directory.
3. Require authenticated feedback, associate feedback with the submitting user, validate pattern input, and review or approve changes before promoting them to global categorization rules.
4. Authenticate statement ingestion, enforce byte-size and parser-work limits, validate file signatures, cap rows/pages, rate-limit requests, and bound expensive categorization/model work.
5. Restrict message roles to an explicit enum and enforce conversation ownership and existence checks before insertion, preferably with database-level invariants.
6. Replace silent exception suppression with structured logging and an explicit persistence-failure policy, such as a failed event, retry, or request failure.

## Review Scope and Validation

The review covered backend authentication, chat and financial APIs, database CRUD paths, statement parsing, categorization, frontend token handling, and related tests. The existing backend test suite reported 81 passing tests during review.

No additional high-confidence findings were reported for JWT decoding, authenticated conversation operations, financial-month ownership filters, password hashing and verification, PDF/CSV parsing and PII masking, or frontend token attachment and local persistence.
