import type React from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

interface ReportMarkdownBodyProps {
  content: string;
  className?: string;
  testId?: string;
}

export const ReportMarkdownBody: React.FC<ReportMarkdownBodyProps> = ({
  content,
  className = '',
  testId,
}) => (
  <div
    data-testid={testId}
    className={`home-markdown-prose prose max-w-none break-words ${className}`}
  >
    <Markdown remarkPlugins={[remarkGfm]}>
      {content}
    </Markdown>
  </div>
);
