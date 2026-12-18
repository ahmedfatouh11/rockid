#!/usr/bin/env python3
"""b28/b29: a dedicated create-account screen, a dedicated sign-in screen, and a profile panel that
says what needs an account. Names ride in the auth user's metadata, so no profiles table is needed."""
import pathlib, sys
ROOT = pathlib.Path(__file__).resolve().parent.parent
app = ROOT / "app" / "app.js"
t = app.read_text()
n0 = len(t)

def cut(a, b, new, label):
    global t
    i = t.index(a); j = t.index(b, i)
    t = t[:i] + new + t[j:]
    print("replaced", label)

def sub(old, new, label, count=1):
    global t
    assert t.count(old) == count, (label, t.count(old))
    t = t.replace(old, new)
    print("sub", label)

# ---- state ----
sub('S.backRoute = "home";\n',
    'S.backRoute = "home";\n'
    'S.su = { first: "", last: "", email: "" };   // what he typed, kept across a re-render so a field error never blanks the form\n'
    'S.suErr = {};                                 // field name -> message key\n'
    'S.inEmail = ""; S.inErr = {}; S.rec = "";\n', "state")

# ---- auth message keys ----
sub('    signed_out: ["سُجّل الخروج.", "Signed out."]\n',
    '    f_first: ["اكتب الاسم الأول.", "Enter your first name."],\n'
    '    f_last: ["اكتب الاسم الأخير.", "Enter your last name."],\n'
    '    f_email: ["اكتب بريدًا إلكترونيًا صحيحًا.", "Enter a valid email address."],\n'
    '    f_pass: ["كلمة المرور ستة أحرف على الأقل.", "Use at least six characters for the password."],\n'
    '    f_match: ["كلمتا المرور غير متطابقتين.", "The two passwords do not match."],\n'
    '    f_inemail: ["اكتب بريدك الإلكتروني.", "Enter your email address."],\n'
    '    f_inpass: ["اكتب كلمة المرور.", "Enter your password."],\n'
    '    rec_sent: ["إن كان البريد مسجلًا فستصله رسالة إعادة التعيين. قد تتأخر: الخادم المجاني يرسل رسالتين في الساعة فقط، فإن لم تصل أعد الطلب بعد قليل.",\n'
    '      "If that address is registered, a reset email is on its way. It may be slow: the free mailer sends only two messages an hour, so if it does not arrive, ask again a little later."],\n'
    '    signed_out: ["سُجّل الخروج.", "Signed out."]\n', "authMsg keys")

