"use client";

import { useCallback, useRef, useState } from "react";
import { client } from "@/utils/orpc";

export interface BarikoiPlace {
  id: number;
  longitude: number;
  latitude: number;
  address: string;
  address_bn: string;
  city: string;
  city_bn: string;
  area: string;
  area_bn: string;
  sub_district?: string;
  postCode: number;
  pType: string;
  uCode: string;
}

export function useBarikoiAutocomplete() {
  const [suggestions, setSuggestions] = useState<BarikoiPlace[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  /** The address service did not answer: not the same as nothing found. */
  const [isFailed, setIsFailed] = useState(false);
  const debounceTimer = useRef<NodeJS.Timeout | null>(null);

  const search = useCallback((query: string, city?: string) => {
    if (debounceTimer.current) {
      clearTimeout(debounceTimer.current);
    }

    setIsFailed(false);
    if (!query || query.length < 2) {
      setSuggestions([]);
      return;
    }

    debounceTimer.current = setTimeout(async () => {
      setIsLoading(true);
      try {
        const places = await client.barikoi.autocomplete({
          q: query,
          city: city || undefined,
        });
        setSuggestions(places as BarikoiPlace[]);
      } catch (error) {
        console.error("Barikoi autocomplete error:", error);
        setIsFailed(true);
        setSuggestions([]);
      } finally {
        setIsLoading(false);
      }
    }, 350);
  }, []);

  const clearSuggestions = useCallback(() => {
    setSuggestions([]);
    setIsFailed(false);
  }, []);

  return { suggestions, isLoading, isFailed, search, clearSuggestions };
}
