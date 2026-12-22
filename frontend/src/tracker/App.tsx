import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';

import distance from '@turf/distance';

import logoUrl from '../assets/chirolink-vintage.svg';
import { useCreatePhoneGpsPositionMutation, useGetPhoneGpsInfoQuery } from '../services/linker';
import Attribution from './Attribution';
import { useWakeLock } from './useWakeLock';

const TrackerMap = lazy(() => import('./TrackerMap'));
const NavigationView = lazy(() => import('./NavigationView'));

// The coordination can change the destination and the sharing switch at any time.
const INFO_POLLING_INTERVAL_MS = 30_000;

const token = new URLSearchParams(window.location.search).get('token');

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

function accuracyLevel(meters: number) {
  return meters < 20 ? 'good' : meters < 60 ? 'fair' : 'poor';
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
  const [uploadError, setUploadError] = useState<'offline' | 'invalidToken' | null>(null);
  const lastUpload = useRef<GeolocationPosition | null>(null);
  const latestPosition = useRef<GeolocationPosition | null>(null);
  const activeRef = useRef(active);
  const anchorRef = useRef<HTMLDivElement>(null);

  const { data: info, refetch: refetchInfo } = useGetPhoneGpsInfoQuery(token ?? '', {
    skip: !token,
    pollingInterval: INFO_POLLING_INTERVAL_MS,
    refetchOnReconnect: true,
  });
  const [createPosition] = useCreatePhoneGpsPositionMutation();

  // Without info, for example for an invalid link, the page keeps its old behaviour.
  const sharingAllowed = info?.location_sharing_enabled ?? true;
  const [prevSharingAllowed, setPrevSharingAllowed] = useState(sharingAllowed);
  if (sharingAllowed !== prevSharingAllowed) {
    setPrevSharingAllowed(sharingAllowed);
    if (!sharingAllowed) setActive(false);
  }
  useWakeLock(active);

  const geoSupported = 'geolocation' in navigator;
  // The navigation map needs the position, also when the team does not share it.
  const watchGps = geoSupported && (active || Boolean(info?.destination));

  const upload = useCallback(
    async (pos: GeolocationPosition) => {
      if (!token) return;
      try {
        await createPosition({
          token,
          timestamp: new Date(pos.timestamp).toISOString(),
          point: { type: 'Point', coordinates: [pos.coords.longitude, pos.coords.latitude] },
        }).unwrap();
        setUploadError(null);
      } catch (e: unknown) {
        const { status, data } = e as { status?: unknown; data?: unknown };
        if (status === 403) {
          // The coordination turned sharing off; the new info switches the page.
          refetchInfo();
          return;
        }
        const invalidToken =
          status === 400 && typeof data === 'object' && data !== null && 'token' in data;
        setUploadError(invalidToken ? 'invalidToken' : 'offline');
        if (invalidToken) setActive(false);
      }
    },
    [createPosition, refetchInfo],
  );

  const uploadRef = useRef(upload);
  useEffect(() => {
    uploadRef.current = upload;
  }, [upload]);

  useEffect(() => {
    activeRef.current = active;
    lastUpload.current = null;
    const latest = latestPosition.current;
    if (active && latest && Date.now() - latest.timestamp < MAX_UPLOAD_INTERVAL_MS) {
      lastUpload.current = latest;
      uploadRef.current(latest);
    }
  }, [active]);

  useEffect(() => {
    // The normal rule can wait up to a minute, so send the current position as soon as possible.
    function onOnline() {
      const latest = latestPosition.current;
      if (!activeRef.current || !latest) return;
      lastUpload.current = latest;
      uploadRef.current(latest);
    }
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, []);

  useEffect(() => {
    if (!watchGps) return;
    let watchId: number | null = null;
    let watchdogId: ReturnType<typeof setTimeout> | undefined;

    function stopWatch() {
      if (watchId !== null) navigator.geolocation.clearWatch(watchId);
      clearTimeout(watchdogId);
    }

    function startWatch() {
      stopWatch();
      watchId = navigator.geolocation.watchPosition(
        (pos) => {
          clearTimeout(watchdogId);
          watchdogId = setTimeout(startWatch, 15_000);
          latestPosition.current = pos;
          setPosition(pos);
          setGeoError(null);
          if (activeRef.current && shouldUpload(lastUpload.current, pos)) {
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

    startWatch();
    return stopWatch;
  }, [watchGps]);

  const onToggleActive = useCallback(() => {
    if (!geoSupported) return;
    if (!active) {
      setGeoError(null);
      setUploadError(null);
    }
    setActive(!active);
  }, [active, geoSupported]);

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

  const status = !active
    ? sharingAllowed
      ? 'Locatie delen staat uit'
      : 'Je locatie wordt niet gedeeld'
    : uploadError === 'offline'
      ? 'Geen verbinding'
      : position
        ? 'Live bij de Basisbitch'
        : 'GPS zoeken…';

  const uploadMessage =
    uploadError === 'invalidToken'
      ? 'Ongeldige link. Vraag een nieuwe link aan de Basisbitch.'
      : null;
  const error = geoSupported
    ? (geoError ?? uploadMessage)
    : 'Je browser ondersteunt geen locatie. Probeer een andere browser.';

  if (info?.destination) {
    return (
      <Suspense>
        <NavigationView
          key={info.destination.coordinates.join(',')}
          label={info.label}
          destination={info.destination}
          message={info.destination_message}
          position={position}
          canShare={sharingAllowed}
          active={active}
          status={status}
          error={error}
          onToggleActive={onToggleActive}
        />
      </Suspense>
    );
  }

  if (!sharingAllowed) {
    return (
      <div className="page">
        <Header label={info?.label} />
        <main className="center">
          <p className="idle">Hier is nu niets te doen.</p>
        </main>
        <p className="small-print">xoxo</p>
      </div>
    );
  }

  const fix = active ? position : null;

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
            {active ? 'Stop delen' : 'Deel locatie'}
          </button>
        </div>

        <p className="live-status">
          {fix && <span className={`dot ${accuracyLevel(fix.coords.accuracy)}`} />}
          {status}
          {fix && <span className="live-precision">±{fix.coords.accuracy.toFixed(0)} m</span>}
        </p>
        <p className="keep-open">Houd deze pagina open en je scherm aan.</p>

        {error && <div className="banner">{error}</div>}
      </main>

      <p className="small-print">xoxo</p>
      {position && (
        <div className="page-attribution">
          <Attribution />
        </div>
      )}
    </div>
  );
}
