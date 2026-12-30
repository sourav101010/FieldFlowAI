import type { PlanInfo } from "./api";

/** The plans, shown right away and whenever the backend can't be reached. The backend's own list (app/plans.py) replaces them. */
export const PLANS: PlanInfo[] = [
  { plan: "free", price_bdt: 0, price_with_vat_bdt: 0, vat_percent: 15, technicians: 1, jobs_per_month: 1, ai_quotes_per_month: 3, dashboard: false },
  { plan: "solo", price_bdt: 500, price_with_vat_bdt: 575, vat_percent: 15, technicians: 1, jobs_per_month: 40, ai_quotes_per_month: 30, dashboard: false },
  { plan: "team", price_bdt: 2000, price_with_vat_bdt: 2300, vat_percent: 15, technicians: 5, jobs_per_month: 200, ai_quotes_per_month: null, dashboard: true },
  { plan: "business", price_bdt: 3799, price_with_vat_bdt: 4368.85, vat_percent: 15, technicians: 10, jobs_per_month: 400, ai_quotes_per_month: null, dashboard: true },
];
