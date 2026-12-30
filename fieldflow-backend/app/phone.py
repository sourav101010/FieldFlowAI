"""Bangladeshi mobile numbers, kept in one form so that every "Call" button works."""
import re
from typing import Annotated

from pydantic import AfterValidator, Field

_DIGITS = str.maketrans("০১২৩৪৫৬৭৮৯", "0123456789")


def clean_phone(value: str) -> str:
    """'+880 1711-111111', '8801711111111' and '০১৭১১১১১১১১' all become '01711111111'."""
    number = re.sub(r"[\s().-]", "", value.translate(_DIGITS))
    number = re.sub(r"^(\+|00)?880?(?=1)", "0", number)
    if not re.fullmatch(r"01[3-9]\d{8}", number):
        raise ValueError("Not a Bangladeshi mobile number")
    return number


Phone = Annotated[str, Field(max_length=30), AfterValidator(clean_phone)]