# ---- account panel, sign-in screen, sign-up screen ----
PANEL = r'''function fieldErr(k) {
  return k ? '<p class="small" style="color:var(--warn);margin:4px 0 0">' + esc(authMsg(k)) + '</p>' : '';
}
function authField(id, label, type, val, err, ac) {
  return '<label class="small" for="' + id + '" style="display:block;margin:12px 0 0">' + esc(label) + '</label>' +
    '<input id="' + id + '" type="' + type + '" autocomplete="' + (ac || "off") + '" value="' + esc(val || "") + '"' +
    ' style="background:var(--card2);border:1px solid var(--line);border-radius:14px;color:var(--ink);margin:5px 0 0;padding:14px 16px;font-size:15px;width:100%">' +
    fieldErr(err);
}
function viewSignIn() {
  const A = window.RockAuth; if (!A) return "";
  const s = A.state();
  let h = '<div class="grid"><section class="panel"><h1>' + esc(L("تسجيل الدخول", "Sign in")) + '</h1>' +
    '<p class="small">' + esc(L("الحساب لعيّناتك ودفترك. التصوير والتعريف يعملان بلا حساب.",
      "The account is for your samples and notebook. Capture and identification work without an account.")) + '</p>';
  if (S.flash) h += '<p class="small" style="color:var(--bad)">' + esc(S.flash) + '</p>';
  h += authField("inEmail", L("البريد الإلكتروني", "Email"), "email", S.inEmail, S.inErr.email, "email") +
    authField("inPass", L("كلمة المرور", "Password"), "password", "", S.inErr.pass, "current-password");
  if (s.err && !S.inErr.email && !S.inErr.pass) h += '<p class="small" style="color:var(--warn);margin-top:10px">' + esc(authMsg(s.err)) + '</p>';
  h += '<div class="row" style="margin-top:16px"><button class="btn" onclick="App.authIn()">' + esc(L("تسجيل الدخول", "Sign in")) + '</button></div>' +
    '<p class="small" style="margin-top:12px"><button class="btn ghost sm" onclick="App.authForgot()">' + esc(L("نسيت كلمة المرور؟", "Forgot password?")) + '</button></p>';
  if (S.rec) h += '<p class="small" style="margin-top:6px">' + esc(S.rec) + '</p>';
  if (s.notice === "conf_notice") {
    h += '<p class="small" style="margin-top:10px">' + esc(authMsg("conf_notice")) + '</p>' +
      '<button class="btn ghost sm" onclick="App.authResend()"' + (s.wait > 0 ? ' disabled' : '') + '>' +
      esc(s.wait > 0 ? (L("إعادة الإرسال بعد", "Resend in") + " " + s.wait + (ar() ? " ث" : "s")) : L("إعادة إرسال رسالة التأكيد", "Resend the confirmation email")) + '</button>';
  }
  h += '<p class="small" style="margin-top:16px">' + esc(L("ليس لديك حساب؟", "No account yet?")) + ' ' +
    '<button class="btn ghost sm" onclick="App.go(\'signup\')">' + esc(L("أنشئ حسابًا", "Create an account")) + '</button></p>';
  return h + '</section></div>';
}
function viewSignUp() {
  const A = window.RockAuth; if (!A) return "";
  const s = A.state(), e = S.suErr || {};
  let h = '<div class="grid"><section class="panel"><h1>' + esc(L("إنشاء حساب", "Create an account")) + '</h1>' +
    '<p class="small">' + esc(L("الحساب لعيّناتك ودفترك على هذا الجهاز، ويُزامَن مع هذا الحساب وحده. التصوير والتعريف يعملان بلا حساب.",
      "The account is for your samples and notebook on this device, and syncs to this account only. Capture and identification work without an account.")) + '</p>' +
    authField("suFirst", L("الاسم الأول", "First name"), "text", S.su.first, e.first, "given-name") +
    authField("suLast", L("الاسم الأخير", "Last name"), "text", S.su.last, e.last, "family-name") +
    authField("suEmail", L("البريد الإلكتروني", "Email"), "email", S.su.email, e.email, "email") +
    authField("suPass", L("كلمة المرور", "Password"), "password", "", e.pass, "new-password") +
    authField("suPass2", L("تأكيد كلمة المرور", "Confirm password"), "password", "", e.pass2, "new-password");
  if (s.err) h += '<p class="small" style="color:var(--warn);margin-top:10px">' + esc(authMsg(s.err)) + '</p>';
  h += '<div class="row" style="margin-top:16px"><button class="btn" onclick="App.authUp()">' + esc(L("إنشاء الحساب", "Create the account")) + '</button></div>' +
    '<p class="small" style="margin-top:16px">' + esc(L("لديك حساب؟", "Already have an account?")) + ' ' +
    '<button class="btn ghost sm" onclick="App.go(\'signin\')">' + esc(L("سجّل الدخول", "Sign in")) + '</button></p>';
  return h + '</section></div>';
}
function accountPanel() {
  const A = window.RockAuth;
  if (!A) return "";
  const s = A.state(), u = s.user;
  let h = '<section class="panel"><h2>' + esc(L("الحساب", "Account")) + '</h2>';
  if (u) {
    h += '<p class="small" style="margin:0 0 4px">' + esc(u.email) + '</p>' +
      '<p class="small">' + esc(L("عيّناتك ودفترك على هذا الجهاز، وتُزامَن مع هذا الحساب وحده.",
        "Your samples and notebook stay on this device and sync to this account only.")) + '</p>' +
      '<button class="btn ghost" onclick="App.authOut()">' + esc(L("تسجيل الخروج", "Sign out")) + '</button>';
  } else {
    h += '<p class="small">' + esc(L("التصوير والتعريف يعملان بلا حساب. الحساب لعيّناتك ودفترك، وللمزامنة حين تصل.",
      "Capture and identification work without an account. An account is for your samples and notebook, and for sync when it lands.")) + '</p>' +
      '<div class="row"><button class="btn" onclick="App.go(\'signin\')">' + esc(L("تسجيل الدخول", "Sign in")) + '</button>' +
      '<button class="btn ghost" onclick="App.go(\'signup\')">' + esc(L("إنشاء حساب", "Create an account")) + '</button></div>';
  }
  if (s.err && S.route !== "signin" && S.route !== "signup") h += '<p class="small" style="color:var(--warn);margin-top:8px">' + esc(authMsg(s.err)) + '</p>';
  h += '<h3 style="margin-top:16px">' + esc(L("مفتاح Gemini", "Gemini key")) + '</h3>' +
    '<p class="small">' + esc(L("يُحفظ على هذا الجهاز وحده، ولا يُرسل إلى خوادمنا ولا إلى قاعدة البيانات ولا يُشارك مع أحد. يُستخدم حين تطلب رأيًا ثانيًا من جوجل، ويمكن مسحه في أي وقت.",
      "Stored on this device alone. It is never sent to our servers or to the database and is never shared. It is used when you ask Google for a second opinion, and you can clear it at any time.")) + '</p>' +
    '<input id="profKey" type="password" autocomplete="new-password" spellcheck="false" placeholder="AIza..." value="' + esc(S.key) + '" style="background:var(--card2);border:1px solid var(--line);border-radius:14px;color:var(--ink);margin:8px 0;padding:14px 16px;font-size:15px;width:100%">' +
    '<div class="row"><button class="btn ghost" onclick="App.saveProfKey()">' + esc(L("حفظ المفتاح", "Save the key")) + '</button>' +
    (S.key ? '<button class="btn ghost" onclick="App.clearProfKey()">' + esc(L("مسح المفتاح", "Clear the key")) + '</button>' : '') + '</div>' +
    (S.keySaved ? '<p class="small" style="margin-top:8px">' + esc(L("حُفظ على هذا الجهاز.", "Saved on this device.")) + '</p>' : '');
  if (s.notice === "signed_out") h += '<p class="small" style="margin-top:8px">' + esc(authMsg("signed_out")) + '</p>';
  return h + '</section>';
}

'''
cut("function accountPanel() {", "function viewProfile() {", PANEL, "accountPanel -> screens")

