// Every request to the FastAPI backend goes through this file.
// It is the website's api.ts with the phone's own storage, server address and file uploads.
import { filePart } from "./files";
import { server } from "./server";
import { storage } from "./storage";

const TIMEOUT_MS = 20_000, UPLOAD_TIMEOUT_MS = 90_000, AI_TIMEOUT_MS = 60_000;
const TOKEN_KEY = "fieldflow.token";

export type Role = "admin" | "owner" | "technician" | "customer";
export type JobStatus = "new" | "assigned" | "on_the_way" | "in_progress" | "completed" | "cancelled";
export const CATEGORIES = [
  "electrical", "plumbing", "gas", "ac", "appliance", "carpentry", "painting", "cleaning", "other",
] as const;
export type Category = (typeof CATEGORIES)[number];
export const GENDERS = ["male", "female", "other"] as const;
export type Gender = (typeof GENDERS)[number];
export type BidStatus = "awaiting_approval" | "not_approved" | "pending" | "accepted" | "rejected";
export type QuoteStatus = "draft" | "sent" | "approved" | "rejected";
export type Plan = "free" | "solo" | "team" | "business";
export type Lang = "bn" | "en";

export interface User {
  id: number;
  email: string;
  full_name: string;
  role: Role;
  language: Lang;
  business_id: number | null;
  /** a technician who works independently, with their own plan */
  is_solo: boolean;
  /** the owner or a technician of a Team, where nobody approves bids */
  is_team: boolean;
  /** an owner who also does jobs */
  works_as_technician: boolean;
  phone: string | null;
  /** their profile picture, at /pictures/{id} */
  picture_id: number | null;
}
export interface AdminUser extends User { is_active: boolean }
/** Which outside services are on. The Gemini key itself is never sent back. */
export interface Services { google_client_id: string | null; ai_on: boolean; ai_problem: string | null; payment: "off" | "practice" | "sandbox" | "live"; store_id: string | null; payment_problem: string | null }
export interface Technician extends AdminUser { sits_out_for_owner: boolean; has_unfinished_jobs: boolean }
export interface Business {
  id: number;
  name: string;
  plan: Plan;
  plan_expires_at: string | null;
  plan_expired: boolean;
  is_solo: boolean;
  is_team: boolean;
  created_at: string;
}
export interface PlanInfo {
  plan: Plan;
  /** before VAT */
  price_bdt: number;
  price_with_vat_bdt: number;
  vat_percent: number;
  technicians: number;
  jobs_per_month: number;
  /** null: no limit */
  ai_quotes_per_month: number | null;
  dashboard: boolean;
}
export interface Dashboard {
  jobs_by_status: Record<JobStatus, number>;
  earned_this_month_bdt: number;
  waiting_payment: number;
  rating_average: number | null;
  rating_count: number;
  technicians: { id: number; full_name: string; active_jobs: number; completed_jobs: number; rating_average: number | null; rating_count: number }[];
}
export interface ChatMessage { role: "user" | "assistant"; text: string }
export interface PlanRequest {
  id: number;
  business_name: string;
  is_solo: boolean;
  is_team: boolean;
  plan: Plan;
  price_bdt: number;
  created_at: string;
}
export interface PlanUsage {
  can_bid: boolean;
  available_plans: PlanInfo[];
  pending_request: PlanRequest | null;
  business: Business;
  technicians_used: number;
  technicians_limit: number;
  jobs_this_month: number;
  jobs_per_month_limit: number;
  ai_quotes_used: number;
  ai_quotes_limit: number | null;
  dashboard: boolean;
}
export interface Invite {
  id: number;
  email: string;
  full_name: string | null;
  phone: string | null;
  created_at: string;
  expires_at: string;
  accepted_at: string | null;
}
/** `link` and `token` are shown once; the backend keeps only a hash. */
export interface NewInvite extends Invite { token: string; link: string; emailed: boolean }
export interface InviteDetails { email: string; business_name: string; full_name: string | null; phone: string | null; has_account: boolean }
export interface Photo { id: number; caption?: string | null }
export interface Rating { stars: number; comment: string | null; created_at: string }
export const PAY_WAYS = ["bkash", "nagad", "dbbl", "visa", "mastercard"] as const;
export type PayWay = (typeof PAY_WAYS)[number];
export interface Payment {
  id: number;
  tran_id: string;
  job_id: number | null;
  job_title: string | null;
  plan: Plan | null;
  /** who the money is for: the account buying a plan, or the one that did the job */
  business_name: string;
  amount_bdt: number;
  method: "online" | "cash";
  status: "started" | "reported" | "paid" | "failed" | "review";
  problem: string | null;
  channel: string | null;
  created_at: string;
  paid_at: string | null;
}
export interface Owed { business_id: number; business_name: string; amount_bdt: number }
/** A place in Bangladesh, with its full name in both languages. */
export interface Location { id: string; en: string; bn: string }
/** exact: false when only the nearest district is known */
export interface Here { address: string | null; location: Location; exact: boolean }
export interface Job {
  id: number;
  /** null while the request is open to technicians of every business */
  business_id: number | null;
  customer_id: number | null;
  technician_id: number | null;
  title: string;
  description: string;
  address: string | null;
  location: Location | null;
  status: JobStatus;
  created_at: string;
  category: Category;
  budget_bdt: number | null;
  scheduled_at: string | null;
  /** the customer has given no date, or it passed before anyone was chosen */
  needs_visit_time: boolean;
  can_set_visit_time: boolean;
  agreed_price_bdt: number | null;
  customer_note: string | null;
  business_name: string | null;
  customer_name: string | null;
  customer_phone: string | null;
  technician_name: string | null;
  technician_phone: string | null;
  /** of the Team or Business that has the job */
  owner_name: string | null;
  owner_phone: string | null;
  customer_picture: number | null;
  technician_picture: number | null;
  owner_picture: number | null;
  bid_count: number;
  photos: Photo[];
  rating: Rating | null;
  /** null when no price was agreed */
  amount_due_bdt: number | null;
  payment: Payment | null;
  open_payment: Payment | null;
  /** the technician or owner answered that the reported cash was not received */
  cash_refused: boolean;
  can_cancel: boolean;
  /** only while no business has had the job */
  can_delete: boolean;
}
export interface TrackRecord { completed_jobs: number; rating_average: number | null; rating_count: number }
export interface Profile extends TrackRecord {
  id: number;
  picture_id: number | null;
  full_name: string;
  business_name: string | null;
  age: number | null;
  gender: Gender | null;
  service_area: string | null;
  photos: Photo[];
  reviews: (Rating & { category: Category })[];
}
export interface MyProfile extends Profile { date_of_birth: string | null }
export interface Bid {
  id: number;
  job_id: number;
  technician_id: number;
  technician_name: string;
  technician_picture: number | null;
  business_name: string | null;
  price_bdt: number;
  message: string | null;
  status: BidStatus;
  created_at: string;
}
export interface Offer extends Bid, TrackRecord {}
export interface BidWithJob extends Bid {
  job_title: string;
  job_category: Category;
  job_budget_bdt: number | null;
  job_open: boolean;
  job_cancelled: boolean;
  /** how the work is going; only for an accepted bid */
  job_status: JobStatus | null;
  /** the date and time of the work, while the job is open or when this bid won */
  visit_at: string | null;
}
export interface OpenJob {
  id: number;
  title: string;
  description: string;
  address: string | null;
  location: Location | null;
  category: Category;
  budget_bdt: number | null;
  /** when the customer wants the work done */
  scheduled_at: string | null;
  created_at: string;
  photos: Photo[];
  bid_count: number;
  ignored: boolean;
  my_bid: Bid | null;
  /** owners: every bid of the company; technicians: the bids their company has sent */
  team_bids: Bid[];
}
export type NotificationKind =
  | "bid_received" | "technician_assigned" | "payment_confirmed" | "cash_not_received" | "on_the_way" | "in_progress" | "completed"
  | "bid_accepted" | "bid_declined" | "job_taken" | "job_cancelled" | "cash_reported" | "job_paid" | "job_assigned" | "job_reassigned"
  | "bid_needs_approval" | "bid_approved" | "bid_not_approved" | "bid_sent_for_you" | "team_bid" | "new_job" | "job_requested" | "job_to_take" | "job_self_assigned"
  | "technician_joined" | "technician_left" | "removed_from_team" | "active_again" | "quote_sent" | "quote_approved" | "quote_rejected" | "rated" | "visit_set"
  | "plan_activated" | "plan_declined" | "plan_requested";
