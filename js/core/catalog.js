// Category taxonomy and the public provider directory.
//
// The provider directory intentionally stores only facts that are stable and
// easy to verify: the provider's name, official website and service category.
// It contains NO prices, plan details or logos — those change often and by
// country, and SUBSCOPE never presents unverified pricing as fact. Users enter
// the price they actually pay. Logos are replaced by generated monograms.

export const CATEGORY_GROUPS = [
  { id: 'entertainment', label: 'Entertainment', items: [['video-streaming', 'Video streaming'], ['music-streaming', 'Music streaming'], ['gaming', 'Gaming'], ['digital-media', 'Digital media']] },
  { id: 'technology', label: 'Technology', items: [['cloud-storage', 'Cloud storage'], ['software', 'Software'], ['productivity', 'Productivity tools'], ['ai-services', 'AI services'], ['cybersecurity', 'Cybersecurity'], ['hosting', 'Website hosting']] },
  { id: 'lifestyle', label: 'Lifestyle', items: [['gym', 'Gym memberships'], ['fitness-apps', 'Fitness applications'], ['food-delivery', 'Food delivery memberships'], ['shopping', 'Shopping memberships']] },
  { id: 'education', label: 'Education', items: [['online-learning', 'Online learning'], ['edu-software', 'Educational software'], ['certifications', 'Professional certifications']] },
  { id: 'finance', label: 'Finance', items: [['insurance', 'Insurance premiums'], ['financial-services', 'Financial services'], ['investment-fees', 'Investment platform fees']] },
  { id: 'household', label: 'Household', items: [['internet', 'Internet'], ['mobile', 'Mobile plans'], ['utilities', 'Utilities'], ['home-services', 'Home services']] },
  { id: 'professional', label: 'Professional', items: [['business-software', 'Business software'], ['design-tools', 'Design tools'], ['dev-tools', 'Development tools'], ['productivity-platforms', 'Productivity platforms']] },
];

/** Categories whose services usually substitute for one another. */
export const OVERLAP_GROUPS = {
  'video-streaming': 'video streaming',
  'music-streaming': 'music streaming',
  'cloud-storage': 'cloud storage',
  'ai-services': 'AI assistant',
  'productivity': 'productivity',
  'productivity-platforms': 'productivity',
  'cybersecurity': 'security / VPN',
  'fitness-apps': 'fitness',
  'gym': 'fitness',
  'food-delivery': 'food delivery',
  'design-tools': 'design',
  'online-learning': 'online learning',
};

export function allCategories(custom = []) {
  const base = CATEGORY_GROUPS.flatMap((g) => g.items.map(([id, label]) => ({ id, label, group: g.label, groupId: g.id })));
  return base.concat(custom.map((c) => ({ id: c.id, label: c.label, group: 'Custom', groupId: 'custom' })));
}

export function categoryLabel(id, custom = []) {
  return allCategories(custom).find((c) => c.id === id)?.label || 'Uncategorised';
}

export function categoryGroup(id, custom = []) {
  return allCategories(custom).find((c) => c.id === id)?.group || 'Other';
}

