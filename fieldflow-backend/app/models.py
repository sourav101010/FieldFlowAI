import enum
from datetime import date, datetime

from sqlalchemy import (Date, DateTime, Enum, Float, ForeignKey, Integer, LargeBinary, Numeric, String, Text,
                        UniqueConstraint, false)
from sqlalchemy.ext.hybrid import hybrid_property
from sqlalchemy.orm import Mapped, mapped_column, relationship

from . import locations
from .database import Base
from .timeutil import as_utc, utcnow
from .timeutil import as_utc, utcnow


class Role(str, enum.Enum):
    admin = "admin"
    owner = "owner"
    technician = "technician"
    customer = "customer"


class JobStatus(str, enum.Enum):
    new = "new"
    assigned = "assigned"
    on_the_way = "on_the_way"
    in_progress = "in_progress"
    completed = "completed"
    cancelled = "cancelled"  # by the customer, before the work started


class NotificationKind(str, enum.Enum):
    # to the customer
    bid_received = "bid_received"
    technician_assigned = "technician_assigned"
    payment_confirmed = "payment_confirmed"
    cash_not_received = "cash_not_received"
    # to the customer, the technician and the owner, except whoever did it
    on_the_way = "on_the_way"
    in_progress = "in_progress"
    completed = "completed"
    visit_set = "visit_set"  # the customer changed the date and time of the work; the time is in `name`
    # to the technician and, for a company, the owner
    bid_accepted = "bid_accepted"
    bid_declined = "bid_declined"
    job_taken = "job_taken"  # someone else got the job
    job_cancelled = "job_cancelled"
    cash_reported = "cash_reported"
    job_paid = "job_paid"
    # to the technician
    job_assigned = "job_assigned"
    job_reassigned = "job_reassigned"  # the owner gave the job to someone else
    bid_approved = "bid_approved"  # the owner sent the technician's bid to the customer
    bid_not_approved = "bid_not_approved"
    bid_sent_for_you = "bid_sent_for_you"  # the owner made a bid in the technician's name
    job_to_take = "job_to_take"  # a job of their company that has no technician yet
    removed_from_team = "removed_from_team"
    active_again = "active_again"  # the owner activated them after a break
    # to everyone who can bid
    new_job = "new_job"
    # to the owner
    bid_needs_approval = "bid_needs_approval"
    team_bid = "team_bid"  # a Team technician's bid went to the customer
    job_self_assigned = "job_self_assigned"  # a technician took one of the company's jobs
    job_requested = "job_requested"  # a customer asked this business directly
    technician_joined = "technician_joined"
    technician_left = "technician_left"
    # quotes and ratings
    quote_sent = "quote_sent"
    quote_approved = "quote_approved"
    quote_rejected = "quote_rejected"
    rated = "rated"
    # plans: the plan's name is stored where a job's title usually is
    plan_activated = "plan_activated"
    plan_declined = "plan_declined"
    plan_requested = "plan_requested"  # to admins


class JobCategory(str, enum.Enum):
    electrical = "electrical"
    plumbing = "plumbing"
    gas = "gas"
    ac = "ac"
    appliance = "appliance"
    carpentry = "carpentry"
    painting = "painting"
    cleaning = "cleaning"
    other = "other"


class Gender(str, enum.Enum):
    male = "male"
    female = "female"
    other = "other"


class BidStatus(str, enum.Enum):
    awaiting_approval = "awaiting_approval"  # prepared by a company technician; the customer can't see it
    not_approved = "not_approved"  # never reached the customer, or was taken back by the company
    pending = "pending"  # official: the customer can accept or decline it
    accepted = "accepted"
    rejected = "rejected"


class QuoteStatus(str, enum.Enum):
    draft = "draft"
    sent = "sent"
    approved = "approved"
    rejected = "rejected"


class RequestStatus(str, enum.Enum):
    pending = "pending"
    approved = "approved"
    declined = "declined"


