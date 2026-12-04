"use client";

import { useEffect, useRef } from "react";

type BeaconEvent = "home_view" | "case_view" | "booking_view" | "comparison_viewed" | "calculator_used";

// Fires one anonymous beacon per mounted instance. text/plain keeps it a simple (non-preflighted) request.
export function TrackEvent({ event }: { event: BeaconEvent }) {
  const sent = useRef(false);
  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    const body = new Blob([JSON.stringify({ event })], { type: "text/plain" });
    if (!navigator.sendBeacon?.("/api/events", body)) void fetch("/api/events", { method: "POST", body, keepalive: true }).catch(() => {});
  }, [event]);
  return null;
}
