// Plain module: GRID Help & FAQ content. Used by the /faq page and by the small
// "How does this work?" help links next to payment and booking buttons.
// Answers are short paragraphs; lines starting with "• " show as bullet points.

export type FaqItem = { id: string; q: string; a: string[]; summary?: string };
export type FaqSection = { id: string; title: string; intro: string; items: FaqItem[] };

export const FAQ: FaqSection[] = [
  {
    id: "start",
    title: "Getting started",
    intro: "What GRID is and how to begin.",
    items: [
      {
        id: "what-is-grid",
        q: "What is GRID?",
        a: [
          "GRID is a network for the music industry. Artists, producers, DJs, sound engineers, venues, promoters and labels use it to meet, work together and get paid.",
          "You can post your music, find collaborators and gigs, sell beats and merch, license your tracks, go live, hire session musicians, engineers and DJs, and receive money from fans.",
        ],
      },
      {
        id: "cost",
        q: "Is GRID free?",
        a: [
          "Yes. Creating an account, your profile, posting, messaging and listing things for sale are free.",
          "GRID only earns when money moves (a small fee on sales and bookings) or when you choose a paid extra such as Pro, Premium, a Boost or an ad. Every fee is shown before you pay.",
        ],
      },
      {
        id: "agree",
        q: "What do I agree to when I sign up?",
        a: [
          "You agree to our Terms of Service, Privacy Policy and Cookie Policy. In short: be honest, only post what you have the rights to, keep payments on GRID, and treat people with respect.",
          "Marketing emails are optional and off unless you tick the box.",
        ],
      },
    ],
  },
  {
    id: "payments",
    title: "Payments and fees",
    intro: "How paying on GRID works and what it costs.",
    items: [
      {
        id: "how-pay",
        q: "How do I pay on GRID?",
        summary: "You pay by card on Stripe's secure page. GRID never sees your full card number.",
        a: [
          "When you press a pay button you go to Stripe, a secure payment company used by millions of businesses. You pay by card (and Apple Pay or Google Pay where available), then you come straight back to GRID.",
          "GRID never sees or stores your full card number. Prices are in pounds (GBP) and include VAT where it applies.",
        ],
      },
      {
        id: "fees",
        q: "What fees does GRID charge?",
        summary: "Fees are always shown before you pay. Buyers of services pay 5%; sellers pay 10% (5% with Premium).",
        a: [
          "• Services (musicians, engineers, DJs): a 5% service fee is included in the price buyers see; sellers pay 10% (5% with Premium).",
          "• Beats, packs, merch, licences and remix stems: a 10% GRID fee (5% when the seller has Premium), already included in the price you see.",
          "• Tickets: a 5% booking fee, already included in every ticket price you see. Nothing is added at checkout.",
          "• Gifts and tips: creators receive 70% of the value.",
          "• Backstage memberships: artists keep 90%.",
          "• Demo submissions and priority messages: reviewers receive 50% when they reply.",
          "• Pro, Premium, Boosts and ads: the price shown, nothing extra.",
        ],
      },
      {
        id: "safe",
        q: "Is my money safe?",
        summary: "For services, GRID holds your payment and only releases it when you approve the work.",
        a: [
          "Yes. For services, GRID holds your money and only pays the seller when you approve the work (or automatically after 3 days if you don't report a problem). If something goes wrong, you can report it and the payment is frozen while we help.",
          "Never pay someone outside GRID for work you found here. If you do, we can't protect you.",
        ],
      },
      {
        id: "receipt",
        q: "Where are my receipts?",
        a: ["Stripe can email you a receipt for each payment (check your inbox and spam folder). Your orders, bookings and plans are also listed in your GRID account: Services orders in the Seller dashboard (Purchases), subscriptions in Pricing → Manage subscription."],
      },
    ],
  },
  {
    id: "services-buyers",
    title: "Hiring musicians, engineers and DJs",
    intro: "Buying a service on GRID Services, step by step.",
    items: [
      {
        id: "services-how",
        q: "How does hiring someone work?",
        summary: "Choose a package, pay securely, GRID holds the money, the seller does the work, you approve and they get paid.",
        a: [
          "1. Find a service at Services and pick a package (Basic, Standard or Premium) and any extras.",
          "2. Pay securely. GRID holds your money; the seller can see you've paid but doesn't receive it yet.",
          "3. The seller does the job. You chat and share files on the order page.",
          "4. You approve the work, and only then is the seller paid.",
        ],
      },
      {
        id: "held-payment",
        q: "What does \"payment held by GRID\" mean?",
        summary: "Your money waits safely with GRID until you approve the work, or 3 days after delivery if you don't report a problem.",
        a: [
          "When you pay for a service, the money doesn't go to the seller straight away. GRID keeps it safe while the work is done.",
          "It's released to the seller when you press \"Approve & release payment\", or automatically 3 days after delivery (or after the event) if you haven't reported a problem. This protects you if the work isn't done, and protects the seller because they know the money is there.",
        ],
      },
      {
        id: "revisions",
        q: "What if I'm not happy with the delivery?",
        summary: "Use your revisions first; if it's still not right, press Report a problem before the payment is released.",
        a: [
          "Each package includes a number of revisions. On the order page press \"Request a revision\" and say what to change.",
          "If it still isn't what was described, press \"Report a problem\" before the payment is released. The payment is frozen and GRID reviews the order: we can refund you in full, in part, or release the payment if the work was done as agreed.",
        ],
      },
      {
        id: "quote",
        q: "What is a custom quote?",
        summary: "Ask the seller for a price for your exact job; if you accept, you pay in one click and it works like any order.",
        a: [
          "If no package fits, press \"Request a custom quote\" and describe the job. The seller replies with a price. If you accept, you pay securely and it works like any other order.",
          "For your safety, phone numbers and emails are hidden until you book, so all agreements and payments stay protected on GRID.",
        ],
      },
      {
        id: "files",
        q: "How do I send and receive files?",
        a: ["Use \"Attach files\" on the order page (audio, ZIP, PDF or images, up to 50 MB each). Files are private to you and the seller, and download links expire after an hour for security. For bigger sessions, share a download link in a message."],
      },
    ],
  },
  {
    id: "bookings",
    title: "Booking a DJ or live performer",
    intro: "Deposits, balances and cancellations for on-site bookings.",
    items: [
      {
        id: "deposit",
        q: "How do deposits work?",
        summary: "For events more than 7 days away you pay a 30% deposit now and the balance 7 days before the event.",
        a: [
          "If your event is more than 7 days away, you pay a 30% deposit to book the date. The rest (the balance) is due 7 days before the event; we'll remind you and you pay it from the order page with \"Pay balance\".",
          "If the event is 7 days away or less, you pay the full amount when you book. The date is then reserved and nobody else can book it.",
        ],
      },
      {
        id: "seller-confirm",
        q: "Can the DJ or performer turn down my booking?",
        a: ["Yes, within 48 hours of booking (for example if they're unexpectedly unavailable). If they do, you get a full refund automatically."],
      },
      {
        id: "cancel",
        q: "What if I need to cancel?",
        summary: "The seller's cancellation policy (shown on the listing) decides how much is refunded.",
        a: [
          "Press \"Cancel booking\" on the order page. Each listing shows the seller's cancellation policy, which decides how much you get back:",
          "• Flexible: full refund up to 7 days before the event, then 50%.",
          "• Moderate: full refund up to 14 days before, 50% up to 7 days before, then nothing.",
          "• Strict: 50% refund up to 30 days before, then nothing.",
          "The part that isn't refunded is paid to the seller, because they kept the date free for you.",
        ],
      },
      {
        id: "no-show",
        q: "What if the performer doesn't turn up?",
        a: ["Press \"Report a problem\" straight away. The payment is frozen and, if they didn't turn up, you'll get a full refund."],
      },
    ],
  },
  {
    id: "services-sellers",
    title: "Selling your services",
    intro: "For session musicians, sound engineers and DJs.",
    items: [
      {
        id: "sell-start",
        q: "How do I start selling my services?",
        a: [
          "Go to Services → \"Sell a service\". Choose your category and speciality, write a clear title and description, set up to three packages with prices, and add extras, portfolio links and your cancellation policy.",
          "Listing is free. Tip: a good portfolio and quick replies to quote requests win more orders, and earn you badges.",
        ],
      },
      {
        id: "seller-paid",
        q: "When do I get paid for a job?",
        summary: "When the buyer approves, or 3 days after delivery/the event if they don't report a problem. It goes into your GRID balance.",
        a: [
          "The buyer pays up front, so you know the money is there before you start. It's released to your GRID balance when the buyer approves the work, or automatically 3 days after you deliver (or after the event) if they don't report a problem.",
          "You receive the price minus GRID's 10% fee (5% with Premium). See Getting paid for how to withdraw.",
        ],
      },
      {
        id: "calendar",
        q: "How do I stop people booking dates I'm busy?",
        a: ["In Seller dashboard → Calendar, tap a day to block it. Booked days are added automatically when someone pays a deposit, so you can't be double-booked."],
      },
      {
        id: "badges",
        q: "How do badges and reviews work?",
        a: [
          "Only buyers who completed an order can review you, so every review is real. You can reply to each review once.",
          "• Top Rated: 4.8+ stars from 5+ reviews and 10+ completed jobs.",
          "• Rising Talent: 4.8+ stars from 2+ reviews on a newer listing.",
          "• Fast Responder: you answer quote requests in under 24 hours on average.",
        ],
      },
    ],
  },
  {
    id: "earnings",
    title: "Getting paid",
    intro: "Your GRID balance, withdrawals and bank details.",
    items: [
      {
        id: "balance",
        q: "Where does my money go?",
        summary: "Everything you earn goes into your GRID balance; see it on the Earnings page.",
        a: [
          "Everything you earn on GRID (sales, licences, gifts, tips, Backstage, paid reviews and services) goes into your GRID balance. The Earnings page shows how much is available, how much is still clearing and where it came from.",
          "New earnings clear after 7 days. This safety hold covers refunds and card disputes.",
        ],
      },
      {
        id: "withdraw",
        q: "How do I withdraw?",
        summary: "On Earnings press Get paid (minimum £10). Connect your bank with Stripe for automatic payouts.",
        a: [
          "On the Earnings page press \"Get paid\" (minimum £10).",
          "Connect your bank once with Stripe (\"Connect bank\") and withdrawals are paid automatically, usually within 2 working days. Stripe may ask you to confirm your identity; this is a legal requirement that protects everyone. Without a connected bank, GRID pays you by bank transfer within 3 working days.",
        ],
      },
      {
        id: "tax",
        q: "Do I need to pay tax on what I earn?",
        a: ["You're responsible for your own tax. In the UK, if you earn more than £1,000 a year from self-employment you may need to register with HMRC. Your Earnings page helps you keep track."],
      },
    ],
  },
  {
    id: "marketplace",
    title: "Marketplace, licensing and tickets",
    intro: "Buying and selling beats, merch, licences and tickets.",
    items: [
      {
        id: "marketplace-buy",
        q: "How does buying on the Marketplace work?",
        summary: "Pay securely by card; digital files are available straight away, merch is posted by the seller.",
        a: [
          "Choose an item and press Buy. You pay securely by card, including a GRID fee shown before you pay. Digital items (beats, sample packs) can be downloaded straight away; merch is posted by the seller.",
          "If something's wrong, message the seller first; if it isn't sorted within 7 days, contact us. See the Refund Policy for your rights.",
        ],
      },
      {
        id: "licence",
        q: "What is a music licence?",
        a: ["A licence gives you permission to use someone's track in your project (a video, ad, film, game…). You choose the type of licence, accept GRID's standard agreement and pay. The licence and files are issued straight away, and the agreement is saved in your account."],
      },
      {
        id: "tickets",
        q: "Can I get a refund on a ticket?",
        a: ["Yes, in full (including fees) if the event is cancelled, postponed and you can't go, or materially changed. Not if you just change your mind, but you may be able to resell it on GRID."],
      },
    ],
  },
  {
    id: "fans",
    title: "LIVE, coins, tips, Backstage and demos",
    intro: "Ways fans and artists support each other.",
    items: [
      {
        id: "coins",
        q: "What are GRID coins?",
        summary: "Coins are bought in packs and used to send gifts in lives and tips on posts. The creator gets 70%.",
        a: [
          "Coins are what you use to send gifts in GRID LIVE and tips on posts and profiles. You buy them in packs (from £1.99 for 150 coins) and 1 coin is worth 1p of gift value. The creator receives 70%.",
          "Coins have no cash value and can't be withdrawn. An unused pack can be refunded within 14 days; coins already spent can't.",
        ],
      },
      {
        id: "backstage",
        q: "What is Backstage?",
        summary: "A monthly membership (£3, £5 or £10) to an artist's members-only posts. Cancel any time.",
        a: ["Backstage is a monthly membership (£3, £5 or £10) to an artist's members-only posts, early tracks and news. The artist keeps 90%. Cancel any time from Manage subscription; you keep access until the end of the month you've paid for."],
      },
      {
        id: "demos",
        q: "How do paid demo submissions work?",
        summary: "Pay £1.99 to send a demo (£2.99 for a priority message). Guaranteed reply in 7 days or an automatic refund.",
        a: ["Send a demo (£1.99) or a priority message (£2.99) to a label, curator or promoter who accepts submissions. They must reply with a verdict and feedback within 7 days, or you're refunded automatically. Reviewers earn 50% for replying."],
      },
    ],
  },
  {
    id: "promote",
    title: "Plans, Boosts and ads",
    intro: "Paid extras that help you grow.",
    items: [
      {
        id: "plans",
        q: "What do Pro and Premium give me?",
        summary: "Pro £5/month, Premium £15/month (or 2 months free yearly). 30-day free trial the first time. Cancel any time.",
        a: [
          "Pro (£5/month) unlocks unlimited gig applications, all your matches and more conversations. Premium (£15/month) adds unlimited messaging, a monthly post boost, priority placement and half the selling fee (5%).",
          "Pay yearly and get 2 months free. Your first 30 days are free. Cancel any time in Manage subscription; you keep your plan until the period ends.",
        ],
      },
      {
        id: "boost",
        q: "What is a Boost?",
        summary: "A one-off payment (from £2.99) that puts your post, listing, live, profile or service first, with a Promoted label.",
        a: ["A Boost puts your post, listing, live, profile or service first for 24 hours, 3 days or 7 days (from £2.99), with a clear Promoted label. It's a one-off payment that starts straight away, so it can't be refunded once running."],
      },
      {
        id: "ads",
        q: "How does advertising work?",
        a: ["On Advertise, create a sponsored card and pay (from £25). We review every ad within 24 hours; if we can't approve it you get a full refund automatically. Track views and clicks in My campaigns."],
      },
    ],
  },
  {
    id: "safety",
    title: "Safety, problems and your account",
    intro: "Staying safe and getting help.",
    items: [
      {
        id: "report",
        q: "What does \"Report a problem\" do?",
        summary: "It freezes the payment and asks GRID to review. We decide on a refund, release or split within about 2 working days.",
        a: [
          "On any service order you can press \"Report a problem\" before the payment is released. The payment is frozen (it won't auto-release) and our team reviews the order timeline, messages and files, usually within 2 working days.",
          "We then decide: a full refund to the buyer, payment to the seller, or a split. Both sides are told why. Your legal rights aren't affected.",
        ],
      },
      {
        id: "scams",
        q: "How do I avoid scams?",
        a: [
          "• Keep messages and payments on GRID. Never pay by bank transfer or cash for work found here.",
          "• Be wary of anyone who asks for your password, card details or a payment outside GRID.",
          "• Report suspicious profiles or messages through the Contact page (\"Report abuse or a safety issue\").",
        ],
      },
      {
        id: "data",
        q: "How do I get my data, or close my account?",
        a: ["Use the Contact page and choose \"Copyright, privacy or legal request\". We'll reply within a month, usually much sooner. See the Privacy Policy for all your rights."],
      },
      {
        id: "contact",
        q: "How do I contact GRID?",
        a: ["Use the Contact page. A real person reads every message and we reply within 2 working days. Members can also ask Remi, the guide in the corner, for quick answers."],
      },
    ],
  },
];

/** Find one question by id (for help links). */
export function faqItem(id: string): (FaqItem & { section: string }) | null {
  for (const s of FAQ) {
    const it = s.items.find((i) => i.id === id);
    if (it) return { ...it, section: s.id };
  }
  return null;
}
