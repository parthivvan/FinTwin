import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import AllocationChart from './AllocationChart';

vi.mock('recharts', () => ({
  ResponsiveContainer: () => null,
  PieChart: () => null,
  Pie: () => null,
  Cell: () => null,
}));

describe('monthly allocation', () => {
  it('separates a deficit from actual outflows and keeps the legend keyboard accessible', () => {
    render(
      <AllocationChart
        data={[
          { name: 'Living Expenses', value: 6000 },
          { name: 'EMI Obligations', value: 2000 },
          { name: 'Monthly Deficit', value: 1000 },
        ]}
      />,
    );
    const spending = screen.getByRole('button', { name: /Spending.*75.0%/ });
    expect(screen.getByText('₹8,000')).toBeVisible();
    expect(screen.getByText('₹1,000')).toBeVisible();
    expect(screen.getAllByRole('button')).toHaveLength(2);
    fireEvent.click(spending);
    expect(spending).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getAllByText('₹6,000')).toHaveLength(2);
  });

  it('excludes zero categories and includes positive savings in income', () => {
    render(
      <AllocationChart
        data={[
          { name: 'Living Expenses', value: 70000 },
          { name: 'EMI Obligations', value: 0 },
          { name: 'Investable Savings', value: 45000 },
        ]}
      />,
    );
    expect(screen.getByText('₹1,15,000')).toBeVisible();
    expect(screen.getByRole('button', { name: /Left over.*39.1%/ })).toBeVisible();
    expect(screen.queryByText('Loan payments')).toBeNull();
  });
  it('gives an actionable empty state', () => {
    render(<AllocationChart data={[]} />);
    expect(screen.getByRole('status')).toHaveTextContent('Add income or spending');
  });
});
