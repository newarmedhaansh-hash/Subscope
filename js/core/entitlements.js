// Plan entitlements. Every gated feature in the UI calls `can()` / `limit()` —
// nothing is a decorative lock. SUBSCOPE is free to run: there is no payment
// provider, so the plan is chosen in Settings at no cost. The tiers exist so a
// hosted edition could attach billing later without touching feature code.

export const FEATURES = {
  manualTracking: 'Manual subscription tracking',
  dashboard: 'Dashboard',
  calendar: 'Payment calendar',
  basicAnalytics: 'Basic expenditure analytics',
  reminders: 'Reminders',
  advancedAnalytics: 'Advanced analytics & period comparison',
  priceHistory: 'Price history & intelligence',
  usageIntelligence: 'Usage intelligence',
  duplicateDetection: 'Duplicate detection',
  savings: 'Savings recommendations & simulator',
  advancedReports: 'Advanced reporting & exports',
  csvImport: 'CSV imports',
  advisor: 'AI SUBSCOPE Advisor',
  recurringDetection: 'Recurring payment detection',
  household: 'Household management',
  extendedForecast: 'Extended (6–12 month) forecasting',
};

const FREE = ['manualTracking', 'dashboard', 'calendar', 'basicAnalytics', 'reminders'];
const PRO = [...FREE, 'advancedAnalytics', 'priceHistory', 'usageIntelligence', 'duplicateDetection', 'savings', 'advancedReports', 'csvImport'];
const PREMIUM = [...PRO, 'advisor', 'recurringDetection', 'household', 'extendedForecast'];

export const PLANS = {
  free: { label: 'Free', features: FREE, limits: { subscriptions: 10, householdMembers: 1 } },
  pro: { label: 'Pro', features: PRO, limits: { subscriptions: Infinity, householdMembers: 1 } },
  premium: { label: 'Premium', features: PREMIUM, limits: { subscriptions: Infinity, householdMembers: 2 } },
  family: { label: 'Family', features: PREMIUM, limits: { subscriptions: Infinity, householdMembers: 6 } },
};

export function can(plan, feature) {
  return (PLANS[plan] || PLANS.free).features.includes(feature);
}

export function limit(plan, key) {
  return (PLANS[plan] || PLANS.free).limits[key];
}

export function requiredPlan(feature) {
  return Object.entries(PLANS).find(([, p]) => p.features.includes(feature))?.[1].label || 'Premium';
}
