/**
 * Fixed, fictional IPTV account fixtures shared by the Current dashboard and
 * any design variants. Times use the explicit Eastern offset for December.
 */
export const DEMO_CLOCK = new Date("2026-12-07T14:30:00-05:00");
export const DEMO_CLOCK_LABEL = "Dec 7, 2026 · 2:30 PM ET";

export const CUSTOMER = {
  firstName: "Jordan",
  fullName: "Jordan Lee",
};

export const SERVICES = [
  { id: "live-tv", name: "Live TV", status: "degraded" },
  { id: "movies", name: "Movies", status: "operational" },
  { id: "series", name: "Series", status: "operational" },
] as const;

export const INCIDENT = {
  id: "demo-live-tv-buffering",
  title: "Some live channels are buffering",
  status: "identified",
  serviceIds: ["live-tv"],
  reportedAt: "2026-12-07T13:55:00-05:00",
  latestAt: "2026-12-07T14:25:00-05:00",
  latestMessage: "Provider engineers have identified the issue and are applying a fix. No changes are needed on your device.",
  customerSummary: "Live TV playback may buffer. Movies and series are unaffected.",
  customerAction: "none",
  customerActionDetail: "Please do not reset your device. We’ll post updates here.",
  nextUpdateAt: "2026-12-07T14:45:00-05:00",
};

export const ALERTS = [INCIDENT];

export const TICKETS = [
  { id: "T-4812", subject: "Buffering on living-room TV", status: "open", updatedAt: "2026-12-07T13:42:00-05:00" },
  { id: "T-4806", subject: "Updating my email address", status: "open", updatedAt: "2026-12-06T16:10:00-05:00" },
] as const;

export const UNREAD_SUPPORT_NOTIFICATIONS = 2;

export const SERVICE_UPDATES = [
  {
    id: "update-vod-library",
    title: "VOD library refreshed",
    serviceId: "movies",
    createdAt: "2026-12-07T11:40:00-05:00",
    description: "New titles have been added to the on-demand library. Browse the latest movies whenever you’re ready.",
  },
  {
    id: "update-channel-guide",
    title: "Channel guide maintenance",
    serviceId: "live-tv",
    createdAt: "2026-12-06T20:15:00-05:00",
    description: "We made a small update to channel listings to keep the guide accurate and up to date.",
  },
  {
    id: "update-series-catalogue",
    title: "Series catalogue update",
    serviceId: "series",
    createdAt: "2026-12-05T09:30:00-05:00",
    description: "More episodes are now available in the series catalogue, including new seasons to explore.",
  },
] as const;

export const NEWS = [
  {
    id: "news-community-chat",
    title: "Community Chat is ready",
    createdAt: "2026-12-07T10:00:00-05:00",
    content: "Connect with other subscribers, share recommendations, and get help from the community.",
  },
  {
    id: "news-december-hours",
    title: "December support hours",
    createdAt: "2026-12-04T12:00:00-05:00",
    content: "See our holiday support schedule and find the best time to reach the ServiceHub team.",
  },
  {
    id: "news-make-the-most",
    title: "Make the most of ServiceHub",
    createdAt: "2026-12-02T09:00:00-05:00",
    content: "Follow service updates, check current status, and manage your support requests in one place.",
  },
] as const;

export const PROMOTIONS = [
  {
    id: "december-subscriber-offer",
    title: "A little extra for December",
    detail: "Enjoy a special December offer as a ServiceHub subscriber. Terms apply.",
  },
] as const;

export const UNREAD_UPDATE_IDS = new Set(SERVICE_UPDATES.map((update) => update.id));
export const UNREAD_NEWS_IDS = new Set(NEWS.map((story) => story.id));
