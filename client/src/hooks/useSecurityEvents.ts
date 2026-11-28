import { useState, useEffect, useCallback } from 'react';
import { SecurityEventDTO } from '../lib/shared-types';
import { secureFetch } from '../lib/api';

export function useSecurityEvents(pollInterval = 5000) {
  const [events, setEvents] = useState<SecurityEventDTO[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchEvents = useCallback(async () => {
    try {
      const data = await secureFetch<{ incidents?: Array<Record<string, unknown>> }>('/api/v1/incidents');
      const mapped: SecurityEventDTO[] = (data.incidents || []).map((inc) => {
        const findings = Array.isArray(inc.findings) ? inc.findings : [];
        const firstFinding = (findings[0] as Record<string, unknown> | undefined);
        const sev = String(inc.riskLevel || inc.severity || 'medium').toLowerCase();
        const riskLevel = (['critical', 'high', 'medium', 'low'].includes(sev) ? sev : 'medium') as SecurityEventDTO['riskLevel'];
        return {
          id: String(inc.id || ''),
          timestamp: String(inc.timestamp || new Date().toISOString()),
          userId: String(inc.userId || inc.username || 'unknown'),
          riskLevel,
          action: String(inc.action || (inc.blocked ? 'BLOCKED' : 'LOGGED')),
          originalEntity: String(inc.originalEntity || firstFinding?.type || inc.incidentType || 'Sensitive Data'),
          model: String(inc.model || inc.destination || inc.source || 'endpoint'),
          prompt: typeof inc.prompt === 'string' ? inc.prompt : (typeof inc.contentSnippet === 'string' ? inc.contentSnippet : undefined),
        };
      });
      setEvents(mapped);
      return 'ok';
    } catch (error) {
      const msg = (error as Error).message || '';
      if (msg.toLowerCase().includes('privilege') || msg.includes('403') || msg.includes('401')) {
        setEvents([]);
        return 'forbidden';
      }
      console.error('Failed to fetch security events:', error);
      return 'error';
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let intervalId: NodeJS.Timeout | null = null;
    let active = true;

    const init = async () => {
      const result = await fetchEvents();
      if (active && result !== 'forbidden') {
        intervalId = setInterval(fetchEvents, pollInterval);
      }
    };

    init();

    return () => {
      active = false;
      if (intervalId) clearInterval(intervalId);
    };
  }, [fetchEvents, pollInterval]);

  return { events, loading, refetch: fetchEvents };
}
