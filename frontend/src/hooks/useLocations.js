import { useEffect, useState } from "react";
import { loadCities, loadStates } from "../lib/locations";

/**
 * Loads the states for a country, cancelling the in-flight result when the
 * country changes so a slow response cannot overwrite a newer selection.
 */
export function useStates(countryName) {
  const [states, setStates] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!countryName) {
      setStates([]);
      setLoading(false);
      return undefined;
    }

    let cancelled = false;
    setLoading(true);
    loadStates(countryName)
      .then((list) => {
        if (!cancelled) setStates(list);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [countryName]);

  return { states, loading };
}

/** Loads the cities for a country + state, with the same cancellation rules. */
export function useCities(countryName, stateName) {
  const [cities, setCities] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!countryName || !stateName) {
      setCities([]);
      setLoading(false);
      return undefined;
    }

    let cancelled = false;
    setLoading(true);
    loadCities(countryName, stateName)
      .then((list) => {
        if (!cancelled) setCities(list);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [countryName, stateName]);

  return { cities, loading };
}
