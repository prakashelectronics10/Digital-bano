const visitStorageKey = "digital-bano:visit";
const idleWindowMs = 30 * 60_000;
const engagedVisibleMs = 45_000;
const retryDelayMs = 10_000;

type Event = "view" | "engaged";
type Visit = {
  id: string;
  lastActivityAt: number;
  visibleMs: number;
  depth: number;
  reported?: Event;
};

let activeVisit: Visit | undefined;

function allowsAnalytics() {
  return (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl !== true;
}

export function analyticsVisitId() {
  return activeVisit && allowsAnalytics() && !isExpired(activeVisit, Date.now())
    ? activeVisit.id
    : undefined;
}

function isExpired(visit: Visit, now: number) {
  return now - visit.lastActivityAt >= idleWindowMs || now < visit.lastActivityAt;
}

function restoreVisit(): Visit | undefined {
  try {
    const saved = sessionStorage.getItem(visitStorageKey);
    if (!saved) return;
    const visit = JSON.parse(saved) as Partial<Visit> | null;
    if (
      visit && typeof visit.id === "string" &&
      /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i.test(visit.id) &&
      typeof visit.lastActivityAt === "number" && Number.isFinite(visit.lastActivityAt) &&
      typeof visit.visibleMs === "number" && visit.visibleMs >= 0 &&
      typeof visit.depth === "number" && visit.depth >= 0 && visit.depth <= 1 &&
      (visit.reported === undefined || visit.reported === "view" || visit.reported === "engaged")
    ) return visit as Visit;
  } catch {
    // Browser storage can be disabled. This document can still count the visit.
  }
}

function persist(visit: Visit) {
  try {
    sessionStorage.setItem(visitStorageKey, JSON.stringify(visit));
  } catch {
    // Keep the in-memory session when storage is unavailable.
  }
}

function isEngaged(visit: Visit) {
  return visit.depth >= .75 || (visit.depth >= .25 && visit.visibleMs >= engagedVisibleMs);
}

export function startVisitAnalytics() {
  if (!allowsAnalytics() || !globalThis.crypto?.randomUUID) return;

  let visit = restoreVisit();
  let visibleSince: number | undefined;
  let visibleTimer = 0;
  let scrollFrame = 0;
  let sessionOffer: { expiresAt?: number; inFlight: Set<Event> } = { inFlight: new Set() };
  let interactionPath: string | undefined;

  function report(current: Visit) {
    const event: Event = isEngaged(current) ? "engaged" : "view";
    const offer = sessionOffer;
    if (
      !allowsAnalytics() || current.reported === "engaged" || current.reported === event ||
      offer.inFlight.has(event) || Date.now() < (offer.expiresAt ?? 0)
    ) return;
    offer.inFlight.add(event);
    void fetch("/api/analytics/visit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "omit",
      referrerPolicy: "no-referrer",
      keepalive: true,
      body: JSON.stringify({ visitId: current.id, event }),
    }).then((response) => {
      if (!response.ok) throw new Error("Visit was not recorded");
      if (current.reported !== "engaged") current.reported = event;
      if (activeVisit === current) persist(current);
    }).catch(() => {
      offer.expiresAt = Date.now() + retryDelayMs;
    }).finally(() => {
      offer.inFlight.delete(event);
    });
  }

  function accumulateVisibleTime() {
    if (!visit || visibleSince === undefined) return;
    const now = performance.now();
    visit.visibleMs = Math.min(engagedVisibleMs, visit.visibleMs + now - visibleSince);
    visibleSince = now;
  }

  function checkEngagement() {
    if (!visit) return;
    accumulateVisibleTime();
    report(visit);
  }

  function scheduleTimeCheck() {
    window.clearTimeout(visibleTimer);
    if (!visit || visit.reported === "engaged" || visit.visibleMs >= engagedVisibleMs) return;
    visibleTimer = window.setTimeout(checkEngagement, engagedVisibleMs - visit.visibleMs);
  }

  function touch(now = Date.now()) {
    if (!visit || isExpired(visit, now)) {
      visit = { id: crypto.randomUUID(), lastActivityAt: now, visibleMs: 0, depth: 0 };
      visibleSince = performance.now();
      sessionOffer = { inFlight: new Set() };
      activeVisit = visit;
      persist(visit);
      scheduleTimeCheck();
      report(visit);
    } else {
      visit.lastActivityAt = now;
      activeVisit = visit;
    }
    return visit;
  }

  function beginVisible() {
    if (document.visibilityState !== "visible" || visibleSince !== undefined) return;
    visibleSince = performance.now();
    const current = touch();
    scheduleTimeCheck();
    report(current);
  }

  function finishVisible() {
    if (visibleSince === undefined || !visit) return;
    checkEngagement();
    visibleSince = undefined;
    window.clearTimeout(visibleTimer);
    persist(visit);
  }

  function onVisibility() {
    if (document.visibilityState === "visible") beginVisible();
    else finishVisible();
  }

  function onInput() {
    if (visibleSince === undefined) return;
    interactionPath = window.location.pathname;
    const current = touch();
    report(current);
  }

  function onScroll() {
    // A fragment or route transition can move the scroll position before the visitor interacts.
    if (visibleSince === undefined || interactionPath !== window.location.pathname || scrollFrame) return;
    scrollFrame = window.requestAnimationFrame(() => {
      scrollFrame = 0;
      if (visibleSince === undefined || interactionPath !== window.location.pathname) return;
      const current = touch();
      const scrollRange = document.documentElement.scrollHeight - window.innerHeight;
      if (scrollRange > 0) {
        current.depth = Math.max(current.depth, Math.min(1, window.scrollY / scrollRange));
      }
      checkEngagement();
    });
  }

  beginVisible();
  document.addEventListener("visibilitychange", onVisibility);
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("wheel", onInput, { passive: true });
  window.addEventListener("pointerdown", onInput, { passive: true, capture: true });
  window.addEventListener("keydown", onInput, { capture: true });
  window.addEventListener("pagehide", finishVisible);
  window.addEventListener("pageshow", beginVisible);
  window.addEventListener("online", checkEngagement);
  return () => {
    finishVisible();
    if (activeVisit === visit) activeVisit = undefined;
    window.cancelAnimationFrame(scrollFrame);
    window.clearTimeout(visibleTimer);
    document.removeEventListener("visibilitychange", onVisibility);
    window.removeEventListener("scroll", onScroll);
    window.removeEventListener("wheel", onInput);
    window.removeEventListener("pointerdown", onInput, true);
    window.removeEventListener("keydown", onInput, true);
    window.removeEventListener("pagehide", finishVisible);
    window.removeEventListener("pageshow", beginVisible);
    window.removeEventListener("online", checkEngagement);
  };
}