PROFILE = r'''function viewProfile() {
  const u = window.RockAuth ? RockAuth.user() : null;
  const tag = u ? "" : L("يحتاج حسابًا", "Needs an account");
  const row = (r, label, sub, needsAcc) => '<button class="item" onclick="App.go(\'' + r + '\')"><span style="flex:1"><b>' + esc(label) + '</b>' +
    (needsAcc && tag ? ' <span class="small" style="color:var(--warn);font-weight:400">' + esc(tag) + '</span>' : '') +
    (sub ? '<br><span class="small">' + esc(sub) + '</span>' : '') + '</span><span class="chev">' + ICO.chev + '</span></button>';
  const first = (u && u.first) ? u.first : "";
  let h = '<div class="grid">' + accountPanel() + '<section class="panel"><h1>' +
    esc(first ? L("أهلًا، " + first, "Hello, " + first) : L("ملفي الشخصي", "Profile")) + '</h1>' +
    '<p class="small">' + esc(u ? L("كل ما يخصّك هنا: عيّناتك وإعداداتك. المحتوى العلمي في الموسوعة.",
      "Everything that belongs to you is here: your samples and settings. Reference content is in the encyclopedia.")
      : L("التصوير والتعريف والموسوعة تعمل الآن بلا حساب. عيّناتك ودفترك يحتاجان حسابًا.",
      "Capture, identification and the encyclopedia work right now without an account. Your samples and notebook need one.")) + '</p>' +
    '<h3>' + esc(t("settings_lang")) + '</h3><div class="row" role="group">' +
      '<button class="chip' + (ar() ? " on" : "") + '" aria-pressed="' + ar() + '" onclick="App.lang(\'ar\')">' + esc(t("lang_ar")) + '</button>' +
      '<button class="chip' + (ar() ? "" : "on") + '" aria-pressed="' + (!ar()) + '" onclick="App.lang(\'en\')">' + esc(t("lang_en")) + '</button></div>' +
    '<div class="list" style="margin-top:14px">' +
    row("mylib", L("مكتبتي وعيّناتي", "My library and samples"), "", true) +
    row("notebook", t("nav_notebook"), "", true) +
    row("rocks", L("تصنيف صخرة بالأسئلة", "Classify a rock by questions"), L("أجب بما تعرفه واترك الباقي", "Answer what you know")) +
    row("regions", t("region_title")) +
    row("settings", t("nav_settings")) +
    row("about", t("about_title")) +
    '</div></section></div>';
  return h;
}

'''
cut("function viewProfile() {", "function routeView() {", PROFILE, "viewProfile")

