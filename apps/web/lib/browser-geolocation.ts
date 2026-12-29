type GeolocationProvider = Pick<Geolocation, "getCurrentPosition">;

const PERMISSION_DENIED = 1;
const POSITION_UNAVAILABLE = 2;
const TIMEOUT = 3;

const HIGH_ACCURACY_OPTIONS: PositionOptions = {
  enableHighAccuracy: true,
  maximumAge: 60_000,
  timeout: 10_000,
};

const FALLBACK_OPTIONS: PositionOptions = {
  enableHighAccuracy: false,
  maximumAge: 300_000,
  timeout: 20_000,
};

function requestCurrentPosition(
  geolocation: GeolocationProvider,
  options: PositionOptions,
) {
  return new Promise<GeolocationPosition>((resolve, reject) => {
    geolocation.getCurrentPosition(resolve, reject, options);
  });
}

function getErrorCode(error: unknown) {
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof error.code === "number"
  ) {
    return error.code;
  }

  return undefined;
}

export async function getCurrentPositionWithFallback(
  geolocation: GeolocationProvider,
) {
  try {
    return await requestCurrentPosition(geolocation, HIGH_ACCURACY_OPTIONS);
  } catch (error) {
    const code = getErrorCode(error);
    if (code !== POSITION_UNAVAILABLE && code !== TIMEOUT) {
      throw error;
    }
  }

  return requestCurrentPosition(geolocation, FALLBACK_OPTIONS);
}

/** Bangladesh's outer borders; a VPN often reports a place outside them. */
export function isInBangladesh(latitude: number, longitude: number) {
  return (
    latitude >= 20.5 &&
    latitude <= 26.7 &&
    longitude >= 87.9 &&
    longitude <= 92.7
  );
}

/**
 * Without GPS or Wi-Fi the place is guessed from the internet connection and
 * can be 50 km off: another town, so no pin or address should come from it.
 */
export function isLocationOnlyAGuess(accuracyMetres: number) {
  return accuracyMetres > 5000;
}

/**
 * A computer without GPS guesses its place from the network and can be
 * kilometres off. Null when the position is exact enough to use as it is.
 */
export function getInexactLocationMessage(accuracyMetres: number) {
  if (!(accuracyMetres > 200)) return null;
  const distance =
    accuracyMetres < 1000
      ? `${Math.round(accuracyMetres / 100) * 100} m`
      : `${Math.round(accuracyMetres / 1000)} km`;
  return `This location can be off by about ${distance}. Move the pin to your exact place.`;
}

export function isLocationRefused(error: unknown) {
  return getErrorCode(error) === PERMISSION_DENIED;
}

/** What the browser allows this site; null when the browser cannot say. */
export async function getLocationPermission() {
  try {
    return await navigator.permissions.query({ name: "geolocation" });
  } catch {
    return null;
  }
}

/**
 * `searchFor` is what the page's search box looks up. A refusal looks the same
 * whether the site or the browser app itself is not allowed, so `permission`
 * (what the site is allowed) tells the two apart.
 */
export function getGeolocationErrorMessage(
  error: unknown,
  searchFor = "the business address",
  permission?: PermissionState,
) {
  switch (getErrorCode(error)) {
    case PERMISSION_DENIED:
      if (permission === "granted") {
        return `This site is allowed to use your location, but your browser app is not. Turn on location for the browser in your phone or computer settings, or search for ${searchFor}.`;
      }
      if (permission === "prompt") {
        return `Location was not allowed. Try again and choose Allow, or search for ${searchFor}.`;
      }
      return `Location access is blocked for this site. Allow it in your browser settings or search for ${searchFor}.`;
    case POSITION_UNAVAILABLE:
      return `Your device could not determine its current location. Check that location is turned on, or search for ${searchFor}.`;
    case TIMEOUT:
      return `Finding your current location took too long. Try again or search for ${searchFor}.`;
    default:
      return `We could not get your current location. Try again or search for ${searchFor}.`;
  }
}
