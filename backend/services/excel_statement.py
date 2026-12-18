"""Read visible statement sheets in memory without evaluating workbook formulas."""

from contextlib import closing
from datetime import date
from hashlib import sha1
import hmac
from io import BytesIO
from zipfile import ZipFile

import msoffcrypto
from msoffcrypto.exceptions import InvalidKeyError
from msoffcrypto.method import ecma376_agile as agile
import openpyxl
import xlrd

from config import settings


class WorkbookError(ValueError):
    pass


class PasswordRequired(WorkbookError):
    pass


def _load_excel_key(book, password):
    # msoffcrypto 5.4.2 compares a 20-byte SHA-1 digest to a 32-byte AES
    # plaintext. MS-OFFCRYPTO 2.3.4.13 pads the verifier with zeroes.
    info = book.info
    if book.type != "agile" or info["passwordHashAlgorithm"] != "SHA1":
        book.load_key(password=password, verify_password=True)
        return

    salt = info["passwordSalt"]
    bits = info["passwordKeyBits"]
    if bits != 128:
        raise WorkbookError("Unsupported Excel SHA-1 encryption settings.")
    hashed = agile.ECMA376Agile._derive_iterated_hash_from_password(
        password, salt, "SHA1", info["spinValue"]
    ).digest()

    def unwrap(field, block):
        key = agile.ECMA376Agile._derive_encryption_key(hashed, block, "SHA1", bits)
        return agile._decrypt_aes_cbc(info[field], key, salt)

    verifier = unwrap("encryptedVerifierHashInput", agile.blkKey_VerifierHashInput)
    expected = unwrap("encryptedVerifierHashValue", agile.blkKey_encryptedVerifierHashValue)
    if not hmac.compare_digest(sha1(verifier).digest().ljust(32, b"\0"), expected):
        raise InvalidKeyError("Key verification failed")
    book.load_key(secret_key=unwrap("encryptedKeyValue", agile.blkKey_encryptedKeyValue))


def _decrypt_excel(book, output):
    info = book.info
    if book.type != "agile" or info["keyDataHashAlgorithm"] != "SHA1":
        book.decrypt(output, verify_integrity=True)
        return

    # The same padding applies to the package HMAC (MS-OFFCRYPTO 2.3.4.14).
    # Authenticate the entire encrypted stream before decrypting any rows.
    def unwrap(field, block):
        iv = sha1(info["keyDataSalt"] + block).digest()[:16]
        return agile._decrypt_aes_cbc(info[field], book.secret_key, iv)

    key = unwrap("encryptedHmacKey", agile.blkKey_dataIntegrity1)
    expected = unwrap("encryptedHmacValue", agile.blkKey_dataIntegrity2)
    with book.file.openstream("EncryptedPackage") as stream:
        actual = hmac.digest(key, stream.read(), "sha1")
    if not hmac.compare_digest(actual.ljust(32, b"\0"), expected):
        raise WorkbookError("Excel integrity check failed. Download a fresh copy of the workbook.")
    book.decrypt(output)


def unlock_workbook(data, legacy, password):
    # Encrypted OOXML and legacy Excel both use an OLE container.
    if not data.startswith(bytes.fromhex("D0CF11E0A1B11AE1")):
        return data
    book = msoffcrypto.OfficeFile(BytesIO(data))
    if book.format != ("xls97" if legacy else "ooxml"):
        raise WorkbookError("Workbook format does not match the file extension.")
    if not legacy and not book.is_encrypted():
        return data
    if not password:
        raise PasswordRequired("Enter the password for this Excel workbook.")
    if not legacy and book.info.get("spinValue", 0) > 1000000:
        raise WorkbookError("Unsupported Excel encryption settings.")
    # Preserve intentional spaces. Only retry after a failed exact match when
    # copying the password introduced boundary whitespace or invisible marks.
    cleaned = password.strip().strip("\u200b\ufeff").strip()
    for candidate in dict.fromkeys((password, cleaned)):
        if not candidate:
            continue
        try:
            if legacy:
                book.load_key(password=candidate)
            else:
                _load_excel_key(book, candidate)
            break
        except InvalidKeyError:
            continue
    else:
        raise PasswordRequired("Incorrect Excel password. Please try again.")
    output = BytesIO()
    if legacy:
        book.decrypt(output)
    else:
        try:
            _decrypt_excel(book, output)
        except InvalidKeyError as exc:
            raise WorkbookError("Excel integrity check failed. Download a fresh copy of the workbook.") from exc
    return output.getvalue()


def _sheets(data, legacy, password):
    if legacy:
        if not data.startswith(bytes.fromhex("D0CF11E0A1B11AE1")):
            raise WorkbookError("Invalid .xls workbook. Save the statement as an Excel file.")
        # xlrd recognizes plain BIFF files even when the OLE stream has trailing padding.
        try:
            workbook = xlrd.open_workbook(file_contents=data, on_demand=True, ragged_rows=True)
        except xlrd.XLRDError as exc:
            if "encrypted" not in str(exc).lower():
                raise
            data = unlock_workbook(data, True, password)
            workbook = xlrd.open_workbook(file_contents=data, on_demand=True, ragged_rows=True)
        with workbook as book:
            for index in range(book.nsheets):
                sheet = book.sheet_by_index(index)
                if not sheet.visibility:
                    yield (
                        [xlrd.xldate_as_datetime(c.value, book.datemode)
                         if c.ctype == xlrd.XL_CELL_DATE else c.value for c in row]
                        for row in sheet.get_rows()
                    )
                book.unload_sheet(index)
        return

    stream = BytesIO(unlock_workbook(data, False, password))
    with ZipFile(stream) as archive:
        if "xl/workbook.xml" not in archive.namelist():
            raise WorkbookError("Invalid .xlsx workbook.")
        if sum(part.file_size for part in archive.infolist()) > 32 * 1024 * 1024:
            raise WorkbookError("Excel workbook exceeds the 32 MB expanded size limit.")
    with closing(openpyxl.load_workbook(stream, read_only=True, data_only=True, keep_links=False)) as book:
        for sheet in book.worksheets:
            if sheet.sheet_state == "visible":
                sheet.reset_dimensions()
                yield sheet.iter_rows(values_only=True)


def _text(value):
    if isinstance(value, date):
        return value.strftime("%Y-%m-%d")
    if isinstance(value, float) and value.is_integer():
        return str(int(value))
    return "" if value is None else str(value).strip()


def statement_rows(data, legacy, match_columns, password=None):
    limit = settings.max_upload_csv_rows
    count = 0
    with closing(_sheets(data, legacy, password)) as sheets:
        for rows in sheets:
            columns = None
            for row in rows:
                count += 1
                if count > limit:
                    raise WorkbookError(f"Excel exceeds maximum row limit of {limit} across sheets.")
                if len(row) > 256:
                    raise WorkbookError("Excel statement exceeds 256 columns.")
                if columns is None:
                    mapping = match_columns([_text(cell) for cell in row])
                    if "date" in mapping and ("amount" in mapping or {"debit", "credit"} <= mapping.keys()):
                        columns = mapping
                    continue
                yield {key: _text(row[i]) for key, i in columns.items() if i < len(row)}