// [id, name, website, category]
const P = [
  ['netflix', 'Netflix', 'https://www.netflix.com', 'video-streaming'],
  ['disney-plus', 'Disney+', 'https://www.disneyplus.com', 'video-streaming'],
  ['prime-video', 'Prime Video', 'https://www.primevideo.com', 'video-streaming'],
  ['max', 'Max', 'https://www.max.com', 'video-streaming'],
  ['hulu', 'Hulu', 'https://www.hulu.com', 'video-streaming'],
  ['apple-tv', 'Apple TV+', 'https://tv.apple.com', 'video-streaming'],
  ['paramount-plus', 'Paramount+', 'https://www.paramountplus.com', 'video-streaming'],
  ['peacock', 'Peacock', 'https://www.peacocktv.com', 'video-streaming'],
  ['crunchyroll', 'Crunchyroll', 'https://www.crunchyroll.com', 'video-streaming'],
  ['youtube-premium', 'YouTube Premium', 'https://www.youtube.com/premium', 'video-streaming'],
  ['jiohotstar', 'JioHotstar', 'https://www.hotstar.com', 'video-streaming'],
  ['spotify', 'Spotify', 'https://www.spotify.com', 'music-streaming'],
  ['apple-music', 'Apple Music', 'https://music.apple.com', 'music-streaming'],
  ['youtube-music', 'YouTube Music', 'https://music.youtube.com', 'music-streaming'],
  ['amazon-music', 'Amazon Music', 'https://music.amazon.com', 'music-streaming'],
  ['tidal', 'TIDAL', 'https://tidal.com', 'music-streaming'],
  ['deezer', 'Deezer', 'https://www.deezer.com', 'music-streaming'],
  ['audible', 'Audible', 'https://www.audible.com', 'digital-media'],
  ['kindle-unlimited', 'Kindle Unlimited', 'https://www.amazon.com/kindle-dbs/hz/subscribe/ku', 'digital-media'],
  ['xbox-game-pass', 'Xbox Game Pass', 'https://www.xbox.com/xbox-game-pass', 'gaming'],
  ['playstation-plus', 'PlayStation Plus', 'https://www.playstation.com/ps-plus/', 'gaming'],
  ['nintendo-switch-online', 'Nintendo Switch Online', 'https://www.nintendo.com/switch/online/', 'gaming'],
  ['google-one', 'Google One', 'https://one.google.com', 'cloud-storage'],
  ['icloud-plus', 'iCloud+', 'https://www.apple.com/icloud/', 'cloud-storage'],
  ['dropbox', 'Dropbox', 'https://www.dropbox.com', 'cloud-storage'],
  ['onedrive', 'OneDrive', 'https://www.microsoft.com/microsoft-365/onedrive', 'cloud-storage'],
  ['box', 'Box', 'https://www.box.com', 'cloud-storage'],
  ['microsoft-365', 'Microsoft 365', 'https://www.microsoft.com/microsoft-365', 'productivity'],
  ['google-workspace', 'Google Workspace', 'https://workspace.google.com', 'productivity-platforms'],
  ['notion', 'Notion', 'https://www.notion.so', 'productivity'],
  ['evernote', 'Evernote', 'https://evernote.com', 'productivity'],
  ['todoist', 'Todoist', 'https://todoist.com', 'productivity'],
  ['1password', '1Password', 'https://1password.com', 'cybersecurity'],
  ['bitwarden', 'Bitwarden', 'https://bitwarden.com', 'cybersecurity'],
  ['nordvpn', 'NordVPN', 'https://nordvpn.com', 'cybersecurity'],
  ['expressvpn', 'ExpressVPN', 'https://www.expressvpn.com', 'cybersecurity'],
  ['proton', 'Proton', 'https://proton.me', 'cybersecurity'],
  ['chatgpt', 'ChatGPT', 'https://chatgpt.com', 'ai-services'],
  ['claude', 'Claude', 'https://claude.ai', 'ai-services'],
  ['gemini', 'Google Gemini', 'https://gemini.google.com', 'ai-services'],
  ['perplexity', 'Perplexity', 'https://www.perplexity.ai', 'ai-services'],
  ['github-copilot', 'GitHub Copilot', 'https://github.com/features/copilot', 'dev-tools'],
  ['midjourney', 'Midjourney', 'https://www.midjourney.com', 'ai-services'],
  ['adobe-creative-cloud', 'Adobe Creative Cloud', 'https://www.adobe.com/creativecloud.html', 'design-tools'],
  ['canva', 'Canva', 'https://www.canva.com', 'design-tools'],
  ['figma', 'Figma', 'https://www.figma.com', 'design-tools'],
  ['github', 'GitHub', 'https://github.com', 'dev-tools'],
  ['jetbrains', 'JetBrains', 'https://www.jetbrains.com', 'dev-tools'],
  ['vercel', 'Vercel', 'https://vercel.com', 'hosting'],
  ['squarespace', 'Squarespace', 'https://www.squarespace.com', 'hosting'],
  ['wix', 'Wix', 'https://www.wix.com', 'hosting'],
  ['slack', 'Slack', 'https://slack.com', 'business-software'],
  ['zoom', 'Zoom', 'https://zoom.us', 'business-software'],
  ['linkedin-premium', 'LinkedIn Premium', 'https://premium.linkedin.com', 'business-software'],
  ['grammarly', 'Grammarly', 'https://www.grammarly.com', 'software'],
  ['duolingo', 'Duolingo', 'https://www.duolingo.com', 'online-learning'],
  ['coursera', 'Coursera', 'https://www.coursera.org', 'online-learning'],
  ['udemy', 'Udemy', 'https://www.udemy.com', 'online-learning'],
  ['skillshare', 'Skillshare', 'https://www.skillshare.com', 'online-learning'],
  ['masterclass', 'MasterClass', 'https://www.masterclass.com', 'online-learning'],
  ['strava', 'Strava', 'https://www.strava.com', 'fitness-apps'],
  ['peloton', 'Peloton', 'https://www.onepeloton.com', 'fitness-apps'],
  ['headspace', 'Headspace', 'https://www.headspace.com', 'fitness-apps'],
  ['calm', 'Calm', 'https://www.calm.com', 'fitness-apps'],
  ['amazon-prime', 'Amazon Prime', 'https://www.amazon.com/prime', 'shopping'],
  ['walmart-plus', 'Walmart+', 'https://www.walmart.com/plus', 'shopping'],
  ['costco', 'Costco Membership', 'https://www.costco.com', 'shopping'],
  ['uber-one', 'Uber One', 'https://www.uber.com/uber-one', 'food-delivery'],
  ['doordash-dashpass', 'DashPass', 'https://www.doordash.com/dashpass', 'food-delivery'],
  ['deliveroo-plus', 'Deliveroo Plus', 'https://deliveroo.co.uk/plus', 'food-delivery'],
  ['swiggy-one', 'Swiggy One', 'https://www.swiggy.com', 'food-delivery'],
  ['zomato-gold', 'Zomato Gold', 'https://www.zomato.com', 'food-delivery'],
  ['nyt', 'The New York Times', 'https://www.nytimes.com/subscription', 'digital-media'],
  ['the-economist', 'The Economist', 'https://www.economist.com', 'digital-media'],
  ['patreon', 'Patreon', 'https://www.patreon.com', 'digital-media'],
];

