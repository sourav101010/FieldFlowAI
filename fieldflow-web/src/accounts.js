/** The four ways to sign up. Each one opens its own version of FieldFlow. */
export const ACCOUNTS = ["customer", "solo", "team", "business"];
/** What the backend needs to know about a choice. */
export const signUpAs = (a) => ({
    role: a === "customer" ? "customer" : a === "solo" ? "technician" : "owner",
    is_team: a === "team",
});
/** Which kind of account someone has; null for company technicians and admins. */
export const accountOf = (u) => u.role === "customer" ? "customer" : u.role === "owner" ? (u.is_team ? "team" : "business") : u.is_solo ? "solo" : null;
/** The name of someone's kind of account. */
export const accountLabel = (u) => {
    const account = accountOf(u);
    return account ? `as_${account}` : u.role === "admin" ? "role_admin" : u.is_team ? "as_team_technician" : "as_technician";
};
/** An owner who has chosen to do jobs too. */
export const ownerWorks = (u) => u.role === "owner" && u.works_as_technician;
/** Technicians of a Business need the owner's approval; everybody else bids straight to the customer. */
export const needsApproval = (u) => u.role === "technician" && !u.is_solo && !u.is_team;
/** The page a notification is about. */
export function pageOf(n) {
    if (n.kind === "technician_joined" || n.kind === "technician_left")
        return "team";
    if (n.kind === "plan_activated" || n.kind === "plan_declined")
        return "plan";
    if (n.kind === "plan_requested")
        return "requests";
    if (n.kind === "job_to_take")
        return "open";
    if (n.kind === "bid_needs_approval")
        return n.job_id ? "bid" : null; // where the owner approves it
    return n.job_id ? "job" : null;
}
