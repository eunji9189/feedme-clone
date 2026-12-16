import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";

// 원문 HTML은 렌더링하지 않고(react-markdown 기본값), 위험한 URL 스킴은 기본 변환기가 제거한다.
const components: Components = {
  h1: (props) => <h1 className="mt-6 mb-2 text-xl leading-snug font-semibold first:mt-0" {...props} />,
  h2: (props) => <h2 className="mt-6 mb-2 text-lg leading-snug font-semibold first:mt-0" {...props} />,
  h3: (props) => <h3 className="mt-5 mb-1.5 text-base font-semibold first:mt-0" {...props} />,
  h4: (props) => <h4 className="mt-4 mb-1 text-sm font-semibold first:mt-0" {...props} />,
  p: (props) => <p className="mb-3 last:mb-0" {...props} />,
  ul: (props) => <ul className="mb-3 list-disc pl-5 last:mb-0" {...props} />,
  ol: (props) => <ol className="mb-3 list-decimal pl-5 last:mb-0" {...props} />,
  li: (props) => <li className="my-0.5" {...props} />,
  blockquote: (props) => (
    <blockquote className="mb-3 border-l-2 pl-3.5 text-muted-foreground last:mb-0" {...props} />
  ),
  a: (props) => (
    <a
      className="underline underline-offset-4"
      target="_blank"
      rel="noopener noreferrer"
      {...props}
    />
  ),
  code: (props) => <code className="rounded bg-muted px-1 py-0.5 font-mono text-[0.9em]" {...props} />,
  pre: (props) => (
    <pre
      className="mb-3 overflow-x-auto rounded-md bg-muted p-3 last:mb-0 [&_code]:bg-transparent [&_code]:p-0"
      {...props}
    />
  ),
  hr: (props) => <hr className="my-5 border-border" {...props} />,
  img: ({ alt, ...props }) => (
    // 외부 이미지 크기를 알 수 없으므로 next/image 대신 일반 img를 쓴다.
    // eslint-disable-next-line @next/next/no-img-element
    <img alt={alt ?? ""} className="my-3 h-auto max-w-full rounded-md" loading="lazy" {...props} />
  ),
  table: (props) => (
    <div className="mb-3 overflow-x-auto last:mb-0">
      <table className="w-full border-collapse text-sm" {...props} />
    </div>
  ),
  th: (props) => <th className="border px-2 py-1 text-left font-medium" {...props} />,
  td: (props) => <td className="border px-2 py-1" {...props} />,
};

export function MarkdownView({ markdown }: { markdown: string }) {
  return (
    <article
      aria-label="변환된 Markdown 본문"
      tabIndex={0}
      className="max-h-80 overflow-y-auto text-sm leading-relaxed wrap-anywhere"
    >
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>{markdown}</ReactMarkdown>
    </article>
  );
}
