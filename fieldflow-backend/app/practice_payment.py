"""The payment page that is used while no SSLCommerz store is set up, so paying can be tried out and shown.

It never asks for a number, PIN or card, and no money moves. It is off in production and as soon as there is a store.
"""
from html import escape

from .models import Payment, PaymentStatus

PREFIX = "FFTEST"
WAYS = {"bkash": "bKash", "nagad": "Nagad", "dbbl": "DBBL", "visa": "Visa", "mastercard": "Mastercard"}

_PAGE = """<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>FieldFlow practice payment</title><style>
body{{margin:0;min-height:100vh;display:grid;place-items:center;background:#f3f3f3;color:#111;font:17px/1.5 system-ui,sans-serif}}
main{{box-sizing:border-box;width:min(420px,100%);padding:28px;background:#fff;border-radius:16px}}
h1{{margin:14px 0 4px;font-size:24px}}p{{margin:4px 0}}.t{{padding:10px 14px;border-radius:10px;background:#ffe9b8}}
.a{{font-size:34px;font-weight:700}}.q{{color:#555;font-size:15px;overflow-wrap:anywhere}}form{{display:grid;gap:10px;margin-top:20px}}
button{{min-height:50px;border:1px solid #111;border-radius:10px;font:600 17px system-ui,sans-serif;cursor:pointer;background:#fff;color:#111}}
button.p{{background:#111;color:#fff}}</style></head><body><main>
<p class="t"><strong>Practice payment. No real money is taken.</strong><br>পরীক্ষামূলক পেমেন্ট। আসল টাকা কাটবে না।</p>{body}</main></body></html>"""


def page(payment: Payment, app: bool) -> str:
    what = f"{payment.plan.value.title()} plan, 30 days" if payment.plan else payment.job_title or "Job"
    to = "FieldFlow" if payment.plan else payment.business_name
    way = (payment.channel or "").removeprefix("TEST ")
    facts = (f'<h1>{escape(way)}</h1><p class="a">৳{payment.amount_bdt:,.2f}</p><p>{escape(what)}</p>'
             f'<p>To / প্রাপক: <strong>{escape(to)}</strong></p><p class="q">{escape(payment.tran_id)}</p>')
    if payment.status == PaymentStatus.started:
        facts += ('<form method="post"><button class="p" name="result" value="pay">Pay / টাকা দিন</button>'
                  '<button name="result" value="cancel">Cancel / বাতিল</button></form>')
    else:
        paid = payment.status == PaymentStatus.paid
        facts += f"<h1>{'Paid / পরিশোধ হয়েছে' if paid else 'Not paid / পরিশোধ হয়নি'}</h1>"
        if app:
            facts += "<p>Close this page and go back to the app.<br>পেজটি বন্ধ করে অ্যাপে ফিরে যান।</p>"
    return _PAGE.format(body=facts)
