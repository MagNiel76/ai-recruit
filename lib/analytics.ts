"use client";

const VISITOR_KEY = "ai_recruit_visitor_id";

function visitorId() {
  try {
    const existing = window.localStorage.getItem(VISITOR_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,80}$/.test(existing)) return existing;
    const created = crypto.randomUUID();
    window.localStorage.setItem(VISITOR_KEY, created);
    return created;
  } catch {
    return null;
  }
}

export function trackFirstPartyEvent(
  eventName: "page_view_home" | "register_started" | "plan_viewed",
  properties: Record<string, string | number | boolean> = {},
) {
  if (typeof window === "undefined") return;
  void fetch("/api/events", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      eventName,
      visitorId: visitorId(),
      path: window.location.pathname,
      properties,
    }),
    keepalive: true,
  }).catch(() => undefined);
}