export interface Notification {
  id: number;
  kind: NotificationKind;
  /** null when this person can't open the job */
  job_id: number | null;
  job_title: string;
  name: string | null;
  created_at: string;
  read: boolean;
}
export interface NotificationList { unread: number; items: Notification[] }
export interface CheckIn { id: number; technician_id: number; latitude: number; longitude: number; created_at: string }
export interface QuoteItemIn { description: string; quantity: number; unit_price_bdt: number }
export interface QuoteItem extends QuoteItemIn { id: number; line_total_bdt: number }
export interface Quote {
  id: number;
  job_id: number;
  status: QuoteStatus;
  language: Lang;
  created_at: string;
  decided_at: string | null;
  items: QuoteItem[];
  total_bdt: number;
}

/** `status` is 0 when the backend could not be reached at all. */
export class ApiError extends Error {
  constructor(public status: number, public detail: string, public fields: string[] = []) {
    super(detail);
  }
}

let savedToken = storage.get(TOKEN_KEY);
export const token = {
  get: () => savedToken,
  set: (value: string) => { savedToken = value; storage.set(TOKEN_KEY, value); },
  clear: () => { savedToken = null; storage.remove(TOKEN_KEY); },
};

let onExpired = () => {};
export function setExpiredHandler(fn: () => void) { onExpired = fn; }

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = {};
  const sentToken = token.get();
  if (sentToken) headers.Authorization = `Bearer ${sentToken}`;
  const isUpload = body instanceof FormData;
  const isForm = body instanceof URLSearchParams;
  if (body !== undefined && !isUpload) headers["Content-Type"] = isForm ? "application/x-www-form-urlencoded" : "application/json";
  if (!server.get()) throw new ApiError(0, "unreachable");

  // A wrong address on the same Wi-Fi often gives no answer at all, so waiting has to end by itself.
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), isUpload ? UPLOAD_TIMEOUT_MS : /^\/ai\/|^\/admin\/services/.test(path) ? AI_TIMEOUT_MS : TIMEOUT_MS);
  let res: Response;
  let data;
  try {
    res = await fetch(server.get() + path, {
      method,
      headers,
      body: body === undefined ? undefined : isUpload ? body : isForm ? body.toString() : JSON.stringify(body),
      signal: abort.signal,
    });
    if (res.status === 204) return undefined as T;
    const text = await res.text();
    try { data = JSON.parse(text); } catch { data = null; }
  } catch {
    throw new ApiError(0, "unreachable");
  } finally {
    clearTimeout(timer);
  }
  if (res.ok) return data as T;

  // A 401 while signed in means the 60-minute session ended or the account was blocked.
  if (res.status === 401 && sentToken && sentToken === token.get()) onExpired();
  if (Array.isArray(data?.detail)) {
    throw new ApiError(res.status, "invalid_fields", data.detail.map((d: { loc: unknown[] }) => String(d.loc[d.loc.length - 1])));
  }
  throw new ApiError(res.status, data?.detail ?? "unknown");
}