export const PROVIDERS = P.map(([id, name, website, category]) => ({ id, name, website, category, verification: 'directory' }));

export function findProvider(id, custom = []) {
  return PROVIDERS.find((p) => p.id === id) || custom.find((p) => p.id === id) || null;
}

export function searchProviders(q, custom = []) {
  const s = q.trim().toLowerCase();
  const all = PROVIDERS.concat(custom);
  if (!s) return all;
  return all.filter((p) => p.name.toLowerCase().includes(s) || p.id.includes(s) || (p.website || '').includes(s));
}

export const PAYMENT_METHOD_TYPES = ['Credit card', 'Debit card', 'Bank transfer / direct debit', 'PayPal', 'Apple Pay', 'Google Pay', 'UPI', 'App store billing', 'Gift card / credit', 'Other'];

export const COUNTRIES = [
  ['US', 'United States', 'USD'], ['GB', 'United Kingdom', 'GBP'], ['IN', 'India', 'INR'], ['CA', 'Canada', 'CAD'], ['AU', 'Australia', 'AUD'],
  ['NZ', 'New Zealand', 'NZD'], ['IE', 'Ireland', 'EUR'], ['DE', 'Germany', 'EUR'], ['FR', 'France', 'EUR'], ['ES', 'Spain', 'EUR'], ['IT', 'Italy', 'EUR'],
  ['NL', 'Netherlands', 'EUR'], ['SE', 'Sweden', 'SEK'], ['NO', 'Norway', 'NOK'], ['DK', 'Denmark', 'DKK'], ['CH', 'Switzerland', 'CHF'], ['PL', 'Poland', 'PLN'],
  ['JP', 'Japan', 'JPY'], ['KR', 'South Korea', 'KRW'], ['SG', 'Singapore', 'SGD'], ['HK', 'Hong Kong', 'HKD'], ['MY', 'Malaysia', 'MYR'], ['TH', 'Thailand', 'THB'],
  ['ID', 'Indonesia', 'IDR'], ['PH', 'Philippines', 'PHP'], ['CN', 'China', 'CNY'], ['IL', 'Israel', 'ILS'], ['TR', 'Türkiye', 'TRY'], ['ZA', 'South Africa', 'ZAR'],
  ['BR', 'Brazil', 'BRL'], ['MX', 'Mexico', 'MXN'], ['AE', 'United Arab Emirates', 'AED'], ['NG', 'Nigeria', 'NGN'], ['KE', 'Kenya', 'KES'], ['Other', 'Other', 'USD'],
];

/** Deterministic monogram colour for a name (used instead of brand logos). */
export function monogram(name = '?') {
  const words = name.replace(/[^\p{L}\p{N}\s+]/gu, '').trim().split(/\s+/).filter(Boolean);
  const letters = (words.length > 1 ? words[0][0] + words[1][0] : (words[0] || '?').slice(0, 2)).toUpperCase();
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.codePointAt(0)) >>> 0;
  const hue = h % 360;
  return { letters, bg: `linear-gradient(135deg, hsl(${hue} 70% 72%), hsl(${(hue + 40) % 360} 65% 60%))` };
}
