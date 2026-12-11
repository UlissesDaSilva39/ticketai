// Every GRID tool, grouped. The "More" menu shows the first two groups;
// the /tools page shows them all with a one-line description.
export type Tool = { name: string; path: string; blurb: string };
export type ToolGroup = { id: string; title: string; inMenu: boolean; tools: Tool[] };

export const TOOL_GROUPS: ToolGroup[] = [
  {
    id: "create", title: "Create & promote", inMenu: true, tools: [
      { name: "Live", path: "/live", blurb: "Stream a set or session; fans send gifts and buy while you play." },
      { name: "Sessions", path: "/sessions", blurb: "Live masterclasses, Q&As and A&R feedback from music pros." },
      { name: "GRID Link", path: "/link", blurb: "Your link-in-bio page with click stats and a fan list." },
      { name: "Pitch your track", path: "/submit", blurb: "Send demos to curators, labels and reviewers." },
      { name: "Boost", path: "/boost", blurb: "Put a post or listing in front of more people." },
      { name: "AI assistants", path: "/assistant", blurb: "Drafts for bios, pitches, posts and promo plans." },
      { name: "JUKE: For you", path: "/juke", blurb: "Events, people and music picked for your taste." },
      { name: "Insights", path: "/insights", blurb: "How your profile, posts and links are doing." },
      { name: "Newsletters", path: "/newsletters", blurb: "Write to your fans and subscribers." },
      { name: "Distribution", path: "/distribution", blurb: "Get your releases out to the stores." },
    ],
  },
  {
    id: "money", title: "Sell & get paid", inMenu: true, tools: [
      { name: "Services", path: "/services", blurb: "Sell your skills, with payment held until the job's done." },
      { name: "Licensing", path: "/licensing", blurb: "License your tracks for videos, ads and film." },
      { name: "Backstage", path: "/backstage", blurb: "Monthly income from your biggest fans." },
      { name: "Earnings", path: "/earnings", blurb: "Your balance and withdrawals." },
      { name: "Payments", path: "/payments", blurb: "Escrow and payouts." },
      { name: "Royalties", path: "/royalties", blurb: "Track what your music earns everywhere." },
      { name: "Rights", path: "/rights", blurb: "Your songs, recordings and who owns what." },
      { name: "Splits", path: "/splits", blurb: "Agree release splits with your collaborators." },
      { name: "Writers Room", path: "/writers", blurb: "Co-write songs, agree and sign split sheets." },
    ],
  },
  {
    id: "discover", title: "Buy & discover", inMenu: false, tools: [
      { name: "Marketplace", path: "/marketplace", blurb: "Beats, sample packs, merch and gear." },
      { name: "Events", path: "/events", blurb: "Gigs and nights near you." },
      { name: "Groups", path: "/groups", blurb: "Communities around a genre, city or craft." },
      { name: "Saved items", path: "/saved", blurb: "Posts, events and gear you saved." },
    ],
  },
  {
    id: "business", title: "GRID Business", inMenu: false, tools: [
      { name: "Business workspace", path: "/workspace", blurb: "Your organisation: team, contacts, tasks, calendar and contracts." },
      { name: "Find and book artists", path: "/business", blurb: "Search artists for your venue or night." },
      { name: "Press kit (EPK)", path: "/epk", blurb: "Your electronic press kit to send to bookers." },
      { name: "Bookings calendar", path: "/calendar", blurb: "Manage your bookings." },
      { name: "GRID Industry", path: "/industry", blurb: "Hire DJs, bands, engineers and crew, with payment held until the job's done." },
      { name: "Booking offers", path: "/bookings", blurb: "Offers you've sent and received, with a tracker." },
      { name: "Talent insights", path: "/business/insights", blurb: "Who's rising, most booked and best reviewed in your city." },
      { name: "Admin Center", path: "/business/admin", blurb: "Your team, approvals, spending limits and billing." },
    ],
  },
];
