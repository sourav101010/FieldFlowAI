from datetime import date, datetime
from typing import Literal

from pydantic import AwareDatetime, BaseModel, ConfigDict, EmailStr, Field, computed_field, field_validator

from .models import (BidStatus, Gender, JobCategory, JobStatus, NotificationKind, PaymentMethod, PaymentStatus, Plan, QuoteStatus,
                     RequestStatus, Role)
from .phone import Phone


def _password_ok(v: str) -> str:
    # bcrypt only uses the first 72 BYTES; Bangla characters take 3 bytes each, so check bytes.
    if len(v.encode("utf-8")) > 72:
        raise ValueError("Password must be at most 72 bytes")
    return v


# ---------- auth / users ----------
class RegisterIn(BaseModel):
    email: EmailStr
    full_name: str = Field(min_length=2, max_length=120)
    password: str = Field(min_length=8, max_length=72)
    phone: Phone
    role: Role  # the kind of account that was clicked; never guessed
    business_name: str | None = None  # used when an owner registers
    is_team: bool = False  # an owner's account: a Team (technicians bid by themselves) or a Business

    @field_validator("password")
    @classmethod
    def _check_password(cls, v: str) -> str:
        return _password_ok(v)


class AcceptInviteIn(BaseModel):
    """The name and phone number may be left out when the owner has already given them."""
    token: str
    full_name: str | None = Field(default=None, min_length=2, max_length=120)
    password: str = Field(min_length=8, max_length=72)
    phone: Phone | None = None

    @field_validator("password")
    @classmethod
    def _check_password(cls, v: str) -> str:
        return _password_ok(v)


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    email: EmailStr
    full_name: str
    phone: str | None
    role: Role
    language: str
    business_id: int | None
    is_solo: bool
    is_team: bool
    works_as_technician: bool  # an owner who also does jobs
    picture_id: int | None  # shown by GET /pictures/{id}


class AdminUserOut(UserOut):
    is_active: bool


class TechnicianOut(UserOut):
    is_active: bool
    sits_out_for_owner: bool  # deactivated because the owner took their place
    has_unfinished_jobs: bool = False


class GoogleIn(BaseModel):
    credential: str = Field(max_length=4096)
    role: Role | None = None  # only sent from the sign-up page
    business_name: str | None = Field(default=None, min_length=2, max_length=120)
    is_team: bool = False
    phone: Phone | None = None  # needed when the account is created


class GoogleConfigOut(BaseModel):
    client_id: str | None  # null while Google sign-in is off
    setup: bool = False  # off, but on someone's own computer: the button then says how to turn it on


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class PasswordIn(BaseModel):
    current: str = Field(max_length=72)
    new: str = Field(min_length=8, max_length=72)

    @field_validator("new")
    @classmethod
    def _check_password(cls, v: str) -> str:
        return _password_ok(v)


class PhoneIn(BaseModel):
    phone: Phone


class WorksIn(BaseModel):
    works_as_technician: bool
    deactivate_id: int | None = None  # turning on in a full company: whose place the owner takes
    activate_id: int | None = None  # turning off: who gets the place


class LanguageIn(BaseModel):
    language: str = Field(pattern="^(bn|en)$")


# ---------- business / invites ----------
class BusinessOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    plan: Plan
    plan_expires_at: datetime | None
    plan_expired: bool
    is_solo: bool
    is_team: bool
    created_at: datetime


class PlanInfoOut(BaseModel):
    plan: Plan
    price_bdt: int
    price_with_vat_bdt: float
    vat_percent: float
    technicians: int
    jobs_per_month: int
    ai_quotes_per_month: int | None  # null: no limit
    dashboard: bool


class PlanRequestOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    business_id: int
    business_name: str
    is_solo: bool
    is_team: bool
    plan: Plan
    price_bdt: int  # before VAT
    status: RequestStatus
    created_at: datetime


class PlanUsageOut(BaseModel):
    can_bid: bool
    available_plans: list[PlanInfoOut]
    pending_request: PlanRequestOut | None
    business: BusinessOut
    technicians_used: int
    technicians_limit: int
    jobs_this_month: int
    jobs_per_month_limit: int
    ai_quotes_used: int
    ai_quotes_limit: int | None
    dashboard: bool


class TechnicianStatsOut(BaseModel):
    id: int
    full_name: str
    active_jobs: int
    completed_jobs: int
    rating_average: float | None
    rating_count: int


class DashboardOut(BaseModel):
    jobs_by_status: dict[JobStatus, int]
    earned_this_month_bdt: float
    waiting_payment: int  # finished jobs that are not paid yet
    rating_average: float | None
    rating_count: int
    technicians: list[TechnicianStatsOut]


class InviteIn(BaseModel):
    """The owner adds a technician. The technician opens the emailed link and chooses their own password."""
    email: EmailStr
    full_name: str = Field(min_length=2, max_length=120)
    phone: Phone


class JoinIn(BaseModel):
    token: str


class InviteOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    email: EmailStr
    full_name: str | None  # both are empty on invitations from before version 0.10
    phone: str | None
    created_at: datetime
    expires_at: datetime
    accepted_at: datetime | None


class InviteCreatedOut(InviteOut):
    token: str  # the code, shown ONCE; only its hash is stored
    link: str  # opens the page where the technician chooses a password
    emailed: bool


class InviteTokenIn(BaseModel):
    token: str = Field(max_length=200)


class InviteDetailsOut(BaseModel):
    """What the person who holds the code sees before choosing a password."""
    email: EmailStr
    business_name: str
    full_name: str | None
    phone: str | None
    has_account: bool  # an independent technician signs in instead


class ActiveIn(BaseModel):
    is_active: bool


class ServicesIn(BaseModel):
    """Only what is sent is changed."""
    google_client_id: str | None = Field(default=None, max_length=200)
    gemini_api_key: str | None = Field(default=None, max_length=300)
    # These three belong together.
    sslcommerz_store_id: str | None = Field(default=None, max_length=100)
    sslcommerz_store_password: str | None = Field(default=None, max_length=100)
    sslcommerz_live: bool = False  # real money


class ServicesOut(BaseModel):
    google_client_id: str | None  # not a secret
    ai_on: bool  # the key itself is never sent back
    ai_problem: str | None = None
    payment: Literal["off", "practice", "sandbox", "live"]
    store_id: str | None  # the store's password is never sent back
    payment_problem: str | None = None


class PlanIn(BaseModel):
    plan: Plan


# ---------- jobs ----------
class LocationOut(BaseModel):
    id: str
    en: str
    bn: str


class HereOut(BaseModel):
    address: str | None  # street and area; None when it couldn't be found
    location: LocationOut | None
    exact: bool  # False: only the nearest district


class JobCreateIn(BaseModel):
    title: str = Field(min_length=3, max_length=200)
    description: str = Field(min_length=1)
    address: str | None = Field(default=None, max_length=255)
    location_id: str | None = Field(default=None, max_length=60)  # from GET /locations
    category: JobCategory = JobCategory.other
    budget_bdt: float | None = Field(default=None, gt=0, le=99_999_999.99)  # what the customer hopes to pay
    # When the customer wants the work done. Customers must give it; owners don't. It carries a time zone, so 10:00 means
    # the same for everyone.
    scheduled_at: AwareDatetime | None = None
    business_id: int | None = None          # customers: one business only; leave out to ask every technician
    customer_email: EmailStr | None = None  # owners: link an existing customer account


class PhotoOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int


class RatingIn(BaseModel):
    stars: int = Field(ge=1, le=5)
    comment: str | None = Field(default=None, max_length=1000)


class RatingOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    stars: int
    comment: str | None
    created_at: datetime


# ---------- payments ----------
PayWay = Literal["bkash", "nagad", "dbbl", "visa", "mastercard"]


class PayIn(BaseModel):
    phone: Phone | None = None  # SSLCommerz needs one; kept on the account
    way: PayWay | None = None  # what the payer picked; None shows every method of the store
    app: bool = False  # the mobile app opened it, so the last page says to go back there


class PlanPayIn(PayIn):
    plan: Plan


class CashIn(BaseModel):
    amount_bdt: float | None = Field(default=None, gt=0, le=99_999_999.99)  # needed when a job has no agreed price


class PaymentStartOut(BaseModel):
    id: int
    url: str


class PaymentConfigOut(BaseModel):
    online: bool
    sandbox: bool
    practice: bool  # no store yet: our own practice page, no money moves


class PaymentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    tran_id: str
    job_id: int | None
    job_title: str | None
    plan: Plan | None
    business_name: str
    amount_bdt: float
    method: PaymentMethod
    status: PaymentStatus
    problem: str | None
    channel: str | None
    created_at: datetime
    paid_at: datetime | None


class OwedOut(BaseModel):
    business_id: int
    business_name: str
    amount_bdt: float


class JobOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    business_id: int | None
    customer_id: int | None
    technician_id: int | None
    title: str
    description: str
    address: str | None
    location: LocationOut | None
    status: JobStatus
    created_at: datetime
    category: JobCategory
    budget_bdt: float | None
    scheduled_at: datetime | None
    needs_visit_time: bool
    can_set_visit_time: bool
    agreed_price_bdt: float | None
    customer_note: str | None
    business_name: str | None
    customer_name: str | None
    customer_phone: str | None
    technician_name: str | None
    technician_phone: str | None
    owner_name: str | None  # of the Team or Business that has the job
    owner_phone: str | None
    customer_picture: int | None
    technician_picture: int | None
    owner_picture: int | None
    bid_count: int
    photos: list[PhotoOut]
    rating: RatingOut | None
    amount_due_bdt: float | None
    payment: PaymentOut | None
    open_payment: PaymentOut | None
    cash_refused: bool
    can_cancel: bool
    can_delete: bool


class VisitIn(BaseModel):
    scheduled_at: AwareDatetime  # must carry a time zone, so 10:00 means the same for everyone


