"""Admin CLI tool to export personalized model training data for a user."""
import argparse
import asyncio
import sys
import uuid
from pathlib import Path
from typing import Optional

from config import settings
from database.connection import get_db_session
from database.crud import get_user_by_id, get_financial_months
from schemas import FinancialMonth as FinancialMonthSchema
from training.personalize_from_profile import export_personalization_data


async def export_user_training_data(user_id_str: str, filename: Optional[str] = None) -> str:
    try:
        user_uuid = uuid.UUID(user_id_str)
    except (ValueError, TypeError) as err:
        raise ValueError(f"Invalid user ID format: {user_id_str}") from err

    export_base = Path(settings.export_dir).resolve()
    export_base.mkdir(parents=True, exist_ok=True)

    out_name = filename or f"personalization_{user_uuid}.jsonl"
    target_path = (export_base / out_name).resolve()

    # Enforce confinement beneath export_dir
    try:
        target_path.relative_to(export_base)
    except ValueError as err:
        raise ValueError(f"Output path '{target_path}' is outside the allowed export directory '{export_base}'. Directory traversal forbidden.") from err

    # Fetch user and financial months
    async for db in get_db_session():
        user = await get_user_by_id(db, user_uuid)
        if not user:
            raise ValueError(f"User not found with ID: {user_uuid}")

        db_months = await get_financial_months(db, user_uuid)
        break

    schema_months = []
    for m in db_months:
        schema_months.append(
            FinancialMonthSchema(
                month=m.month,
                active_income=float(m.active_income),
                passive_income=float(m.passive_income),
                credit_score=int(m.credit_score),
                loans_outstanding=float(m.loans_outstanding),
                emi_monthly=float(m.emi_monthly),
                miscellaneous_charges=float(m.miscellaneous_charges),
                money_spent=float(m.money_spent),
            )
        )

    out_file = export_personalization_data(schema_months, str(target_path))
    return out_file


def main():
    parser = argparse.ArgumentParser(description="Export personalized training data for a specific user.")
    parser.add_argument("--user-id", required=True, help="User UUID to export data for")
    parser.add_argument("--output-filename", default=None, help="Optional output filename within export directory")

    args = parser.parse_args()
    try:
        exported_path = asyncio.run(export_user_training_data(args.user_id, args.output_filename))
        print(f"Successfully exported personalization training data to: {exported_path}")
    except Exception as e:
        print(f"Error: {e}", file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()