const get = <T>(path: string) => request<T>("GET", path);
const post = <T>(path: string, body?: unknown) => request<T>("POST", path, body);
const patch = <T>(path: string, body: unknown) => request<T>("PATCH", path, body);

export interface RegisterBody {
  email: string;
  full_name: string;
  password: string;
  phone: string;
  role: "owner" | "customer" | "technician";
  business_name?: string;
  is_team?: boolean;
}
export interface NewJobBody {
  title: string;
  description: string;
  category: Category;
  budget_bdt?: number;
  scheduled_at?: string;
  address?: string;
  location_id?: string;
  business_id?: number;
  customer_email?: string;
}

export const api = {
  /** True when a FieldFlow backend answers at this address. */
  isBackend: async (address: string) => {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 8_000);
    try {
      const res = await fetch(`${address}/health`, { signal: abort.signal });
      return res.ok && (await res.json())?.status === "ok";
    } catch { return false; } finally { clearTimeout(timer); }
  },
  login: (email: string, password: string) =>
    post<{ access_token: string; user: User }>("/auth/login", new URLSearchParams({ username: email, password })),
  google: (credential: string, extra?: Pick<RegisterBody, "role" | "business_name" | "is_team" | "phone">) =>
    post<{ access_token: string; user: User }>("/auth/google", { credential, ...extra }),
  register: (body: RegisterBody) => post<User>("/auth/register", body),
  inviteDetails: (token: string) => post<InviteDetails>("/auth/invite", { token }),
  acceptInvite: (body: { token: string; full_name?: string; password: string; phone?: string }) =>
    post<User>("/auth/accept-invite", body),
  googleConfig: () => get<{ client_id: string | null; setup: boolean }>("/auth/google/config"),
  me: () => get<User>("/auth/me"),
  removePicture: () => request<User>("DELETE", "/pictures/me"),
  setPicture: async (uri: string) => {
    const form = new FormData();
    form.append("file", await filePart(uri), "photo.jpg");
    return request<User>("PUT", "/pictures/me", form);
  },
  setPhone: (phone: string) => patch<User>("/auth/me/phone", { phone }),
  changePassword: (current: string, next: string) => patch<void>("/auth/me/password", { current, new: next }),
  setLanguage: (language: Lang) => patch<User>("/auth/me/language", { language }),

  aiConfig: () => get<{ enabled: boolean }>("/ai/config"),
  chat: (messages: ChatMessage[], language: Lang) => post<{ reply: string }>("/ai/chat", { messages, language }),
  draftQuote: (jobId: number, language: Lang) => post<{ items: QuoteItemIn[] }>(`/ai/quote-draft/${jobId}`, { language }),

  plans: () => get<PlanInfo[]>("/plans"),
  dashboard: () => get<Dashboard>("/businesses/me/dashboard"),
  myBusiness: () => get<PlanUsage>("/businesses/me"),
  requestPlan: (plan: Plan) => post<PlanRequest>("/businesses/me/plan-request", { plan }),
  cancelPlanRequest: () => request<void>("DELETE", "/businesses/me/plan-request"),
  joinCompany: (inviteToken: string) => post<User>("/businesses/me/join", { token: inviteToken }),
  leaveCompany: () => post<User>("/businesses/me/leave"),
  removeTechnician: (id: number) => request<void>("DELETE", `/businesses/me/technicians/${id}`),
  /** In a full company turning on needs who makes room, and turning off who comes back. */
  setWorksAsTechnician: (works_as_technician: boolean, who: { deactivate_id?: number; activate_id?: number } = {}) =>
    patch<User>("/businesses/me/work-as-technician", { works_as_technician, ...who }),
  technicians: () => get<Technician[]>("/businesses/me/technicians"),
  setTechnicianActive: (id: number, is_active: boolean) =>
    patch<User>(`/businesses/me/technicians/${id}/active`, { is_active }),
  invites: () => get<Invite[]>("/businesses/me/invites"),
  createInvite: (body: { email: string; full_name: string; phone: string }) => post<NewInvite>("/businesses/me/invites", body),
  revokeInvite: (id: number) => request<void>("DELETE", `/businesses/me/invites/${id}`),

  jobs: (opts: { status?: JobStatus; mine?: boolean; limit: number; offset?: number }) => {
    const q = new URLSearchParams({ limit: String(opts.limit), offset: String(opts.offset ?? 0) });
    if (opts.status) q.set("status", opts.status);
    if (opts.mine) q.set("mine", "true");
    return get<Job[]>(`/jobs?${q}`);
  },
  jobsToTake: () => get<Job[]>("/jobs/to-take"),
  takeJob: (id: number) => post<Job>(`/jobs/${id}/take`),
  job: (id: number) => get<Job>(`/jobs/${id}`),
  createJob: (body: NewJobBody) => post<Job>("/jobs", body),
  assign: (id: number, technician_id: number) => patch<Job>(`/jobs/${id}/assign`, { technician_id }),
  setStatus: (id: number, status: JobStatus) => patch<Job>(`/jobs/${id}/status`, { status }),
  cancelJob: (id: number) => post<Job>(`/jobs/${id}/cancel`),
  deleteJob: (id: number) => request<void>("DELETE", `/jobs/${id}`),
  setVisit: (id: number, when: Date) => patch<Job>(`/jobs/${id}/visit`, { scheduled_at: when.toISOString() }),
  setNote: (id: number, note: string) => patch<Job>(`/jobs/${id}/note`, { note }),
  addPhoto: async (jobId: number, uri: string) => {
    const form = new FormData();
    form.append("file", await filePart(uri), "photo.jpg");
    return post<Photo>(`/jobs/${jobId}/photos`, form);
  },
  removePhoto: (jobId: number, id: number) => request<void>("DELETE", `/jobs/${jobId}/photos/${id}`),

  openJobs: (opts: { ignored: boolean; limit: number; offset: number; location?: string }) =>
    get<OpenJob[]>(`/open-jobs?ignored=${opts.ignored}&limit=${opts.limit}&offset=${opts.offset}${opts.location ? `&location=${opts.location}` : ""}`),
  locations: (q: string) => get<Location[]>(`/locations?q=${encodeURIComponent(q)}`),
  here: (lat: number, lon: number, lang: Lang) => get<Here>(`/locations/here?lat=${lat}&lon=${lon}&lang=${lang}`),
  openJob: (id: number) => get<OpenJob>(`/open-jobs/${id}`),
  setIgnored: (id: number, ignored: boolean) => request<void>(ignored ? "PUT" : "DELETE", `/open-jobs/${id}/ignore`),
  placeBid: (id: number, body: { price_bdt: number; message?: string; technician_id?: number }) =>
    request<Bid>("PUT", `/open-jobs/${id}/bid`, body),
  withdrawBid: (id: number) => request<void>("DELETE", `/open-jobs/${id}/bid`),
  bids: (opts: { limit: number; offset?: number; waiting?: boolean; team?: boolean }) =>
    get<BidWithJob[]>(`/bids?limit=${opts.limit}&offset=${opts.offset ?? 0}&waiting=${!!opts.waiting}&team=${!!opts.team}`),
  // As with accepting, the owner approves the price and time they saw.
  approveBid: (bid: Bid) => post<Bid>(`/bids/${bid.id}/approve`, { price_bdt: bid.price_bdt }),
  rejectBid: (bid: Bid) => post<Bid>(`/bids/${bid.id}/reject`),
  jobBids: (jobId: number) => get<Offer[]>(`/jobs/${jobId}/bids`),
  // The price and time the customer saw go along, so a bid changed a moment ago can't be accepted by mistake.
  acceptBid: (bid: Bid, note?: string) =>
    post<Job>(`/jobs/${bid.job_id}/bids/${bid.id}/accept`, { note, price_bdt: bid.price_bdt }),
  declineBid: (bid: Bid) => post<Bid>(`/jobs/${bid.job_id}/bids/${bid.id}/decline`),
  rate: (jobId: number, stars: number, comment?: string) => request<Job>("PUT", `/jobs/${jobId}/rating`, { stars, comment }),

  profile: (id: number) => get<Profile>(`/technicians/${id}`),
  myProfile: () => get<MyProfile>("/technicians/me"),
  saveProfile: (body: { full_name: string; date_of_birth?: string; gender?: Gender; service_area?: string }) =>
    request<MyProfile>("PUT", "/technicians/me", body),
  addProfilePhoto: async (uri: string, caption: string) => {
    const form = new FormData();
    form.append("file", await filePart(uri), "photo.jpg");
    form.append("caption", caption);
    return post<Photo>("/technicians/me/photos", form);
  },
  removeProfilePhoto: (id: number) => request<void>("DELETE", `/technicians/me/photos/${id}`),

  paymentConfig: () => get<{ online: boolean; sandbox: boolean; practice: boolean }>("/payments/config"),
  payForPlan: (plan: Plan, way: PayWay) => post<{ id: number; url: string }>("/payments/plan", { plan, way, app: true }),
  payForJob: (jobId: number, way: PayWay) => post<{ id: number; url: string }>(`/payments/jobs/${jobId}`, { way, app: true }),
  recordCash: (jobId: number, amount_bdt?: number) => post<Payment>(`/payments/jobs/${jobId}/cash`, { amount_bdt }),
  reportCash: (jobId: number, amount_bdt?: number) => post<Payment>(`/payments/jobs/${jobId}/cash-paid`, { amount_bdt }),
  undoCash: (jobId: number) => request<void>("DELETE", `/payments/jobs/${jobId}/cash-paid`),
  payments: (opts: { limit: number; offset: number }) => get<Payment[]>(`/payments?limit=${opts.limit}&offset=${opts.offset}`),
  owed: () => get<Owed[]>("/payments/owed"),
  checkPayment: (id: number) => post<Payment>(`/payments/${id}/check`),
  acceptPayment: (id: number) => post<Payment>(`/payments/${id}/accept`),

  notifications: (opts: { limit: number; offset?: number }) =>
    get<NotificationList>(`/notifications?limit=${opts.limit}&offset=${opts.offset ?? 0}`),
  readNotification: (id: number) => post<void>(`/notifications/${id}/read`),
  readAllNotifications: () => post<void>("/notifications/read"),

  checkins: (id: number) => get<CheckIn[]>(`/jobs/${id}/checkins`),
  checkIn: (id: number, latitude: number, longitude: number) =>
    post<CheckIn>(`/jobs/${id}/checkins`, { latitude, longitude }),

  quotes: (jobId: number) => get<Quote[]>(`/jobs/${jobId}/quotes`),
  createQuote: (jobId: number, items: QuoteItemIn[], language: Lang) =>
    post<Quote>(`/jobs/${jobId}/quotes`, { items, language }),
  updateQuote: (id: number, items: QuoteItemIn[]) => request<Quote>("PUT", `/quotes/${id}/items`, { items }),
  sendQuote: (id: number) => post<Quote>(`/quotes/${id}/send`),
  decideQuote: (id: number, decision: "approve" | "reject") => post<Quote>(`/quotes/${id}/${decision}`),

  users: (opts: { role?: Role; limit: number; offset: number }) => {
    const q = new URLSearchParams({ limit: String(opts.limit), offset: String(opts.offset) });
    if (opts.role) q.set("role", opts.role);
    return get<AdminUser[]>(`/admin/users?${q}`);
  },
  services: () => get<Services>("/admin/services"),
  setServices: (body: { google_client_id?: string; gemini_api_key?: string; sslcommerz_store_id?: string; sslcommerz_store_password?: string; sslcommerz_live?: boolean }) => request<Services>("PUT", "/admin/services", body),
  setUserActive: (id: number, is_active: boolean) => patch<AdminUser>(`/admin/users/${id}/active`, { is_active }),
  businesses: () => get<Business[]>("/admin/businesses"),
  planRequests: () => get<PlanRequest[]>("/admin/plan-requests"),
  decidePlanRequest: (id: number, decision: "approve" | "decline") => post<PlanRequest>(`/admin/plan-requests/${id}/${decision}`),
  setPlan: (id: number, plan: Plan) => patch<Business>(`/admin/businesses/${id}/plan`, { plan }),
};
