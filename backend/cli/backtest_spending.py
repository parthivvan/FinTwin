"""Rolling one-month-ahead evaluation on the bundled monthly expenditure series."""
import csv
from datetime import date
from decimal import Decimal
from pathlib import Path
from statistics import mean


def evaluate(path):
    with path.open(encoding="utf-8-sig",newline="") as stream:
        rows = sorted((date.fromisoformat(r["Month"]), Decimal(r["Total Expenditure (₹)"]))
                      for r in csv.DictReader(stream))
    if len(rows) < 8:
        raise ValueError("At least eight monthly observations are required")
    for (prev,_),(cur,_) in zip(rows,rows[1:]):
        if (cur.year-prev.year)*12+cur.month-prev.month != 1:
            raise ValueError("Expected a consecutive unique monthly series")
    first = max(6,len(rows)*4//5)
    errors = {name:[] for name in ("Last month","Trailing three months","Trailing six months")}
    for i in range(first,len(rows)):
        observed = rows[i][1]
        for name,window in zip(errors,(1,3,6)):
            estimate = mean(v for _,v in rows[i-window:i])
            errors[name].append((abs(estimate-observed),rows[i][0]))
    print(f"Source: {path.name}. One series; household identity and collection provenance unverified.")
    print(f"{len(rows)} months. Holdout {rows[first][0]} through {rows[-1][0]} ({len(rows)-first} one-step predictions).")
    for name,points in errors.items():
        worst,month=max(points)
        print(f"{name}: MAE INR {mean(v for v,_ in points):.2f}; largest miss INR {worst:.2f} in {month:%Y-%m}.")
    print("These results evaluate the supplied expenditure column, not household-level generalization.")


if __name__ == "__main__":
    evaluate(Path(__file__).resolve().parents[1]/"Datasets/monthly_spending_dataset_2020_2025.csv")