class PaymentMethod(str, enum.Enum):
    online = "online"
    cash = "cash"


class PaymentStatus(str, enum.Enum):
    started = "started"  # sent to the payment page; no answer yet
    paid = "paid"
    failed = "failed"
    reported = "reported"  # the customer says they paid cash; the technician or owner has not confirmed it yet
    review = "review"  # money arrived, but an admin has to look (see Payment.problem)


class Plan(str, enum.Enum):
    free = "free"
    solo = "solo"
    team = "team"
    business = "business"


def _ts() -> Mapped[datetime]:
    return mapped_column(DateTime(timezone=True), default=utcnow)


class Business(Base):
    __tablename__ = "businesses"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    plan: Mapped[Plan] = mapped_column(Enum(Plan), default=Plan.free)
    plan_expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)  # free never expires
    # An independent technician has a one-person account here, so plans and jobs work the same way.
    is_solo: Mapped[bool] = mapped_column(default=False, server_default=false())
    # A Team's technicians bid without asking. In a Business the owner approves each bid.
    is_team: Mapped[bool] = mapped_column(default=False, server_default=false())
    created_at: Mapped[datetime] = _ts()
    users: Mapped[list["User"]] = relationship(back_populates="business", foreign_keys="User.business_id")

    @property
    def plan_expired(self) -> bool:
        return self.plan_expires_at is not None and as_utc(self.plan_expires_at) <= utcnow()

    @property
    def can_bid(self) -> bool:
        return self.plan != Plan.free and not self.plan_expired


class User(Base):
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    full_name: Mapped[str] = mapped_column(String(120))
    phone: Mapped[str | None] = mapped_column(String(30), nullable=True)
    password_hash: Mapped[str] = mapped_column(String(255))  # NFR2: hashed only
    role: Mapped[Role] = mapped_column(Enum(Role))
    language: Mapped[str] = mapped_column(String(2), default="bn")  # FR12, kept after logout
    business_id: Mapped[int | None] = mapped_column(ForeignKey("businesses.id"), nullable=True, index=True)
    is_active: Mapped[bool] = mapped_column(default=True)
    picture_id: Mapped[int | None] = mapped_column(nullable=True)  # the UserPicture; a new picture gets a new number
    # A technician's own account, kept while they work for a company and used again when they leave.
    solo_business_id: Mapped[int | None] = mapped_column(ForeignKey("businesses.id"), nullable=True)
    # The owner of a Team or a Business may do jobs too. That is their choice, and they then use one of the plan's technician places.
    works_as_technician: Mapped[bool] = mapped_column(default=False, server_default=false())
    # A technician deactivated to make that place free. They get it back when the owner stops doing jobs.
    sits_out_for_owner: Mapped[bool] = mapped_column(default=False, server_default=false())
    business: Mapped[Business | None] = relationship(back_populates="users", foreign_keys=[business_id])

    @property
    def does_jobs(self) -> bool:
        """Can bid in their own name, be given a job and have a technician's profile."""
        return self.role == Role.technician or (self.role == Role.owner and self.works_as_technician)

    @property
    def is_solo(self) -> bool:
        """True for a technician who works independently right now."""
        return self.role == Role.technician and self.business is not None and self.business.is_solo

    @property
    def is_team(self) -> bool:
        """True for the owner and the technicians of a Team account."""
        return self.business is not None and self.business.is_team


class UserPicture(Base):
    """Someone's profile picture, small and square. One per person."""
    __tablename__ = "user_pictures"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), unique=True, index=True)
    content_type: Mapped[str] = mapped_column(String(30))
    data: Mapped[bytes] = mapped_column(LargeBinary, deferred=True)


