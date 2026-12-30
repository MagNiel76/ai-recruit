"use client";

import { useEffect } from "react";

import { trackFirstPartyEvent } from "@/lib/analytics";

export function FirstPartyEvent({
  eventName,
}: {
  eventName: "page_view_home" | "plan_viewed";
}) {
  useEffect(() => {
    trackFirstPartyEvent(eventName);
  }, [eventName]);
  return null;
}
