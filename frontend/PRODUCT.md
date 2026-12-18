# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

FinTwinAI primarily serves households weighing a major purchase against a savings goal. They need to know how much they can spend, whether their cash reserve will hold, and when they can still reach the goal. Expo judges are a secondary audience who need to change assumptions and check the results during a short demonstration.

## Product Purpose

Help a household decide whether to buy now, lower the price, or wait. Success means someone can identify the maximum affordable price, the change in their goal date, and which constraint limits the purchase. They should be able to verify the answer month by month.

## Positioning

Decision Lab compares two futures from the same household ledger and opening balances. One keeps the current plan. The other adds the proposed purchase, down payment, and loan payments. The household can trace a change in the goal date back to cash flows, remaining debt, and the reserve it wants to protect.

## Operating Context

Review imported transactions and categories, confirm opening cash and debts, then set a reserve and a separate savings target. Compare the baseline with the purchase scenario. Adjust the price or financing, inspect individual months, and ask the coach what limits the budget. Save versions to revisit assumptions and compare projections with later actuals.

For the expo, run `npm run competition` from the repository root and open `http://127.0.0.1:4350/decision`. The resettable synthetic household lets judges test the effect of a car purchase on a house deposit.

## Capabilities and Constraints

- Keep opening balances separate from recurring income. Show rupee amounts consistently with the monthly calculation in paise.
- Preserve the assumptions and ledger revision associated with each saved decision.
- Keep the competition demo local with hosted AI disabled. Clearly label synthetic data. Hosted narration outside the demo requires explicit opt-in and a configured key.
- Keep explanations from the coach, dashboard, simulator, and specialists consistent with the active decision.

## Evidence on Hand

The [competition walkthrough](../docs/competition-demo.md) includes an independent calculation and a rehearsal protocol. In its zero-interest example, a ₹600,000 car moves the house deposit from month 17 to month 57. The 40-month delay is specific to that fixture.

The [sample statement](../docs/competition-statement.csv) is synthetic. Four of five participants finding the price limit, delay, and binding constraint unaided within three minutes is a usability target. The walkthrough reports no measured outcome.

## Product Principles

1. Explain the purchase through its effect on the household's goal and reserve.
2. Make each conclusion traceable to assumptions and monthly figures.
3. Distinguish observed transactions, hypothetical events, and projected outcomes.
4. Let households revise a scenario without losing the original comparison.