class PlanRequest(Base):
    """Someone asked for a plan; an admin turns it on. No online payment yet."""
    __tablename__ = "plan_requests"
    id: Mapped[int] = mapped_column(primary_key=True)
    business_id: Mapped[int] = mapped_column(ForeignKey("businesses.id"), index=True)
    plan: Mapped[Plan] = mapped_column(Enum(Plan))
    price_bdt: Mapped[int] = mapped_column(Integer)  # the price at the time of asking
    status: Mapped[RequestStatus] = mapped_column(Enum(RequestStatus, native_enum=False, length=20),
                                                  default=RequestStatus.pending)
    created_at: Mapped[datetime] = _ts()
    decided_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    business: Mapped[Business] = relationship(lazy="selectin")

    @property
    def business_name(self) -> str:
        return self.business.name

    @property
    def is_solo(self) -> bool:
        return self.business.is_solo

    @property
    def is_team(self) -> bool:
        return self.business.is_team


class Invite(Base):
    """An owner invites a technician by email. Only a hash of the token is stored."""
    __tablename__ = "invites"
    id: Mapped[int] = mapped_column(primary_key=True)
    business_id: Mapped[int] = mapped_column(ForeignKey("businesses.id"), index=True)
    email: Mapped[str] = mapped_column(String(255), index=True)
    full_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    phone: Mapped[str | None] = mapped_column(String(30), nullable=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    created_by_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    created_at: Mapped[datetime] = _ts()
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    accepted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class Job(Base):
    __tablename__ = "jobs"
    id: Mapped[int] = mapped_column(primary_key=True)
    # NULL while a customer's request is open to every business; set when a bid is accepted.
    business_id: Mapped[int | None] = mapped_column(ForeignKey("businesses.id"), nullable=True, index=True)
    customer_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True, index=True)
    technician_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True, index=True)
    title: Mapped[str] = mapped_column(String(200))
    description: Mapped[str] = mapped_column(Text)
    address: Mapped[str | None] = mapped_column(String(255), nullable=True)
    location_id: Mapped[str | None] = mapped_column(String(60), nullable=True, index=True)  # a place in locations.json
    status: Mapped[JobStatus] = mapped_column(Enum(JobStatus), default=JobStatus.new)
    created_at: Mapped[datetime] = _ts()
    # Plain text, not a PostgreSQL enum, so adding a category needs no migration.
    category: Mapped[str] = mapped_column(String(20), default=JobCategory.other.value,
                                          server_default=JobCategory.other.value)
    budget_bdt: Mapped[float | None] = mapped_column(Numeric(10, 2, asdecimal=False), nullable=True)
    # Copied from the accepted bid.
    scheduled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    agreed_price_bdt: Mapped[float | None] = mapped_column(Numeric(10, 2, asdecimal=False), nullable=True)
    customer_note: Mapped[str | None] = mapped_column(Text, nullable=True)  # from the customer to the technician

    business: Mapped[Business | None] = relationship(lazy="selectin")
    customer: Mapped[User | None] = relationship(foreign_keys=[customer_id], lazy="selectin")
    technician: Mapped[User | None] = relationship(foreign_keys=[technician_id], lazy="selectin")
    photos: Mapped[list["JobPhoto"]] = relationship(lazy="selectin", order_by="JobPhoto.id")
    rating: Mapped["Rating | None"] = relationship(lazy="selectin")
    bids: Mapped[list["Bid"]] = relationship(lazy="selectin", order_by="Bid.id", back_populates="job")
    quotes: Mapped[list["Quote"]] = relationship(lazy="selectin", order_by="Quote.id")
    payments: Mapped[list["Payment"]] = relationship(lazy="selectin", order_by="Payment.id", back_populates="job")

    @property
    def location(self) -> dict | None:
        return locations.describe(self.location_id)

    @property
    def amount_due_bdt(self) -> float | None:
        """Approved quotes replace the bid price. None when no price was ever agreed."""
        approved = [q for q in self.quotes if q.status == QuoteStatus.approved]
        if approved:
            return round(sum(i.quantity * i.unit_price_bdt for q in approved for i in q.items), 2)
        return self.agreed_price_bdt

    @property
    def payment(self) -> "Payment | None":
        return next((p for p in self.payments if p.status == PaymentStatus.paid), None)

    @property
    def open_payment(self) -> "Payment | None":
        """The payment without a final answer that matters most, while the job isn't paid."""
        if self.payment:
            return None
        for wanted in (PaymentStatus.review, PaymentStatus.reported, PaymentStatus.started):
            found = [p for p in self.payments if p.status == wanted]
            if found:
                return found[-1]
        return None

    @property
    def cash_refused(self) -> bool:
        """The last thing said about payment: the technician or owner did not receive the cash."""
        return bool(self.payments) and self.payments[-1].problem == "not_received"

    @property
    def reported_cash(self) -> "Payment | None":
        return next((p for p in self.payments if p.status == PaymentStatus.reported), None)

    @property
    def business_name(self) -> str | None:
        return self.business.name if self.business and not self.business.is_solo else None

    @property
    def can_cancel(self) -> bool:
        return self.status in (JobStatus.new, JobStatus.assigned, JobStatus.on_the_way)

    @property
    def can_delete(self) -> bool:
        """Only a request that never reached a business: afterwards it is part of that business's records too."""
        return self.business_id is None and self.status in (JobStatus.new, JobStatus.cancelled)

    @property
    def can_set_visit_time(self) -> bool:
        """The customer may change the date and time until they accept a bid, and fill it in later if it is missing."""
        return self.customer_id is not None and (
            self.status == JobStatus.new or (self.status == JobStatus.assigned and self.scheduled_at is None))

    @property
    def needs_visit_time(self) -> bool:
        """No date yet (a job from an older version, or added by an owner), or the date passed before anyone was chosen."""
        return self.can_set_visit_time and (self.scheduled_at is None or as_utc(self.scheduled_at) <= utcnow())

    @hybrid_property
    def won_by_bid(self) -> bool:
        return self.agreed_price_bdt is not None

    @won_by_bid.inplace.expression
    @classmethod
    def _won_by_bid(cls):
        return cls.agreed_price_bdt.is_not(None)

    @property
    def customer_name(self) -> str | None:
        return self.customer.full_name if self.customer else None

    @property
    def customer_phone(self) -> str | None:
        return self.customer.phone if self.customer else None

    @property
    def customer_picture(self) -> int | None:
        return self.customer.picture_id if self.customer else None

    @property
    def technician_picture(self) -> int | None:
        return self.technician.picture_id if self.technician else None

    @property
    def owner_picture(self) -> int | None:
        return self._owner.picture_id if self._owner else None

    @property
    def technician_name(self) -> str | None:
        return self.technician.full_name if self.technician else None

    @property
    def technician_phone(self) -> str | None:
        return self.technician.phone if self.technician else None

    @property
    def _owner(self) -> "User | None":
        """Who runs the company that has this job. An independent technician has nobody above them."""
        if self.business is None or self.business.is_solo:
            return None
        return next((u for u in self.business.users if u.role == Role.owner), None)

    @property
    def owner_name(self) -> str | None:
        return self._owner.full_name if self._owner else None

    @property
    def owner_phone(self) -> str | None:
        return self._owner.phone if self._owner else None

    @property
    def bid_count(self) -> int:
        return sum(b.is_live for b in self.bids)


