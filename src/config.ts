export const CATEGORIES = [
  'Home Assistant',
  'Immich',
  'Proxmox',
  'Docker',
  'Hardware',
  'Guides',
] as const;

export type Category = (typeof CATEGORIES)[number];

export const SITE = {
  /** Production domain without trailing slash */
  siteUrl: 'https://homelabfixlog.com',
  /** Site title shown in header, title tags, and structured data */
  title: 'Homelab Fix Log',
  /** Short tagline for hero & RSS */
  tagline: 'Version-verified homelab & self-hosting troubleshooting guides.',
  /** Default meta description (140-160 chars) */
  description:
    'Version-specific troubleshooting guides, error fixes, and reproducible solutions for Home Assistant, Immich, Proxmox, Docker, and mini PCs.',
  /** HTML lang attribute */
  lang: 'en',
  /** Editorial / author name */
  author: 'Homelab Fix Log Editorial',
  /** Contact email displayed on Contact & Legal pages */
  contactEmail: 'contact@homelabfixlog.com',
  /**
   * Google AdSense Publisher ID (e.g. 'ca-pub-1234567890123456').
   * Leave empty ('') until approved; AdSlot components stay hidden/empty when unset.
   */
  adsensePublisherId: 'ca-pub-3309024406467177',
  /** Optional AdSense slot IDs per placement */
  adSlots: {
    top: '',
    inArticle: '',
    bottom: '',
  },
  /** Posts per page on /blog archive */
  postsPerPage: 9,
  /** Navigation links */
  nav: [
    { label: 'Guides', href: '/blog' },
    { label: 'Categories', href: '/categories' },
    { label: 'About', href: '/about' },
    { label: 'Contact', href: '/contact' },
  ],
} as const;
