// "For Business" menu: the same list in the nav dropdown and on the Business page.
export type BizLink = { id: string; label: string; hint: string; href: string };

export const BIZ_MY_APPS: BizLink[] = [
  { id: "workspace", label: "Workspace", hint: "Your organisation and team", href: "/workspace" },
  { id: "sell", label: "Sell", hint: "Gear, merch and tickets", href: "/seller" },
  { id: "groups", label: "Groups", hint: "Run your fan or scene group", href: "/groups" },
  { id: "billing", label: "Manage billing", hint: "Plan, invoices and payouts", href: "/settings/subscriptions" },
  { id: "epk", label: "Press kits", hint: "View and share EPKs", href: "/epk" },
  { id: "calendar", label: "Calendar", hint: "Manage bookings", href: "/calendar" },
];

export const BIZ_TALENT: BizLink[] = [
  { id: "ai", label: "Book talent with AI", hint: "Describe the gig, get a shortlist", href: "/business#ai" },
  { id: "insights", label: "Talent insights", hint: "Who's rising in your city", href: "/business/insights" },
  { id: "book", label: "Find and book artists", hint: "Search artists, DJs and bands", href: "/business#talent" },
  { id: "offers", label: "Booking offers", hint: "Offers you've sent and received", href: "/bookings" },
];

export const BIZ_SALES: BizLink[] = [
  { id: "services", label: "Services marketplace", hint: "Mixing, mastering, photo, video, PR", href: "/services" },
];

export const BIZ_EXPLORE: BizLink[] = [
  { id: "hire", label: "Hire on GRID", hint: "Find sound engineers, crew, players and staff", href: "/opportunities" },
  { id: "tickets", label: "Sell tickets with GRID", hint: "£0 GRID commission on your tickets", href: "/for-promoters" },
  { id: "post", label: "Post a gig or job for free", hint: "Reach music people near you", href: "/jobs?post=1" },
  { id: "advertise", label: "Advertise", hint: "Put your event, release or venue in front of more people on GRID", href: "/advertise" },
  { id: "premium", label: "Get started with Premium", hint: "Teams of up to 50, lower selling fees, unlimited new chats", href: "/pro" },
  { id: "learn", label: "Learn with GRID", hint: "Guides on fees, bookings, splits and promotion", href: "/industry#learn" },
  { id: "admin", label: "Admin Center", hint: "Manage your team, approvals, billing and listings", href: "/business/admin" },
];