class JobPhoto(Base):
    """Kept in the database so the web and mobile apps share photos and one backup covers everything."""
    __tablename__ = "job_photos"
    id: Mapped[int] = mapped_column(primary_key=True)
    job_id: Mapped[int] = mapped_column(ForeignKey("jobs.id"), index=True)
    content_type: Mapped[str] = mapped_column(String(30))
    data: Mapped[bytes] = mapped_column(LargeBinary, deferred=True)  # only read when a photo is opened
    created_at: Mapped[datetime] = _ts()


class Bid(Base):
    """A technician's offer (a price) on an open job. One per technician per job; bidding again edits it."""
    __tablename__ = "bids"
    __table_args__ = (UniqueConstraint("job_id", "technician_id", name="uq_bids_job_technician"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    job_id: Mapped[int] = mapped_column(ForeignKey("jobs.id"), index=True)
    technician_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    price_bdt: Mapped[float] = mapped_column(Numeric(10, 2, asdecimal=False))
    # Not used any more: the customer sets the time on the job (Job.scheduled_at). Kept for what older versions stored.
    proposed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    message: Mapped[str | None] = mapped_column(Text, nullable=True)
    # The account the bid was made for. It stays the same if the technician later leaves.
    business_id: Mapped[int] = mapped_column(ForeignKey("businesses.id"), index=True)
    status: Mapped[BidStatus] = mapped_column(Enum(BidStatus, native_enum=False, length=20), default=BidStatus.pending)
    submitted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)  # became official
    created_at: Mapped[datetime] = _ts()

    job: Mapped[Job] = relationship(back_populates="bids")
    technician: Mapped[User] = relationship(lazy="selectin")
    business: Mapped[Business] = relationship(lazy="selectin")

    @property
    def is_live(self) -> bool:
        """Still open for the customer to accept."""
        return self.status == BidStatus.pending and self.technician.is_active

    @property
    def technician_name(self) -> str:
        return self.technician.full_name

    @property
    def technician_picture(self) -> int | None:
        return self.technician.picture_id

    @property
    def business_name(self) -> str | None:
        return None if self.business.is_solo else self.business.name

    @property
    def job_title(self) -> str:
        return self.job.title

    @property
    def job_category(self) -> str:
        return self.job.category

    @property
    def job_budget_bdt(self) -> float | None:
        return self.job.budget_bdt

    @property
    def job_open(self) -> bool:
        return self.job.status == JobStatus.new

    @property
    def job_cancelled(self) -> bool:
        return self.job.status == JobStatus.cancelled

    @property
    def job_status(self) -> JobStatus | None:
        """How the work is going. Only for the bid that won: the others don't hear about a job that isn't theirs."""
        return self.job.status if self.status == BidStatus.accepted else None

    @property
    def visit_at(self) -> datetime | None:
        return self.job.scheduled_at if self.job_open or self.status == BidStatus.accepted else None


class JobIgnore(Base):
    """A technician chose to hide this open job."""
    __tablename__ = "job_ignores"
    job_id: Mapped[int] = mapped_column(ForeignKey("jobs.id"), primary_key=True)
    technician_id: Mapped[int] = mapped_column(ForeignKey("users.id"), primary_key=True)


class Quote(Base):
    __tablename__ = "quotes"
    id: Mapped[int] = mapped_column(primary_key=True)
    job_id: Mapped[int] = mapped_column(ForeignKey("jobs.id"), index=True)
    status: Mapped[QuoteStatus] = mapped_column(Enum(QuoteStatus), default=QuoteStatus.draft)
    language: Mapped[str] = mapped_column(String(2), default="bn")
    created_at: Mapped[datetime] = _ts()
    decided_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    items: Mapped[list["QuoteItem"]] = relationship(cascade="all, delete-orphan", lazy="selectin")


class QuoteItem(Base):
    __tablename__ = "quote_items"
    id: Mapped[int] = mapped_column(primary_key=True)
    quote_id: Mapped[int] = mapped_column(ForeignKey("quotes.id"), index=True)
    description: Mapped[str] = mapped_column(String(255))
    quantity: Mapped[int] = mapped_column(Integer, default=1)
    unit_price_bdt: Mapped[float] = mapped_column(Numeric(10, 2, asdecimal=False))


class Payment(Base):
    """Money for a plan (plan is set) or for a finished job (job_id is set)."""
    __tablename__ = "payments"
    id: Mapped[int] = mapped_column(primary_key=True)
    tran_id: Mapped[str] = mapped_column(String(30), unique=True, index=True)  # our number, also at SSLCommerz
    payer_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)  # for cash: who said it first
    # Plan: the account it is for. Job: the business or independent technician who earned it.
    business_id: Mapped[int] = mapped_column(ForeignKey("businesses.id"), index=True)
    job_id: Mapped[int | None] = mapped_column(ForeignKey("jobs.id"), nullable=True, index=True)
    plan: Mapped[Plan | None] = mapped_column(Enum(Plan), nullable=True)
    amount_bdt: Mapped[float] = mapped_column(Numeric(12, 2, asdecimal=False))
    method: Mapped[PaymentMethod] = mapped_column(Enum(PaymentMethod, native_enum=False, length=20))
    status: Mapped[PaymentStatus] = mapped_column(Enum(PaymentStatus, native_enum=False, length=20))
    problem: Mapped[str | None] = mapped_column(String(200), nullable=True)  # wrong_amount, high_risk, already_paid,
    # not_received, withdrawn, paid_online or the gateway's words
    val_id: Mapped[str | None] = mapped_column(String(50), nullable=True)  # SSLCommerz's validation id
    channel: Mapped[str | None] = mapped_column(String(50), nullable=True)  # bKash, Nagad, VISA...
    created_at: Mapped[datetime] = _ts()
    paid_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    business: Mapped[Business] = relationship(lazy="selectin")
    job: Mapped[Job | None] = relationship(back_populates="payments")

    @property
    def business_name(self) -> str:
        return self.business.name

    @property
    def job_title(self) -> str | None:
        return self.job.title if self.job else None


