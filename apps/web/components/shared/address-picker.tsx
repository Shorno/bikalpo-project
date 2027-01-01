"use client";

import { Crosshair, Loader2, MapPin, Search } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
    type BarikoiPlace,
    useBarikoiAutocomplete,
} from "@/hooks/use-barikoi-autocomplete";
import { barikoiPinAddress } from "@/lib/barikoi-address";
import {
    getCurrentPositionWithFallback,
    getGeolocationErrorMessage,
    getInexactLocationMessage,
    getLocationPermission,
    isInBangladesh,
    isLocationOnlyAGuess,
    isLocationRefused,
} from "@/lib/browser-geolocation";
import { client } from "@/utils/orpc";

/** Resolved address from reverse geocoding */
export interface ResolvedAddress {
    /** Set when Barikoi found the place: its address is already complete */
    fullAddress?: string;
    /** Full formatted address */
    displayName: string;
    /** Road / house number */
    road: string;
    /** Neighbourhood / suburb / area */
    area: string;
    /** Thana / upazila, when the lookup knows it */
    thana?: string;
    /** City / town */
    city: string;
    /** Postal code */
    postalCode: string;
    /** District */
    district: string;
    /** State / division */
    state: string;
}

interface AddressPickerProps {
    /** Current lat value (string) */
    lat?: string | null;
    /** Current lng value (string) */
    lng?: string | null;
    /** Called when user picks a location on the map */
    onLocationChange: (lat: string, lng: string) => void;
    /** Called when reverse geocoding resolves an address from the pin */
    onAddressResolved?: (address: ResolvedAddress) => void;
    /** Optional height for the map container */
    height?: string;
    /** Whether the picker is disabled */
    disabled?: boolean;
    /** Starts on the current location when nothing is picked yet */
    autoLocate?: boolean;
    /** What the line above the map says before a location is picked */
    hint?: string;
}

/** Default center: Dhaka, Bangladesh */
const DEFAULT_CENTER: [number, number] = [23.8103, 90.4125];
const DEFAULT_ZOOM = 13;

/** The address at the pin: Barikoi's, or OpenStreetMap's when that fails. */
async function findPinAddress(
    lat: number,
    lng: number,
): Promise<ResolvedAddress | null> {
    try {
        const place = await client.barikoi.reverseGeocode({
            latitude: lat,
            longitude: lng,
        });
        if (place?.address || place?.area) return barikoiPinAddress(place);
    } catch (err) {
        console.error("Barikoi address lookup failed:", err);
    }
    return osmReverseGeocode(lat, lng);
}

