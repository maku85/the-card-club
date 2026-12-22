'use client';

import { useEffect, useState } from 'react';

type CatalogCacheState = 'checking' | 'available' | 'unavailable';
type RetryState = 'idle' | 'checking' | 'failed';

async function hasCachedCatalog(): Promise<boolean> {
  if (!('caches' in window)) return false;

  try {
    for (const cacheName of await window.caches.keys()) {
      const cache = await window.caches.open(cacheName);

      for (const request of await cache.keys()) {
        const url = new URL(request.url);
        if (
          url.origin !== window.location.origin ||
          url.pathname !== '/' ||
          request.method !== 'GET'
        ) {
          continue;
        }

        const response = await cache.match(request);
        if (response?.ok) return true;
      }
    }
  } catch {
    return false;
  }

  return false;
}

export default function OfflineClient() {
  const [cacheState, setCacheState] = useState<CatalogCacheState>('checking');
  const [retryState, setRetryState] = useState<RetryState>('idle');

  useEffect(() => {
    let active = true;

    void hasCachedCatalog().then((isAvailable) => {
      if (active) setCacheState(isAvailable ? 'available' : 'unavailable');
    });

    return () => {
      active = false;
    };
  }, []);

  const retryCatalog = async () => {
    if (retryState === 'checking') return;
    setRetryState('checking');

    try {
      // The service worker caches GET requests. HEAD checks the server without using that cache.
      const response = await fetch('/', { method: 'HEAD', cache: 'no-store' });
      if (response.ok) {
        window.location.assign('/');
        return;
      }
    } catch {}

    setRetryState('failed');
  };

  return (
    <main className="offline-page">
      <p className="offline-suit" aria-hidden="true">
        ♣
      </p>
      <h1>Sei offline</h1>
      <p className="offline-message">
        Puoi riprovare la connessione o aprire il catalogo se è già salvato su questo dispositivo.
      </p>

      <p className="offline-cache-status" role="status" aria-live="polite">
        {retryState === 'idle' &&
          cacheState === 'checking' &&
          'Verifico se il catalogo è disponibile offline…'}
        {retryState === 'idle' && cacheState === 'available' && 'Catalogo disponibile offline.'}
        {retryState === 'idle' &&
          cacheState === 'unavailable' &&
          'Non trovo una copia del catalogo salvata su questo dispositivo.'}
        {retryState === 'checking' && 'Verifico se il catalogo è raggiungibile…'}
        {retryState === 'failed' && 'Il catalogo non è ancora raggiungibile. Riprova tra poco.'}
      </p>

      <div className="offline-actions">
        <button
          type="button"
          className="offline-button offline-button-primary"
          disabled={cacheState !== 'available'}
          onClick={() => window.location.assign('/')}
        >
          Torna al catalogo
        </button>
        <button
          type="button"
          className="offline-button"
          onClick={retryCatalog}
          aria-disabled={retryState === 'checking'}
        >
          Riprova
        </button>
      </div>
    </main>
  );
}
