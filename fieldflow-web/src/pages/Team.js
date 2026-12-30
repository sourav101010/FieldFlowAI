import { createElement as _createElement } from "react";
import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { Avatar } from "../avatar";
import { api } from "../api";
import { useAuth } from "../auth";
import { useAction, useForm, useLoad } from "../hooks";
import { useI18n } from "../i18n";
import { Call, ConfirmButton, CopyBox, Field, Loaded, PageHead, PhoneField, Problem } from "../ui";
import { Meter } from "./Plan";
export function Team() {
    const { t, num } = useI18n();
    const { user } = useAuth();
    const isTeam = user.is_team;
    const technicians = useLoad(() => api.technicians(), []);
    const usage = useLoad(() => api.myBusiness(), []);
    const [done, setDone] = useState();
    const [asked, setAsked] = useState();
    const reload = () => Promise.all([technicians.reload(), usage.reload()]);
    // While the owner uses a place in a full company, someone can only come back when the owner stops.
    const ownerHasPlace = !!usage.data && user.works_as_technician && usage.data.technicians_used >= usage.data.technicians_limit;
    async function remove(u) {
        await api.removeTechnician(u.id);
        setDone(t("removed_done", { name: u.full_name }));
        await reload();
    }
    async function setActive(u, active) {
        await api.setTechnicianActive(u.id, active);
        setDone(t(active ? "reactivated_done" : "deactivated_done", { name: u.full_name }));
        await reload();
    }
    return (_jsxs(_Fragment, { children: [_jsx(PageHead, { title: t(isTeam ? "team" : "technicians") }), technicians.data && usage.data && _jsx(OwnerWorks, { people: technicians.data, usage: usage.data, changed: reload, asked: asked, setAsked: setAsked }), _jsxs("div", { className: "split", children: [_jsxs("section", { className: "panel", children: [_jsx("h2", { children: t("technicians") }), usage.data && _jsx(Meter, { label: t("technicians"), used: usage.data.technicians_used, limit: usage.data.technicians_limit }), user.works_as_technician && _jsx("p", { className: "quiet", children: t("with_you") }), usage.data?.business.plan === "free" && _jsxs("p", { className: "notice", children: [t("free_first", { plan: t(isTeam ? "plan_team" : "plan_business"), n: num(isTeam ? 5 : 10) }), " ", _jsx(Link, { to: "/plan", children: t("plan_choose") })] }), _jsx("p", { className: "quiet", children: t(isTeam ? "plan_f_free_bids" : "plan_f_approve") }), done && _jsx("p", { className: "notice", role: "status", children: done }), _jsx(Loaded, { from: technicians, children: (all) => {
                                    const list = all.filter((u) => u.id !== user.id);
                                    return list.length === 0 ? _jsx("p", { className: "quiet", children: t("no_technicians") }) : (_jsx("ul", { className: "plain", children: list.map((u) => (_jsxs("li", { children: [_jsxs("span", { className: "with-avatar", children: [_jsx(Avatar, { name: u.full_name, picture: u.picture_id, size: 44 }), _jsxs("span", { children: [_jsx(Link, { to: `/technicians/${u.id}`, children: u.full_name }), _jsx("small", { children: u.email }), _jsx("small", { children: u.phone }), !u.is_active && _jsx("span", { className: "badge q-rejected", children: t(u.sits_out_for_owner ? "sits_out" : "deactivated") })] })] }), _jsxs("div", { className: "row", children: [u.phone && _jsx(Call, { name: u.full_name, phone: u.phone }), !u.is_active && ownerHasPlace
                                                            ? _jsx("button", { type: "button", className: "btn small", onClick: () => setAsked({ back: true, pick: u.id }), children: t("reactivate") })
                                                            : _jsx(ConfirmButton, { className: "btn small", label: t(u.is_active ? "deactivate" : "reactivate"), onConfirm: () => setActive(u, !u.is_active) }, String(u.is_active)), _jsx(ConfirmButton, { className: "btn small", label: t("remove_technician"), note: t("remove_technician_note", { name: u.full_name }), onConfirm: () => remove(u) })] })] }, u.id))) }));
                                } })] }), _jsx(AddTechnician, { company: usage.data?.business.name ?? "", changed: usage.reload })] })] }));
}
/** The owner's own choice: only run the company, or do jobs as well. Doing jobs uses one of the plan's places, so in a full
 * company the same click chooses who makes room, and later who comes back. */
