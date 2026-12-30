from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from .. import mailer, notify, plans, team
from ..config import settings
from ..database import get_db
from ..deps import business_of, require_roles
from ..models import (Business, Invite, Job, JobStatus, NotificationKind, Payment, PaymentStatus, PlanRequest, Rating, RequestStatus,
                      Role, User)
from ..schemas import (ActiveIn, DashboardOut, InviteCreatedOut, InviteIn, InviteOut, JoinIn, PlanIn, PlanInfoOut, PlanRequestOut,
                       PlanUsageOut, TechnicianOut, TechnicianStatsOut, UserOut, WorksIn)
from ..security import hash_invite_token, new_invite_token
from ..timeutil import as_utc, utcnow

router = APIRouter(prefix="/businesses/me", tags=["business"])
public = APIRouter(tags=["plans"])
owner_only = require_roles(Role.owner)
technician_only = require_roles(Role.technician)


def _plan_info(plan) -> PlanInfoOut:
    limits = plans.PLAN_LIMITS[plan]
    return PlanInfoOut(plan=plan, price_bdt=limits.price_bdt, price_with_vat_bdt=plans.with_vat(limits.price_bdt),
                       vat_percent=settings.vat_percent, technicians=limits.technicians,
                       jobs_per_month=limits.jobs_per_month, ai_quotes_per_month=limits.ai_quotes_per_month,
                       dashboard=limits.dashboard)


@public.get("/plans", response_model=list[PlanInfoOut])
def list_plans():
    """Every plan with its price and limits, for the front page and the plan page. No sign-in needed."""
    return [_plan_info(p) for p in plans.PLAN_LIMITS]


def _pending_request(business_id: int, db: Session) -> PlanRequest | None:
    return db.scalar(select(PlanRequest).where(PlanRequest.business_id == business_id,
                                               PlanRequest.status == RequestStatus.pending))


def _crew(business_id: int, db: Session) -> list[User]:
    people = db.scalars(select(User).where(User.business_id == business_id).order_by(User.role == Role.owner, User.id)).all()
    return [u for u in people if u.does_jobs]


@router.get("", response_model=PlanUsageOut)
def my_business(user: User = Depends(require_roles(Role.owner, Role.technician)), db: Session = Depends(get_db)):
    biz = business_of(user, db)
    limits = plans.PLAN_LIMITS[biz.plan]
    return PlanUsageOut(
        can_bid=biz.can_bid,
        available_plans=[_plan_info(p) for p in plans.plans_for(biz)],
        pending_request=_pending_request(biz.id, db),
        business=biz,
        technicians_used=plans.technician_count(db, biz.id),
        technicians_limit=limits.technicians,
        jobs_this_month=plans.jobs_this_month(db, biz),
        jobs_per_month_limit=limits.jobs_per_month,
        ai_quotes_used=plans.ai_quotes_used(db, biz),
        ai_quotes_limit=limits.ai_quotes_per_month,
        dashboard=limits.dashboard and not biz.plan_expired,
    )


@router.get("/dashboard", response_model=DashboardOut)
def dashboard(user: User = Depends(owner_only), db: Session = Depends(get_db)):
    """The numbers of a whole company. Part of the Team and Business plans."""
    biz = business_of(user, db)
    if not plans.PLAN_LIMITS[biz.plan].dashboard or biz.plan_expired:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "The dashboard is part of the Team and Business plans")
    mine = Job.business_id == biz.id
    by_status = dict(db.execute(select(Job.status, func.count()).where(mine).group_by(Job.status)).all())
    paid = select(Payment.job_id).where(Payment.job_id.is_not(None), Payment.status == PaymentStatus.paid)
    month = utcnow().replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    earned = db.scalar(select(func.sum(Payment.amount_bdt)).where(
        Payment.business_id == biz.id, Payment.job_id.is_not(None), Payment.status == PaymentStatus.paid,
        Payment.paid_at >= month))
    average, count = db.execute(select(func.avg(Rating.stars), func.count(Rating.job_id))
                                .join(Job, Rating.job_id == Job.id).where(mine)).one()
    team_ = _crew(biz.id, db)
    # Only work done for this company: a technician may have an earlier history elsewhere.
    active_states = (JobStatus.assigned, JobStatus.on_the_way, JobStatus.in_progress)
    counts = {(i, s): n for i, s, n in db.execute(
        select(Job.technician_id, Job.status, func.count()).where(mine).group_by(Job.technician_id, Job.status))}
    rated = {i: (round(float(a), 1), n) for i, a, n in db.execute(
        select(Rating.technician_id, func.avg(Rating.stars), func.count()).join(Job, Rating.job_id == Job.id)
        .where(mine).group_by(Rating.technician_id))}
    return DashboardOut(
        jobs_by_status={s: by_status.get(s, 0) for s in JobStatus},
        earned_this_month_bdt=float(earned or 0),
        waiting_payment=db.scalar(select(func.count(Job.id)).where(
            mine, Job.status == JobStatus.completed, Job.id.not_in(paid))) or 0,
        rating_average=round(float(average), 1) if count else None, rating_count=count,
        technicians=[TechnicianStatsOut(
            id=t.id, full_name=t.full_name, active_jobs=sum(counts.get((t.id, s), 0) for s in active_states),
            completed_jobs=counts.get((t.id, JobStatus.completed), 0),
            rating_average=rated.get(t.id, (None, 0))[0], rating_count=rated.get(t.id, (None, 0))[1]) for t in team_])


