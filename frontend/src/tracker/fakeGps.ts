// Browsers block the real Geolocation API on plain http (except localhost),
// so this replaces it with a walk in a circle to test the page on any device.
const CENTER = { latitude: 50.31, longitude: 5.608 };
const INTERVAL_MS = 1000;

let step = 0;

function nextPosition() {
  step += 1;
  const angle = step / 30;
  return {
    timestamp: Date.now(),
    coords: {
      latitude: CENTER.latitude + 0.003 * Math.sin(angle),
      longitude: CENTER.longitude + 0.005 * Math.cos(angle),
      accuracy: 5 + 40 * (1 + Math.sin(step / 7)),
    },
  } as GeolocationPosition;
}

const fakeGeolocation: Geolocation = {
  watchPosition: (success) => window.setInterval(() => success(nextPosition()), INTERVAL_MS),
  clearWatch: (id) => window.clearInterval(id),
  getCurrentPosition: (success) => success(nextPosition()),
};

Object.defineProperty(navigator, 'geolocation', { value: fakeGeolocation, configurable: true });
