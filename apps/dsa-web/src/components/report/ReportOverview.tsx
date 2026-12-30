import type React from 'react';
import type {
  ReportDetails as ReportDetailsType,
  ReportMeta,
  ReportSummary as ReportSummaryType,
} from '../../types/analysis';
import { Badge, Button, Card } from '../common';
import { formatDateTime } from '../../utils/format';
import { getMarketPhaseSummaryLabel, getPartialBarLabel } from '../../utils/marketPhase';
import {
  getCandlestickRows,
  getReportText,
  normalizeReportLanguage,
} from '../../utils/reportLanguage';
import { useUiLanguage } from '../../contexts/UiLanguageContext';
import { ShareImageButton } from './ShareImageButton';

interface ReportOverviewProps {
  meta: ReportMeta;
  summary: ReportSummaryType;
  details?: ReportDetailsType;
  isHistory?: boolean;
  watchlist?: {
    isInWatchlist: (code: string) => boolean;
    onToggle: (code: string) => void;
    isActioning: boolean;
    actionMessage: string | null;
  };
}

type BoardStatus = 'leading' | 'lagging';

type BoardSignal = {
  status: BoardStatus;
  changePct?: number;
};

type BoardSignalMaps = {
  sectors: Map<string, BoardSignal>;
  concepts: Map<string, BoardSignal>;
};

type PreparedBoard = {
  key: string;
  name: string;
  signal?: BoardSignal;
};

const normalizeBoardName = (value?: string): string =>
  (value || '').trim().replace(/\s+/g, ' ');

const normalizeBoardType = (value?: string): 'sector' | 'concept' | null => {
  const normalized = (value || '').trim().toLowerCase();
  if (!normalized) {
    return null;
  }
  if (['行业', '行业板块', 'industry', 'sector'].includes(normalized)) {
    return 'sector';
  }
  if (['概念', '概念板块', '题材', 'concept', 'theme'].includes(normalized)) {
    return 'concept';
  }
  return null;
};

const coerceFiniteNumber = (value: unknown): number | undefined => {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : undefined;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim().replace(/%$/, '');
    if (!trimmed) {
      return undefined;
    }
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : undefined;
  }
  return undefined;
};

const buildRankingSignalMap = (rankings?: ReportDetailsType['sectorRankings']): Map<string, BoardSignal> => {
  const signalMap = new Map<string, BoardSignal>();
  const topBoards = Array.isArray(rankings?.top) ? rankings.top : [];
  const bottomBoards = Array.isArray(rankings?.bottom) ? rankings.bottom : [];

  topBoards.forEach((item) => {
    const normalizedName = normalizeBoardName(item?.name);
    const changePct = coerceFiniteNumber(item?.changePct);
    if (!normalizedName || changePct === undefined) {
      return;
    }
    signalMap.set(normalizedName, {
      status: 'leading',
      changePct,
    });
  });

  bottomBoards.forEach((item) => {
    const normalizedName = normalizeBoardName(item?.name);
    const changePct = coerceFiniteNumber(item?.changePct);
    if (!normalizedName || changePct === undefined) {
      return;
    }
    signalMap.set(normalizedName, {
      status: 'lagging',
      changePct,
    });
  });

  return signalMap;
};

const buildBoardSignalMaps = (details?: ReportDetailsType): BoardSignalMaps => ({
  sectors: buildRankingSignalMap(details?.sectorRankings),
  concepts: buildRankingSignalMap(details?.conceptRankings),
});

const resolveBoardSignal = (
  board: { name?: string; type?: string },
  signalMaps: BoardSignalMaps,
): BoardSignal | undefined => {
  const boardName = normalizeBoardName(board.name);
  if (!boardName) {
    return undefined;
  }
  const boardType = normalizeBoardType(board.type);
  if (boardType === 'sector') {
    return signalMaps.sectors.get(boardName);
  }
  if (boardType === 'concept') {
    return signalMaps.concepts.get(boardName);
  }
  const sectorSignal = signalMaps.sectors.get(boardName);
  const conceptSignal = signalMaps.concepts.get(boardName);
  if (sectorSignal && !conceptSignal) {
    return sectorSignal;
  }
  if (conceptSignal && !sectorSignal) {
    return conceptSignal;
  }
  return undefined;
};

