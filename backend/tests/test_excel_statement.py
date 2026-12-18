from datetime import datetime
from io import BytesIO

import msoffcrypto
from msoffcrypto.method import ecma376_agile as agile
import openpyxl
import pytest
import xlwt

from config import settings
from services.bank_statement_parser import bank_statement_parser


def workbook_bytes(book):
    buffer = BytesIO()
    book.save(buffer)
    return buffer.getvalue()


def modern_book():
    book = openpyxl.Workbook()
    sheet = book.active
    sheet.append(["Statement for May"])
    sheet.append(["Date", "Description", "Debit Amount", "Credit Amount"])
    sheet.append([datetime(2025, 5, 1), "Salary", None, 50000])
    sheet.append(["Total", "", None, 50000])
    june = book.create_sheet("June")
    june.append(["Date", "Narration", "Amount", "Dr/Cr"])
    june.append(["02/06/2025", "SWIGGY", 125.50, "DR"])
    book.copy_worksheet(june).sheet_state = "hidden"
    return workbook_bytes(book)


async def test_excel_upload(async_client, user_a):
    response = await async_client.post(
        "/financial/ingest", headers=user_a["headers"],
        files={"file": ("statement.XLSX", modern_book(), "application/octet-stream")},
    )
    assert response.status_code == 200, response.text
    data = response.json()
    assert data["transaction_count"] == 2
    months = {m["month"]: m for m in data["monthly_aggregates"]}
    assert months["2025-05"]["total_income"] == 50000
    assert months["2025-06"]["total_outflow"] == 125.50


@pytest.mark.parametrize(("secret", "submitted"), [
    ("test pass", "test pass"),
    ("Éx+&123", "\u200b Éx+&123\u00a0"),
    ("  Éx+&123  ", "  Éx+&123  "),
])
async def test_encrypted_excel(async_client, user_a, secret, submitted):
    encrypted = BytesIO()
    msoffcrypto.OfficeFile(BytesIO(modern_book())).encrypt(secret, encrypted)
    for password, expected in [(None, "password_required"), ("wrong", "invalid_password"), (submitted, "success")]:
        response = await async_client.post(
            "/financial/ingest", headers=user_a["headers"],
            files={"file": ("protected.xlsx", encrypted.getvalue())},
            data={"password": password} if password else {},
        )
        assert response.status_code == 200, response.text
        assert response.json()["status"] == expected
        assert secret not in response.text
    assert response.json()["transaction_count"] == 2


def test_excel_agile_padded_digests(monkeypatch):
    # Reproduce older Excel AES-128 / SHA-1 workbooks. The writer defaults to SHA-512.
    class OlderParams(agile.ECMA376AgileCipherParams):
        def __init__(self):
            super().__init__()
            self.hashName = "SHA1"
            self.hashSize = 20
            self.keyBits = 128

    encrypt = agile._encrypt_aes_cbc
    with monkeypatch.context() as patch:
        patch.setattr(agile, "ECMA376AgileCipherParams", OlderParams)
        patch.setattr(agile, "_encrypt_aes_cbc", lambda data, key, iv:
                      encrypt(data.ljust(32, b"\x00") if len(data) == 20 else data, key, iv))
        protected = agile.ECMA376Agile.encrypt("test+123", BytesIO(modern_book()))

    parse = bank_statement_parser.parse_excel
    assert parse(protected, legacy=False, password="wrong")["status"] == "invalid_password"
    result = parse(protected, legacy=False, password="test+123")
    assert result["status"] == "success", result
    assert result["transaction_count"] == 2
    # Tampering with the encrypted payload must still fail authentication.
    book = msoffcrypto.OfficeFile(BytesIO(protected))
    payload = book.file.openstream("EncryptedPackage").read()
    pos = protected.index(payload[:32]) + 16
    damaged = protected[:pos] + bytes([protected[pos] ^ 1]) + protected[pos + 1:]
    assert parse(damaged, legacy=False, password="test+123")["status"] == "error"


async def test_legacy_excel():
    book = xlwt.Workbook()
    sheet = book.add_sheet("May")
    for i, label in enumerate(["Date", "Description", "Amount", "Type"]):
        sheet.write(0, i, label)
    sheet.write(1, 0, datetime(2025, 5, 2), xlwt.easyxf(num_format_str="DD/MM/YYYY"))
    sheet.write(1, 1, "Salary")
    sheet.write(1, 2, 25000)
    sheet.write(1, 3, "credit")
    result = await bank_statement_parser.ingest_file(workbook_bytes(book), "bank.xls")
    assert result["status"] == "success", result
    assert result["transactions"][0]["date"] == "2025-05-02"
    assert result["monthly_aggregates"][0]["total_income"] == 25000


@pytest.mark.parametrize("filename", ["fake.xlsx", "fake.xls"])
async def test_invalid_excel(async_client, user_a, filename):
    response = await async_client.post(
        "/financial/ingest", headers=user_a["headers"],
        files={"file": (filename, b"not a workbook", "application/octet-stream")},
    )
    assert response.status_code == 400
    assert "workbook" in response.json()["detail"].lower()


def test_workbook_row_limit(monkeypatch):
    monkeypatch.setattr(settings, "max_upload_csv_rows", 4)
    result = bank_statement_parser.parse_excel(modern_book(), legacy=False)
    assert result["status"] == "error"
    assert "row limit" in result["message"]
