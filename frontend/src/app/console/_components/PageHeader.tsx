import React from "react";

interface Props {
  title: string;
  description?: string;
  badge?: string;
  actions?: React.ReactNode;
}

export function PageHeader({ title, description, badge, actions }: Props) {
  return (
    <div className="flex justify-between items-end gap-4 flex-wrap">
      <div>
        <div className="flex items-center gap-3 mb-1">
          <h2 className="tac-h2">{title}</h2>
          {badge && (
            <span className="bg-[var(--tac-surface-container-highest)] text-[var(--tac-on-surface-variant)] tac-label-caps px-2 py-1 rounded-sm border border-[var(--tac-outline-variant)]">
              {badge}
            </span>
          )}
        </div>
        {description && (
          <p className="text-[var(--tac-on-surface-variant)] tac-body-sm">{description}</p>
        )}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}

export function PrimaryButton({ children, onClick }: { children: React.ReactNode; onClick?: () => void }) {
  return (
    <button
      onClick={onClick}
      className="bg-[var(--tac-primary)] text-[var(--tac-on-primary)] text-sm font-semibold px-4 py-2 rounded flex items-center gap-2 hover:bg-[var(--tac-primary-action)] hover:text-white transition-colors"
    >
      {children}
    </button>
  );
}

export function GhostButton({ children, onClick }: { children: React.ReactNode; onClick?: () => void }) {
  return (
    <button
      onClick={onClick}
      className="bg-[var(--tac-surface-container)] text-[var(--tac-on-surface)] text-sm font-medium px-4 py-2 rounded border border-[var(--tac-outline-variant)] hover:bg-[var(--tac-surface-container-high)] transition-colors flex items-center gap-2"
    >
      {children}
    </button>
  );
}