function OwnerWorks({ people, usage, changed, asked, setAsked }) {
    const { t, num } = useI18n();
    const { user, refresh } = useAuth();
    const { busy, error, run } = useAction();
    const [done, setDone] = useState();
    const on = user.works_as_technician;
    const limit = usage.technicians_limit, used = usage.technicians_used;
    const over = on && used > limit; // turned on before owners used a place
    const giving = on && !!asked?.back;
    const fixing = over && !giving; // stays open until it is put right
    const choosing = giving || fixing || (!on && !!asked);
    const list = people.filter((u) => u.id !== user.id && u.is_active !== giving);
    const usual = giving ? list.find((u) => u.sits_out_for_owner) : undefined;
    const pick = list.find((u) => u.id === asked?.pick) ?? usual;
    const name = pick?.full_name ?? "";
    const save = (next, who) => run(async () => {
        await api.setWorksAsTechnician(next, who && (next ? { deactivate_id: who.id } : { activate_id: who.id }));
        setAsked(undefined);
        await Promise.all([refresh(), changed()]);
        setDone(who && t(next ? "owner_took" : "owner_gave", { name: who.full_name }));
    });
    function press() {
        setDone(undefined);
        if (on ? people.some((u) => !u.is_active) : used >= limit)
            setAsked({ back: on });
        else
            save(!on);
    }
    const chooser = useRef(null);
    useEffect(() => { if (asked)
        chooser.current?.scrollIntoView({ block: "center", behavior: "smooth" }); }, [asked]);
    return (_jsxs("section", { className: "panel lead owner-works", children: [_jsxs("div", { children: [_jsx("h2", { id: "owner-works", children: t("owner_works") }), _jsx("p", { className: "quiet", children: t(on ? "owner_works_on" : "owner_works_off", { n: num(limit), m: num(limit - 1) }) })] }), (!asked || fixing) && _jsx("button", { type: "button", className: `btn ${on ? "" : "primary"}`, "aria-describedby": "owner-works", disabled: busy, onClick: press, children: t(on ? "owner_works_stop" : "owner_works_start") }), done && !choosing && _jsx("p", { className: "notice", role: "status", children: done }), choosing && (_jsxs("fieldset", { className: "picker", ref: chooser, children: [_jsx("legend", { children: t(giving ? "owner_gives_title" : "owner_takes_title") }), _jsx("p", { className: "quiet", children: t(giving ? "owner_gives_note" : fixing ? "owner_over_note" : "owner_takes_note", { n: num(limit) }) }), !giving && list.length === 0 && _jsx("p", { className: "notice", children: t("owner_no_pick") }), _jsx("div", { className: "picks", children: list.map((u) => {
                            const no = !giving && u.has_unfinished_jobs;
                            return (_jsxs("label", { children: [_jsx("input", { type: "radio", name: "pick", checked: pick?.id === u.id, disabled: no || busy, onChange: () => setAsked({ back: giving, pick: u.id }) }), _jsx(Avatar, { name: u.full_name, picture: u.picture_id, size: 36 }), _jsxs("span", { children: [u.full_name, _jsx("small", { children: no ? t("has_unfinished") : u.email })] })] }, u.id));
                        }) }), _jsxs("div", { className: "row", children: [_jsx("button", { type: "button", className: "btn primary", disabled: !pick || busy, onClick: () => save(!giving, pick), children: pick ? t(giving ? "owner_gives_do" : fixing ? "owner_over_do" : "owner_takes_do", { name }) : t("owner_pick_first") }), giving && !usual && _jsx("button", { type: "button", className: "btn", disabled: busy, onClick: () => save(false), children: t("owner_gives_nobody") }), asked && !fixing && _jsx("button", { type: "button", className: "btn", disabled: busy, onClick: () => setAsked(undefined), children: t("cancel") })] })] })), _jsx(Problem, { error: error })] }));
}
/** The owner gives name, email and phone; the technician opens the emailed link and chooses the password. */
function AddTechnician({ company, changed }) {
    const { t, date } = useI18n();
    const invites = useLoad(() => api.invites(), []);
    const [made, setMade] = useState();
    async function send(person) {
        setMade(await api.createInvite(person));
        await Promise.all([invites.reload(), changed()]);
    }
    const { formProps, errors, error, busy } = useForm((v) => send({ email: v.email.toLowerCase(), full_name: v.full_name, phone: v.phone }));
    async function revoke(id) {
        await api.revokeInvite(id);
        if (made?.id === id)
            setMade(undefined);
        await Promise.all([invites.reload(), changed()]);
    }
    const words = made && { company, name: made.full_name ?? made.email, email: made.email, link: made.link, code: made.token };
    return (_jsxs("section", { className: "panel", children: [_jsx("h2", { children: t("add_technician") }), _jsx("p", { className: "quiet", children: t("add_technician_note") }), made && words && (_jsxs("div", { className: "notice", role: "status", children: [_jsx("p", { children: t(made.emailed ? "invite_emailed" : "invite_link_ready", words) }), !made.emailed && _jsxs(_Fragment, { children: [_jsx("p", { children: t("invite_not_emailed") }), _jsx("div", { className: "row", children: _jsx("a", { className: "btn small", href: `mailto:${encodeURIComponent(made.email)}?subject=${encodeURIComponent(t("invite_mail_subject", words))}&body=${encodeURIComponent(t("invite_mail_body", words))}`, children: t("send_email") }) })] }), _jsx(CopyBox, { label: t("link_label"), value: made.link }), _jsxs("p", { children: [t("code_label"), ": ", _jsx("strong", { children: made.token })] })] })), _createElement("form", { ...formProps, key: made?.id },
                _jsx(Field, { label: t("full_name"), name: "full_name", required: true, minLength: 2, maxLength: 120, autoComplete: "off", error: errors.full_name }),
                _jsx(Field, { label: t("technician_email"), name: "email", type: "email", required: true, autoComplete: "off", error: errors.email }),
                _jsx(PhoneField, { own: false, error: errors.phone }),
                _jsx(Problem, { error: error }),
                _jsx("button", { className: "btn primary", disabled: busy, children: t("add") })), _jsx(Loaded, { from: invites, children: (all) => {
                    const pending = all.filter((i) => !i.accepted_at);
                    return pending.length === 0 ? null : (_jsxs(_Fragment, { children: [_jsx("h3", { children: t("not_joined") }), _jsx("ul", { className: "plain", children: pending.map((i) => (_jsxs("li", { children: [_jsxs("span", { children: [i.full_name ?? i.email, _jsx("small", { children: i.full_name && i.email }), _jsx("small", { children: i.phone }), _jsx("small", { children: new Date(i.expires_at) < new Date() ? t("expired") : t("expires", { when: date(i.expires_at) }) })] }), _jsxs("div", { className: "row", children: [i.full_name && i.phone && _jsx(ConfirmButton, { className: "btn small", label: t("send_again"), onConfirm: () => send({ email: i.email, full_name: i.full_name, phone: i.phone }) }), _jsx(ConfirmButton, { className: "btn small", label: t("revoke"), onConfirm: () => revoke(i.id) })] })] }, i.id))) })] }));
                } })] }));
}
