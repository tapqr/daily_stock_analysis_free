import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import WatchlistPage from '../WatchlistPage';

const { getWatchlist, saveWatchlist, parseImport, stockIndex } = vi.hoisted(() => ({
  getWatchlist: vi.fn(),
  saveWatchlist: vi.fn(),
  parseImport: vi.fn(),
  stockIndex: [
    { canonicalCode: '600519.SH', displayCode: '600519', nameZh: '贵州茅台', market: 'CN', assetType: 'stock', active: true },
    { canonicalCode: '000016.SZ', displayCode: '000016', nameZh: '深康佳A', market: 'CN', assetType: 'stock', active: true },
    { canonicalCode: 'sh000016', displayCode: 'sh000016', nameZh: '上证50', aliases: ['000016.SH'], market: 'CN', assetType: 'index', active: true },
    { canonicalCode: '00700.HK', displayCode: '00700', nameZh: '腾讯控股', market: 'HK', assetType: 'stock', active: true },
    { canonicalCode: 'AAPL', displayCode: 'AAPL', nameZh: '苹果', market: 'US', assetType: 'stock', active: true },
  ],
}));

vi.mock('../../api/systemConfig', async () => {
  const actual = await vi.importActual<typeof import('../../api/systemConfig')>('../../api/systemConfig');
  return { ...actual, systemConfigApi: { ...actual.systemConfigApi, getWatchlist, saveWatchlist } };
});
vi.mock('../../api/stocks', () => ({ stocksApi: { parseImport, extractFromImage: vi.fn() } }));
vi.mock('../../hooks/useStockIndex', () => ({
  useStockIndex: () => ({ index: stockIndex, loading: false, error: null, fallback: false, loaded: true }),
}));

function LocationProbe() {
  const location = useLocation();
  return <output data-testid="location">{JSON.stringify([location.pathname, location.state])}</output>;
}

function renderInRouter() {
  render(<MemoryRouter initialEntries={['/watchlist']}><WatchlistPage /><LocationProbe /></MemoryRouter>);
}

async function renderPage(codes: string[]) {
  getWatchlist.mockResolvedValue(codes);
  renderInRouter();
  await waitFor(() => expect(screen.getByLabelText('添加自选股')).toBeEnabled());
}

function add(value: string) {
  fireEvent.change(screen.getByLabelText('添加自选股'), { target: { value } });
  fireEvent.click(screen.getByRole('button', { name: '添加' }));
}

