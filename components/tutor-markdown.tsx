import ReactMarkdown from 'react-markdown';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';

export function normalizeTutorMarkdown(value: string) {
  return value
    .replace(/^\s*["']{3}\s*/, '')
    .replace(/["']{3}\s*$/, '')
    .replace(/\\(?:\r\n|\n|\r)/g, '\n')
    .replace(/\\(?=[\\`*_{}\[\]()#+\-.!|>~$])/g, '')
    .replace(/&#x20;/gi, ' ')
    .replace(/&nbsp;/gi, ' ')
    .trim();
}

export function TutorMarkdown({ content }: { content: string }) {
  return <div className="tutor-markdown">
    <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>{normalizeTutorMarkdown(content)}</ReactMarkdown>
  </div>;
}
