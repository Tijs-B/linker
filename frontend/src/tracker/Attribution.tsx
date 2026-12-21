import { useEffect, useState } from 'react';

// The OSM attribution guidelines allow the credit to collapse after five seconds,
// as long as an (i) button keeps it available.
const COLLAPSE_AFTER_MS = 5000;

export default function Attribution({ routing = false }: { routing?: boolean }) {
  const [open, setOpen] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => setOpen(false), COLLAPSE_AFTER_MS);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className={`attribution ${open ? 'is-open' : ''}`}>
      {open && (
        <p>
          <a href="https://www.openmaptiles.org/">© OpenMapTiles</a>{' '}
          <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap</a>
          {routing && (
            <>
              {' · Route: '}
              <a href="https://valhalla.github.io/valhalla/">Valhalla</a> ·{' '}
              <a href="https://www.openstreetmap.org/fixthemap">Fout melden</a>
            </>
          )}
        </p>
      )}
      <button
        className="attribution-toggle"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-label="Bronnen van de kaart"
        title="Bronnen van de kaart"
      >
        i
      </button>
    </div>
  );
}
