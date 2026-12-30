import { render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AnalysisReport } from '../../../types/analysis';
import { historyApi } from '../../../api/history';
import { ReportSummary } from '../ReportSummary';

vi.mock('../../../api/history', () => ({
  historyApi: {
    getNews: vi.fn().mockResolvedValue({ total: 0, items: [] }),
    getMarkdown: vi.fn().mockResolvedValue('## 资金面\n\n主力观望'),
    getDiagnostics: vi.fn().mockResolvedValue(null),
  },
}));

const report = {
  meta: {
    id: 7,
    queryId: 'q-7',
    stockCode: '600519',
    stockName: '贵州茅台',
    reportType: 'detailed',
    reportLanguage: 'zh',
    createdAt: '2026-11-20T08:00:00Z',
    currentPrice: 1528,
    changePct: 1.35,
  },
  summary: {
    analysisSummary: '震荡修复',
    operationAdvice: '观察',
    trendPrediction: '震荡',
    sentimentScore: 66,
  },
  strategy: { idealBuy: '1495.00元', secondaryBuy: '1450-1460元', stopLoss: '1425', takeProfit: '1620.00元' },
} as AnalysisReport;

describe('ReportSummary layout', () => {
  beforeEach(() => vi.clearAllMocks());

  it('lists levels around the report price with their distance', () => {
    render(<ReportSummary data={report} />);

    const row = (name: string) => within(screen.getByRole('row', { name: new RegExp(`^${name}`) }));
    expect(row('止盈目标').getByText('+6.02%')).toBeInTheDocument();
    expect(row('现价').getByText('1528.00')).toBeInTheDocument();
    expect(row('理想买入').getByText('-2.16%')).toBeInTheDocument();
    expect(row('止损价位').getByText('-6.74%')).toBeInTheDocument();
    // A range has no single distance.
    expect(row('二次买入').queryByText(/%/)).not.toBeInTheDocument();
  });

  it('shows the sentiment score with its label', () => {
    render(<ReportSummary data={report} />);

    expect(screen.getByRole('heading', { name: '市场情绪' })).toBeInTheDocument();
    expect(screen.getByText('66')).toBeInTheDocument();
    expect(screen.getByText('乐观')).toBeInTheDocument();
  });

  it('loads the full report into the page only when asked to', async () => {
    const { rerender } = render(<ReportSummary data={report} />);
    expect(historyApi.getMarkdown).not.toHaveBeenCalled();

    rerender(<ReportSummary data={report} showFullReport />);
    expect(await screen.findByRole('heading', { name: '资金面' })).toBeInTheDocument();
    expect(historyApi.getMarkdown).toHaveBeenCalledWith(7);
    expect(screen.queryByRole('button', { name: '关闭' })).not.toBeInTheDocument();
  });
});