@router.post("/plan-request", response_model=PlanRequestOut, status_code=201)
def request_plan(data: PlanIn, user: User = Depends(require_roles(Role.owner, Role.technician)),
                 db: Session = Depends(get_db)):
    """Ask for a plan, or renew the current one. An admin turns it on. Asking again replaces the earlier request."""
    biz = business_of(user, db)
    if user.role == Role.technician and not biz.is_solo:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Your business owner manages the plan")
    plans.ensure_can_choose(db, biz, data.plan)
    row = _pending_request(biz.id, db) or PlanRequest(business_id=biz.id)
    row.plan, row.price_bdt, row.created_at = data.plan, plans.PLAN_LIMITS[data.plan].price_bdt, utcnow()
    db.add(row)
    notify.send(db, notify.admins(db), NotificationKind.plan_requested, None, name=biz.name, title=data.plan.value)
    db.commit()
    db.refresh(row)
    return row


@router.delete("/plan-request", status_code=204)
def cancel_plan_request(user: User = Depends(require_roles(Role.owner, Role.technician)),
                        db: Session = Depends(get_db)):
    biz = business_of(user, db)
    row = _pending_request(biz.id, db)
    if row and (user.role == Role.owner or biz.is_solo):
        db.delete(row)
        db.commit()
    return Response(status_code=204)


@router.post("/join", response_model=UserOut)
def join_company(data: JoinIn, user: User = Depends(technician_only), db: Session = Depends(get_db)):
    """An independent technician with an account accepts a company's invitation."""
    invite = db.scalar(select(Invite).where(Invite.token_hash == hash_invite_token(data.token)))
    if (not invite or invite.accepted_at is not None or as_utc(invite.expires_at) < utcnow()
            or invite.email != user.email):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Invitation is invalid or has expired")
    if not user.is_solo:
        raise HTTPException(status.HTTP_409_CONFLICT, "Leave your current company before joining another")
    business = db.get(Business, invite.business_id)
    plans.ensure_not_expired(business)
    plans.ensure_technician_slot(db, business, counting_pending_invite=True)
    team.close_waiting_bids(user, db)
    user.business_id = business.id
    invite.accepted_at = utcnow()
    notify.send(db, notify.owners(business.id, db), NotificationKind.technician_joined, None, name=user.full_name,
                title=business.name)
    db.commit()
    db.refresh(user)
    return user


@router.post("/leave", response_model=UserOut)
def leave_company(user: User = Depends(technician_only), db: Session = Depends(get_db)):
    """The technician keeps their account, profile, ratings and job history, and works independently again."""
    if user.is_solo:
        raise HTTPException(status.HTTP_409_CONFLICT, "You already work independently")
    company = business_of(user, db)
    team.leave(user, db)
    notify.send(db, notify.owners(company.id, db), NotificationKind.technician_left, None, name=user.full_name,
                title=company.name)
    db.commit()
    db.refresh(user)
    return user


def _my_technician(technician_id: int, owner: User, db: Session) -> User:
    tech = db.get(User, technician_id)
    if not tech or tech.role != Role.technician or tech.business_id != owner.business_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Technician not found")
    return tech


def _lock(owner: User, db: Session) -> Business:
    """Places are counted and changed one request at a time, so two clicks can't pass the plan's limit."""
    return db.get(Business, business_of(owner, db).id, with_for_update=True, populate_existing=True)


def _activate(tech: User, business: Business, db: Session) -> None:
    if not tech.is_active:
        plans.ensure_technician_slot(db, business)
        notify.send(db, [tech.id], NotificationKind.active_again, None, title=business.name)
    tech.is_active, tech.sits_out_for_owner = True, False
    db.flush()


def _technician_out(tech: User, db: Session) -> TechnicianOut:
    out = TechnicianOut.model_validate(tech)
    out.has_unfinished_jobs = team.has_unfinished_jobs(tech, db)
    return out


@router.get("/technicians", response_model=list[TechnicianOut])
def list_technicians(user: User = Depends(owner_only), db: Session = Depends(get_db)):
    """Everyone who can be given a job: the technicians, then the owner if they also work as one."""
    return [_technician_out(u, db) for u in _crew(user.business_id, db)]