const buildPreparedRelatedBoards = (
  boards: ReportDetailsType['belongBoards'],
  signalMaps: BoardSignalMaps,
): PreparedBoard[] => {
  if (!Array.isArray(boards)) {
    return [];
  }

  return boards.reduce<PreparedBoard[]>((preparedBoards, board, index) => {
    const boardName = normalizeBoardName(board?.name);
    if (!boardName) {
      return preparedBoards;
    }
    preparedBoards.push({
      key: `${boardName}-${board?.code || index}`,
      name: boardName,
      signal: resolveBoardSignal(board, signalMaps),
    });
    return preparedBoards;
  }, []);
};

/**
 * 报告概览区组件
 */
export const ReportOverview: React.FC<ReportOverviewProps> = ({
  meta,
  summary,
  details,
  watchlist,
}) => {
  const { t } = useUiLanguage();
  const reportLanguage = normalizeReportLanguage(meta.reportLanguage);
  const text = getReportText(reportLanguage);
  const patternRows = getCandlestickRows(
    details?.candlestickPatterns,
    reportLanguage,
  );
  const marketPhaseLabel = getMarketPhaseSummaryLabel(meta.marketPhaseSummary, reportLanguage);
  const partialBarLabel = meta.marketPhaseSummary?.isPartialBar === true
    ? getPartialBarLabel(reportLanguage)
    : null;
  const relatedBoards = (Array.isArray(details?.belongBoards) ? details.belongBoards : [])
    .filter((board) => normalizeBoardName(board?.name).length > 0);
  const boardSignals = buildBoardSignalMaps(details);
  const preparedRelatedBoards = buildPreparedRelatedBoards(relatedBoards, boardSignals);

  const getPriceChangeStyle = (changePct: number | undefined): React.CSSProperties | undefined => {
    if (changePct === undefined || changePct === null) {
      return undefined;
    }

    if (changePct > 0) {
      return { color: 'var(--home-price-up)' };
    }

    if (changePct < 0) {
      return { color: 'var(--home-price-down)' };
    }

    return undefined;
  };

  const formatChangePct = (changePct: number | undefined): string => {
    if (changePct === undefined || changePct === null) return '--';
    const sign = changePct > 0 ? '+' : '';
    return `${sign}${changePct.toFixed(2)}%`;
  };

  const getBoardStatusLabel = (status: BoardStatus): string => {
    if (status === 'leading') {
      return text.leadingBoard;
    }
    return text.laggingBoard;
  };

  const getBoardStatusVariant = (status: BoardStatus): 'success' | 'danger' => {
    if (status === 'leading') {
      return 'success';
    }
    return 'danger';
  };

  const renderBoardChip = (board: PreparedBoard) => (
    <div
      key={board.key}
      className="inline-flex shrink-0 items-center gap-2 text-sm"
    >
      <span className="home-accent-chip px-2 py-0.5 text-xs font-medium">
        {board.name}
      </span>
      {board.signal && (
        <Badge
          variant={getBoardStatusVariant(board.signal.status)}
          className="home-board-status-badge shadow-none"
        >
          {getBoardStatusLabel(board.signal.status)}
        </Badge>
      )}
      {board.signal && board.signal.changePct !== undefined && board.signal.changePct !== null && (
        <span
          className="text-xs "
          style={getPriceChangeStyle(board.signal.changePct)}
        >
          {formatChangePct(board.signal.changePct)}
        </span>
      )}
    </div>
  );

  const showWatchlistAction = Boolean(watchlist) && meta.reportType !== 'market_review' && meta.assetType !== 'index';

  return (
    <Card variant="bordered" padding="md" className="home-panel-card">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h2 className="text-2xl font-semibold leading-tight text-foreground">
            {meta.stockName || meta.stockCode}
          </h2>
          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-secondary-text">
            <span>{meta.stockCode}</span>
            {marketPhaseLabel ? (
              <Badge variant="info" className="shrink-0 gap-1.5 shadow-none" aria-label={marketPhaseLabel}>
                {marketPhaseLabel}
              </Badge>
            ) : null}
            {partialBarLabel ? (
              <Badge variant="warning" className="shrink-0 shadow-none" aria-label={partialBarLabel}>
                {partialBarLabel}
              </Badge>
            ) : null}
            <span className="text-muted-text">{formatDateTime(meta.createdAt)}</span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          {meta.currentPrice != null && (
            <div className="flex items-baseline gap-2.5" style={getPriceChangeStyle(meta.changePct)}>
              <span className="num text-3xl font-semibold leading-none 2xl:text-4xl">
                {meta.currentPrice.toFixed(2)}
              </span>
              <span className="num text-lg font-semibold leading-none">
                {formatChangePct(meta.changePct)}
              </span>
            </div>
          )}
          <div className="flex items-center gap-2">
            {watchlist && showWatchlistAction ? (
              <Button
                variant="secondary"
                size="sm"
                isLoading={watchlist.isActioning}
                onClick={() => watchlist.onToggle(meta.stockCode)}
              >
                {watchlist.isInWatchlist(meta.stockCode) ? t('report.removeFromWatchlist') : t('report.addToWatchlist')}
              </Button>
            ) : null}
            <ShareImageButton
              recordId={meta.id}
              reportTitle={`${meta.stockName || meta.stockCode}-${meta.stockCode}`}
              reportLanguage={reportLanguage}
            />
          </div>
        </div>
      </div>
      {watchlist?.actionMessage && showWatchlistAction ? (
        <p className="mt-2 text-xs text-secondary-text">{watchlist.actionMessage}</p>
      ) : null}

      {/* 关键结论 */}
      <div className="home-divider mt-4 border-t pt-4">
        <h3 className="text-sm font-semibold text-foreground">{text.keyInsights}</h3>
        <p className="mt-1.5 max-w-[78ch] whitespace-pre-wrap text-left text-base leading-7 text-foreground">
          {summary.analysisSummary || text.noAnalysisSummary}
        </p>
        {patternRows.length > 0 ? (
          <div className="mt-4 border-t border-border/60 pt-3 text-left">
            <span className="label-uppercase">{text.candlestickPatterns}</span>
            <ul className="mt-1 divide-y divide-border/50">
              {patternRows.map(({ patternId, name, confirmedDate, direction, label }) => (
                <li key={patternId} className="flex items-center gap-3 py-2 text-sm">
                  <span className="min-w-0 flex-1 font-medium text-foreground">{name}</span>
                  <time dateTime={confirmedDate} className="shrink-0 text-xs tabular-nums text-muted-text">
                    {confirmedDate}
                  </time>
                  <span className={`shrink-0 whitespace-nowrap rounded-md px-2 py-1 text-xs font-medium ${
                    direction === 'bullish' ? 'bg-success/10 text-success' : 'bg-danger/10 text-danger'
                  }`}>
                    {label}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {details?.emptyNewsDisclosure ? (
          <p
            role="note"
            className="mt-3 rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-left text-sm leading-6 text-foreground"
          >
            {details.emptyNewsDisclosure}
          </p>
        ) : null}
      </div>

      <div className="mt-4 grid grid-cols-1 gap-x-8 gap-y-4 md:grid-cols-2">
        <div>
          <h4 className="text-sm font-semibold text-foreground">{text.actionAdvice}</h4>
          <p className="mt-1.5 text-base leading-7 text-foreground">{summary.operationAdvice || text.noAdvice}</p>
        </div>
        <div>
          <h4 className="text-sm font-semibold text-foreground">{text.trendPrediction}</h4>
          <p className="mt-1.5 text-base leading-7 text-foreground">{summary.trendPrediction || text.noPrediction}</p>
        </div>
      </div>

      {preparedRelatedBoards.length > 0 && (
        <section
          aria-label={text.relatedBoards}
          className="home-divider mt-4 flex min-w-0 max-w-full items-center gap-3 border-t pt-3 text-left"
        >
          <h3 className="shrink-0 text-sm text-secondary-text">{text.relatedBoards}</h3>
          <div className="home-related-board-list flex min-h-6 w-full min-w-0 max-w-full flex-nowrap items-center gap-2 overflow-x-auto overscroll-x-contain touch-pan-x">
            {preparedRelatedBoards.map(renderBoardChip)}
          </div>
        </section>
      )}
    </Card>
  );
};