/** Reverse geocode using OSM Nominatim (free, no API key) */
async function osmReverseGeocode(
    lat: number,
    lng: number,
): Promise<ResolvedAddress | null> {
    try {
        const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&addressdetails=1&accept-language=en`,
            {
                headers: {
                    "User-Agent": "BikalpoApp/1.0",
                },
            },
        );
        if (!res.ok) return null;
        const data = await res.json();
        const addr = data.address || {};

        return {
            displayName: data.display_name || "",
            road: [addr.house_number, addr.road].filter(Boolean).join(" "),
            area:
                addr.neighbourhood ||
                addr.suburb ||
                addr.village ||
                addr.hamlet ||
                "",
            city:
                addr.city ||
                addr.town ||
                addr.county ||
                addr.state_district ||
                "",
            postalCode: addr.postcode || "",
            district: addr.state_district || addr.county || "",
            state: addr.state || "",
        };
    } catch (err) {
        console.error("Reverse geocoding failed:", err);
        return null;
    }
}

export function AddressPicker({
    lat,
    lng,
    onLocationChange,
    onAddressResolved,
    height = "250px",
    disabled = false,
    autoLocate = false,
    hint = "Tap the map or use GPS to set your location",
}: AddressPickerProps) {
    const [isMounted, setIsMounted] = useState(false);
    const [isLocating, setIsLocating] = useState(false);
    const [isResolving, setIsResolving] = useState(false);
    const [markerPosition, setMarkerPosition] = useState<
        [number, number] | null
    >(null);
    const [addressLabel, setAddressLabel] = useState<string>("");
    const [flyTarget, setFlyTarget] = useState<[number, number] | null>(null);
    const [note, setNote] = useState<{ text: string; isError: boolean } | null>(
        null,
    );
    const [searchText, setSearchText] = useState("");
    const {
        suggestions,
        isLoading: isSearching,
        isFailed: isSearchFailed,
        search,
        clearSuggestions,
    } = useBarikoiAutocomplete();
    /** Counts the picks, so a slow answer never replaces a newer pick. */
    const pickRef = useRef(0);
    /** GPS was refused and nothing was picked since. */
    const refusedRef = useRef(false);

    // A slow answer must not reach a form that moved on to another address.
    const closedRef = useRef(false);
    useEffect(() => {
        closedRef.current = false;
        return () => {
            closedRef.current = true;
        };
    }, []);

    // Only mount after client-side hydration
    useEffect(() => {
        setIsMounted(true);
    }, []);

    // Initialize marker from props
    useEffect(() => {
        if (lat && lng) {
            const parsedLat = parseFloat(lat);
            const parsedLng = parseFloat(lng);
            if (!isNaN(parsedLat) && !isNaN(parsedLng)) {
                setMarkerPosition([parsedLat, parsedLng]);
            }
        }
    }, [lat, lng]);

    /** Handle a location pick — update coords and reverse geocode */
    const handleLocationPick = useCallback(
        async (pickLat: number, pickLng: number) => {
            if (disabled) return;
            pickRef.current += 1;
            const pick = pickRef.current;
            refusedRef.current = false;
            setNote(null);
            clearSuggestions();
            setIsLocating(false);
            setMarkerPosition([pickLat, pickLng]);
            onLocationChange(pickLat.toFixed(6), pickLng.toFixed(6));

            // Reverse geocode to auto-fill address
            setIsResolving(true);
            setAddressLabel("Resolving address...");
            const resolved = await findPinAddress(pickLat, pickLng);
            if (pickRef.current !== pick || closedRef.current) return;
            setIsResolving(false);

            if (resolved) {
                setAddressLabel(
                    resolved.fullAddress ||
                        resolved.road || resolved.area || resolved.displayName,
                );
                onAddressResolved?.(resolved);
            } else {
                setAddressLabel(
                    `${pickLat.toFixed(4)}, ${pickLng.toFixed(4)}`,
                );
            }
        },
        [disabled, clearSuggestions, onLocationChange, onAddressResolved],
    );

    /** `quiet` is the automatic try on opening: its message is not an error. */
    const handleGeolocation = useCallback(
        async (quiet = false) => {
            const say = (text: string) => setNote({ text, isError: !quiet });
            if (!navigator.geolocation) {
                say("This browser cannot find your location. Search for your address.");
                return;
            }

            setNote(null);
            setIsLocating(true);
            const pickBefore = pickRef.current;
            try {
                const { coords } = await getCurrentPositionWithFallback(
                    navigator.geolocation,
                );
                // The buyer picked a place while GPS was still looking.
                if (pickRef.current !== pickBefore || closedRef.current) return;
                if (!isInBangladesh(coords.latitude, coords.longitude)) {
                    say(
                        "Your location appears to be outside Bangladesh. If you use a VPN, turn it off, or search for your address.",
                    );
                    return;
                }
                if (isLocationOnlyAGuess(coords.accuracy)) {
                    say(
                        "This device cannot find your exact place. Search for your address or tap the map.",
                    );
                    return;
                }
                const inexact = getInexactLocationMessage(coords.accuracy);
                setFlyTarget([coords.latitude, coords.longitude]);
                void handleLocationPick(coords.latitude, coords.longitude);
                if (inexact) setNote({ text: inexact, isError: false });
            } catch (error) {
                const permission = await getLocationPermission();
                if (pickRef.current !== pickBefore) return;
                refusedRef.current = isLocationRefused(error);
                say(
                    getGeolocationErrorMessage(
                        error,
                        "your address",
                        permission?.state,
                    ),
                );
            } finally {
                setIsLocating(false);
            }
        },
        [handleLocationPick],
    );

    /** A searched place is reverse-geocoded so the form gets thana and district. */
    const handlePlacePick = async (place: BarikoiPlace) => {
        if (disabled) return;
        pickRef.current += 1;
        const pick = pickRef.current;
        refusedRef.current = false;
        setNote(null);
        setIsLocating(false);
        setSearchText("");
        clearSuggestions();
        setMarkerPosition([place.latitude, place.longitude]);
        setFlyTarget([place.latitude, place.longitude]);
        setAddressLabel(place.address);
        onLocationChange(place.latitude.toFixed(6), place.longitude.toFixed(6));

        setIsResolving(true);
        const resolved = await findPinAddress(place.latitude, place.longitude);
        if (pickRef.current !== pick || closedRef.current) return;
        setIsResolving(false);

        const found: ResolvedAddress = resolved ?? {
            fullAddress: place.address,
            displayName: place.address,
            road: "",
            area: place.area,
            thana: place.sub_district,
            city: place.city,
            postalCode: place.postCode ? String(place.postCode) : "",
            district: "",
            state: "",
        };
        if (!found.area) found.area = place.area;
        if (!found.thana) found.thana = place.sub_district;
        if (!found.city) found.city = place.city;
        if (!found.fullAddress) found.fullAddress = place.address;
        setAddressLabel(
            found.fullAddress ||
                found.road ||
                found.area ||
                found.displayName ||
                place.address,
        );
        onAddressResolved?.(found);
    };

    // The current location is picked on opening; the pin can then be moved
    // (client 2026-12-21).
    const triedAutoLocate = useRef(false);
    useEffect(() => {
        if (!autoLocate || triedAutoLocate.current || disabled) return;
        triedAutoLocate.current = true;
        if (lat && lng) return;
        handleGeolocation(true);
    }, [autoLocate, disabled, handleGeolocation, lat, lng]);

    // Allowing location after a refusal finds it without another press.
    useEffect(() => {
        let permission: PermissionStatus | null = null;
        let closed = false;
        const onChange = () => {
            if (permission?.state === "granted" && refusedRef.current) {
                refusedRef.current = false;
                void handleGeolocation(true);
            }
        };
        void getLocationPermission().then((found) => {
            if (closed || !found) return;
            permission = found;
            found.addEventListener("change", onChange);
        });
        return () => {
            closed = true;
            permission?.removeEventListener("change", onChange);
        };
    }, [handleGeolocation]);

    const center = markerPosition || DEFAULT_CENTER;

    return (
        <div className="space-y-2">
            {disabled ? null : (
                <div className="relative">
                    <Search
                        aria-hidden="true"
                        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                    />
                    <Input
                        aria-label="Search for your address"
                        autoComplete="off"
                        placeholder="Search for your address"
                        className="px-9"
                        value={searchText}
                        onChange={(event) => {
                            setSearchText(event.target.value);
                            search(event.target.value);
                        }}
                        onKeyDown={(event) => {
                            // Enter must not send the form around the map.
                            if (event.key === "Enter") {
                                event.preventDefault();
                                if (suggestions[0]) handlePlacePick(suggestions[0]);
                            }
                            if (event.key === "Escape") clearSuggestions();
                        }}
                    />
                    {isSearching ? (
                        <Loader2 className="absolute top-1/2 right-3 size-4 -translate-y-1/2 animate-spin text-muted-foreground" />
                    ) : null}
                    {searchText && suggestions.length > 0 ? (
                        <ul className="absolute z-20 mt-1 max-h-60 w-full divide-y overflow-y-auto rounded-md border bg-popover shadow-md">
                            {suggestions.map((place) => (
                                <li key={place.id}>
                                    <button
                                        type="button"
                                        className="w-full px-3 py-2.5 text-left text-sm hover:bg-muted focus-visible:bg-muted focus-visible:outline-none"
                                        onClick={() => handlePlacePick(place)}
                                    >
                                        {place.address}
                                    </button>
                                </li>
                            ))}
                        </ul>
                    ) : null}
                </div>
            )}

            <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-sm text-muted-foreground min-w-0">
                    <MapPin className="h-3.5 w-3.5 shrink-0" />
                    <span className="line-clamp-2">
                        {isResolving
                            ? "Resolving address..."
                            : addressLabel ||
                              (markerPosition
                                  ? `${markerPosition[0].toFixed(4)}, ${markerPosition[1].toFixed(4)}`
                                  : hint)}
                    </span>
                </div>
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 text-xs gap-1 shrink-0 ml-2"
                    onClick={() => handleGeolocation()}
                    disabled={isLocating || disabled}
                >
                    {isLocating ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                        <Crosshair className="h-3 w-3" />
                    )}
                    {isLocating ? "Locating..." : "Use GPS"}
                </Button>
            </div>

            {isSearchFailed ? (
                <p role="alert" className="text-sm text-destructive">
                    Address search is not working right now. Tap the map to set
                    your location.
                </p>
            ) : null}

            {note ? (
                <p
                    data-slot="location-note"
                    role={note.isError ? "alert" : "status"}
                    className={
                        note.isError
                            ? "text-sm text-destructive"
                            : "text-sm text-muted-foreground"
                    }
                >
                    {note.text}
                </p>
            ) : null}

            <div
                className="relative z-0 overflow-hidden rounded-lg border"
                style={{ height }}
            >
                {isMounted ? (
                    <LeafletMap
                        center={center}
                        markerPosition={markerPosition}
                        flyTarget={flyTarget}
                        disabled={disabled}
                        onLocationPick={handleLocationPick}
                    />
                ) : (
                    <div
                        className="bg-muted animate-pulse flex items-center justify-center text-sm text-muted-foreground"
                        style={{ height: "100%" }}
                    >
                        Loading map...
                    </div>
                )}
            </div>
        </div>
    );
}

/**
 * Inner Leaflet map component — only rendered client-side after mount.
 * All Leaflet imports happen lazily inside this component.
 */
function LeafletMap({
    center,
    markerPosition,
    flyTarget,
    disabled,
    onLocationPick,
}: {
    center: [number, number];
    markerPosition: [number, number] | null;
    flyTarget: [number, number] | null;
    disabled: boolean;
    onLocationPick: (lat: number, lng: number) => void;
}) {
    // Lazy import Leaflet + react-leaflet only on client
    const [leafletReady, setLeafletReady] = useState(false);
    const [Components, setComponents] = useState<any>(null);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            const L = (await import("leaflet")).default;
            await import("leaflet/dist/leaflet.css");

            // Fix default marker icon
            delete (L.Icon.Default.prototype as any)._getIconUrl;
            L.Icon.Default.mergeOptions({
                iconRetinaUrl:
                    "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
                iconUrl:
                    "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
                shadowUrl:
                    "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
            });

            const rl = await import("react-leaflet");
            if (!cancelled) {
                setComponents(rl);
                setLeafletReady(true);
            }
        })();
        return () => {
            cancelled = true;
        };
    }, []);

    if (!leafletReady || !Components) {
        return (
            <div
                className="bg-muted animate-pulse flex items-center justify-center text-sm text-muted-foreground"
                style={{ height: "100%" }}
            >
                Loading map...
            </div>
        );
    }

    const {
        MapContainer,
        TileLayer,
        Marker,
        useMap,
        useMapEvents,
    } = Components;

    return (
        <MapContainer
            center={center}
            zoom={DEFAULT_ZOOM}
            style={{ height: "100%", width: "100%" }}
            scrollWheelZoom={true}
            zoomControl={false}
        >
            <TileLayer
                attribution='&copy; <a href="https://openstreetmap.org">OpenStreetMap</a>'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            {!disabled && (
                <ClickHandler
                    useMapEvents={useMapEvents}
                    onLocationPick={onLocationPick}
                />
            )}
            <FlyHandler useMap={useMap} position={flyTarget} />
            {markerPosition && (
                <Marker
                    position={markerPosition}
                    draggable={!disabled}
                    eventHandlers={{
                        dragend(event: any) {
                            const moved = event.target.getLatLng();
                            onLocationPick(moved.lat, moved.lng);
                        },
                    }}
                />
            )}
        </MapContainer>
    );
}

/** Map click handler — receives useMapEvents as prop to avoid top-level import */
function ClickHandler({
    useMapEvents,
    onLocationPick,
}: {
    useMapEvents: any;
    onLocationPick: (lat: number, lng: number) => void;
}) {
    useMapEvents({
        click(e: any) {
            onLocationPick(e.latlng.lat, e.latlng.lng);
        },
    });
    return null;
}

/** Fly-to handler — receives useMap as prop */
function FlyHandler({
    useMap,
    position,
}: {
    useMap: any;
    position: [number, number] | null;
}) {
    const map = useMap();
    useEffect(() => {
        if (position) {
            map.flyTo(position, 16, { duration: 1.2 });
        }
    }, [map, position]);
    return null;
}
