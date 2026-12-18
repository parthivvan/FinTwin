"""Month-end cash and balance sheet projection. All internal money is integer paise."""
from decimal import Decimal, ROUND_HALF_UP
from typing import Annotated

from pydantic import BaseModel, Field, model_validator

Money = Annotated[Decimal, Field(ge=0, le=1000000000, decimal_places=2)]
Rate = Annotated[Decimal, Field(ge=0, le=100, decimal_places=4)]
Month = Annotated[str, Field(pattern=r"^[1-9]\d{3}-(0[1-9]|1[0-2])$")]


class LedgerBasis(BaseModel):
    month: Month
    income: Money  # total inflows including passive
    passive: Money
    spending: Money
    fees: Money
    emi: Money
    debt: Money

    @model_validator(mode="after")
    def check_income(self):
        if self.passive > self.income:
            raise ValueError("Passive income exceeds total income")
        return self


class DecisionInputs(BaseModel):
    cash: Money
    contribution: Money = Decimal("0")
    assets: Money
    essential: Money
    reserve: Money
    price: Money
    deposit: Money
    apr: Rate
    term: int = Field(ge=1, le=120)
    buy_in: int = Field(ge=1, le=120)
    goal: Money = Field(gt=0)
    due_in: int = Field(ge=1, le=120)
    existing_apr: Rate
    depreciation: Rate
    loss_start: int = Field(default=1, ge=1, le=120)
    loss_months: int = Field(default=0, ge=0, le=120)

    @model_validator(mode="after")
    def check_price(self):
        if self.deposit > self.price:
            raise ValueError("Down payment cannot exceed purchase price")
        return self


def rounded(value):
    return int(Decimal(value).quantize(Decimal(1), rounding=ROUND_HALF_UP))


def paise(value):
    return rounded(value * 100)


def month_label(base, offset):
    year, month = map(int, base.split("-"))
    year, index = divmod(year * 12 + month - 1 + offset, 12)
    return f"{year:04d}-{index+1:02d}"


def installment(principal, rate, term):
    if not rate:
        return rounded(Decimal(principal) / term)
    return rounded(principal * rate / (1 - (1 + rate) ** -term))


def project(basis, plan, price, *, buy_month, horizon, include_rows=True):
    cash, asset, old_debt = map(paise, (plan.cash, plan.assets, basis.debt))
    old_payment, income, passive, expense, fees = map(paise, (
        basis.emi, basis.income, basis.passive, basis.spending, basis.fees))
    reserve, goal = paise(plan.reserve), paise(plan.goal)
    deposit = min(price, paise(plan.deposit))
    rate, old_rate = plan.apr / 1200, plan.existing_apr / 1200
    payment = installment(price - deposit, rate, plan.term)
    invested = 0
    contribution = paise(plan.contribution)
    new_debt = vehicle = 0
    low = cash
    first_breach = 0 if cash < reserve else None
    reached = 0 if cash >= reserve + goal else None
    at_due = None
    rows = []
    for month in range(1, horizon + 1):
        opening = cash
        inflow = passive if plan.loss_start <= month < plan.loss_start + plan.loss_months else income
        down = deposit if month == buy_month else 0
        if month == buy_month:
            new_debt = price - down
            vehicle = price
        cash -= down
        old_interest = rounded(old_debt * old_rate)
        old_paid = min(old_payment, old_debt + old_interest)
        old_debt += old_interest - old_paid
        interest = rounded(new_debt * rate)
        due = new_debt + interest
        paid = due if month == buy_month + plan.term - 1 else min(payment, due)
        new_debt = due - paid
        invested += contribution
        cash += inflow - expense - fees - old_paid - paid - contribution
        vehicle -= min(vehicle, rounded(vehicle * plan.depreciation / 1200))
        low = min(low, opening - down, cash)
        if first_breach is None and low < reserve:
            first_breach = month
        if cash < reserve + goal:
            reached = None
        elif reached is None:
            reached = month
        if month == plan.due_in:
            at_due = cash
        if include_rows:
            amounts = dict(opening_cash=opening, income=inflow, spending=expense, fees=fees,
                           existing_emi=old_paid, existing_interest=old_interest, deposit=down,
                           installment=paid, principal=paid-interest, interest=interest, cash=cash,
                           new_debt=new_debt, existing_debt=old_debt, vehicle_value=vehicle,
                           contribution=contribution, investments=invested,
                           net_worth=cash+asset+invested+vehicle-old_debt-new_debt)
            rows.append(dict(month=month_label(basis.month,month), **{k:v/100 for k,v in amounts.items()}))
    return dict(rows=rows, emi=payment/100, goal_month=reached, low_cash=low/100,
                runway=round(max(0,low)/paise(plan.essential),2) if plan.essential else None,
                reserve_breach=first_breach, at_due=at_due/100,
                feasible=first_breach is None and reached is not None and reached <= plan.due_in)


def evaluate(basis, plan):
    horizon = max(120, plan.buy_in+plan.term+5, plan.loss_start+plan.loss_months)
    def run(price, when=plan.buy_in, detail=True):
        return project(basis, plan, price, buy_month=when, horizon=horizon, include_rows=detail)

    baseline = run(0)
    purchase = run(paise(plan.price))
    limit = None
    binding = "Baseline misses the goal or reserve"
    if baseline["feasible"]:
        # Search integer rupees through the supported product price range.
        lo, hi = 0, 1000000000
        while lo < hi:
            mid = (lo+hi+1)//2
            if run(mid*100, detail=False)["feasible"]:
                lo = mid
            else:
                hi = mid-1
        limit = lo
        above = run((lo+1)*100, detail=False)
        binding = ("Supported price ceiling" if lo == 1000000000 else
                   "Protected reserve" if above["reserve_breach"] is not None else "House deposit deadline")
    delayed = run(paise(plan.price), plan.buy_in+6, False)
    cheaper = run(rounded(paise(plan.price)*Decimal("0.8")), detail=False)
    no_contribution = project(basis, plan.model_copy(update={"contribution": Decimal(0)}),
                              paise(plan.price), buy_month=plan.buy_in, horizon=horizon, include_rows=False)
    first, second = baseline["goal_month"], purchase["goal_month"]
    return dict(version="cashflow-v1", baseline=baseline, purchase=purchase,
                delay=second-first if first is not None and second is not None else None,
                maximum_price=limit, binding=binding, delayed=delayed, cheaper=cheaper, no_contribution=no_contribution)

