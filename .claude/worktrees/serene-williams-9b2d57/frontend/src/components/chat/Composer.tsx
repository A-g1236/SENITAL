import React, { useRef, useState } from 'react';
import { ArrowUp, Paperclip, X, FileText, FileImage, FileType, Loader2 } from 'lucide-react';

export interface Attachment {
  id: string;
  name: string;
  size: number;
  content: string;
  kind: 'text' | 'pdf' | 'image';
  redactionSummary?: Record<string, number>;
}

interface ComposerProps {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  disabled?: boolean;
  detectedCount?: number;
  attachments?: Attachment[];
  onAttachmentsChange?: (attachments: Attachment[]) => void;
}

const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB (server-enforced too)
const MAX_TOTAL_BYTES = 20 * 1024 * 1024;
const TEXT_EXT = /\.(txt|md|markdown|csv|tsv|json|jsonc|ya?ml|toml|ini|cfg|conf|env|log|xml|html?|css|scss|less|js|mjs|cjs|jsx|ts|tsx|py|rb|go|rs|java|kt|c|h|cpp|hpp|cs|swift|php|sh|bash|zsh|sql|graphql|gql|tex|rtf)$/i;
const IMAGE_EXT = /\.(png|jpe?g|webp|bmp|tiff?|gif)$/i;
const PDF_EXT = /\.pdf$/i;