class AiQuoteUse(Base):
    """One AI quote draft that was made, so the plan's limit can be counted."""
    __tablename__ = "ai_quote_uses"
    id: Mapped[int] = mapped_column(primary_key=True)
    business_id: Mapped[int] = mapped_column(ForeignKey("businesses.id"), index=True)
    created_at: Mapped[datetime] = _ts()


class Notification(Base):
    """Something happened to a job this person has to do with. job_id is empty once the job is deleted."""
    __tablename__ = "notifications"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    job_id: Mapped[int | None] = mapped_column(ForeignKey("jobs.id"), nullable=True, index=True)
    kind: Mapped[NotificationKind] = mapped_column(Enum(NotificationKind, native_enum=False, length=30))
    job_title: Mapped[str] = mapped_column(String(200))
    name: Mapped[str | None] = mapped_column(String(120), nullable=True)  # the technician it is about
    created_at: Mapped[datetime] = _ts()
    read_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class CheckIn(Base):
    __tablename__ = "checkins"  # FR10
    id: Mapped[int] = mapped_column(primary_key=True)
    job_id: Mapped[int] = mapped_column(ForeignKey("jobs.id"), index=True)
    technician_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    latitude: Mapped[float] = mapped_column(Float)
    longitude: Mapped[float] = mapped_column(Float)
    created_at: Mapped[datetime] = _ts()


class TechnicianProfile(Base):
    """What a technician tells customers about themselves. The name stays on the user."""
    __tablename__ = "technician_profiles"
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), primary_key=True)
    date_of_birth: Mapped[date | None] = mapped_column(Date, nullable=True)  # shown to others only as an age
    gender: Mapped[str | None] = mapped_column(String(10), nullable=True)
    service_area: Mapped[str | None] = mapped_column(String(200), nullable=True)


class TechnicianPhoto(Base):
    """Certificates and other photos on a technician's profile."""
    __tablename__ = "technician_photos"
    id: Mapped[int] = mapped_column(primary_key=True)
    technician_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    caption: Mapped[str | None] = mapped_column(String(120), nullable=True)
    content_type: Mapped[str] = mapped_column(String(30))
    data: Mapped[bytes] = mapped_column(LargeBinary, deferred=True)
    created_at: Mapped[datetime] = _ts()


class Rating(Base):
    """The customer's rating of a completed job: one per job."""
    __tablename__ = "ratings"
    job_id: Mapped[int] = mapped_column(ForeignKey("jobs.id"), primary_key=True)
    technician_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    stars: Mapped[int] = mapped_column(Integer)
    comment: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = _ts()
