"""End-to-end tests: a real browser uses the site the way a customer and the owner do."""
import re
import uuid

from playwright.sync_api import Page, expect


def unique(prefix: str) -> str:
    return f"{prefix} {uuid.uuid4().hex[:6]}"


def admin_login(page: Page, password: str):
    page.goto("/admin.html")
    page.fill("#u", "owner")
    page.fill("#p", password)
    page.click("#login button")
    expect(page.locator("#app")).to_be_visible()


def choose_cash(page: Page):
    """The order window now offers UPI first. These older tests place a pay-at-delivery order, as before."""
    expect(page.locator("#paychoice")).to_be_visible()
    page.locator(".pc", has_text="Pay at delivery").click()
    expect(page.locator("#osub")).to_have_text("Send order request")


def set_status(page: Page, customer: str, status: str):
    """Pick a status and wait until the server has saved it (the page saves in the background)."""
    select = page.locator("#list .card", has_text=customer).get_by_label("Status")
    with page.expect_response(lambda r: r.request.method == "PATCH" and "/api/admin/orders/" in r.url) as saved:
        select.select_option(status)
    assert saved.value.ok


def test_menu_loads_from_the_database(page: Page):
    page.goto("/")
    adds = page.locator(".item .add")
    expect(adds.first).to_be_attached()
    assert adds.count() >= 30


def test_menu_cards_show_prices_labelled_as_demo(page: Page):
    """The database prices are placeholders, so in demo mode every card says so."""
    page.goto("/")
    tags = page.locator(".item .dp")
    expect(tags.first).to_contain_text("demo price")
    assert tags.count() >= 30 and all("demo price" in x and "₹" in x for x in tags.all_inner_texts())
    expect(page.locator("#demonote")).to_contain_text("orders are not real")   # the public demo says it is a demo
    page.locator("#orderbtn").dispatch_event("click")   # desktop hides this button; same handler
    expect(page.locator("#ordsmall")).to_contain_text("Demo shop")


def test_phone_sees_order_button_on_first_screen(page: Page):
    page.set_viewport_size({"width": 375, "height": 812})
    page.goto("/")
    btn = page.locator("#orderbtn")
    expect(btn).to_be_visible()
    box = btn.bounding_box()
    assert box["y"] + box["height"] <= 812 and box["x"] + box["width"] <= 375
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")      # no sideways scroll


