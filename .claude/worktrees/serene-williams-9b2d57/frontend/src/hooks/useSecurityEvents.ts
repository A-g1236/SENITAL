import { useState, useEffect } from 'react';
import { SecurityEventDTO } from '../lib/shared-types';

export function useSecurityEvents(pollInterval = 5000) {
  const [events, setEvents] = useState<SecurityEventDTO[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchEvents = async () => {
    try {
      const response = await fetch('/api/v1/incidents', { credentials: 'include' });
      if (response.ok) {
        const data = await response.json();
        setEvents(data.incidents);
      } else if (response.status === 403) {
        // Employee role — don't have access, stop polling
        setEvents([]);
        setLoading(false);
        return 'forbidden';
      }
    } catch (error) {
      console.error('Failed to fetch security events:', error);
    } finally {
      setLoading(false);
    }
    return 'ok';
  };

  useEffect(() => {
    let intervalId: NodeJS.Timeout | null = null;

    const init = async () => {
      const result = await fetchEvents();
      // Only start polling if user has access
      if (result !== 'forbidden') {
        intervalId = setInterval(fetchEvents, pollInterval);
      }
    };

    init();

    return () => {
      if (intervalId) clearInterval(intervalId);
    };
  }, [pollInterval]);

  return { events, loading, refetch: fetchEvents };
}