// Every request to the FastAPI backend goes through this file.
export const BASE = (import.meta.env.VITE_API_URL || "/api").replace(/\/$/, "");
const TOKEN_KEY = "fieldflow.token";
export const CATEGORIES = [
    "electrical", "plumbing", "gas", "ac", "appliance", "carpentry", "painting", "cleaning", "other",
];
export const GENDERS = ["male", "female", "other"];
export const PAY_WAYS = ["bkash", "nagad", "dbbl", "visa", "mastercard"];
/** `status` is 0 when the backend could not be reached at all. */
export class ApiError extends Error {
    status;
    detail;
    fields;
    constructor(status, detail, fields = []) {
        super(detail);
        this.status = status;
        this.detail = detail;
        this.fields = fields;
    }
}
export const token = {
    get: () => localStorage.getItem(TOKEN_KEY),
    set: (value) => localStorage.setItem(TOKEN_KEY, value),
    clear: () => localStorage.removeItem(TOKEN_KEY),
};
let onExpired = () => { };
export function setExpiredHandler(fn) { onExpired = fn; }
/** Sent when the backend gives no answer, so the page can say so and recover by itself. */
export const DOWN = "fieldflow-down";
function unreachable() {
    window.dispatchEvent(new Event(DOWN));
    return new ApiError(0, "unreachable");
}
export const backendAnswers = () => fetch(`${BASE}/health`).then((r) => r.ok, () => false);
async function request(method, path, body, as = "json") {
    const headers = {};
    const sentToken = token.get();
    if (sentToken)
        headers.Authorization = `Bearer ${sentToken}`;
    const isForm = body instanceof URLSearchParams || body instanceof FormData;
    if (body !== undefined && !isForm)
        headers["Content-Type"] = "application/json";
    let res;
    try {
        res = await fetch(BASE + path, {
            method,
            headers,
            body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
        });
    }
    catch {
        throw unreachable();
    }
    if (res.status === 502)
        throw unreachable(); // from Vite: the backend is not running
    if (res.status === 204)
        return undefined;
    if (res.ok && as === "blob")
        return (await res.blob());
    const data = await res.json().catch(() => null);
    if (res.ok)
        return data;
    // A 401 while signed in means the 60-minute session ended or the account was blocked.
    if (res.status === 401 && sentToken && sentToken === token.get())
        onExpired();
    if (Array.isArray(data?.detail)) {
        throw new ApiError(res.status, "invalid_fields", data.detail.map((d) => String(d.loc.at(-1))));
    }
    throw new ApiError(res.status, data?.detail ?? "unknown");
}
const get = (path) => request("GET", path);
const post = (path, body) => request("POST", path, body);
const patch = (path, body) => request("PATCH", path, body);
export const api = {
    login: (email, password) => post("/auth/login", new URLSearchParams({ username: email, password })),
    google: (credential, extra) => post("/auth/google", { credential, ...extra }),
    register: (body) => post("/auth/register", body),
    inviteDetails: (token) => post("/auth/invite", { token }),
    acceptInvite: (body) => post("/auth/accept-invite", body),
    googleConfig: () => get("/auth/google/config"),
    me: () => get("/auth/me"),
    removePicture: () => request("DELETE", "/pictures/me"),
    setPicture: (photo) => {
        const form = new FormData();
        form.append("file", photo, "photo.jpg");
        return request("PUT", "/pictures/me", form);
    },
    setPhone: (phone) => patch("/auth/me/phone", { phone }),
    changePassword: (current, next) => patch("/auth/me/password", { current, new: next }),
    setLanguage: (language) => patch("/auth/me/language", { language }),
    aiConfig: () => get("/ai/config"),
    chat: (messages, language) => post("/ai/chat", { messages, language }),
    draftQuote: (jobId, language) => post(`/ai/quote-draft/${jobId}`, { language }),
    plans: () => get("/plans"),
    dashboard: () => get("/businesses/me/dashboard"),
    myBusiness: () => get("/businesses/me"),
    requestPlan: (plan) => post("/businesses/me/plan-request", { plan }),
    cancelPlanRequest: () => request("DELETE", "/businesses/me/plan-request"),
    joinCompany: (inviteToken) => post("/businesses/me/join", { token: inviteToken }),
    leaveCompany: () => post("/businesses/me/leave"),
    removeTechnician: (id) => request("DELETE", `/businesses/me/technicians/${id}`),
    /** In a full company turning on needs who makes room, and turning off who comes back. */
    setWorksAsTechnician: (works_as_technician, who = {}) => patch("/businesses/me/work-as-technician", { works_as_technician, ...who }),
    technicians: () => get("/businesses/me/technicians"),
    setTechnicianActive: (id, is_active) => patch(`/businesses/me/technicians/${id}/active`, { is_active }),
    invites: () => get("/businesses/me/invites"),
    createInvite: (body) => post("/businesses/me/invites", body),
    revokeInvite: (id) => request("DELETE", `/businesses/me/invites/${id}`),
    jobs: (opts) => {
        const q = new URLSearchParams({ limit: String(opts.limit), offset: String(opts.offset ?? 0) });
        if (opts.status)
            q.set("status", opts.status);
        if (opts.mine)
            q.set("mine", "true");
        return get(`/jobs?${q}`);
    },
    jobsToTake: () => get("/jobs/to-take"),
    takeJob: (id) => post(`/jobs/${id}/take`),
    job: (id) => get(`/jobs/${id}`),
    createJob: (body) => post("/jobs", body),
    assign: (id, technician_id) => patch(`/jobs/${id}/assign`, { technician_id }),
    setStatus: (id, status) => patch(`/jobs/${id}/status`, { status }),
    cancelJob: (id) => post(`/jobs/${id}/cancel`),
    deleteJob: (id) => request("DELETE", `/jobs/${id}`),
    setVisit: (id, when) => patch(`/jobs/${id}/visit`, { scheduled_at: when.toISOString() }),
    setNote: (id, note) => patch(`/jobs/${id}/note`, { note }),
    addPhoto: (jobId, photo) => {
        const form = new FormData();
        form.append("file", photo, "photo.jpg");
        return post(`/jobs/${jobId}/photos`, form);
    },
    photo: (path) => request("GET", path, undefined, "blob"),
    removePhoto: (jobId, id) => request("DELETE", `/jobs/${jobId}/photos/${id}`),
    openJobs: (opts) => get(`/open-jobs?ignored=${opts.ignored}&limit=${opts.limit}&offset=${opts.offset}${opts.location ? `&location=${opts.location}` : ""}`),
    locations: (q) => get(`/locations?q=${encodeURIComponent(q)}`),
    here: (lat, lon, lang) => get(`/locations/here?lat=${lat}&lon=${lon}&lang=${lang}`),
    openJob: (id) => get(`/open-jobs/${id}`),
    setIgnored: (id, ignored) => request(ignored ? "PUT" : "DELETE", `/open-jobs/${id}/ignore`),
    placeBid: (id, body) => request("PUT", `/open-jobs/${id}/bid`, body),
    withdrawBid: (id) => request("DELETE", `/open-jobs/${id}/bid`),
    bids: (opts) => get(`/bids?limit=${opts.limit}&offset=${opts.offset ?? 0}&waiting=${!!opts.waiting}&team=${!!opts.team}`),
    // As with accepting, the owner approves the price and time they saw.
    approveBid: (bid) => post(`/bids/${bid.id}/approve`, { price_bdt: bid.price_bdt }),
    rejectBid: (bid) => post(`/bids/${bid.id}/reject`),
    jobBids: (jobId) => get(`/jobs/${jobId}/bids`),
    // The price and time the customer saw go along, so a bid changed a moment ago can't be accepted by mistake.
    acceptBid: (bid, note) => post(`/jobs/${bid.job_id}/bids/${bid.id}/accept`, { note, price_bdt: bid.price_bdt }),
    declineBid: (bid) => post(`/jobs/${bid.job_id}/bids/${bid.id}/decline`),
    rate: (jobId, stars, comment) => request("PUT", `/jobs/${jobId}/rating`, { stars, comment }),
    profile: (id) => get(`/technicians/${id}`),
    myProfile: () => get("/technicians/me"),
    saveProfile: (body) => request("PUT", "/technicians/me", body),
    addProfilePhoto: (photo, caption) => {
        const form = new FormData();
        form.append("file", photo, "photo.jpg");
        form.append("caption", caption);
        return post("/technicians/me/photos", form);
    },
    removeProfilePhoto: (id) => request("DELETE", `/technicians/me/photos/${id}`),
    paymentConfig: () => get("/payments/config"),
    payForPlan: (plan, way) => post("/payments/plan", { plan, way }),
    payForJob: (jobId, way) => post(`/payments/jobs/${jobId}`, { way }),
    recordCash: (jobId, amount_bdt) => post(`/payments/jobs/${jobId}/cash`, { amount_bdt }),
    reportCash: (jobId, amount_bdt) => post(`/payments/jobs/${jobId}/cash-paid`, { amount_bdt }),
    undoCash: (jobId) => request("DELETE", `/payments/jobs/${jobId}/cash-paid`),
    payments: (opts) => get(`/payments?limit=${opts.limit}&offset=${opts.offset}`),
    owed: () => get("/payments/owed"),
    checkPayment: (id) => post(`/payments/${id}/check`),
    acceptPayment: (id) => post(`/payments/${id}/accept`),
    notifications: (opts) => get(`/notifications?limit=${opts.limit}&offset=${opts.offset ?? 0}`),
    readNotification: (id) => post(`/notifications/${id}/read`),
    readAllNotifications: () => post("/notifications/read"),
    checkins: (id) => get(`/jobs/${id}/checkins`),
    checkIn: (id, latitude, longitude) => post(`/jobs/${id}/checkins`, { latitude, longitude }),
    quotes: (jobId) => get(`/jobs/${jobId}/quotes`),
    createQuote: (jobId, items, language) => post(`/jobs/${jobId}/quotes`, { items, language }),
    updateQuote: (id, items) => request("PUT", `/quotes/${id}/items`, { items }),
    sendQuote: (id) => post(`/quotes/${id}/send`),
    decideQuote: (id, decision) => post(`/quotes/${id}/${decision}`),
    users: (opts) => {
        const q = new URLSearchParams({ limit: String(opts.limit), offset: String(opts.offset) });
        if (opts.role)
            q.set("role", opts.role);
        return get(`/admin/users?${q}`);
    },
    services: () => get("/admin/services"),
    setServices: (body) => request("PUT", "/admin/services", body),
    setUserActive: (id, is_active) => patch(`/admin/users/${id}/active`, { is_active }),
    businesses: () => get("/admin/businesses"),
    planRequests: () => get("/admin/plan-requests"),
    decidePlanRequest: (id, decision) => post(`/admin/plan-requests/${id}/${decision}`),
    setPlan: (id, plan) => patch(`/admin/businesses/${id}/plan`, { plan }),
};
