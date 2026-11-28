import React from 'react';
import MarkdownRenderer from './MarkdownRenderer';
import { RedactionPill } from './RedactionPill';
import TypingIndicator from './TypingIndicator';
import { cn } from '@/lib/utils';

interface MessageProps {
  role: 'user' | 'assistant';
  content: string;
  redacted?: boolean | { [type: string]: number };
  createdAt?: Date | number;
  isTyping?: boolean;
}

export function Message({ 
  role, 
  content, 
  redacted, 
  createdAt,
  isTyping = false
}: MessageProps) {
  const isUser = role === 'user';
  const isAssistant = role === 'assistant';
  
  // Format timestamp if provided
  const timestamp = createdAt ? new Date(createdAt).toLocaleTimeString([], { 
    hour: '2-digit', 
    minute: '2-digit' 
  }) : undefined;

  // Handle boolean redaction style
  if (typeof redacted === 'boolean' && redacted) {
    return (
      <div className={cn(
        'flex w-full mb-4',
        isUser ? 'justify-end' : 'justify-start'
      )}>
        <div className={cn(
          'w-full max-w-2xl px-4 py-3 rounded-xl',
          'border border-border/30',
          'bg-muted/30',
          'transition-all duration-500 ease-out',
          'opacity-0 animate-in fade-in-0 slide-in-from-bottom-2'
        )}>
          <p className="text-sm text-foreground/40 italic">
            [Message content redacted]
          </p>
          {timestamp && (
            <div className={cn(
              'mt-2 text-xs text-foreground/30',
              isUser ? 'text-right' : 'text-left'
            )}>
              {timestamp}
            </div>
          )}
        </div>
      </div>
    );
  }

  // Handle detailed redaction data for assistant messages
  const displayedContent = content;
  let redactedTypes: Array<{ type: string; count: number }> | null = null;

  if (isAssistant && redacted && typeof redacted === 'object') {
    redactedTypes = Object.entries(redacted)
      .filter(([, count]) => count > 0)
      .map(([type, count]) => ({ type, count }));

    if (redactedTypes.length === 0) {
      redactedTypes = null;
    }
  }

  if (isUser) {
    return (
      <div className="flex w-full justify-end mb-6 opacity-0 animate-in fade-in-0 slide-in-from-bottom-2">
        <div className="max-w-[85%] rounded-2xl bg-muted px-4 py-2.5 text-sm leading-relaxed text-foreground whitespace-pre-wrap">
          {displayedContent}
        </div>
      </div>
    );
  }

  // Assistant — flat, full-width markdown (Claude-style: no bubble).
  return (
    <div className="w-full mb-8 opacity-0 animate-in fade-in-0 slide-in-from-bottom-2">
      <div className={cn(
        'prose prose-sm max-w-none text-foreground',
        'prose-headings:font-semibold prose-headings:tracking-tight',
        'prose-p:leading-relaxed prose-p:my-2',
        'prose-code:bg-muted prose-code:px-1.5 prose-code:py-0.5',
        'prose-code:rounded prose-code:text-[13px] prose-code:font-mono prose-code:before:content-none prose-code:after:content-none',
        'prose-pre:bg-muted prose-pre:border prose-pre:border-border',
        'prose-a:text-foreground prose-a:underline prose-a:underline-offset-2'
      )}>
        <MarkdownRenderer>{displayedContent}</MarkdownRenderer>
      </div>

      {redactedTypes && redactedTypes.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] uppercase tracking-wider text-muted-foreground mr-1">
            Redacted:
          </span>
          {redactedTypes.map(({ type, count }) => (
            <RedactionPill key={type} type={type}>
              {count} {count > 1 ? type.replace('_', ' ').toLowerCase() + 's' : type.replace('_', ' ').toLowerCase()}
            </RedactionPill>
          ))}
        </div>
      )}

      {isTyping && (
        <div className="mt-2">
          <TypingIndicator />
        </div>
      )}

      {timestamp && !isTyping && (
        <div className="mt-2 text-[10px] text-muted-foreground/70 uppercase tracking-wider">
          {timestamp}
        </div>
      )}
    </div>
  );
}