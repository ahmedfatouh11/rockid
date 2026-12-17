/* RockID accounts: email and password against the project's auth API. The session lives on this device only.
   Nothing secret is here: the publishable key is public by design, and every table it can reach is guarded by
   row-level security so a signed-in user sees only their own rows. */
(function () {
  var BASE = "https://csqanjeqmhfmxhqzypqk.supabase.co", KEY = "sb_publishable_dTznaBnEeYfPzMQF5xMb2g_iR6ylHAp";
  var LS = "rockid.auth.v1";
  var st = { user: null, busy: false, err: "", notice: "", wait: 0, need: false };
  var tick = null, gen = 0;

  function read() { try { return JSON.parse(localStorage.getItem(LS) || "null"); } catch (e) { return null; } }
  function write(v) { try { v ? localStorage.setItem(LS, JSON.stringify(v)) : localStorage.removeItem(LS); } catch (e) {} }

  function call(path, body, tok) {
    var h = { apikey: KEY, "Content-Type": "application/json" };
    if (tok) h.Authorization = "Bearer " + tok;
    return fetch(BASE + path, { method: "POST", headers: h, body: JSON.stringify(body) })
      .then(function (r) { return r.text().then(function (t) { var j = {}; try { j = JSON.parse(t || "{}"); } catch (e) {} return { ok: r.ok, status: r.status, j: j }; }); });
  }

  function adopt(j) {
    var m = (j.user && j.user.user_metadata) || {};
    var s = {
      access: j.access_token, refresh: j.refresh_token,
      at: Date.now() + ((j.expires_in || 3600) - 60) * 1000,
      id: (j.user && j.user.id) || "", email: (j.user && j.user.email) || "",
      first: m.first_name || "", last: m.last_name || ""
    };
    st.user = s; write(s); return s;
  }

  function message(r) {
    var code = (r.j && (r.j.error_code || r.j.code)) || "";
    var msg = (r.j && (r.j.msg || r.j.error_description || r.j.message)) || "";
    if (code === "email_not_confirmed") return "conf_notice";
    if (code === "over_email_send_rate_limit" || r.status === 429) return "rate_notice";
    if (code === "invalid_credentials") return "bad_login";
    if (code === "user_already_exists" || /already registered/i.test(msg)) return "exists";
    if (code === "weak_password") return "weak";
    if (code === "email_address_invalid") return "bad_email";
    if (code === "signup_disabled") return "signup_off";
    return msg || ("error " + r.status);
  }

  function countdown(sec) {
    st.wait = sec;
    if (tick) clearInterval(tick);
    tick = setInterval(function () {
      st.wait = Math.max(0, st.wait - 1);
      if (st.wait <= 0) { clearInterval(tick); tick = null; }
      if (window.App && App.refreshAuth) App.refreshAuth();
    }, 1000);
  }

  var Auth = {
    state: function () { return st; },
    user: function () { return st.user; },
    restore: function () {
      var s = read();
      st.user = s && s.access ? s : null;
      if (st.user && st.user.at < Date.now() && st.user.refresh) Auth.refresh();
    },
    refresh: function () {
      var s = st.user; if (!s || !s.refresh) return Promise.resolve(null);
      var myGen = gen;
      return call("/auth/v1/token?grant_type=refresh_token", { refresh_token: s.refresh })
        .then(function (r) { if (myGen !== gen) return null; if (r.ok) { adopt(r.j); if (window.App && App.refreshAuth) App.refreshAuth(); return st.user; } st.user = null; write(null); return null; });
    },
    signUp: function (email, password, first, last) {
      st.busy = true; st.err = ""; st.notice = "";
      // the names ride in the auth user's own metadata: no profiles table, no second migration
      var body = { email: email, password: password, data: { first_name: first || "", last_name: last || "" } };
      return call("/auth/v1/signup", body).then(function (r) {
        st.busy = false;
        if (r.ok && r.j.access_token) { adopt(r.j); st.notice = "signed_in"; }
        else if (r.ok) { st.notice = "conf_notice"; st.err = ""; }
        else { st.err = message(r); if (st.err === "rate_notice") countdown(60); }
        return st;
      }).catch(function () { st.busy = false; st.err = "offline"; return st; });
    },
    signIn: function (email, password) {
      st.busy = true; st.err = ""; st.notice = "";
      return call("/auth/v1/token?grant_type=password", { email: email, password: password }).then(function (r) {
        st.busy = false;
        if (r.ok) { adopt(r.j); st.notice = "signed_in"; }
        else { st.err = message(r); if (st.err === "rate_notice") countdown(60); }
        return st;
      }).catch(function () { st.busy = false; st.err = "offline"; return st; });
    },
    resend: function (email) {
      if (st.wait > 0) return Promise.resolve(st);
      return call("/auth/v1/resend", { type: "signup", email: email }).then(function (r) {
        if (r.ok) { st.notice = "resent"; countdown(60); }
        else { st.err = message(r); countdown(60); }
        return st;
      }).catch(function () { st.err = "offline"; return st; });
    },
    recover: function (email) {
      // the built-in mailer sends only a couple of messages an hour, so the screen tells him it may be slow
      st.err = ""; st.notice = "";
      return call("/auth/v1/recover", { email: email }).then(function (r) {
        if (r.ok) st.notice = "rec_sent"; else st.err = message(r);
        return st;
      }).catch(function () { st.err = "offline"; return st; });
    },
    signOut: function () {
      gen++;
      var s = st.user;
      st.user = null; write(null); st.err = ""; st.notice = "signed_out";
      if (s && s.access) call("/auth/v1/logout", {}, s.access).catch(function () {});
      if (window.App && App.refreshAuth) App.refreshAuth();
      return st;
    }
  };
  Auth.restore();
  window.RockAuth = Auth;
})();
