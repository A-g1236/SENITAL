import React from 'react';
import ReactMarkdown, { type Components, type ExtraProps } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { getHighlighter, type Highlighter } from 'shiki';
import { cn } from '@/lib/utils';

// Props for the code component - omit 'ref' since we don't forward it
type CodeComponentProps = Omit<React.ComponentProps<'code'>, 'ref'> & {
  inline?: boolean;
  node?: unknown;
};

// Initialize shiki highlighter
let highlighter: Highlighter | null = null;

const getHighlighterInstance = async () => {
  if (!highlighter) {
    highlighter = await getHighlighter({
      themes: ['github-dark'],
      langs: ['tsx', 'ts', 'js', 'jsx', 'json', 'css', 'html', 'md', 'py', 'java', 'c', 'cpp', 'rust', 'go'],
    });
  }
  return highlighter;
};

interface MarkdownRendererProps {
  children: string;
  className?: string;
}

const MarkdownRenderer = ({ children, className }: MarkdownRendererProps) => {
  const [themeLoaded, setThemeLoaded] = React.useState(false);

  React.useEffect(() => {
    getHighlighterInstance().then(() => setThemeLoaded(true));
  }, []);

  const components: Partial<Components> = {
    h1: ({ node, className: nodeClassName, ...props }) => (
      <h1 className={cn('text-3xl font-bold mb-4 mt-6', nodeClassName)} {...props} />
    ),
    h2: ({ node, className: nodeClassName, ...props }) => (
      <h2 className={cn('text-2xl font-bold mb-3 mt-5', nodeClassName)} {...props} />
    ),
    h3: ({ node, className: nodeClassName, ...props }) => (
      <h3 className={cn('text-xl font-semibold mb-2 mt-4', nodeClassName)} {...props} />
    ),
    h4: ({ node, className: nodeClassName, ...props }) => (
      <h4 className={cn('text-lg font-semibold mb-2 mt-3', nodeClassName)} {...props} />
    ),
    h5: ({ node, className: nodeClassName, ...props }) => (
      <h5 className={cn('text-base font-semibold mb-1 mt-2', nodeClassName)} {...props} />
    ),
    h6: ({ node, className: nodeClassName, ...props }) => (
      <h6 className={cn('text-sm font-semibold mb-1 mt-2', nodeClassName)} {...props} />
    ),
    p: ({ node, className: nodeClassName, ...props }) => (
      <p className={cn('mb-4 leading-relaxed', nodeClassName)} {...props} />
    ),
    strong: ({ node, className: nodeClassName, ...props }) => (
      <strong className={cn('font-bold text-foreground', nodeClassName)} {...props} />
    ),
    em: ({ node, className: nodeClassName, ...props }) => (
      <em className={cn('italic', nodeClassName)} {...props} />
    ),
     code: (props: CodeComponentProps) => {
       const { inline, className: nodeClassName, children, node: _node, ...rest } = props;
       const codeContent = String(children).replace(/\n$/, '');

       if (inline) {
         return (
           <code
             className={cn(
               'bg-muted/50 px-1.5 py-0.5 rounded text-sm font-mono text-foreground',
               nodeClassName
             )}
             {...rest}
           >
             {codeContent}
           </code>
         );
       }

       const language = (nodeClassName?.match(/language-(\w+)/) || [])[1] || 'tsx';

       return (
         <div className={cn('relative group', nodeClassName)} {...rest}>
           <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity">
             <CopyButton code={codeContent} />
           </div>
           <CodeBlock code={codeContent} language={language} />
         </div>
       );
    },
    pre: ({ node, className: nodeClassName, ...props }) => (
      <pre
        className={cn(
          'rounded-xl my-4 overflow-hidden border border-border',
          nodeClassName
        )}
        {...props}
      />
    ),
    blockquote: ({ node, className: nodeClassName, ...props }) => (
      <blockquote
        className={cn(
          'border-l-4 border-border pl-4 my-4 italic text-muted-foreground',
          nodeClassName
        )}
        {...props}
      />
    ),
    ul: ({ node, className: nodeClassName, ...props }) => (
      <ul className={cn('mb-4 ml-6 list-disc space-y-1', nodeClassName)} {...props} />
    ),
    ol: ({ node, className: nodeClassName, ...props }) => (
      <ol className={cn('mb-4 ml-6 list-decimal space-y-1', nodeClassName)} {...props} />
    ),
    li: ({ node, className: nodeClassName, ...props }) => (
      <li className={cn('mb-1', nodeClassName)} {...props} />
    ),
    hr: ({ node, className: nodeClassName, ...props }) => (
      <hr className={cn('my-6 border-border', nodeClassName)} {...props} />
    ),
    a: ({ node, className: nodeClassName, ...props }) => (
      <a
        className={cn(
          'text-primary underline underline-offset-4 hover:text-primary/80 transition-colors',
          nodeClassName
        )}
        {...props}
      />
    ),
    table: ({ node, className: nodeClassName, ...props }) => (
      <table
        className={cn('my-4 w-full border-collapse', nodeClassName)}
        {...props}
      />
    ),
    th: ({ node, className: nodeClassName, ...props }) => (
      <th
        className={cn(
          'border border-border px-4 py-2 text-left font-semibold bg-muted/50',
          nodeClassName
        )}
        {...props}
      />
    ),
    td: ({ node, className: nodeClassName, ...props }) => (
      <td
        className={cn('border border-border px-4 py-2', nodeClassName)}
        {...props}
      />
    ),
  };

  return (
    <div
      className={cn(
        'prose prose-zinc dark:prose-invert max-w-none',
        'prose-headings:font-sans prose-headings:tracking-tight',
        'prose-p:font-sans',
        'prose-code:font-mono prose-code:px-1 prose-code:py-0.5 prose-code:rounded',
        className
      )}
    >
      {themeLoaded ? (
        <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
          {children}
        </ReactMarkdown>
      ) : (
        <div className="text-muted-foreground">Loading...</div>
      )}
    </div>
  );
};

