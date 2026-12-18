import pytest

from core.decision import DecisionInputs, LedgerBasis, evaluate


def inputs(**changes):
    defaults = dict(cash=360000, assets=0, essential=36000, reserve=108000,
                    price=600000, deposit=120000, apr=0, term=48, buy_in=1,
                    goal=500000, due_in=36, existing_apr=0, depreciation=0)
    return DecisionInputs(**(defaults | changes))


def basis(**changes):
    return LedgerBasis(**(dict(month="2026-01", income=51000, passive=0, spending=36000,
                               fees=0, emi=0, debt=0) | changes))


def test_competing_goal_oracle():
    result = evaluate(basis(), inputs())
    assert result["baseline"]["goal_month"] == 17
    assert result["purchase"]["emi"] == 10000
    # First 48 months save 5000, then 9 months at 15000 to reach 500000.
    assert result["purchase"]["goal_month"] == 57
    assert result["purchase"]["rows"][47]["new_debt"] == 0
    assert result["purchase"]["rows"][0]["net_worth"] == 375000
    assert result["purchase"]["rows"][0]["cash"] == 245000
    assert result["delay"] == 40


def test_boundary_max_price():
    result = evaluate(basis(), inputs())
    limit = result["maximum_price"]
    assert limit is not None
    for price, expected in [(limit, True), (limit + 1, False)]:
        run = evaluate(basis(), inputs(price=price))
        assert run["purchase"]["feasible"] is expected


def test_deficit_carried_and_no_invented_assets():
    result = evaluate(basis(income=0), inputs(cash=0, price=0, deposit=0))
    assert result["baseline"]["rows"][11]["cash"] == -432000
    assert result["maximum_price"] is None
    assert result["baseline"]["goal_month"] is None


def test_full_cash_purchase_and_job_loss():
    result = evaluate(basis(passive=1000), inputs(price=100000, deposit=100000, loss_start=2, loss_months=6))
    rows = result["purchase"]["rows"]
    assert result["purchase"]["emi"] == 0
    assert [r["income"] for r in rows[:8]] == [51000] + [1000]*6 + [51000]
    assert rows[0]["vehicle_value"] == 100000


def test_positive_rate_and_balance_identity():
    result = evaluate(basis(emi=5000,debt=80000), inputs(apr=9))
    assert result["purchase"]["emi"] == pytest.approx(11944.82, abs=.02)
    for r in result["purchase"]["rows"]:
        assert r["net_worth"] == pytest.approx(r["cash"]+r["vehicle_value"]-r["existing_debt"]-r["new_debt"], abs=.011)
    assert result["purchase"]["rows"][47]["new_debt"] == 0


def test_investment_transfer_moves_cash_into_assets():
    result = evaluate(basis(),inputs(contribution=2000))
    first = result["purchase"]["rows"][0]
    assert first["cash"] == 243000
    assert first["investments"] == 2000
    assert first["net_worth"] == 375000
    assert result["no_contribution"]["goal_month"] == 57


def test_goal_date_accounts_for_later_purchase():
    result = evaluate(basis(), inputs(cash=620000, buy_in=2, price=480000, deposit=240000))
    assert result["baseline"]["goal_month"] == 0
    assert result["purchase"]["goal_month"] > 2


def test_real_emi_does_not_depend_on_outflow():
    from core.finance_grounding import compute_affordability
    p = dict(monthly_income=51000, monthly_outflow=36000, monthly_surplus=15000,
             debt_service_ratio=5000/51000, emi_monthly=5000)
    answer = compute_affordability(p,principal=480000,annual_interest_rate=0,tenure_years=4)
    assert answer["projected_dti_pct"] == round(15000/51000*100,1)
