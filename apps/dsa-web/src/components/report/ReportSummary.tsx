import React, { useState } from 'react';
import type { AnalysisResult, AnalysisReport } from '../../types/analysis';
import { ReportOverview } from './ReportOverview';
import { ReportStrategy } from './ReportStrategy';
import { ReportSentiment } from './ReportSentiment';
import { ReportMarkdownInline } from './ReportMarkdownDrawer';
import { ReportNews } from './ReportNews';
import { ReportDetails } from './ReportDetails';
import { ReportDiagnostics } from './ReportDiagnostics';
import { MarketReviewReportView } from './MarketReviewReportView';
import { StrategyConsensusStrip } from './StrategyConsensusStrip';
import { getReportText, normalizeReportLanguage } from '../../utils/reportLanguage';

interface ReportSummaryProps {
  data: AnalysisResult | AnalysisReport;
  isHistory?: boolean;
  /** 自选相关 */
  watchlist?: {
    isInWatchlist: (code: string) => boolean;
    onToggle: (code: string) => void;
    isActioning: boolean;
    actionMessage: string | null;
  };
  onOpenRunFlow?: (recordId: number) => void;
  /** Lay the full Markdown report out in the page (wide screens). */
  showFullReport?: boolean;
}

/**
 * 完整报告展示组件
 * 按主体内容优先、透明度信息后置的顺序展示报告。
 */
export const ReportSummary: React.FC<ReportSummaryProps> = ({
  data,
  isHistory = false,
  watchlist,
  onOpenRunFlow,
  showFullReport = false,
}) => {
  const [chartContainer, setChartContainer] = useState<HTMLDivElement | null>(null);
  // 兼容 AnalysisResult 和 AnalysisReport 两种数据格式
  const report: AnalysisReport = 'report' in data ? data.report : data;
  // 使用 report id，因为 queryId 在批量分析时可能重复，且历史报告详情接口需要 recordId 来获取关联资讯和详情数据
  const recordId = report.meta.id;
  const diagnosticSummary = 'diagnosticSummary' in data ? data.diagnosticSummary : undefined;

  const { meta, summary, strategy, details } = report;
  const reportLanguage = normalizeReportLanguage(meta.reportLanguage);
  const text = getReportText(reportLanguage);
  const modelUsed = (meta.modelUsed || '').trim();
  const shouldShowModel = Boolean(
    modelUsed && !['unknown', 'error', 'none', 'null', 'n/a'].includes(modelUsed.toLowerCase()),
  );

  if (meta.reportType === 'market_review') {
    return (
      <MarketReviewReportView
        report={report}
        recordId={recordId}
        reportLanguage={reportLanguage}
        onOpenRunFlow={onOpenRunFlow}
      />
    );
  }

  return (
    <div className="@container animate-fade-in pb-8">
      {/* 窄屏单栏：概览 → 情绪/点位 → 其余；宽屏时情绪/点位固定在右栏 */}
      <div className="grid grid-cols-1 gap-3 @4xl:grid-cols-[minmax(0,1fr)_21rem] @4xl:grid-rows-[auto_1fr] @7xl:grid-cols-[minmax(0,1fr)_26rem]">
        <div className="min-w-0 space-y-3">
          <ReportOverview
            meta={meta}
            summary={summary}
            details={details}
            isHistory={isHistory}
            watchlist={watchlist}
          />
          {/* 多策略共识摘要条（issue #2071，仅多策略模式有数据时渲染） */}
          <StrategyConsensusStrip consensus={details?.strategyConsensus} language={reportLanguage} />
        </div>

        <div className="grid min-w-0 items-start gap-3 self-start @2xl:grid-cols-[2fr_3fr] @4xl:sticky @4xl:top-0 @4xl:col-start-2 @4xl:row-span-2 @4xl:row-start-1 @4xl:grid-cols-1">
          <ReportSentiment score={summary.sentimentScore} language={reportLanguage} />
          <ReportStrategy
            strategy={strategy}
            language={reportLanguage}
            recordId={recordId}
            stockCode={meta.stockCode}
            currentPrice={meta.currentPrice}
            historical={isHistory}
            reportDate={meta.createdAt}
            chartContainer={chartContainer}
          />
        </div>

        <div className="min-w-0 space-y-3">
          <div ref={setChartContainer} className="empty:hidden" />
          <div className={showFullReport ? 'grid items-start gap-3 @[100rem]:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]' : undefined}>
            {showFullReport && recordId ? (
              <ReportMarkdownInline
                recordId={recordId}
                stockName={meta.stockName}
                stockCode={meta.stockCode}
                reportLanguage={reportLanguage}
              />
            ) : null}
            <div className="min-w-0 space-y-3">
              <ReportNews recordId={recordId} limit={8} language={reportLanguage} />

              <ReportDiagnostics
                recordId={recordId}
                summary={diagnosticSummary}
                overview={details?.analysisContextPackOverview}
                language={reportLanguage}
                onOpenRunFlow={onOpenRunFlow}
              />

              {/* 透明度与追溯区 */}
              <ReportDetails details={details} recordId={recordId} language={reportLanguage} />
            </div>
          </div>

          {/* 分析模型标记（Issue #528）— 报告末尾 */}
          {shouldShowModel && (
            <p className="px-1 text-xs text-muted-text">
              {text.analysisModel}: {modelUsed}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
