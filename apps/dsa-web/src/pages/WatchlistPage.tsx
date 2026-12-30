import type React from 'react';
import { useCallback, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpToLine, Play, Plus, RefreshCw, Star, Trash2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { getParsedApiError } from '../api/error';
import {
  AppPage,
  Button,
  Card,
  Checkbox,
  Collapsible,
  ConfirmDialog,
  EmptyState,
  InlineAlert,
  Loading,
  PageHeader,
} from '../components/common';
import { IntelligentImport } from '../components/settings';
import { MarketBadge, StockAutocomplete } from '../components/StockAutocomplete';
import { useUiLanguage } from '../contexts/UiLanguageContext';
import { useStockIndex } from '../hooks/useStockIndex';
import { useWatchlist } from '../hooks/useWatchlist';
import type { StockIndexItem } from '../types/stockIndex';
import {
  buildStockIndexByKey,
  resolveRegisteredIndexCanonical,
  resolveStockNameFromIndex,
  toAssetAwareCodeKey,
} from '../utils/stockCode';

type Notice = { variant: 'success' | 'info' | 'warning' | 'danger'; message: string };

const BARE_CODE_MARKETS = new Set(['CN', 'BSE', 'ETF']);

/** A-shares keep the usual bare six digits; other markets and indices need their full code. */
function toStoredCode(item: StockIndexItem): string {
  return item.assetType !== 'index' && BARE_CODE_MARKETS.has(item.market)
    ? item.displayCode
    : item.canonicalCode;
}

const WatchlistPage: React.FC = () => {
  const { language, t } = useUiLanguage();
  const navigate = useNavigate();
  const { index } = useStockIndex();
  const getCodeKey = useCallback(
    (code: string) => resolveRegisteredIndexCanonical(index, code) ?? toAssetAwareCodeKey(code),
    [index],
  );
  const {
    watchlistCodes: codes,
    isLoading,
    loadFailed,
    isActioning,
    isInWatchlist,
    saveWatchlist,
    refresh,
  } = useWatchlist(getCodeKey);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [notice, setNotice] = useState<Notice | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const itemByKey = useMemo(() => buildStockIndexByKey(index), [index]);

  const rows = useMemo(
    () => codes.map((code) => ({ code, item: itemByKey.get(getCodeKey(code)) })),
    [codes, getCodeKey, itemByKey],
  );
  const selectedCodes = codes.filter((code) => selected.has(code));
  const isBusy = isLoading || isActioning;

  const describe = (code: string) => itemByKey.get(getCodeKey(code))?.nameZh ?? code;

  /** Saves the list and resolves to an error message, or null on success. */
  const save = async (nextCodes: string[], success: string): Promise<string | null> => {
    setNotice(null);
    try {
      await saveWatchlist(nextCodes);
      setNotice({ variant: 'success', message: success });
      return null;
    } catch (error) {
      const parsed = getParsedApiError(error, language);
      if (parsed.status === 409) {
        await refresh();
        return t('watchlistPage.conflict');
      }
      return parsed.message;
    }
  };

  const saveAndReport = async (nextCodes: string[], success: string): Promise<boolean> => {
    const message = await save(nextCodes, success);
    if (message) {
      setNotice({ variant: 'danger', message });
    }
    return message === null;
  };

  const handleAdd = async (input: string) => {
    const trimmed = input.trim();
    if (!trimmed || isBusy) return;
    const byName = resolveStockNameFromIndex(index, trimmed);
    const lookupCode = byName.status === 'unique' ? byName.canonicalCode : trimmed;
    const item = itemByKey.get(getCodeKey(lookupCode));
    const code = item ? toStoredCode(item) : lookupCode;
    if (isInWatchlist(code)) {
      setNotice({ variant: 'info', message: t('watchlistPage.alreadyAdded', { name: describe(code) }) });
      setQuery('');
      return;
    }
    if (await saveAndReport([...codes, code], t('watchlistPage.added', { name: describe(code) }))) {
      setQuery('');
    }
  };

  const handleMove = (from: number, to: number) => {
    const nextCodes = codes.slice();
    const [code] = nextCodes.splice(from, 1);
    nextCodes.splice(to, 0, code);
    void save(nextCodes, '').then((message) => {
      setNotice(message ? { variant: 'danger', message } : null);
    });
  };

  const handleRemoveSelected = async () => {
    setConfirmOpen(false);
    const removing = new Set(selectedCodes);
    if (await saveAndReport(
      codes.filter((code) => !removing.has(code)),
      t('watchlistPage.removedSelected', { count: removing.size }),
    )) {
      setSelected(new Set());
    }
  };

  const handleImport = async (picked: string[]) => {
    const added = picked.filter((code) => !isInWatchlist(code));
    if (added.length === 0) {
      setNotice({ variant: 'info', message: t('watchlistPage.importNothingNew') });
      return;
    }
    const message = await save([...codes, ...added], t('watchlistPage.imported', { count: added.length }));
    if (message) {
      throw new Error(message);
    }
  };

  /** The home page starts the analysis and shows its progress and report. */
  const handleAnalyze = (code: string, stockName?: string) => {
    navigate('/', { state: { stockCode: code, stockName, autoAnalyze: true } });
  };

  const toggle = (code: string) => {
    setSelected((previous) => {
      const next = new Set(previous);
      if (!next.delete(code)) next.add(code);
      return next;
    });
  };

  return (
    <AppPage className="space-y-4">
      <PageHeader
        title={t('watchlistPage.title')}
        description={t('watchlistPage.description')}
        actions={(
          <Button variant="secondary" size="sm" disabled={isBusy} onClick={() => void refresh()}>
            <RefreshCw className="h-4 w-4" />
            {t('watchlistPage.refresh')}
          </Button>
        )}
      />

      <Card padding="md">
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="min-w-0 flex-1">
            <StockAutocomplete
              value={query}
              onChange={setQuery}
              onSubmit={(code) => void handleAdd(code)}
              disabled={isLoading || loadFailed}
              placeholder={t('watchlistPage.searchPlaceholder')}
              ariaLabel={t('watchlistPage.searchLabel')}
            />
          </div>
          <Button
            className="h-11 shrink-0"
            disabled={isBusy || loadFailed || !query.trim()}
            onClick={() => void handleAdd(query)}
          >
            <Plus className="h-4 w-4" />
            {t('watchlistPage.add')}
          </Button>
        </div>
      </Card>

      <div aria-live="polite">
        {notice ? <InlineAlert variant={notice.variant} message={notice.message} /> : null}
      </div>

      {loadFailed ? (
        <InlineAlert
          variant="danger"
          message={t('watchlistPage.loadFailed')}
          action={<Button variant="secondary" size="sm" onClick={() => void refresh()}>{t('common.retry')}</Button>}
        />
      ) : isLoading ? (
        <Loading />
      ) : codes.length === 0 ? (
        <EmptyState
          icon={<Star className="h-8 w-8" />}
          title={t('watchlistPage.emptyTitle')}
          description={t('watchlistPage.emptyDescription')}
        />
      ) : (
        <Card padding="none">
          <div className="flex min-h-14 flex-wrap items-center justify-between gap-3 border-b border-border/60 px-4 py-2">
            <div className="flex items-center gap-4">
              <Checkbox
                label={t('watchlistPage.selectAll')}
                checked={selectedCodes.length === codes.length}
                disabled={isBusy}
                onChange={(event) => setSelected(new Set(event.target.checked ? codes : []))}
              />
              <span className="text-sm text-secondary-text">{t('watchlistPage.count', { count: codes.length })}</span>
            </div>
            {selectedCodes.length > 0 ? (
              <Button variant="danger-subtle" size="sm" disabled={isBusy} onClick={() => setConfirmOpen(true)}>
                <Trash2 className="h-4 w-4" />
                {t('watchlistPage.deleteSelected', { count: selectedCodes.length })}
              </Button>
            ) : null}
          </div>
          <ul className="gap-x-8 px-4 2xl:columns-2 min-[137.5rem]:columns-3">
            {rows.map(({ code, item }, position) => {
              const name = item?.nameZh ?? code;
              return (
                <li key={code} className="flex break-inside-avoid items-center gap-3 border-b border-border/50 py-2">
                  <Checkbox
                    aria-label={t('watchlistPage.selectAria', { name })}
                    checked={selected.has(code)}
                    disabled={isBusy}
                    onChange={() => toggle(code)}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-foreground">
                      {item?.nameZh ?? t('watchlistPage.nameUnknown')}
                    </p>
                    <p className="truncate font-mono text-xs text-secondary-text">{code}</p>
                  </div>
                  {item ? (
                    <span className="hidden sm:inline-flex">
                      <MarketBadge market={item.assetType === 'index' ? 'INDEX' : item.market} language={language} />
                    </span>
                  ) : null}
                  <div className="flex shrink-0 items-center">
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={t('watchlist.analyzeOneAria', { name })}
                      disabled={isBusy}
                      onClick={() => handleAnalyze(code, item?.nameZh)}
                    >
                      <Play className="h-4 w-4 text-primary" />
                      <span className="hidden sm:inline">{t('home.analyze')}</span>
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="hidden sm:inline-flex"
                      aria-label={t('watchlistPage.moveTopAria', { name })}
                      disabled={isBusy || position === 0}
                      onClick={() => handleMove(position, 0)}
                    >
                      <ArrowUpToLine className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={t('watchlistPage.moveUpAria', { name })}
                      disabled={isBusy || position === 0}
                      onClick={() => handleMove(position, position - 1)}
                    >
                      <ArrowUp className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={t('watchlistPage.moveDownAria', { name })}
                      disabled={isBusy || position === codes.length - 1}
                      onClick={() => handleMove(position, position + 1)}
                    >
                      <ArrowDown className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={t('watchlistPage.deleteAria', { name })}
                      disabled={isBusy}
                      onClick={() => void saveAndReport(
                        codes.filter((_, itemPosition) => itemPosition !== position),
                        t('watchlistPage.removed', { name }),
                      )}
                    >
                      <Trash2 className="h-4 w-4 text-danger" />
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      <Collapsible title={t('watchlistPage.import')}>
        <IntelligentImport onImportCodes={handleImport} disabled={isBusy || loadFailed} />
      </Collapsible>

      <ConfirmDialog
        isOpen={confirmOpen}
        isDanger
        title={t('watchlistPage.deleteSelectedTitle')}
        message={t('watchlistPage.deleteSelectedMessage', { count: selectedCodes.length })}
        confirmDisabled={isActioning}
        onConfirm={() => void handleRemoveSelected()}
        onCancel={() => setConfirmOpen(false)}
      />
    </AppPage>
  );
};

export default WatchlistPage;
