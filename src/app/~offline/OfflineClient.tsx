'use client';

import { useEffect, useState } from 'react';

type CatalogCacheState = 'checking' | 'available' | 'unavailable';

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

  useEffect(() => {
    let active = true;

    void hasCachedCatalog().then((isAvailable) => {
      if (active) setCacheState(isAvailable ? 'available' : 'unavailable');
    });

    return () => {
      active = false;
    };
  }, []);

  return (
    <main className="offline-page">
      <p className="offline-suit" aria-hidden="true">
        ♣
      </p>
      <h1>Sei offline</h1>
      <p className="offline-message">
        La connessione non è disponibile. Puoi riprovare o tornare al catalogo salvato su questo
        dispositivo.
      </p>

      <p className="offline-cache-status" role="status" aria-live="polite">
        {cacheState === 'checking' && 'Verifico se il catalogo è disponibile offline…'}
        {cacheState === 'available' && 'Catalogo disponibile offline.'}
        {cacheState === 'unavailable' &&
          'Non trovo una copia del catalogo salvata su questo dispositivo.'}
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
          onClick={() => window.location.assign('/')}
        >
          Riprova
        </button>
      </div>
    </main>
  );
}
