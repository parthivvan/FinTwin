import { expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ingestStatementAPI } from '../api';
import RecordsPage from './RecordsPage';

vi.unmock('react-router-dom');
vi.mock('../api', () => ({ ingestStatementAPI: vi.fn() }));

it('automatically unlocks subsequent workbooks until the password is forgotten', async () => {
  ingestStatementAPI.mockImplementation(async (_, password) => password === 'example'
    ? { status: 'success', transactions: [], monthly_aggregates: [] }
    : { status: 'password_required', bank_detected: 'Excel workbook' });
  const { container } = render(<MemoryRouter><RecordsPage /></MemoryRouter>);
  const upload = (name) => fireEvent.change(container.querySelector('input[type=file]'), {
    target: { files: [new File(['test'], name)] },
  });
  upload('first.xlsx');
  fireEvent.change(await screen.findByLabelText('Statement Password'), { target: { value: 'example' } });
  fireEvent.click(screen.getByText('Unlock & Parse'));
  fireEvent.click(await screen.findByTitle('Close review (Esc)'));
  upload('second.XLSX');
  fireEvent.click(await screen.findByTitle('Close review (Esc)'));
  expect(ingestStatementAPI).toHaveBeenLastCalledWith(expect.any(File), 'example');
  fireEvent.click(screen.getByText('Forget XLSX password'));
  upload('third.xlsx');
  expect(await screen.findByLabelText('Statement Password')).toHaveValue('');
});

it('asks for a different workbook password without blaming the user for a stale password', async () => {
  const prompt = { status: 'password_required', bank_detected: 'Excel workbook' };
  const success = { status: 'success', transactions: [], monthly_aggregates: [] };
  ingestStatementAPI.mockResolvedValueOnce(prompt).mockResolvedValueOnce(success)
    .mockResolvedValueOnce({ ...prompt, status: 'invalid_password', message: 'Incorrect password' })
    .mockResolvedValueOnce(success);
  const { container } = render(<MemoryRouter><RecordsPage /></MemoryRouter>);
  for (const password of ['first', '  Éx+&123  ']) {
    fireEvent.change(container.querySelector('input[type=file]'), {
      target: { files: [new File(['test'], 'statement.xlsx')] },
    });
    const input = await screen.findByLabelText('Statement Password');
    expect(screen.queryByText('Incorrect password')).toBeNull();
    fireEvent.change(input, { target: { value: password } });
    fireEvent.click(screen.getByText('Unlock & Parse'));
    fireEvent.click(await screen.findByTitle('Close review (Esc)'));
    expect(ingestStatementAPI).toHaveBeenLastCalledWith(expect.any(File), password);
  }
});

it('does not infer loans or credit from a new statement and validates the review before commit', async () => {
  const setMonths = vi.fn();
  ingestStatementAPI.mockResolvedValueOnce({
    status: 'success',
    transactions: [],
    monthly_aggregates: [{
      month: '2026-02', active_income: 50000, passive_income: 0,
      emi_monthly: 0, money_spent: 500, miscellaneous_charges: 0, transaction_count: 2,
    }],
  });
  const { container } = render(<MemoryRouter><RecordsPage setMonths={setMonths} /></MemoryRouter>);
  fireEvent.change(container.querySelector('input[type=file]'), {
    target: { files: [new File(['test'], 'statement.csv')] },
  });
  const credit = await screen.findByLabelText('Credit Score');
  expect(credit).toHaveValue(null);
  expect(screen.getByLabelText(/Outstanding Loans/)).toHaveValue(null);
  fireEvent.change(credit, { target: { value: '1' } });
  fireEvent.click(screen.getByText(/Commit 1 Month/));
  expect(screen.getByText(/Enter a credit score/)).toBeVisible();
  expect(setMonths).not.toHaveBeenCalled();
  fireEvent.change(credit, { target: { value: '' } });
  fireEvent.click(screen.getByText(/Commit 1 Month/));
  expect(setMonths).toHaveBeenCalledWith([expect.objectContaining({ creditScore: 0, loansOutstanding: 0 })]);
});