describe('WatchlistPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    saveWatchlist.mockImplementation(async (codes: string[]) => codes);
  });

  it('shows names and keeps an index apart from the stock with the same digits', async () => {
    await renderPage(['000016', 'sh000016', 'ZZZZ']);

    const rows = screen.getAllByRole('listitem');
    expect(within(rows[0]).getByText('深康佳A')).toBeInTheDocument();
    expect(within(rows[1]).getByText('上证50')).toBeInTheDocument();
    expect(within(rows[1]).getByText('指数')).toBeInTheDocument();
    expect(within(rows[2]).getByText('未收录名称')).toBeInTheDocument();
  });

  it.each([
    ['贵州茅台', '600519'],
    ['600519.SH', '600519'],
    ['腾讯控股', '00700.HK'],
    ['000016.SH', 'sh000016'],
    ['TSLA', 'TSLA'],
  ])('adds %s as %s', async (input, stored) => {
    await renderPage(['AAPL']);
    add(input);
    await waitFor(() => expect(saveWatchlist).toHaveBeenCalledWith(['AAPL', stored], ['AAPL']));
    expect(await screen.findByText(/^已添加/)).toBeInTheDocument();
    expect(screen.getByLabelText('添加自选股')).toHaveValue('');
  });

  it('does not save a stock that is already listed under another code form', async () => {
    await renderPage(['HK00700']);
    add('腾讯控股');
    expect(await screen.findByText('腾讯控股 已在自选股中')).toBeInTheDocument();
    expect(saveWatchlist).not.toHaveBeenCalled();
  });

  it('hands a single stock to the home page for analysis', async () => {
    await renderPage(['600519', 'ZZZZ']);
    fireEvent.click(screen.getByRole('button', { name: '分析 贵州茅台' }));
    expect(JSON.parse(screen.getByTestId('location').textContent ?? '')).toEqual([
      '/',
      { stockCode: '600519', stockName: '贵州茅台', autoAnalyze: true },
    ]);
    expect(saveWatchlist).not.toHaveBeenCalled();
  });

  it('reorders and removes single rows', async () => {
    await renderPage(['600519', 'AAPL', '00700']);
    fireEvent.click(screen.getByRole('button', { name: '置顶 腾讯控股' }));
    await waitFor(() => expect(saveWatchlist).toHaveBeenLastCalledWith(['00700', '600519', 'AAPL'], ['600519', 'AAPL', '00700']));
    await waitFor(() => expect(screen.getByRole('button', { name: '删除 苹果' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: '删除 苹果' }));
    await waitFor(() => expect(saveWatchlist).toHaveBeenLastCalledWith(['00700', '600519'], ['00700', '600519', 'AAPL']));
  });

  it('removes selected rows only after confirmation', async () => {
    await renderPage(['600519', 'AAPL', '00700']);
    fireEvent.click(screen.getByLabelText('选择 贵州茅台'));
    fireEvent.click(screen.getByLabelText('选择 腾讯控股'));
    fireEvent.click(screen.getByRole('button', { name: '删除选中（2）' }));
    expect(saveWatchlist).not.toHaveBeenCalled();
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '确定' }));
    await waitFor(() => expect(saveWatchlist).toHaveBeenCalledWith(['AAPL'], ['600519', 'AAPL', '00700']));
    expect(await screen.findByText('已删除 2 只')).toBeInTheDocument();
  });

  it('loads the latest list and keeps the input when another writer changed it', async () => {
    await renderPage(['600519']);
    saveWatchlist.mockRejectedValueOnce({ response: { status: 409, data: { detail: { error: 'config_conflict', message: 'x' } } } });
    getWatchlist.mockResolvedValue(['600519', '00700']);
    add('AAPL');
    expect(await screen.findByText(/已在其他地方更新/)).toBeInTheDocument();
    expect(screen.getByText('腾讯控股')).toBeInTheDocument();
    expect(screen.getByLabelText('添加自选股')).toHaveValue('AAPL');
  });

  it('blocks editing when the list cannot be loaded', async () => {
    getWatchlist.mockRejectedValueOnce(new Error('offline'));
    renderInRouter();
    expect(await screen.findByText('自选股加载失败，请重试。')).toBeInTheDocument();
    expect(screen.queryByText('还没有自选股')).not.toBeInTheDocument();
    expect(screen.getByLabelText('添加自选股')).toBeDisabled();

    getWatchlist.mockResolvedValue(['600519']);
    fireEvent.click(screen.getByRole('button', { name: '重试' }));
    expect(await screen.findByText('贵州茅台')).toBeInTheDocument();
  });

  it('imports only codes that are not listed yet', async () => {
    await renderPage(['600519']);
    parseImport.mockResolvedValue({
      codes: ['600519', 'AAPL'],
      items: [
        { code: '600519', name: '贵州茅台', confidence: 'high' },
        { code: 'AAPL', name: '苹果', confidence: 'high' },
      ],
    });
    fireEvent.click(screen.getByRole('button', { name: '批量导入' }));
    fireEvent.change(screen.getByPlaceholderText(/粘贴/), { target: { value: '600519 AAPL' } });
    fireEvent.click(screen.getByRole('button', { name: '解析' }));
    fireEvent.click(await screen.findByRole('button', { name: '合并到自选股' }));
    await waitFor(() => expect(saveWatchlist).toHaveBeenCalledWith(['600519', 'AAPL'], ['600519']));
    expect(await screen.findByText('已导入 1 只')).toBeInTheDocument();
  });
});
