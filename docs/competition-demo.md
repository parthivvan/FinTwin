# FinTwin competition demo

With the repository's frontend dependencies and backend virtual environment installed, run `npm run competition` from the project root. Open http://127.0.0.1:4350/decision. This launcher binds both services to loopback, uses a separate SQLite database and disables hosted AI. Signed-in runs survive restarts. A new browser session at /decision opens a resettable synthetic household. Use a new FINTWIN_DEMO_DIR for a fresh rehearsal without changing earlier data.

## 90 seconds
1. Open Decision Lab and confirm the ledger and opening balances. Distinguish recurring income from cash already saved.
2. Enter a ₹6 lakh car, ₹1.2 lakh down payment, loan rate and term. Keep the house deposit as a separate target. Calculate.
3. Compare the two house dates. Open the coach and ask for the maximum price. Let the judge change the price and inspect the reserve and deadline again.

## Three minutes
Register a disposable local account, import the included two-row statement, review the categories and save. Enter opening cash ₹360,000, other assets ₹0, essentials ₹36,000 and reserve ₹108,000. Use the car and house example above. Open the monthly calculation and reconcile a payment against cash and remaining principal. Save another version with six months of earned-income interruption. Reopen the first decision and show how its assumptions are preserved. Import a later month to compare the original projection against observed income and outflow.

## Calculation sheet
For a fixture with ₹51,000 income and ₹36,000 total expenses, the observed surplus is ₹15,000. With ₹360,000 cash and a ₹108,000 reserve, ₹252,000 is available today. A ₹500,000 house deposit is first reachable after 17 months. A ₹600,000 car with ₹120,000 down and a 48-month zero-interest loan costs ₹10,000 per month. The house deposit becomes available after 57 months. Delay is 40 months. This independent fixture has no pre-existing loan. The interactive sample also permits outstanding debt and interest.

```mermaid
flowchart LR
  A[Reviewed statement] --> B[Monthly ledger]
  B --> C[Confirmed balances and dated events]
  C --> D[Python monthly calculation in paise]
  D --> E[Saved decision and ledger revision]
  E --> F[Dashboard, simulator, coach and specialists]
  B --> G[Later actuals]
  E --> G
```

## Usability rehearsal
Invite five people individually. Give each the same purchase question and ask them to find the maximum car price, goal delay and binding constraint without coaching. Record completion, elapsed time, incorrect answers and the exact control where they paused. Target four of five within three minutes. Report the actual result. The synthetic household and its projections are demo assumptions.

