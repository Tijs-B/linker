import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';

import distance from '@turf/distance';

import logoUrl from '../assets/chirolink-vintage.svg';
import { useCreatePhoneGpsPositionMutation, useGetPhoneGpsInfoQuery } from '../services/linker';

const TrackerMap = lazy(() => import('./TrackerMap'));

const token = new URLSearchParams(window.location.search).get('token');

type UploadResult = { ok: true; time: Date } | { ok: false; invalidToken: boolean; time: Date };

const MIN_UPLOAD_INTERVAL_MS = 5_000;
const MIN_UPLOAD_DISTANCE_M = 20;
// Also upload when standing still, so the tracker does not show as offline.
const MAX_UPLOAD_INTERVAL_MS = 60_000;

function shouldUpload(last: GeolocationPosition | null, next: GeolocationPosition) {
  if (!last) return true;
  const elapsed = next.timestamp - last.timestamp;
  if (elapsed >= MAX_UPLOAD_INTERVAL_MS) return true;
  if (elapsed < MIN_UPLOAD_INTERVAL_MS) return false;
  const moved = distance(
    [last.coords.longitude, last.coords.latitude],
    [next.coords.longitude, next.coords.latitude],
    { units: 'meters' },
  );
  return moved >= MIN_UPLOAD_DISTANCE_M;
}

function formatCoordinate(value: number, positive: string, negative: string) {
  return `${Math.abs(value).toFixed(5)}° ${value >= 0 ? positive : negative}`;
}

function formatTime(time: Date | number) {
  return new Date(time).toLocaleTimeString('nl-BE');
}

function Header({ label }: { label?: string }) {
  return (
    <header className="header">
      <img className="logo" src={logoUrl} alt="Chirolink" width="240" height="154" />
      {label && <h1 className="tracker-label">{label}</h1>}
    </header>
  );
}