class NoteIn(BaseModel):
    note: str = Field(max_length=1000)


# ---------- notifications ----------
class NotificationOut(BaseModel):
    id: int
    kind: NotificationKind
    job_id: int | None  # empty when the person can't open the job (any more)
    job_title: str
    name: str | None
    created_at: datetime
    read: bool


class NotificationListOut(BaseModel):
    unread: int
    items: list[NotificationOut]


# ---------- open jobs and bids ----------
class BidIn(BaseModel):
    price_bdt: float = Field(gt=0, le=99_999_999.99)  # column is NUMERIC(10, 2)
    message: str | None = Field(default=None, max_length=1000)
    technician_id: int | None = None  # owners: who will do the work


class BidOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    job_id: int
    technician_id: int
    technician_name: str
    technician_picture: int | None
    business_name: str | None
    price_bdt: float
    message: str | None
    status: BidStatus
    created_at: datetime


class OfferOut(BidOut):
    """A bid as the customer compares it: with the technician's track record."""
    completed_jobs: int
    rating_average: float | None
    rating_count: int


class BidWithJobOut(BidOut):
    job_title: str
    job_category: JobCategory
    job_budget_bdt: float | None
    job_open: bool
    job_cancelled: bool
    job_status: JobStatus | None  # only for an accepted bid
    visit_at: datetime | None  # while the job is open, and for an accepted bid


class SeenBidIn(BaseModel):
    """The price on the person's screen. If the bid has changed since, the answer is refused."""
    price_bdt: float | None = None


class AcceptBidIn(SeenBidIn):
    note: str | None = Field(default=None, max_length=1000)


class OpenJobOut(BaseModel):
    """What a technician sees before being chosen: no customer name or phone, no rival prices."""
    id: int
    title: str
    description: str
    address: str | None
    location: LocationOut | None
    category: JobCategory
    budget_bdt: float | None
    scheduled_at: datetime | None  # when the customer wants the work done
    created_at: datetime
    photos: list[PhotoOut]
    bid_count: int
    ignored: bool
    my_bid: BidOut | None
    team_bids: list[BidOut]  # owners: every bid of the company; technicians: colleagues' official bids


# ---------- technician profiles ----------
class ProfileIn(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    date_of_birth: date | None = None
    gender: Gender | None = None
    service_area: str | None = Field(default=None, max_length=200)


class ProfilePhotoOut(PhotoOut):
    caption: str | None


class ReviewOut(BaseModel):
    stars: int
    comment: str | None
    category: JobCategory
    created_at: datetime


class ProfileOut(BaseModel):
    id: int
    full_name: str
    picture_id: int | None
    business_name: str | None
    age: int | None
    gender: Gender | None
    service_area: str | None
    completed_jobs: int
    rating_average: float | None
    rating_count: int
    photos: list[ProfilePhotoOut]
    reviews: list[ReviewOut]


class MyProfileOut(ProfileOut):
    date_of_birth: date | None


class AssignIn(BaseModel):
    technician_id: int


class StatusIn(BaseModel):
    status: JobStatus


class CheckInIn(BaseModel):
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)


class CheckInOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    job_id: int
    technician_id: int
    latitude: float
    longitude: float
    created_at: datetime


# ---------- quotes ----------
class QuoteItemIn(BaseModel):
    description: str = Field(min_length=1, max_length=255)
    quantity: int = Field(default=1, ge=1, le=10_000)
    unit_price_bdt: float = Field(ge=0, le=99_999_999.99)  # column is NUMERIC(10, 2)


class QuoteItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    description: str
    quantity: int
    unit_price_bdt: float

    @computed_field
    @property
    def line_total_bdt(self) -> float:
        return round(self.quantity * self.unit_price_bdt, 2)


class QuoteCreateIn(BaseModel):
    items: list[QuoteItemIn] = Field(min_length=1, max_length=100)
    language: str = Field(default="bn", pattern="^(bn|en)$")


class QuoteItemsIn(BaseModel):
    items: list[QuoteItemIn] = Field(min_length=1, max_length=100)


class QuoteOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    job_id: int
    status: QuoteStatus
    language: str
    created_at: datetime
    decided_at: datetime | None
    items: list[QuoteItemOut]

    @computed_field
    @property
    def total_bdt(self) -> float:
        return round(sum(i.line_total_bdt for i in self.items), 2)


# ---------- AI ----------
class AiConfigOut(BaseModel):
    enabled: bool


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    text: str = Field(min_length=1, max_length=8000)


class ChatIn(BaseModel):
    messages: list[ChatMessage] = Field(min_length=1, max_length=30)
    language: str = Field(default="bn", pattern="^(bn|en)$")


class ChatOut(BaseModel):
    reply: str


class QuoteDraftIn(BaseModel):
    language: str = Field(default="bn", pattern="^(bn|en)$")


class QuoteDraftOut(BaseModel):
    items: list[QuoteItemIn]