AUTHDO = r'''function authDo(which) {
  const A = window.RockAuth; if (!A) return;
  if (A.state().busy) return;
  S.flash = ""; S.rec = "";
  const val = id => ((document.getElementById(id) || {}).value || "");
  if (which === "up") {
    const first = val("suFirst").trim(), last = val("suLast").trim(), email = val("suEmail").trim();
    const p1 = val("suPass"), p2 = val("suPass2");
    S.su = { first: first, last: last, email: email };
    const e = {};
    if (!first) e.first = "f_first";
    if (!last) e.last = "f_last";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) e.email = "f_email";
    if (p1.length < 6) e.pass = "f_pass";
    if (p1 !== p2) e.pass2 = "f_match";
    S.suErr = e;
    if (Object.keys(e).length) { render(); return; }   // nothing leaves the device until every field passes
    A.signUp(email, p1, first, last).then(function (st) {
      if (st.user) { S.route = "profile"; S.suErr = {}; S.su = { first: "", last: "", email: "" }; render(true); }
      else render();
    });
    return;
  }
  const email = val("inEmail").trim(), pass = val("inPass");
  S.inEmail = email;
  const e = {};
  if (!email) e.email = "f_inemail";
  if (!pass) e.pass = "f_inpass";
  S.inErr = e;
  if (Object.keys(e).length) { render(); return; }
  A.signIn(email, pass).then(function (st) {
    if (st.user) { S.route = "profile"; S.inErr = {}; S.inEmail = ""; render(true); }
    else render();
  });
}

'''
cut("function authDo(which) {", "const App = {", AUTHDO, "authDo")

# ---- routes ----
sub('    case "profile": return viewProfile();',
    '    case "profile": return viewProfile();\n    case "signin": return viewSignIn();\n    case "signup": return viewSignUp();',
    "routeView cases")

# ---- App methods ----
sub("  authUp() { authDo(\"up\"); },\n  authIn() { authDo(\"in\"); },\n"
    "  authResend() { const e = (document.getElementById(\"authEmail\") || {}).value || \"\"; if (window.RockAuth) RockAuth.resend(e.trim()).then(render); },",
    "  authUp() { authDo(\"up\"); },\n  authIn() { authDo(\"in\"); },\n"
    "  authForgot() {\n"
    "    const A = window.RockAuth; if (!A) return;\n"
    "    const e = (((document.getElementById(\"inEmail\") || {}).value || \"\") || S.inEmail || \"\").trim();\n"
    "    S.inEmail = e; S.rec = \"\";\n"
    "    if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,}$/.test(e)) { S.inErr = { email: \"f_email\" }; render(); return; }\n"
    "    S.inErr = {};\n"
    "    A.recover(e).then(function (st) { S.rec = authMsg(st && st.notice === \"offline\" ? \"offline\" : \"rec_sent\"); render(); });\n"
    "  },\n"
    "  authResend() { const e = (((document.getElementById(\"inEmail\") || {}).value || \"\") || S.inEmail || \"\").trim(); if (window.RockAuth) RockAuth.resend(e).then(render); },",
    "App auth methods")