export default function App() {
  const [active, setActive] = useState(false);
  const [position, setPosition] = useState<GeolocationPosition | null>(null);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [uploadResult, setUploadResult] = useState<UploadResult | null>(null);
  const [sentCount, setSentCount] = useState(0);
  const watchId = useRef<number | null>(null);
  const watchdogId = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastUpload = useRef<GeolocationPosition | null>(null);
  const anchorRef = useRef<HTMLDivElement>(null);

  const { data: info } = useGetPhoneGpsInfoQuery(token ?? '', { skip: !token });
  const [createPosition] = useCreatePhoneGpsPositionMutation();

  const upload = useCallback(
    async (pos: GeolocationPosition) => {
      if (!token) return;
      try {
        await createPosition({
          token,
          timestamp: new Date(pos.timestamp).toISOString(),
          point: { type: 'Point', coordinates: [pos.coords.longitude, pos.coords.latitude] },
        }).unwrap();
        setSentCount((count) => count + 1);
        setUploadResult({ ok: true, time: new Date() });
      } catch (e: unknown) {
        const invalidToken =
          typeof e === 'object' &&
          e !== null &&
          'status' in e &&
          e.status === 400 &&
          'data' in e &&
          typeof e.data === 'object' &&
          e.data !== null &&
          'token' in e.data;
        setUploadResult({ ok: false, invalidToken: Boolean(invalidToken), time: new Date() });
        if (invalidToken) setActive(false);
      }
    },
    [createPosition],
  );

  const uploadRef = useRef(upload);
  useEffect(() => {
    uploadRef.current = upload;
  }, [upload]);

  useEffect(() => {
    if (!active) {
      if (watchId.current !== null) {
        navigator.geolocation.clearWatch(watchId.current);
        watchId.current = null;
      }
      if (watchdogId.current !== null) {
        clearTimeout(watchdogId.current);
        watchdogId.current = null;
      }
      return;
    }

    function startWatch() {
      if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current);
      if (watchdogId.current !== null) clearTimeout(watchdogId.current);

      watchId.current = navigator.geolocation.watchPosition(
        (pos) => {
          clearTimeout(watchdogId.current!);
          watchdogId.current = setTimeout(startWatch, 15_000);
          setPosition(pos);
          setGeoError(null);
          if (shouldUpload(lastUpload.current, pos)) {
            lastUpload.current = pos;
            uploadRef.current(pos);
          }
        },
        (err) => {
          if (err.code === err.PERMISSION_DENIED) {
            setGeoError(
              'Je hebt locatietoegang geweigerd. Geef toestemming in je browserinstellingen en probeer opnieuw.',
            );
          } else {
            setGeoError('Kon je locatie niet ophalen. Zorg dat je GPS aan staat.');
          }
        },
        { enableHighAccuracy: true },
      );
    }

    lastUpload.current = null;
    startWatch();

    return () => {
      if (watchId.current !== null) {
        navigator.geolocation.clearWatch(watchId.current);
        watchId.current = null;
      }
      if (watchdogId.current !== null) {
        clearTimeout(watchdogId.current);
        watchdogId.current = null;
      }
    };
  }, [active, upload]);

  const onToggleActive = useCallback(() => {
    if (active) {
      setActive(false);
      return;
    }
    if (!navigator.geolocation) {
      setGeoError('Je browser ondersteunt geen locatie delen. Probeer een andere browser.');
      return;
    }
    setGeoError(null);
    setActive(true);
  }, [active]);

  if (!token) {
    return (
      <div className="page">
        <Header />
        <main className="center">
          <div className="banner">
            Deze link is ongeldig. Vraag een nieuwe link aan de Basisbitch.
          </div>
        </main>
        <p className="small-print">xoxo</p>
      </div>
    );
  }

  const accuracy = position
    ? position.coords.accuracy < 20
      ? { level: 'good', label: 'Uitstekend' }
      : position.coords.accuracy < 60
        ? { level: 'fair', label: 'Redelijk' }
        : { level: 'poor', label: 'Slecht' }
    : null;

  const status = !active
    ? 'Locatie delen staat uit'
    : position
      ? 'Live bij de Basisbitch'
      : 'GPS zoeken…';

  const uploadError =
    uploadResult && !uploadResult.ok
      ? uploadResult.invalidToken
        ? 'Ongeldige link. Vraag een nieuwe link aan de Basisbitch.'
        : `Kon je locatie niet doorsturen om ${formatTime(uploadResult.time)}.`
      : null;
  const error = geoError ?? uploadError;

  return (
    <div className={`page ${active ? 'is-active' : ''}`}>
      {position && (
        <Suspense>
          <TrackerMap
            longitude={position.coords.longitude}
            latitude={position.coords.latitude}
            anchor={anchorRef}
          />
        </Suspense>
      )}

      <Header label={info?.label} />

      <main className="center">
        <div className="map" ref={anchorRef}>
          <button className="btn-toggle" onClick={onToggleActive} aria-pressed={active}>
            {active ? 'Stop' : 'Start'}
          </button>
        </div>

        {error && <div className="banner">{error}</div>}
      </main>

      <footer className="footer">
        <section className="card">
          <p className="status">{status}</p>
          <p className="coords">
            {position
              ? `${formatCoordinate(position.coords.latitude, 'N', 'Z')}  ${formatCoordinate(position.coords.longitude, 'O', 'W')}`
              : '–'}
          </p>
          <dl className="legend">
            <div>
              <dt>Precisie</dt>
              {position && accuracy ? (
                <dd title={accuracy.label}>
                  <span className={`dot ${accuracy.level}`} />±{position.coords.accuracy.toFixed(0)}{' '}
                  m
                </dd>
              ) : (
                <dd>–</dd>
              )}
            </div>
            <div>
              <dt>Update</dt>
              <dd>{position ? formatTime(position.timestamp) : '–'}</dd>
            </div>
            <div>
              <dt>Verstuurd</dt>
              <dd>{sentCount}×</dd>
            </div>
          </dl>
        </section>
        <p className="small-print">xoxo</p>
        <p className={`small-print attribution ${position ? '' : 'is-empty'}`}>
          <a href="https://www.openmaptiles.org/">© OpenMapTiles</a>{' '}
          <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap</a>
        </p>
      </footer>
    </div>
  );
}
