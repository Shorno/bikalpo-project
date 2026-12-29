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

/** `searchFor` is what the page's search box looks up. */
export function getGeolocationErrorMessage(
  error: unknown,
  searchFor = "the business address",
) {
  switch (getErrorCode(error)) {
    case PERMISSION_DENIED:
      return `Location access is blocked for this site. Allow it in your browser settings or search for ${searchFor}.`;
    case POSITION_UNAVAILABLE:
      return `Your device could not determine its current location. Check that location is turned on, or search for ${searchFor}.`;
    case TIMEOUT:
      return `Finding your current location took too long. Try again or search for ${searchFor}.`;
    default:
      return `We could not get your current location. Try again or search for ${searchFor}.`;
  }
}
