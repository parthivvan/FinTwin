import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { buildProfile, demoMonths } from '../lib/twinEngine';
import { currency } from '../lib/format';
import AgentsPage from './AgentsPage';
import LandingPage from './LandingPage';
import DecisionPage from './DecisionPage';
import PriceComparison from '../components/PriceComparison';
import { previewDecision, fetchAgentsCollaborationAPI } from '../api';

vi.mock('../store/FinTwinContext', () => ({ useFinTwin: () => ({ user: null, months: [] }) }));
vi.mock('../api', () => ({ previewDecision: vi.fn(), fetchAgentsCollaborationAPI: vi.fn() }));
vi.unmock('react-router-dom');

it('retries a preview without changing the confirmed price', async () => {
  const run = { inputs: { price: 600000, deposit: 120000 }, basis: {} };
  const review = vi.fn();
  previewDecision.mockRejectedValueOnce(new TypeError('Offline')).mockResolvedValueOnce({
    result: { purchase: { emi: 9000, low_cash: 230000 }, delay: 12 },
  });
  render(<PriceComparison run={run} onReview={review} />);
  fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '580000' } });
  expect(screen.getByText('Calculating preview…')).toBeInTheDocument();
  fireEvent.click(await screen.findByRole('button', { name: 'Retry preview' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Review this price' }));
  expect(review).toHaveBeenCalledWith(580000);
  expect(run.inputs.price).toBe(600000);
});

afterEach(() => {
  cleanup();
  sessionStorage.clear();
  vi.clearAllMocks();
  if (vi.isMockFunction(HTMLElement.prototype.getBoundingClientRect)) HTMLElement.prototype.getBoundingClientRect.mockRestore();
});

it.each([null, '{', '{}'])('recovers an unavailable example (%s)', async saved => {
  if (saved) sessionStorage.setItem('fintwinai:demo-decision', saved);
  render(<MemoryRouter initialEntries={['/decision?decision=demo']}><DecisionPage /></MemoryRouter>);
  expect(await screen.findByRole('alert')).toHaveFocus();
  fireEvent.click(screen.getByRole('link', { name: 'Start a new example' }));
  expect(await screen.findByLabelText('Car price (₹)')).toHaveValue(600000);
});

it('preserves an edited price after a failed request', async () => {
  previewDecision.mockRejectedValueOnce(new TypeError('Failed to fetch'));
  render(<MemoryRouter><DecisionPage /></MemoryRouter>);
  const price = screen.getByLabelText('Car price (₹)');
  fireEvent.change(price, { target: { value: '450000' } });
  fireEvent.click(screen.getByRole('button', { name: 'Confirm and calculate' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Your entries are intact');
  expect(price).toHaveValue(450000);
  expect(price).toBeEnabled();
});

it.each([0, 50000])('keeps a zero surplus with income %i', income => {
  // jsdom has no layout engine to measure Recharts' responsive container.
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0,0,640,238));
  const months = [{ ...demoMonths[0], activeIncome: income, passiveIncome: 0,
    moneySpent: 0, miscellaneousCharges: 0, emiMonthly: income, creditScore: 0 }];
  const { container } = render(<MemoryRouter><LandingPage months={months}
    profile={buildProfile(months)} demoMonths={demoMonths} /></MemoryRouter>);
  const values = container.querySelectorAll('.hz-tools dd');
  expect(values[0]).toHaveTextContent(currency(0));
  expect(values[1]).toHaveTextContent(income ? '100%' : 'Unavailable');
  expect(values[2]).toHaveTextContent('Unavailable');
  expect(container).not.toHaveTextContent('94.8%');
});

it('shows no estimated ratios or invented credit when income and credit are missing', () => {
  const months = [{ month: '2026-01', activeIncome: 0, moneySpent: 500 }];
  render(<MemoryRouter><AgentsPage months={months} profile={buildProfile(months)} /></MemoryRouter>);
  expect(screen.getByText('Monthly Shortfall')).toBeVisible();
  expect(screen.getByText('Unknown')).toBeVisible();
  expect(screen.getAllByText('Unavailable').length).toBeGreaterThanOrEqual(2);
  expect(screen.queryByText(/Credit Score: 750|surplus cushion/)).toBeNull();
});

it('keeps the demo review local even when the service is online', () => {
  render(<MemoryRouter><AgentsPage user={{ isDemo: true }} backendOnline months={demoMonths}
    profile={buildProfile(demoMonths)} /></MemoryRouter>);
  expect(screen.getByText(/Demo · Local calculation/)).toBeVisible();
  expect(fetchAgentsCollaborationAPI).not.toHaveBeenCalled();
});