@router.patch("/work-as-technician", response_model=UserOut)
def set_works_as_technician(data: WorksIn, user: User = Depends(owner_only), db: Session = Depends(get_db)):
    """The owner decides whether they also do jobs. While they do, they use one of the plan's technician places:
    in a full company one technician is deactivated for it, and activated again when the owner stops."""
    biz = _lock(user, db)
    db.refresh(user)
    limit = plans.PLAN_LIMITS[biz.plan].technicians
    if data.works_as_technician:
        user.works_as_technician = True
        if data.deactivate_id is not None:
            tech = _my_technician(data.deactivate_id, user, db)
            if tech.is_active:
                if team.has_unfinished_jobs(tech, db):
                    raise HTTPException(status.HTTP_409_CONFLICT,
                                        "This technician still has unfinished jobs. Finish or reassign them first.")
                tech.is_active, tech.sits_out_for_owner = False, True
        db.flush()
        if plans.technician_count(db, biz.id) > limit:
            db.rollback()
            raise HTTPException(status.HTTP_409_CONFLICT, "All technician places are taken. Choose who to deactivate first.")
    else:
        if user.works_as_technician:
            if team.has_unfinished_jobs(user, db):
                raise HTTPException(status.HTTP_409_CONFLICT, "You still have unfinished jobs. Finish or reassign them first.")
            team.close_waiting_bids(user, db)
        user.works_as_technician = False
        db.flush()
        if data.activate_id is not None:
            _activate(_my_technician(data.activate_id, user, db), biz, db)
        elif plans.technician_count(db, biz.id) < limit and db.scalar(select(User.id).where(
                User.business_id == biz.id, User.is_active.is_(False), User.sits_out_for_owner.is_(True)).limit(1)):
            db.rollback()
            raise HTTPException(status.HTTP_409_CONFLICT, "Choose which technician to activate again.")
    db.commit()
    db.refresh(user)
    return user


@router.delete("/technicians/{technician_id}", status_code=204)
def remove_technician(technician_id: int, user: User = Depends(owner_only), db: Session = Depends(get_db)):
    """Take a technician off the team. Their personal account, profile and history stay theirs."""
    tech = _my_technician(technician_id, user, db)
    team.leave(tech, db)
    notify.send(db, [tech.id], NotificationKind.removed_from_team, None, title=business_of(user, db).name)
    tech.is_active, tech.sits_out_for_owner = True, False  # a deactivated technician gets their own account back
    db.commit()
    return Response(status_code=204)


@router.patch("/technicians/{technician_id}/active", response_model=TechnicianOut)
def set_technician_active(technician_id: int, data: ActiveIn,
                          user: User = Depends(owner_only), db: Session = Depends(get_db)):
    biz = _lock(user, db)
    tech = _my_technician(technician_id, user, db)
    if data.is_active:
        _activate(tech, biz, db)
    else:
        tech.is_active = False
    db.commit()
    db.refresh(tech)
    return _technician_out(tech, db)


@router.post("/invites", response_model=InviteCreatedOut, status_code=201)
def create_invite(data: InviteIn, user: User = Depends(owner_only), db: Session = Depends(get_db)):
    """The owner adds a technician by name, email and phone. The technician chooses the password themselves."""
    biz = business_of(user, db)
    db.get(Business, biz.id, with_for_update=True, populate_existing=True)  # two at once can't pass the limit
    plans.ensure_not_expired(biz)
    existing = db.scalar(select(User).where(User.email == data.email))
    if existing and not existing.is_solo:  # an independent technician may be invited; anyone else may not
        raise HTTPException(status.HTTP_409_CONFLICT, "That email already has an account")
    if existing is None and db.scalar(select(User.id).where(func.lower(User.email) == data.email.lower())):
        raise HTTPException(status.HTTP_409_CONFLICT, "That email already has an account")
    # Replace any older pending invitation for the same email.
    db.execute(delete(Invite).where(Invite.business_id == biz.id, Invite.email == data.email,
                                    Invite.accepted_at.is_(None)))
    plans.ensure_technician_slot(db, biz)
    plain, hashed = new_invite_token()
    invite = Invite(business_id=biz.id, email=data.email, full_name=data.full_name.strip(), phone=data.phone,
                    token_hash=hashed, created_by_id=user.id,
                    expires_at=utcnow() + timedelta(hours=settings.invite_expire_hours))
    db.add(invite)
    db.commit()
    db.refresh(invite)
    link = mailer.join_link(plain)
    return InviteCreatedOut(id=invite.id, email=invite.email, full_name=invite.full_name, phone=invite.phone,
                            link=link, created_at=invite.created_at,
                            expires_at=invite.expires_at, accepted_at=None, token=plain,
                            emailed=mailer.send_invite(invite.email, invite.full_name, biz.name, plain, link))


@router.get("/invites", response_model=list[InviteOut])
def list_invites(user: User = Depends(owner_only), db: Session = Depends(get_db)):
    return db.scalars(select(Invite).where(Invite.business_id == user.business_id)
                      .order_by(Invite.id.desc())).all()


@router.delete("/invites/{invite_id}", status_code=204)
def revoke_invite(invite_id: int, user: User = Depends(owner_only), db: Session = Depends(get_db)):
    invite = db.get(Invite, invite_id)
    if not invite or invite.business_id != user.business_id or invite.accepted_at is not None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Pending invitation not found")
    db.delete(invite)
    db.commit()
    return Response(status_code=204)
