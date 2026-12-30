import type React from 'react';
import { getSentimentLabel, type ReportLanguage } from '../../types/analysis';
import { getReportText } from '../../utils/reportLanguage';
import { Card } from '../common';

interface ReportSentimentProps {
  score: number;
  language: ReportLanguage;
}

/** Sentiment score on a flat 0-100 scale. */
export const ReportSentiment: React.FC<ReportSentimentProps> = ({ score, language }) => {
  const text = getReportText(language);
  const position = Math.min(100, Math.max(0, score));

  return (
    <Card variant="bordered" padding="sm" className="home-panel-card">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-base font-semibold text-foreground">{text.marketSentiment}</h3>
        <p className="flex items-baseline gap-2">
          <span className="text-2xl font-semibold leading-none text-foreground">{score}</span>
          <span className="text-sm text-secondary-text">{getSentimentLabel(score, language)}</span>
        </p>
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-border" aria-hidden="true">
        <div className="h-full rounded-full bg-primary" style={{ width: `${position}%` }} />
      </div>
      <div className="mt-1.5 flex justify-between text-xs text-muted-text" aria-hidden="true">
        <span>0</span>
        <span>50</span>
        <span>100</span>
      </div>
    </Card>
  );
};
