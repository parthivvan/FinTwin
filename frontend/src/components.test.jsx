import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ScenarioIcon, AgentIcon } from './components/TwinIcons';
import { TelemetryPanel } from './ChatPage';

describe('Landing Icons Verification', () => {
  it('renders SVG element for every scenario preset ID', () => {
    const scenarioIds = ['baseline', 'inflation', 'home', 'mba', 'jobloss', 'downturn', 'vehicle', 'unknown_fallback'];
    scenarioIds.forEach((id) => {
      const { container } = render(<ScenarioIcon id={id} size={20} />);
      const svg = container.querySelector('svg');
      expect(svg).toBeInTheDocument();
      expect(svg).toHaveAttribute('aria-hidden', 'true');
    });
  });

  it('renders SVG element for every agent ID', () => {
    const agentIds = ['spending', 'investment', 'risk', 'goal', 'unknown_fallback'];
    agentIds.forEach((id) => {
      const { container } = render(<AgentIcon id={id} size={24} />);
      const svg = container.querySelector('svg');
      expect(svg).toBeInTheDocument();
      expect(svg).toHaveAttribute('aria-hidden', 'true');
    });
  });
});

describe('TelemetryPanel Shared State Controls', () => {
  const mockRecords = [
    { month: '2024-01', label: 'Jan 24', Expenses: 40000, Inflows: 60000, Surplus: 20000, 'Net worth': 20000 },
    { month: '2024-02', label: 'Feb 24', Expenses: 42000, Inflows: 62000, Surplus: 20000, 'Net worth': 40000 },
  ];

  const defaultProps = {
    className: 'test-telemetry',
    records: mockRecords,
    pieData: [{ name: 'Living Expenses', value: 40000, color: '#6366F1' }],
    hasLedger: true,
    kpiCards: [],
    activeViz: null,
    onClearViz: vi.fn(),
    onSaveScenario: vi.fn(),
    onClose: vi.fn(),
    onAddRecords: vi.fn(),
  };

  it('renders chart type buttons and invokes onChartTypeChange on click', () => {
    const onChartTypeChange = vi.fn();
    render(
      <TelemetryPanel
        {...defaultProps}
        graphType="bar"
        onChartTypeChange={onChartTypeChange}
      />
    );

    const lineBtn = screen.getByTitle('Line chart');
    expect(lineBtn).toBeInTheDocument();
    fireEvent.click(lineBtn);
    expect(onChartTypeChange).toHaveBeenCalledWith('line');

    const pieBtn = screen.getByTitle('Pie chart');
    fireEvent.click(pieBtn);
    expect(onChartTypeChange).toHaveBeenCalledWith('pie');
  });

  it('renders history range select and invokes onRangeChange on select change', () => {
    const onRangeChange = vi.fn();
    render(
      <TelemetryPanel
        {...defaultProps}
        graphSpan={12}
        onRangeChange={onRangeChange}
      />
    );

    const select = screen.getByLabelText('Telemetry history range');
    expect(select).toBeInTheDocument();
    expect(select.value).toBe('12');

    fireEvent.change(select, { target: { value: '6' } });
    expect(onRangeChange).toHaveBeenCalledWith(6);

    fireEvent.change(select, { target: { value: 'all' } });
    expect(onRangeChange).toHaveBeenCalledWith('all');
  });

  it('renders metric tab buttons and invokes onMetricChange with mapped metric keys', () => {
    const onMetricChange = vi.fn();
    render(
      <TelemetryPanel
        {...defaultProps}
        graphMetric="expense"
        onMetricChange={onMetricChange}
      />
    );

    const inflowsTab = screen.getByRole('button', { name: 'Income' });
    fireEvent.click(inflowsTab);
    expect(onMetricChange).toHaveBeenCalledWith('income');

    const surplusTab = screen.getByRole('button', { name: 'Money left' });
    fireEvent.click(surplusTab);
    expect(onMetricChange).toHaveBeenCalledWith('savings');

    const netWorthTab = screen.getByRole('button', { name: 'Running total' });
    fireEvent.click(netWorthTab);
    expect(onMetricChange).toHaveBeenCalledWith('netWorth');

    const expensesTab = screen.getByRole('button', { name: 'Expenses' });
    fireEvent.click(expensesTab);
    expect(onMetricChange).toHaveBeenCalledWith('expense');
  });

  it('mirrors active external state into active tab and chart button aria-pressed attributes', () => {
    render(
      <TelemetryPanel
        {...defaultProps}
        graphType="line"
        graphMetric="income"
        graphSpan={6}
      />
    );

    const inflowsTab = screen.getByRole('button', { name: 'Income' });
    expect(inflowsTab).toHaveAttribute('aria-pressed', 'true');

    const lineBtn = screen.getByTitle('Line chart');
    expect(lineBtn).toHaveAttribute('aria-pressed', 'true');

    const select = screen.getByLabelText('Telemetry history range');
    expect(select.value).toBe('6');
  });
});

