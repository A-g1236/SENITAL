import React from 'react';
import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

const typeLabels: Record<string, string> = {
  email: 'Email Address',
  api_key: 'API Key',
  ip_address: 'IP Address',
  project_id: 'Project ID',
};

interface RedactionPillProps {
  type: string;
  children?: React.ReactNode;
}

function RedactionPill({ type, children }: RedactionPillProps) {
  const label = typeLabels[type] || type;
  const displayContent = children ?? (
    <span className="inline-block h-1 w-6 rounded-full bg-foreground/20" />
  );

  return (
    <Tooltip>
      <TooltipTrigger>
        <span
          className={cn(
            'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5',
            'bg-muted/50 border-border/50',
            'font-mono text-[11px] leading-none tracking-tight',
            'text-foreground/70',
            'transition-all duration-300',
            'hover:border-border/80 hover:bg-muted/80',
            'group relative overflow-hidden',
            'before:pointer-events-none before:absolute before:inset-0 before:-translate-x-full',
            'before:bg-gradient-to-r before:from-transparent before:via-white/20 before:to-transparent',
            'hover:before:animate-shimmer'
          )}
        >
          {displayContent}
        </span>
      </TooltipTrigger>
      <TooltipContent side="top" align="center" sideOffset={6} className="px-2 py-1">
        <span className="text-xs">{label}</span>
      </TooltipContent>
    </Tooltip>
  );
}

export { RedactionPill };