def test_iphone_is_never_asked_for_motion_access(browser, base_url):
    # an iPhone-like touch phone that would show Safari's "Access Motion and Orientation" pop-up if asked
    ctx = browser.new_context(base_url=base_url, viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
    ctx.add_init_script("""window.__asked = 0;
      window.DeviceOrientationEvent = window.DeviceOrientationEvent || function () {};
      DeviceOrientationEvent.requestPermission = () => { window.__asked++; return Promise.resolve("granted"); };
      if (window.DeviceMotionEvent) DeviceMotionEvent.requestPermission = DeviceOrientationEvent.requestPermission;""")
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto("/")
    for _ in range(3):
        page.tap("body", position={"x": 195, "y": 600})
    page.locator("#orderbtn").tap()
    page.wait_for_timeout(500)
    assert page.evaluate("window.__asked") == 0
    assert not errors, errors
    ctx.close()


def test_plus_and_minus_buttons(page: Page):
    page.goto("/")
    card = page.locator(".item:has(.add)").nth(1)
    card.scroll_into_view_if_needed()
    add, minus = card.locator(".add"), card.locator(".minus")
    expect(add).to_have_text("+ Add")
    expect(minus).to_be_disabled()

    add.click()
    add.click()
    expect(add).to_have_text("Added ✓ ×2")
    expect(page.locator("#orderbtn")).to_have_text("Order (2)")

    minus.click()
    expect(add).to_have_text("Added ✓ ×1")
    minus.click()
    expect(add).to_have_text("+ Add")
    expect(minus).to_be_disabled()
    expect(page.locator("#orderbtn")).to_have_text("Order")


def test_closed_outlet_says_why_on_the_order_button(page: Page):
    """On a phone the outlet status is scrolled out of view, so the faded button itself gives the reason."""
    def closed(route):
        outlets = route.fetch().json()
        for o in outlets:
            o["can_order"], o["status"] = False, "Closed now · opens 11:00 AM"
        route.fulfill(json=outlets)
    page.route("**/api/outlets", closed)
    page.goto("/")
    page.locator(".item .add").first.click()
    page.locator("#orderbtn").dispatch_event("click")
    btn = page.locator("#osub")
    expect(btn).to_have_text("Closed now · opens 11:00 AM")
    expect(btn).to_be_disabled()


def test_customer_order_and_review_then_owner_approves(page: Page, context, admin_password):
    customer = unique("E2E Customer")
    reviewer = unique("E2E Reviewer")

    # 1. A customer orders two drinks.
    page.goto("/")
    add = page.locator(".item .add").first
    add.scroll_into_view_if_needed()
    add.click()
    add.click()
    page.click("#cartbar")
    page.click("#otabs [data-t=details]")
    page.fill("#oform [name=customer_name]", customer)
    page.fill("#oform [name=phone]", "98765 43210")
    page.fill("#oform [name=address]", "12 MG Road, Indiranagar")
    choose_cash(page)
    page.click("#osub")
    msg = page.locator("#omsg")
    expect(msg).to_contain_text("received")
    order_no = re.search(r"#(\d+)", msg.inner_text()).group(1)

    # 2. The same customer leaves a review. It must NOT be public yet.
    page.keyboard.press("Escape")
    page.fill("#rform [name=author]", reviewer)
    page.fill("#rform [name=text]", "Lovely matcha, the cloud latte was perfect.")
    page.click("#rform button[type=submit]")
    expect(page.locator("#rmsg")).to_contain_text("Thank you")
    page.reload()
    page.wait_for_load_state("networkidle")
    expect(page.locator("#rgrid")).not_to_contain_text(reviewer)

    # 3. The owner logs in, sees the order and approves the review.
    owner = context.new_page()
    admin_login(owner, admin_password)
    expect(owner.locator("#list .card", has_text=customer).filter(has_text=f"#{order_no}")).to_have_count(1)
    owner.click("#tabs button[data-t=reviews]")
    card = owner.locator("#list .card", has_text=reviewer)
    expect(card).to_contain_text("Waiting")
    card.get_by_role("button", name="Approve").click()
    expect(card).to_contain_text("Approved")

    # 4. Now the review shows on the public page.
    page.goto("/")
    expect(page.locator("#rgrid")).to_contain_text(reviewer)


def test_owner_can_change_an_order_status(page: Page, admin_password):
    customer = unique("E2E Status")
    page.goto("/")
    add = page.locator(".item .add").first
    add.scroll_into_view_if_needed()
    add.click()
    page.click("#cartbar")
    page.click("#otabs [data-t=details]")
    page.fill("#oform [name=customer_name]", customer)
    page.fill("#oform [name=phone]", "98765 43210")
    page.fill("#oform [name=address]", "12 MG Road, Indiranagar")
    choose_cash(page)
    page.click("#osub")
    expect(page.locator("#omsg")).to_contain_text("received")

    admin_login(page, admin_password)
    set_status(page, customer, "confirmed")
    page.reload()
    expect(page.locator("#list .card", has_text=customer).get_by_label("Status")).to_have_value("confirmed")


def test_wrong_admin_password_is_refused(page: Page):
    page.goto("/admin.html")
    page.fill("#u", "owner")
    page.fill("#p", "not-the-password")
    page.click("#login button")
    expect(page.locator("#lerr")).to_contain_text("Wrong username or password")
    expect(page.locator("#app")).to_be_hidden()


def test_owner_sign_in_eye_retry_log_out_and_back_in(page: Page, admin_password):
    """The sign-in's small moments, old page and Next.js alike: eye, wrong password, open, log out, sign in again."""
    page.goto("/admin.html")
    expect(page.locator("#gh")).to_contain_text(re.compile(r"^(Still up|Good (morning|afternoon|evening|night)), owner$"))
    expect(page.locator("#gtip")).to_contain_text("💡")
    page.fill("#p", "secret")
    page.click("#eye")
    expect(page.locator("#p")).to_have_attribute("type", "text")
    expect(page.locator("#eye")).to_have_attribute("aria-pressed", "true")
    page.click("#eye")
    expect(page.locator("#p")).to_have_attribute("type", "password")
    page.fill("#u", "owner")
    page.click("#login button")
    expect(page.locator("#lerr")).to_contain_text("Wrong username or password")
    expect(page.locator("#lbt")).to_have_text("Open the shop")
    page.fill("#p", admin_password)
    page.click("#login button")
    expect(page.locator("#app")).to_be_visible()
    expect(page.locator("#gate")).to_be_hidden()
    page.click("#out")
    expect(page.locator("#gate")).to_be_visible()
    expect(page.locator("#gh")).to_contain_text("owner")              # the greeting is back, not "We are open!"
    expect(page.locator("#login button")).to_be_enabled()
    page.fill("#u", "owner")
    page.fill("#p", admin_password)
    page.click("#login button")
    expect(page.locator("#app")).to_be_visible()


def test_admin_api_needs_a_login(page: Page):
    for path in ("/api/admin/orders", "/api/admin/reviews", "/api/admin/menu"):
        assert page.request.get(path).status == 401


def test_bad_phone_gets_a_friendly_message(page: Page):
    page.goto("/")
    add = page.locator(".item .add").first
    add.scroll_into_view_if_needed()
    add.click()
    page.click("#cartbar")
    page.click("#otabs [data-t=details]")
    page.fill("#oform [name=customer_name]", "E2E Bad Phone")
    page.fill("#oform [name=phone]", "123")
    page.fill("#oform [name=address]", "12 MG Road, Indiranagar")
    page.click("#osub")
    expect(page.locator("#omsg")).to_contain_text("valid 10 digit mobile number")


def test_bot_review_with_filled_trap_field_is_not_stored(page: Page, admin_password):
    spammer = unique("E2E Bot")
    r = page.request.post("/api/reviews", data={
        "author": spammer, "rating": 5, "text": "Buy cheap watches now", "website": "http://spam.example"})
    assert r.status == 202  # the bot is told "ok"
    token = page.request.post("/api/admin/login", data={"username": "owner", "password": admin_password}).json()["access_token"]
    reviews = page.request.get("/api/admin/reviews", headers={"Authorization": f"Bearer {token}"}).json()
    assert spammer not in [x["author"] for x in reviews]


def test_reload_while_signed_in_never_shows_the_sign_in(page: Page, admin_password):
    admin_login(page, admin_password)
    # before the page's own code runs (here: never, its scripts are blocked), the gate must already be hidden
    page.route("**/_next/static/**/*.js", lambda r: r.abort())
    page.reload(wait_until="domcontentloaded")
    expect(page.locator("#gate")).to_be_hidden()
    page.unroute("**/_next/static/**/*.js")
    page.reload()
    expect(page.locator("#app")).to_be_visible()
    page.click("#out")   # signed out: the gate is back, on screen
    expect(page.locator("#gate")).to_be_visible()


def test_owner_deletes_a_review(page: Page, admin_password):
    author = unique("E2E Deleted")
    r = page.request.post("/api/reviews", data={"author": author, "rating": 3, "text": "Please delete me"})
    assert r.status == 202
    admin_login(page, admin_password)
    page.click("#tabs button[data-t=reviews]")
    card = page.locator("#list .card", has_text=author)
    expect(card).to_contain_text("Waiting")
    expect(card.locator(".av")).to_have_text("E")
    expect(card.locator(".stars")).to_have_attribute("aria-label", "3 out of 5")
    expect(card.locator(".stars s")).to_have_text("★★")
    page.once("dialog", lambda d: d.accept())
    card.get_by_role("button", name="Delete").click()
    expect(card).to_have_count(0)
    page.reload()  # gone from the server too, not only from the page
    expect(page.locator("#app")).to_be_visible()
    page.click("#tabs button[data-t=reviews]")
    expect(page.locator("#list .card").first).to_be_visible()
    expect(page.locator("#list .card", has_text=author)).to_have_count(0)


def test_owner_edits_an_outlet(page: Page, admin_password):
    token = page.request.post("/api/admin/login", data={"username": "owner", "password": admin_password}).json()["access_token"]
    hdr = {"Authorization": f"Bearer {token}"}
    get = lambda: page.request.get("/api/admin/outlets", headers=hdr).json()[0]
    before = get()
    item = page.request.get("/api/admin/menu", headers=hdr).json()[0]
    try:
        admin_login(page, admin_password)
        page.click("#tabs button[data-t=outlets]")
        card = page.locator("#list .card").first
        expect(card).to_contain_text(before["name"])
        expect(card.get_by_label("Opens")).to_have_value(before["opens"])

        # a switch saves at once
        with page.expect_response(lambda r: r.request.method == "PATCH" and "/api/admin/outlets/" in r.url):
            card.get_by_label("Taking orders").uncheck()
        assert get()["accepting_orders"] is False

        # hours and phone save with the button; a bad phone shows the error line
        card.get_by_label("Outlet phone").fill("123")
        card.get_by_role("button", name="Save hours and phone").click()
        expect(page.locator("#err")).not_to_be_empty()
        card.get_by_label("Opens").fill("09:30")
        card.get_by_label("Outlet phone").fill("9876543210")
        with page.expect_response(lambda r: r.request.method == "PATCH" and r.ok):
            card.get_by_role("button", name="Save hours and phone").click()
        expect(page.locator("#err")).to_be_empty()
        after = get()
        assert (after["opens"], after["phone"]) == ("09:30", "9876543210")

        # sold out at this outlet: the count follows the server
        count = len(before["sold_out"])
        card.locator("summary").click()
        expect(card.locator("summary")).to_have_text(f"Sold out at this outlet ({count})")
        card.locator("details label", has_text=item["name"]).first.locator("input").click()
        expect(card.locator("summary")).to_have_text(f"Sold out at this outlet ({count + 1})")
        assert item["id"] in get()["sold_out"]

        # it is all still there after a reload
        page.reload()
        expect(page.locator("#app")).to_be_visible()
        page.click("#tabs button[data-t=outlets]")
        card = page.locator("#list .card").first
        expect(card.get_by_label("Opens")).to_have_value("09:30")
        expect(card.get_by_label("Taking orders")).not_to_be_checked()
    finally:   # other tests order from these outlets: put everything back
        page.request.patch(f"/api/admin/outlets/{before['id']}", headers=hdr, data={
            k: before[k] for k in ("accepting_orders", "coming_soon", "opens", "closes", "phone")})
        page.request.put(f"/api/admin/outlets/{before['id']}/sold-out/{item['id']}", headers=hdr,
                         data={"sold_out": item["id"] in before["sold_out"]})
    restored = get()
    assert all(restored[k] == before[k] for k in ("accepting_orders", "opens", "closes", "phone", "sold_out"))


def place_order(page: Page, name: str, phone: str) -> str:
    """Order one drink through the page and return the order number shown to the customer."""
    page.goto("/")
    add = page.locator(".item .add").first
    add.scroll_into_view_if_needed()
    add.click()
    page.click("#cartbar")
    page.click("#otabs [data-t=details]")
    page.fill("#oform [name=customer_name]", name)
    page.fill("#oform [name=phone]", phone)
    page.fill("#oform [name=address]", "12 MG Road, Indiranagar")
    choose_cash(page)
    page.click("#osub")
    msg = page.locator("#omsg")
    expect(msg).to_contain_text("received")
    return re.search(r"#(\d+)", msg.inner_text()).group(1)


def test_customer_tracks_an_order_and_sees_the_owner_change_it(page: Page, context, admin_password):
    customer = unique("E2E Tracker")
    order_no = place_order(page, customer, "98111 11111")

    # The order message offers a shortcut with the details already filled in.
    page.click("#trackthis")
    expect(page.locator("#trk")).to_be_visible()
    expect(page.locator("#tform [name=order_id]")).to_have_value(order_no)
    page.click("#tsub")
    expect(page.locator("#tstat")).to_contain_text(f"Order #{order_no}")
    expect(page.locator("#tstat")).to_contain_text("LATCHA will call you to confirm")
    expect(page.locator(".tstep li.on")).to_have_count(1)  # only "Received" so far
    assert customer not in page.locator("#trk").inner_text()  # name is private
    assert "MG Road" not in page.locator("#trk").inner_text()  # address is private

    # The owner confirms the order.
    owner = context.new_page()
    admin_login(owner, admin_password)
    set_status(owner, customer, "confirmed")
    owner.reload()
    expect(owner.locator("#list .card", has_text=customer).get_by_label("Status")).to_have_value("confirmed")

    # The customer checks again and sees the new status.
    page.click("#tsub")
    expect(page.locator("#tstat")).to_contain_text("Confirmed")
    expect(page.locator(".tstep li.on")).to_have_count(2)

    set_status(owner, customer, "cancelled")
    owner.reload()
    page.click("#tsub")
    expect(page.locator("#tstat")).to_contain_text("cancelled")
    expect(page.locator(".tstep")).to_have_count(0)


def test_tracking_from_the_footer_needs_the_right_phone(page: Page):
    order_no = place_order(page, unique("E2E Private"), "98222 22222")
    page.keyboard.press("Escape")

    page.click("#trackbtn")
    page.fill("#tform [name=order_id]", f"#{order_no}")  # a leading # is fine
    page.fill("#tform [name=phone]", "98333 33333")      # someone else's number
    page.click("#tsub")
    expect(page.locator("#tmsg")).to_contain_text("could not find that order")
    expect(page.locator("#tres")).to_be_hidden()

    page.fill("#tform [name=phone]", "+91 98222 22222")
    page.click("#tsub")
    expect(page.locator("#tstat")).to_contain_text(f"Order #{order_no}")
    expect(page.locator("#tmsg")).to_have_text("")

    page.keyboard.press("Escape")
    expect(page.locator("#trk")).to_be_hidden()


def test_tracking_rejects_a_bad_order_number(page: Page):
    page.goto("/")
    page.click("#trackbtn")
    page.fill("#tform [name=order_id]", "abc")
    page.fill("#tform [name=phone]", "98222 22222")
    page.click("#tsub")
    expect(page.locator("#tmsg")).to_contain_text("Enter your order number")


def fill_order(page: Page, name: str, phone: str):
    page.goto("/")
    add = page.locator(".item .add").first
    add.scroll_into_view_if_needed()
    add.click()
    page.click("#cartbar")
    page.click("#otabs [data-t=details]")
    page.fill("#oform [name=customer_name]", name)
    page.fill("#oform [name=phone]", phone)
    page.fill("#oform [name=address]", "12 MG Road, Indiranagar")
    expect(page.locator("#paychoice")).to_be_visible()


def test_demo_upi_payment_is_labelled_demo_for_customer_and_owner(page: Page, context, admin_password):
    name = unique("E2E Payer")
    fill_order(page, name, "98765 43211")
    expect(page.locator("#osub")).to_contain_text("with UPI")       # UPI is the default choice
    page.click("#osub")
    box = page.locator("#paybox")
    expect(box).to_be_visible()
    expect(page.locator("#pbtag")).to_contain_text("Demo payment")
    amount = page.locator("#pbamt").inner_text()
    assert amount.startswith("₹") and int(amount[1:]) > 0
    page.click("#pbpay")
    expect(page.locator(".pbtick")).to_be_visible(timeout=8000)
    expect(page.locator("#pbtag")).to_contain_text("no real money moved")
    expect(page.locator("#pbsub")).to_contain_text("pay LATCHA at delivery")
    order_no = re.search(r"#(\d+)", page.locator("#pbsub").inner_text()).group(1)

    owner = context.new_page()
    admin_login(owner, admin_password)
    card = owner.locator("#list .card", has_text=name).filter(has_text=f"#{order_no}")
    expect(card).to_contain_text(f"{amount} · UPI · DEMO – no money received")


def test_unpaid_upi_order_can_be_paid_later_from_tracking(page: Page):
    name = unique("E2E Later")
    fill_order(page, name, "98765 43212")
    page.click("#osub")
    expect(page.locator("#paybox")).to_be_visible()
    order_no = re.search(r"#(\d+)", page.locator("#pbsub").inner_text()).group(1)
    page.click("#pbcancel")                                          # "Not now"
    expect(page.locator("#ord")).to_be_hidden()

    page.click("#trackbtn")
    page.fill("#tform [name=order_id]", order_no)
    page.fill("#tform [name=phone]", "98765 43212")
    page.click("#tsub")
    expect(page.locator("#tres")).to_contain_text("Payment pending")
    page.click("#paynow")
    expect(page.locator("#paybox")).to_be_visible()
    page.click("#pbpay")
    expect(page.locator(".pbtick")).to_be_visible(timeout=8000)

    page.click("#pbmsg .chip")                                       # Track this order
    page.click("#tsub")
    expect(page.locator("#tres")).to_contain_text("Demo payment · no money received")
    expect(page.locator("#paynow")).to_have_count(0)


def test_owner_can_mark_a_cash_order_as_paid(page: Page, context, admin_password):
    name = unique("E2E Cash")
    fill_order(page, name, "98765 43213")
    choose_cash(page)
    page.click("#osub")
    expect(page.locator("#omsg")).to_contain_text("received")
    owner = context.new_page()
    admin_login(owner, admin_password)
    card = owner.locator("#list .card", has_text=name)
    expect(card).to_contain_text("Pay at delivery")
    card.get_by_role("button", name="Mark as paid").click()
    expect(card).to_contain_text("Paid")


def api_order(page: Page, name: str, phone: str):
    """Place an order straight through the API (like a customer on another phone)."""
    r = page.request.post("/api/orders", data={"customer_name": name, "phone": phone, "address": "12 MG Road, Indiranagar",
                                                 "outlet": "jp-nagar", "lines": [{"item_id": 1, "quantity": 1}]})
    assert r.ok, r.text()
    return r.json()["id"]


def test_owner_screen_shows_a_new_order_by_itself_and_moves_it_along(page: Page, context, admin_password):
    owner = context.new_page()
    admin_login(owner, admin_password)
    name = unique("E2E Live")
    order_no = api_order(page, name, "98765 43214")
    owner.locator("#flash").wait_for(state="visible", timeout=25000)       # arrives without pressing anything
    expect(owner.locator("#flash")).to_contain_text(f"#{order_no}")
    card = owner.locator("#list .card", has_text=name)
    expect(card).to_be_visible()
    expect(owner).to_have_title(re.compile(r"^\(\d+\) LATCHA Owner"))

    card.get_by_role("button", name="Confirm order").click()
    card = owner.locator("#list .card", has_text=name)
    expect(card.get_by_role("button", name="Mark delivered")).to_be_visible()
    card.get_by_role("button", name="Mark delivered").click()
    expect(owner.locator("#list .card", has_text=name)).to_have_count(0)    # finished orders leave the Active list
    owner.locator("#chips button", has_text="Delivered").click()
    expect(owner.locator("#list .card", has_text=name)).to_be_visible()


def test_owner_can_cancel_an_order_after_confirming_the_question(page: Page, context, admin_password):
    owner = context.new_page()
    admin_login(owner, admin_password)
    name = unique("E2E Cancel")
    api_order(page, name, "98765 43215")
    owner.reload()
    owner.once("dialog", lambda d: d.accept())
    owner.locator("#list .card", has_text=name).get_by_role("button", name="Cancel order").click()
    expect(owner.locator("#list .card", has_text=name)).to_have_count(0)
    owner.locator("#chips button", has_text="Cancelled").click()
    expect(owner.locator("#list .card", has_text=name)).to_be_visible()


def test_owner_edits_a_dish_and_customers_see_the_change(page: Page, context, admin_password):
    owner = context.new_page()
    admin_login(owner, admin_password)
    owner.click("#tabs button[data-t=menu]")
    card = owner.locator("#list .card", has_text="Honey Iced Matcha Latte")
    expect(card).to_be_visible()                      # the menu has loaded
    owner.fill("#msearch", "Honey Iced")
    expect(owner.locator("#list .card:visible")).to_have_count(1)   # the search box hides the other dishes
    card.locator("summary").click()
    card.get_by_label("Calories").fill("180")
    card.get_by_label("Description").fill("Sweetened with local honey, edited by the owner")
    with owner.expect_response(lambda r: r.request.method == "PATCH" and "/api/admin/menu/" in r.url) as saved:
        card.get_by_role("button", name="Save details").click()
    assert saved.value.ok
    expect(card).to_contain_text("180 kcal")
    items = page.request.get("/api/menu").json()
    honey = [i for i in items if i["name"] == "Honey Iced Matcha Latte"][0]
    assert honey["calories"] == 180 and "edited by the owner" in honey["description"], (honey, saved.value.request.post_data, saved.value.json())


def test_owner_menu_groups_switches_and_price(page: Page, admin_password):
    hdr = owner_token(page, admin_password)
    items = page.request.get("/api/admin/menu", headers=hdr).json()
    dish = next(i for i in items if i["category"] == "cloud")
    try:
        admin_login(page, admin_password)
        page.click("#tabs button[data-t=menu]")
        card = page.locator("#list .card", has_text=dish["name"])
        expect(card).to_be_visible()

        # group chips: All first, then each group in menu order
        chips = page.locator("#mcats button")
        expect(chips.first).to_have_text("All")
        expect(chips.first).to_have_class("on")
        chips.filter(has_text="Cloud").click()
        expect(page.locator("#list .card:visible")).to_have_count(sum(i["category"] == "cloud" for i in items))
        expect(page.locator("#list .card:visible .cat.cloud")).to_have_count(sum(i["category"] == "cloud" for i in items))
        chips.first.click()
        expect(page.locator("#list .card:visible")).to_have_count(len(items))

        # switches save at once
        with page.expect_response(lambda r: r.request.method == "PATCH" and r.ok):
            card.get_by_label("On the menu").uncheck()
        with page.expect_response(lambda r: r.request.method == "PATCH" and r.ok):
            card.get_by_label("Best seller").click()
        now = next(i for i in page.request.get("/api/admin/menu", headers=hdr).json() if i["id"] == dish["id"])
        assert now["available"] is False and now["best_seller"] is (not dish["best_seller"])

        # the price saves when the box is left, not on every key
        price = card.get_by_label("Price in rupees")
        with page.expect_response(lambda r: r.request.method == "PATCH" and r.ok) as saved:
            price.fill("275")
            price.press("Tab")
        assert saved.value.request.post_data_json == {"price": 275}

        # coming back: the search box is empty and every dish shows again
        page.fill("#msearch", "no such dish")
        expect(page.locator("#list .card:visible")).to_have_count(0)
        page.click("#tabs button[data-t=reviews]")
        page.click("#tabs button[data-t=menu]")
        expect(page.locator("#msearch")).to_have_value("")
        expect(page.locator("#list .card:visible")).to_have_count(len(items))
        expect(page.locator("#list .card", has_text=dish["name"]).get_by_label("Price in rupees")).to_have_value("275")
    finally:   # other tests order this menu: put the dish back
        page.request.patch(f"/api/admin/menu/{dish['id']}", headers=hdr, data={
            k: dish[k] for k in ("available", "best_seller", "price")})
    back = next(i for i in page.request.get("/api/admin/menu", headers=hdr).json() if i["id"] == dish["id"])
    assert all(back[k] == dish[k] for k in ("available", "best_seller", "price"))


# ---------- Latcha Fam ----------

def owner_token(page: Page, password: str) -> dict:
    r = page.request.post("/api/admin/login", data={"username": "owner", "password": password})
    assert r.ok
    return {"Authorization": "Bearer " + r.json()["access_token"]}


def deliver_sips(page: Page, password: str, phone: str, drinks: int):
    """Order `drinks` drinks on this number and mark the order Delivered, like the owner would."""
    hdr = owner_token(page, password)
    r = page.request.post("/api/orders", data={"customer_name": "Fam E2E", "phone": phone, "address": "12 MG Road, Indiranagar",
                                                 "outlet": "jp-nagar", "lines": [{"item_id": 1, "quantity": drinks}]})
    assert r.ok, r.text()
    oid = r.json()["id"]
    ok = page.request.patch(f"/api/admin/orders/{oid}", data={"status": "delivered"}, headers=hdr)
    assert ok.ok, ok.text()
    return oid


def test_fam_card_from_the_footer_shows_sips(page: Page, admin_password):
    phone = "98765 4" + str(uuid.uuid4().int)[:4]
    deliver_sips(page, admin_password, phone, 3)
    page.goto("/")
    page.click("#fambtn")
    expect(page.locator("#famwin")).to_be_visible()
    page.fill("#fform [name=phone]", phone)
    page.click("#famsub")
    expect(page.locator("#fres")).to_be_visible()
    expect(page.locator("#fres")).to_contain_text("3")
    expect(page.locator("#fres .pearl.on")).to_have_count(3)


def test_free_drink_is_used_in_the_order_window_and_order_costs_nothing(page: Page, admin_password):
    phone = "98765 5" + str(uuid.uuid4().int)[:4]
    deliver_sips(page, admin_password, phone, 8)                     # 8 sips = 1 free drink
    fill_order(page, unique("E2E Fam"), phone)
    expect(page.locator("#famstrip")).to_be_visible(timeout=8000)
    expect(page.locator("#famuselab")).to_be_visible()
    page.locator("#famuselab").click()
    expect(page.locator("#osub")).to_contain_text("free order")      # one cheap drink in the cart is fully covered
    page.click("#osub")
    expect(page.locator("#omsg")).to_contain_text("received", timeout=8000)
    card = page.request.post("/api/fam/card", data={"phone": phone}).json()
    assert card["rewards_available"] == 0 and card["rewards_used"] == 1


def test_owner_sees_fam_members_and_the_free_drink_badge(page: Page, context, admin_password):
    phone = "98765 6" + str(uuid.uuid4().int)[:4]
    deliver_sips(page, admin_password, phone, 8)
    owner = context.new_page()
    admin_login(owner, admin_password)
    owner.click("#tabs button[data-t=fam]")
    row = owner.locator("#list .card", has_text=phone.replace(" ", ""))
    expect(row).to_be_visible()
    expect(row).to_contain_text("1 free drink ready")


# ---------- Find my matcha quiz ----------

def take_quiz(page: Page, *answers: str):
    page.goto("/")
    page.locator("#menu").scroll_into_view_if_needed()
    page.click("#quizbtn")
    expect(page.locator("#quizwin")).to_be_visible()
    for a in answers:
        page.locator("#quizbody .qopt", has_text=a).first.click()


def test_quiz_recommends_a_fruity_light_iced_latte_and_adds_it(page: Page):
    take_quiz(page, "Iced latte", "Fruity", "Barely sweet", "Keep it light")
    top = page.locator("#quizbody .qwin")
    expect(top).to_be_visible()
    expect(top.locator(".qname")).to_have_text("Strawberry")          # fruity, low sweetness, 146 kcal, best seller
    expect(top).to_contain_text("Iced latte")
    expect(top).to_contain_text("kcal")
    expect(page.locator("#quizbody .qrun")).to_have_count(2)         # two more ideas
    top.get_by_role("button", name="+ Add").click()
    expect(top.get_by_role("button", name="Added ✓ ×1")).to_be_visible()
    expect(page.locator("#orderbtn")).to_have_text("Order (1)")
    top.get_by_role("button", name="Open my order").click()
    expect(page.locator("#quizwin")).to_be_hidden()
    expect(page.locator("#ord")).to_be_visible()
    expect(page.locator("#ordlist")).to_contain_text("Strawberry")


def test_quiz_soft_serve_and_pure_matcha(page: Page):
    take_quiz(page, "Soft serve", "Pure matcha", "Balanced", "No preference")
    expect(page.locator("#quizbody .qname")).to_have_text("Uji Matcha")
    expect(page.locator("#quizbody .qfacts")).to_contain_text("Soft serve")


def test_quiz_back_retake_and_escape(page: Page):
    page.goto("/")
    page.locator("#menu").scroll_into_view_if_needed()
    page.click("#quizbtn")
    page.locator("#quizbody .qopt", has_text="Float").click()
    expect(page.locator("#quizbody .qq")).to_have_text("Which flavour sounds good?")
    page.click("#quizbody .qback")
    expect(page.locator("#quizbody .qq")).to_have_text("What are you in the mood for?")
    for a in ("Float", "Fruity", "Sweet tooth", "No preference"):
        page.locator("#quizbody .qopt", has_text=a).first.click()
    expect(page.locator("#quizbody .qname")).to_contain_text("Strawberry Crush Float")
    page.get_by_role("button", name="Take the quiz again").click()
    expect(page.locator("#quizbody .qq")).to_have_text("What are you in the mood for?")
    page.keyboard.press("Escape")
    expect(page.locator("#quizwin")).to_be_hidden()
    expect(page.locator("body")).not_to_have_class(re.compile("ordopen"))


def test_quiz_skips_a_dish_that_is_sold_out_at_the_chosen_outlet(page: Page, admin_password):
    hdr = owner_token(page, admin_password)
    outlets = page.request.get("/api/admin/outlets", headers=hdr).json()
    open_one = next(o for o in outlets if not o["coming_soon"])
    menu = page.request.get("/api/menu").json()
    straw = next(i for i in menu if i["name"] == "Strawberry" and i["category"] == "classic")
    set_it = lambda flag: page.request.put(f"/api/admin/outlets/{open_one['id']}/sold-out/{straw['id']}", data={"sold_out": flag}, headers=hdr)
    assert set_it(True).ok
    try:
        page.goto("/")
        page.evaluate("localStorage.setItem('latcha_outlet', %r)" % open_one["slug"])
        take_quiz(page, "Iced latte", "Fruity", "Barely sweet", "Keep it light")
        expect(page.locator("#quizbody .qname")).not_to_have_text("Strawberry")
        expect(page.locator("#quizbody .qname")).to_have_text("Raspberry")
    finally:
        set_it(False)


# ---------- Owner dashboard ----------

def dash_api(page: Page, hdr: dict, days: int = 7) -> dict:
    r = page.request.get(f"/api/admin/dashboard?days={days}", headers=hdr)
    assert r.ok, r.text()
    return r.json()


def test_dashboard_counts_a_new_order_and_the_owner_can_switch_period(page: Page, context, admin_password):
    hdr = owner_token(page, admin_password)
    before = dash_api(page, hdr)["head"]
    phone = "98765 7" + str(uuid.uuid4().int)[:4]
    r = page.request.post("/api/orders", data={"customer_name": unique("E2E Dash"), "phone": phone, "address": "12 MG Road, Indiranagar",
                                                 "outlet": "jp-nagar", "lines": [{"item_id": 1, "quantity": 2}]})
    assert r.ok, r.text()
    after = dash_api(page, hdr)["head"]
    assert after["orders"] == before["orders"] + 1
    assert after["sales"] == before["sales"] + 2 * 249                       # 2 cups at the placeholder price

    owner = context.new_page()
    admin_login(owner, admin_password)
    owner.click("#tabs button[data-t=dash]")
    expect(owner.locator(".stat", has_text="Sales")).to_be_visible()
    expect(owner.locator(".stat", has_text="Orders")).to_contain_text(str(after["orders"]))
    expect(owner.locator(".dbars").first.locator("i")).to_have_count(7)
    expect(owner.locator("#list .card", has_text="Top dishes")).to_be_visible()
    owner.locator("[data-d='30']").click()
    expect(owner.locator(".dbars").first.locator("i")).to_have_count(30)
    owner.locator("[data-m='orders']").click()
    expect(owner.locator("[data-m='orders']")).to_have_class(re.compile("on"))
    expect(owner.locator("#list .card", has_text="How people pay")).to_be_visible()


def test_dashboard_keeps_the_chosen_period_between_tabs(page: Page, admin_password):
    admin_login(page, admin_password)
    page.click("#tabs button[data-t=dash]")
    page.locator("[data-d='90']").click()
    expect(page.locator(".dbars").first.locator("i")).to_have_count(90)
    page.locator("[data-m='orders']").click()
    page.click("#tabs button[data-t=reviews]")
    expect(page.locator(".dbars")).to_have_count(0)
    page.click("#tabs button[data-t=dash]")
    expect(page.locator("[data-d='90']")).to_have_attribute("aria-pressed", "true")
    expect(page.locator("[data-d='7']")).to_have_attribute("aria-pressed", "false")
    expect(page.locator("[data-m='orders']")).to_have_class(re.compile("on"))
    expect(page.locator(".dbars").first.locator("i")).to_have_count(90)
    expect(page.locator(".dnote")).to_contain_text("Collected is only what is marked Paid")
    expect(page.locator(".dh .hic svg path").first).to_be_attached()   # the icons came across


def test_dashboard_leaves_cancelled_orders_out(page: Page, admin_password):
    hdr = owner_token(page, admin_password)
    phone = "98765 8" + str(uuid.uuid4().int)[:4]
    r = page.request.post("/api/orders", data={"customer_name": "Dash Cancel", "phone": phone, "address": "12 MG Road, Indiranagar",
                                                 "outlet": "jp-nagar", "lines": [{"item_id": 1, "quantity": 1}]})
    oid = r.json()["id"]
    live = dash_api(page, hdr)["head"]
    assert page.request.patch(f"/api/admin/orders/{oid}", data={"status": "cancelled"}, headers=hdr).ok
    gone = dash_api(page, hdr)["head"]
    assert gone["orders"] == live["orders"] - 1 and gone["sales"] == live["sales"] - 249 and gone["cancelled"] == live["cancelled"] + 1


# ---------- Latcha Club: accounts and points ----------
def test_customer_signs_up_earns_points_and_spends_them_at_checkout(page: Page, admin_password):
    phone = "98765 6" + str(uuid.uuid4().int)[:4]
    name = unique("Club Member")
    page.goto("/")
    page.click("#acctbtn")
    page.click(".otabs.lp [data-t=up]")
    page.fill("#acform [name=name]", name)
    page.fill("#acform [name=phone]", phone)
    page.fill("#acform [name=password]", "secret1")
    page.click(".lp-eye")
    expect(page.locator("#acform [name=password]")).to_have_attribute("type", "text")   # the eye shows the password
    page.click("#acsub2")
    expect(page.locator("#acctbtn")).to_contain_text("60")                                # 50 welcome + 10 first visit
    expect(page.locator(".lp-big")).to_contain_text("60")
    expect(page.locator("#acbody")).to_contain_text("Daily visit")
    page.click("#acx")

    # the owner tops the account up to exactly 500 points (it is worth Rs 50)
    login = page.request.post("/api/admin/login", data={"username": "owner", "password": admin_password})
    head = {"Authorization": "Bearer " + login.json()["access_token"]}
    cid = next(c["id"] for c in page.request.get("/api/admin/customers", headers=head).json() if c["phone"] == phone.replace(" ", ""))
    assert page.request.post(f"/api/admin/customers/{cid}/adjust", headers=head, data={"delta": 440, "note": "test"}).ok
    page.reload()
    expect(page.locator("#acctbtn")).to_contain_text("500")                               # still signed in after a reload

    add = page.locator(".item .add").first
    add.scroll_into_view_if_needed()
    add.click()
    add.click()
    page.click("#cartbar")
    page.click("#otabs [data-t=details]")
    expect(page.locator("#oform [name=phone]")).to_have_value(phone.replace(" ", ""))    # filled from the account
    expect(page.locator("#ptsuselab")).to_be_visible()
    page.locator("#ptsuselab").click()
    expect(page.locator("#osum")).to_contain_text("points −₹50")
    page.fill("#oform [name=address]", "12 MG Road, Indiranagar")
    choose_cash(page)
    page.click("#osub")
    expect(page.locator("#omsg")).to_contain_text("You saved ₹50")
    expect(page.locator("#acctbtn")).to_contain_text("0")
    page.click("#ordx")
    page.click("#acctbtn")
    page.click(".otabs.lp [data-t=ord]")
    expect(page.locator("#acbody")).to_contain_text("points −₹50")                        # the order is in the account's activity


def test_signing_in_with_a_wrong_password_is_refused(page: Page):
    page.goto("/")
    page.click("#acctbtn")
    page.fill("#acform [name=phone]", "98765 43211")
    page.fill("#acform [name=password]", "not-a-real-one")
    page.click("#acsub2")
    expect(page.locator("#acmsg")).to_contain_text("Wrong mobile number or password")
    expect(page.locator("#acctbtn")).to_contain_text("Sign in")


def test_owner_loyalty_switch_preview_search_and_points(page: Page, admin_password):
    name, phone = unique("E2E Club"), "98765 5" + str(uuid.uuid4().int)[:4]
    r = page.request.post("/api/customers/register", data={"name": name, "phone": phone, "password": "club-pass-123"})
    assert r.ok, r.text()
    admin_login(page, admin_password)
    page.click("#tabs button[data-t=fam]")
    card = page.locator(".lyr")
    expect(card).to_be_visible()

    # the preview line follows the boxes as you type
    page.get_by_label("Points needed").fill("300")
    page.get_by_label("Points per visit day").fill("20")
    expect(card.locator(".lyprev")).to_contain_text("300 points = ₹")
    expect(card.locator(".lyprev")).to_contain_text("in about 15 days")
    page.get_by_label("Points per visit day").fill("0")
    expect(card.locator(".lyprev")).to_contain_text("never (visit points are 0)")

    # the switch saves at once (and goes back on)
    switch = card.locator(".lysw input")
    with page.expect_response(lambda r: r.request.method == "PATCH" and r.ok):
        switch.uncheck()
    expect(card).to_contain_text("Points are paused ✓")
    assert page.request.get("/api/loyalty").json()["enabled"] is False
    with page.expect_response(lambda r: r.request.method == "PATCH" and r.ok):
        switch.check()
    expect(card).to_contain_text("Points are on ✓")
    assert page.request.get("/api/loyalty").json()["enabled"] is True

    # search finds the customer; points can be added
    page.get_by_label("Search customers").fill(name)
    cust = page.locator(".card.cu", has_text=name)
    expect(cust).to_have_count(1)
    expect(page.locator(".card.cu")).to_have_count(1)
    before = int(cust.locator(".pts").inner_text().split()[0].replace(",", ""))
    cust.locator("summary").click()
    cust.get_by_label("Points to add or remove").fill("25")
    cust.get_by_label("Reason").fill("E2E thank you")
    cust.get_by_role("button", name="Apply").click()
    expect(cust).to_contain_text("Done ✓")
    expect(cust.locator(".pts")).to_contain_text(f"{before + 25:,}")
    expect(cust.get_by_label("Points to add or remove")).to_have_value("")


def test_owner_edits_the_points_rules_and_the_website_follows(page: Page, context, admin_password):
    owner = context.new_page()
    admin_login(owner, admin_password)
    owner.click("#tabs button[data-t=fam]")
    box = owner.get_by_label("Points needed")
    expect(box).to_be_visible()
    box.fill("400")
    owner.get_by_label("Rupees off per reward").fill("60")
    with owner.expect_response(lambda r: r.request.method == "PATCH" and "/api/admin/loyalty" in r.url) as saved:
        owner.click("text=Save rules")
    assert saved.value.ok
    rules = page.request.get("/api/loyalty").json()
    assert rules["redeem_points"] == 400 and rules["redeem_rupees"] == 60
    page.goto("/")
    page.click("#acctbtn")
    expect(page.locator(".lp-perks")).to_contain_text("₹60")
    # put the defaults back so other tests are unaffected
    owner.get_by_label("Points needed").fill("500")
    owner.get_by_label("Rupees off per reward").fill("50")
    with owner.expect_response(lambda r: r.request.method == "PATCH" and "/api/admin/loyalty" in r.url):
        owner.click("text=Save rules")