function detectKind(file: File): 'text' | 'pdf' | 'image' | 'unsupported' {
  if (PDF_EXT.test(file.name) || file.type === 'application/pdf') return 'pdf';
  if (IMAGE_EXT.test(file.name) || file.type.startsWith('image/')) return 'image';
  if (TEXT_EXT.test(file.name) || file.type.startsWith('text/') || file.type === 'application/json' || file.type === 'application/xml') return 'text';
  return 'unsupported';
}

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(2)} MB`;
}

export const Composer: React.FC<ComposerProps> = ({
  value,
  onChange,
  onSend,
  disabled = false,
  detectedCount = 0,
  attachments = [],
  onAttachmentsChange,
}) => {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if ((value.trim() || attachments.length > 0) && !disabled && !busy) {
        onSend();
      }
    }
  };

  const ingestFile = async (file: File): Promise<Attachment | null> => {
    const kind = detectKind(file);
    if (kind === 'unsupported') {
      setError(`"${file.name}" — unsupported format. Allowed: text, code/config, PDF, image.`);
      return null;
    }
    if (file.size > MAX_FILE_BYTES) {
      setError(`"${file.name}" is ${formatBytes(file.size)}; per-file limit is 10 MB.`);
      return null;
    }

    if (kind === 'text') {
      // Read locally — no round-trip needed.
      const content = await file.text();
      return {
        id: `${file.name}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: file.name,
        size: file.size,
        content,
        kind: 'text',
      };
    }

    // PDF or image: send to backend for extraction + DLP scan.
    const form = new FormData();
    form.append('file', file);
    const res = await fetch('/v1/files/extract', {
      method: 'POST',
      body: form,
      credentials: 'include',
    });
    if (!res.ok) {
      let detail = `Server returned ${res.status}`;
      try { const j = await res.json(); detail = j.detail || detail; } catch {}
      setError(`"${file.name}" — ${detail}`);
      return null;
    }
    const data = await res.json() as {
      filename: string;
      fileKind: 'text' | 'pdf' | 'image';
      redactedText: string;
      redactionSummary: Record<string, number>;
      warning?: string;
    };
    if (data.warning) setError(`"${file.name}" — ${data.warning}`);
    return {
      id: `${file.name}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: file.name,
      size: file.size,
      content: data.redactedText,
      kind,
      redactionSummary: data.redactionSummary,
    };
  };

  const handleFiles = async (files: FileList | null) => {
    if (!files || !onAttachmentsChange || files.length === 0) return;
    setBusy(true);
    setError(null);

    const totalExisting = attachments.reduce((s, a) => s + a.size, 0);
    const accepted: Attachment[] = [];
    let runningTotal = totalExisting;

    for (const file of Array.from(files)) {
      if (runningTotal + file.size > MAX_TOTAL_BYTES) {
        setError(`Adding "${file.name}" would exceed the 20 MB total limit.`);
        continue;
      }
      const att = await ingestFile(file);
      if (att) {
        accepted.push(att);
        runningTotal += file.size;
      }
    }

    if (accepted.length > 0) onAttachmentsChange([...attachments, ...accepted]);
    if (fileInputRef.current) fileInputRef.current.value = '';
    setBusy(false);
  };

  const removeAttachment = (id: string) => {
    onAttachmentsChange?.(attachments.filter(a => a.id !== id));
  };

  const canSend = (value.trim() !== '' || attachments.length > 0) && !disabled && !busy;

  const iconFor = (kind: Attachment['kind']) => {
    if (kind === 'image') return <FileImage className="w-3.5 h-3.5 text-muted-foreground" />;
    if (kind === 'pdf') return <FileType className="w-3.5 h-3.5 text-muted-foreground" />;
    return <FileText className="w-3.5 h-3.5 text-muted-foreground" />;
  };

  const redactedCount = (a: Attachment) =>
    a.redactionSummary ? Object.values(a.redactionSummary).reduce((s, n) => s + n, 0) : 0;

  return (
    <div className="composer-container">
      <div className="composer-wrapper">
        {error && (
          <div className="mb-2 px-3 py-2 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-xs flex items-start gap-2">
            <span className="font-medium flex-1">{error}</span>
            <button onClick={() => setError(null)} className="text-destructive/70 hover:text-destructive">
              <X className="w-3 h-3" />
            </button>
          </div>
        )}

        {attachments.length > 0 && (
          <div className="flex flex-wrap gap-2 mb-2 px-1">
            {attachments.map(a => {
              const n = redactedCount(a);
              return (
                <div
                  key={a.id}
                  className="flex items-center gap-2 pl-2 pr-1.5 py-1 bg-card border border-border rounded-lg text-xs text-foreground shadow-sm"
                  title={n > 0 ? `${n} item(s) redacted by DLP before send` : undefined}
                >
                  {iconFor(a.kind)}
                  <span className="font-medium max-w-[180px] truncate">{a.name}</span>
                  <span className="text-muted-foreground tabular-nums">{formatBytes(a.size)}</span>
                  {n > 0 && (
                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-100 text-amber-700">
                      {n} redacted
                    </span>
                  )}
                  <button
                    onClick={() => removeAttachment(a.id)}
                    className="p-0.5 rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                    aria-label={`Remove ${a.name}`}
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              );
            })}
          </div>
        )}

        <div className={`composer-box ${canSend ? 'has-content' : ''}`}>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            hidden
            accept=".txt,.md,.markdown,.csv,.tsv,.json,.yaml,.yml,.toml,.ini,.cfg,.conf,.env,.log,.xml,.html,.css,.js,.mjs,.cjs,.jsx,.ts,.tsx,.py,.rb,.go,.rs,.java,.kt,.c,.h,.cpp,.hpp,.cs,.swift,.php,.sh,.bash,.sql,.graphql,.pdf,.png,.jpg,.jpeg,.webp,.bmp,.tif,.tiff,.gif,text/*,application/json,application/xml,application/pdf,image/*"
            onChange={e => handleFiles(e.target.files)}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={disabled || busy}
            aria-label="Attach files"
            className="flex items-center justify-center w-8 h-8 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {busy ? <Loader2 size={16} strokeWidth={2} className="animate-spin" /> : <Paperclip size={16} strokeWidth={2} />}
          </button>
          <textarea
            ref={textareaRef}
            className="composer-textarea"
            placeholder={busy ? 'Scanning attachments through DLP…' : 'Ask anything…'}
            value={value}
            onChange={e => onChange(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={disabled || busy}
            rows={1}
          />
          <button
            className={`composer-send ${canSend ? 'enabled' : 'disabled'}`}
            onClick={() => canSend && onSend()}
            disabled={!canSend}
            aria-label="Send message"
          >
            <ArrowUp size={18} strokeWidth={2.5} />
          </button>
        </div>
        {detectedCount > 0 && (
          <div className="composer-pii-indicator">
            <span className="composer-pii-dot"></span>
            {detectedCount} potential PII item{detectedCount !== 1 ? 's' : ''} detected
          </div>
        )}
      </div>
    </div>
  );
};