# ---- the sign-in prompt for personal screens now lands on the sign-in screen ----
t = t.replace('S.route = "profile"; S.menu = false;\n      S.flash = L("عيّناتك ودفترك يحتاجان حسابًا. سجّل الدخول أو أنشئ حسابًا، والتصوير يعمل بلا حساب.", "Your samples and notebook need an account. Sign in or create one; capture works without an account.");',
              'S.route = "signin"; S.menu = false; S.inErr = {};\n      S.flash = L("عيّناتك ودفترك يحتاجان حسابًا. سجّل الدخول أو أنشئ حسابًا، والتصوير يعمل بلا حساب.", "Your samples and notebook need an account. Sign in or create one; capture works without an account.");')
t = t.replace('S.route = "profile"; S.flash = L("عيّناتك ودفترك يحتاجان حسابًا. سجّل الدخول أو أنشئ حسابًا، والتصوير يعمل بلا حساب.", "Your samples and notebook need an account. Sign in or create one; capture works without an account.");',
              'S.route = "signin"; S.flash = L("عيّناتك ودفترك يحتاجان حسابًا. سجّل الدخول أو أنشئ حسابًا، والتصوير يعمل بلا حساب.", "Your samples and notebook need an account. Sign in or create one; capture works without an account.");')
print("signin route prompts:", t.count('S.route = "signin";'))

app.write_text(t)
print("app.js", n0, "->", len(t))

# ---- back button on the two new screens ----
css = ROOT / "app" / "app.css"
c = css.read_text()
old = 'body[data-route="describe"] #backbtn{display:inline-flex}'
assert old in c
c = c.replace(old, old + '\nbody[data-route="signin"] #backbtn,body[data-route="signup"] #backbtn{display:inline-flex}')
css.write_text(c)
print("css ok")

# ---- auth.js: metadata, recover ----
a = ROOT / "app" / "auth.js"
s = a.read_text()
old_adopt = '''  function adopt(j) {
    var s = {
      access: j.access_token, refresh: j.refresh_token,
      at: Date.now() + ((j.expires_in || 3600) - 60) * 1000,
      id: (j.user && j.user.id) || "", email: (j.user && j.user.email) || ""
    };'''
new_adopt = '''  function adopt(j) {
    var m = (j.user && j.user.user_metadata) || {};
    var s = {
      access: j.access_token, refresh: j.refresh_token,
      at: Date.now() + ((j.expires_in || 3600) - 60) * 1000,
      id: (j.user && j.user.id) || "", email: (j.user && j.user.email) || "",
      first: m.first_name || "", last: m.last_name || ""
    };'''
assert old_adopt in s
s = s.replace(old_adopt, new_adopt)

old_up = '''    signUp: function (email, password) {
      st.busy = true; st.err = ""; st.notice = "";
      return call("/auth/v1/signup", { email: email, password: password }).then(function (r) {'''
new_up = '''    signUp: function (email, password, first, last) {
      st.busy = true; st.err = ""; st.notice = "";
      // the names ride in the auth user's own metadata: no profiles table, no second migration
      var body = { email: email, password: password, data: { first_name: first || "", last_name: last || "" } };
      return call("/auth/v1/signup", body).then(function (r) {'''
assert old_up in s
s = s.replace(old_up, new_up)

old_ro = '''    signOut: function () {'''
new_ro = '''    recover: function (email) {
      // the built-in mailer sends only a couple of messages an hour, so the screen tells him it may be slow
      st.err = ""; st.notice = "";
      return call("/auth/v1/recover", { email: email }).then(function (r) {
        if (r.ok) st.notice = "rec_sent"; else st.err = message(r);
        return st;
      }).catch(function () { st.err = "offline"; return st; });
    },
    signOut: function () {'''
assert old_ro in s
s = s.replace(old_ro, new_ro, 1)
a.write_text(s)
print("auth.js ok")