// CodeBlock component with shiki syntax highlighting
const CodeBlock = React.memo(function CodeBlock({
  code,
  language,
}: {
  code: string;
  language: string;
}) {
  const [highlightedCode, setHighlightedCode] = React.useState<string>('');

  React.useEffect(() => {
    const highlight = async () => {
      const hl = await getHighlighterInstance();
      try {
        const result = hl.codeToHtml(code, { lang: language, theme: 'github-dark' });
        setHighlightedCode(result);
      } catch (error) {
        // Fallback for unknown languages
        const result = hl.codeToHtml(code, { lang: 'tsx', theme: 'github-dark' });
        setHighlightedCode(result);
      }
    };
    highlight();
  }, [code, language]);

  return (
    <div className="bg-[#0d1117] rounded-xl overflow-hidden">
      <div className="flex items-center justify-between px-4 py-2 border-b border-gray-700 bg-[#161b22]">
        <span className="text-xs text-gray-400 font-mono uppercase">{language}</span>
      </div>
      <div
        className="p-4 text-sm"
        dangerouslySetInnerHTML={{ __html: highlightedCode }}
      />
    </div>
  );
});

// Copy button component
const CopyButton = ({ code }: { code: string }) => {
  const [copied, setCopied] = React.useState(false);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <button
      onClick={handleCopy}
      className="p-1.5 rounded bg-gray-700/50 hover:bg-gray-600/50 transition-colors"
      aria-label="Copy code"
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={copied ? 'text-green-400' : 'text-gray-400'}
      >
        {copied ? (
          <>
            <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
            <polyline points="22 4 12 14.01 9 11.01" />
          </>
        ) : (
          <>
            <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
          </>
        )}
      </svg>
    </button>
  );
};

export default MarkdownRenderer;
