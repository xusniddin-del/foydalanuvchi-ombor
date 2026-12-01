"""Yangi bo'limlar brauzer testi: avval `NOTG=1 node tests/server.js`, so'ng `python3 tests/e2e_features.py [skrinshot_papka]`
Imtihon → sertifikat (PDF) → /tekshirish, admin: izohlar, kurs chati, sertifikatlar, kurs sozlamasi."""
import re, sys, os, json
from playwright.sync_api import sync_playwright
BASE = "http://127.0.0.1:8787"
OUT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/vector-shots2"
os.makedirs(OUT, exist_ok=True)
res, errors = [], []
def check(n, c): res.append((n, bool(c))); print(("PASS " if c else "FAIL ") + n)

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": 1366, "height": 860}, accept_downloads=True)
    ctx.add_init_script("try{localStorage.getItem('vector_lang')||localStorage.setItem('vector_lang','uzl')}catch(e){}")  # testlar eski yozuvdagi matnlar bilan
    ctx.route(re.compile(r"https://(fonts\.googleapis|fonts\.gstatic|www\.youtube-nocookie|i\.ytimg|www\.youtube).*"), lambda r: r.abort())
    pg = ctx.new_page()
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto(BASE + "/kirish.html"); pg.wait_for_timeout(600)
    api = lambda action, data=None, tok=None: pg.evaluate("([a,d,t])=>fetch('/api',{method:'POST',body:JSON.stringify(Object.assign({action:a,token:t},d||{}))}).then(r=>r.json())", [action, data or {}, tok])
    AD = api("admin.login", {"password": "admin-parol-123"})["token"]
    reg = api("register", {"phone": "901112233", "name": "Xusniddin Sharofiddinov", "password": "parol123"})
    U = reg["token"]; uid = reg["user"]["id"]
    api("a.user", {"id": uid, "addDays": 30}, AD)
    course = api("a.courses", None, AD)["courses"][0]
    exam = [{"q": f"{i+1}-savol: kompyuter qismi?", "o": ["Monitor", "Stol", "Daraxt"], "a": 0} for i in range(15)]
    c2 = dict(course); c2.update({"exam": exam, "certLessons": 1, "examPass": 70, "aiInfo": "Kompyuter qismlari"})
    check("admin saves 15-question exam", api("a.course.save", {"course": c2}, AD).get("ok"))
    for l in course["lessons"][:2]:
        l2 = dict(l); l2.update({"courseId": course["id"], "module": "1.1-bo'lim"}); api("a.lesson.save", {"lesson": l2}, AD)
    lid = course["lessons"][0]["id"]
    nq = len(api("lesson", {"id": lid}, U)["lesson"]["quiz"]); pg.evaluate("fetch('/dev/age',{method:'POST'})"); pg.wait_for_timeout(100)
    check("lesson 1 finished", api("quiz", {"id": lid, "answers": [0] * nq}, U).get("ok") if nq else api("watched", {"id": lid}, U).get("ok"))
    api("review.add", {"target": "course:" + course["id"], "stars": 4, "text": "Online ekan"}, U)
    api("chat.send", {"courseId": course["id"], "text": "2-darsdagi topshiriqni tushunmadim"}, U)

    # o'quvchi: imtihon → sertifikat
    pg.evaluate("t=>{VX.setToken(t);sessionStorage.setItem('vx_pf_later','1')}", U)
    pg.goto(BASE + "/kabinet.html#kurs/" + course["id"]); pg.wait_for_timeout(1500)
    check("course page: modules + exam button", pg.locator(".kx-mod summary >> text=1.1-bo'lim").count() == 1 and pg.locator("a[href^='#imtihon/']").count() == 1)
    pg.screenshot(path=f"{OUT}/01-kurs.png", full_page=True)
    pg.click("a[href^='#imtihon/']"); pg.wait_for_timeout(1200)
    check("exam intro", "15 ta" in pg.locator("#emain").inner_text())
    pg.click("#eGo"); pg.wait_for_timeout(300)
    pg.screenshot(path=f"{OUT}/02-imtihon-savol.png")
    for i in range(15):
        pg.click(".kx-opt[data-j='0']"); pg.click("#qOk"); pg.wait_for_timeout(120)
    pg.wait_for_timeout(1500)
    check("exam passed modal", "Tabriklaymiz" in pg.locator(".modal").inner_text())
    pg.screenshot(path=f"{OUT}/03-imtihon-natija.png")
    pg.click(".modal [data-go]"); pg.wait_for_timeout(2500)
    check("certificates grid", pg.locator(".kx-cc").count() == 1)
    pg.screenshot(path=f"{OUT}/04-sertifikatlarim.png")
    pg.click(".kx-cc"); pg.wait_for_timeout(2500)
    check("certificate preview image", pg.locator(".kx-cbig img").count() == 1)
    pg.screenshot(path=f"{OUT}/05-sertifikat-modal.png")
    with pg.expect_download(timeout=20000) as dl:
        pg.click("#cDl")
    d = dl.value; path = f"{OUT}/sertifikat.pdf"; d.save_as(path)
    check("PDF downloaded", d.suggested_filename == "Vector-sertifikat-100001.pdf" and open(path, "rb").read(4) == b"%PDF" and os.path.getsize(path) > 30000)
    pg.keyboard.press("Escape")
    # sertifikat rasmi to'liq o'lchamda
    pg.evaluate("""async()=>{const cv=await VCert.canvas({num:'100001',name:'Xusniddin Sharofiddinov',course:'Kompyuter savodxonligi',issuedAt:new Date().toISOString(),score:15,total:15});
      document.body.innerHTML='';const i=new Image();i.src=cv.toDataURL('image/png');i.style.width='1000px';document.body.appendChild(i);}""")
    pg.wait_for_timeout(800); pg.locator("img").screenshot(path=f"{OUT}/06-sertifikat.png")

    # Kiber Security gologramma yordamchisi
    api("a.ai.set", {"key": "AQ.Ab8good" + "x" * 30}, AD)
    pg.goto(BASE + "/kabinet.html#kurslar"); pg.reload(); pg.wait_for_timeout(1500)
    check("kiber: launcher button", pg.locator(".kb-fab").is_visible())
    pg.click(".kb-fab"); pg.wait_for_timeout(600)
    check("kiber: hologram opens with greeting", pg.locator(".kb").is_visible() and "Kiber Security" in pg.locator(".kb-say").inner_text())
    pg.fill(".kb-in input", "Parolimni kimga aytsam bo'ladi?"); pg.click(".kb-in [type=submit]"); pg.wait_for_timeout(1500)
    check("kiber: answers (alert)", "Parolingizni" in pg.locator(".kb-say").inner_text() and pg.evaluate("KiberSec && true"))
    pg.wait_for_timeout(400); pg.screenshot(path=f"{OUT}/06b-kiber.png")
    pg.evaluate("KiberSec.emo('happy',5000)"); pg.wait_for_timeout(350); pg.locator(".kb").screenshot(path=f"{OUT}/06d-kiber-happy.png")
    box0 = pg.locator(".kb").bounding_box(); c = pg.locator(".kb canvas").bounding_box()
    pg.mouse.move(c["x"] + c["width"] / 2, c["y"] + c["height"] / 2); pg.mouse.down(); pg.mouse.move(c["x"] - 400, c["y"] + c["height"] / 2 - 100, steps=8); pg.mouse.up()
    pg.hover(".kb canvas"); r = pg.locator(".kb-rs").bounding_box(); pg.mouse.move(r["x"] + 10, r["y"] + 10); pg.mouse.down(); pg.mouse.move(r["x"] + 60, r["y"] + 60, steps=8); pg.mouse.up()
    box1 = pg.locator(".kb").bounding_box()
    check("kiber: dragged and resized", box1["x"] < box0["x"] - 250 and box1["height"] > box0["height"] + 40)
    pg.screenshot(path=f"{OUT}/06c-kiber-katta.png")
    pg.reload(); pg.wait_for_timeout(1500)
    check("kiber: position remembered", abs(pg.locator(".kb").bounding_box()["x"] - box1["x"]) < 3)
    pg.hover(".kb canvas")
    pg.click(".kb [data-x]")

    # ommaviy tekshirish sahifasi
    pg.goto(BASE + "/tekshirish.html"); pg.wait_for_timeout(600)
    pg.screenshot(path=f"{OUT}/07-tekshirish.png")
    pg.fill("#q", "100001"); pg.click("#f button"); pg.wait_for_timeout(2500)
    check("verify page: confirmed", "Tasdiqlangan" in pg.locator("#res").inner_text() and "Xusniddin Sharofiddinov" in pg.locator("#res").inner_text() and "901112233" not in pg.content())
    pg.screenshot(path=f"{OUT}/08-tekshirish-natija.png", full_page=True)
    pg.goto(BASE + "/tekshirish.html?id=555"); pg.wait_for_timeout(1500)
    check("verify page: not found", "topilmadi" in pg.locator("#res").inner_text())

    # admin
    pg.goto(BASE + "/admin.html"); pg.wait_for_timeout(500)
    pg.fill("input[type=password]", "admin-parol-123"); pg.keyboard.press("Enter"); pg.wait_for_timeout(1500)
    for name, sel, txt in [("izohlar", ".t", "Online ekan"), ("chat", ".chat-list", "tushunmadim"), ("sertifikatlar", ".t", "100001")]:
        pg.goto(BASE + "/admin.html#" + name); pg.wait_for_timeout(1300)
        check("admin page " + name, txt in pg.locator(sel).first.inner_text())
        if name == "chat":
            pg.click(".chat-th"); pg.wait_for_timeout(1000)
            pg.fill("#chIn textarea", "Topshiriqda faylni papkaga saqlash kerak"); pg.click("#chIn .btn-primary"); pg.wait_for_timeout(1000)
            check("admin replies in chat (new alphabet)", "papkaga saqlaş" in pg.locator(".chat-msgs").inner_text())
        pg.screenshot(path=f"{OUT}/09-admin-{name}.png")
    pg.goto(BASE + "/admin.html#kurslar"); pg.wait_for_timeout(1200)
    pg.locator("[data-ec]").first.click(); pg.wait_for_timeout(500)
    check("admin course modal: exam editor with 15 questions", "(15 ta)" in pg.locator("#exN").inner_text() and pg.locator("#exs .qed").count() == 15)
    pg.screenshot(path=f"{OUT}/10-admin-kurs.png")
    t = pg.locator("#cf [name=title]"); t.fill(""); t.click(); pg.keyboard.type("Shukrat o'qituvchi choy "); pg.wait_for_timeout(100)
    check("new alphabet: converts on space", t.input_value() == "Şukrat öqituvçi çoy ")
    t.fill("Photoshop va Excel tog'"); pg.locator("#cf [name=desc]").click(); pg.wait_for_timeout(100)
    check("new alphabet: converts on blur, keeps English words", t.input_value() == "Photoshop va Excel toğ")
    print("JS errors:", errors[:5])
    b.close()

ok = sum(1 for _, c in res if c)
print(f"\n{ok}/{len(res)} passed")
sys.exit(0 if ok == len(res) and not errors else 1)
