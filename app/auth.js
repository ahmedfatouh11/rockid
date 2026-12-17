/* RockID accounts: email and password against the project's auth API. The session lives on this device only.
   Nothing secret is here: the publishable key is public by design, and every table it can reach is guarded by
   row-level security so a signed-in user sees only their own rows. */
(function () {
  var BASE = "https://csqanjeqmhfmxhqzypqk.supabase.co", KEY = "sb_publishable_dTznaBnEeYfPzMQF5xMb2g_iR6ylHAp";
  var LS = "rockid.auth.v1";
  var st = { user: null, busy: false, err: "", notice: "", wait: 0, need: false, recovery: false };
  var tick = null, gen = 0, pending = null, listeners = [];
  /* pending recovery tokens live in memory only: never localStorage, never logged, and the
     URL they arrived in is scrubbed before anything renders (see handleReturn). */

  function read() { try { return JSON.parse(localStorage.getItem(LS) || "null"); } catch (e) { return null; } }
  function write(v) { try { v ? localStorage.setItem(LS, JSON.stringify(v)) : localStorage.removeItem(LS); } catch (e) {} }

  function call(path, body, tok, method) {
    var h = { apikey: KEY, "Content-Type": "application/json" };
    if (tok) h.Authorization = "Bearer " + tok;
    return fetch(BASE + path, { method: method || "POST", headers: h, body: body == null ? undefined : JSON.stringify(body) })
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
    st.user = s; write(s); notify(); return s;
  }
  function notify() { listeners.forEach(function (f) { try { f(st.user); } catch (e) {} }); }
  function appUrl() {
    try { return location.origin + location.pathname; } catch (e) { return ""; }
  }
  /* Parse an auth return URL (recovery / confirmation link) without trusting it blindly:
     only the known types, only token-shaped values, errors reported honestly. Pure, so it
     is unit-tested with mocked URLs; handleReturn does the scrubbing and state changes. */
  function parseReturn(hash, search) {
    function params(str) {
      var out = {};
      String(str || "").replace(/^[#?]/, "").split("&").forEach(function (kv) {
        if (!kv) return;
        var i = kv.indexOf("=");
        var k = i < 0 ? kv : kv.slice(0, i), v = i < 0 ? "" : kv.slice(i + 1);
        try { out[decodeURIComponent(k)] = decodeURIComponent(v.replace(/\+/g, " ")); } catch (e) { out[k] = v; }
      });
      return out;
    }
    var h = params(hash), q = params(search);
    var type = h.type || q.type || "";
    if (h.error || q.error || h.error_code || q.error_code) {
      var code = h.error_code || q.error_code || h.error || q.error || "";
      return { kind: "error", code: /expired|otp/i.test(code) ? "reset_expired" : "reset_invalid" };
    }
    var tok = h.access_token || "";
    var tokOk = tok.length >= 20 && !/\s/.test(tok);
    if (tokOk && type === "recovery") {
      return { kind: "recovery", access: tok, refresh: h.refresh_token || "", expiresIn: Number(h.expires_in) || 3600 };
    }
    if (tokOk && (type === "signup" || type === "magiclink" || type === "invite")) {
      return { kind: "session", access: tok, refresh: h.refresh_token || "", expiresIn: Number(h.expires_in) || 3600 };
    }
    if ((q.token_hash || h.token_hash) && (type === "recovery" || type === "signup" || type === "magiclink")) {
      return { kind: "token_hash", type: type, tokenHash: q.token_hash || h.token_hash };
    }
    if (q.code || h.code) return { kind: "error", code: "reset_invalid" };  // PKCE code we never issued a verifier for
    if (tok || h.refresh_token) return { kind: "error", code: "reset_invalid" };  // tokens of an unknown type: scrub, do not adopt
    return { kind: "none" };
  }
  function scrub(targetHash) {
    try {
      var url = location.pathname + targetHash;
      history.replaceState(null, "", url);
    } catch (e) { try { location.hash = targetHash; } catch (e2) {} }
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
    if (code === "same_password") return "same_pass";
    if (/expired|otp|session/i.test(code) || r.status === 401) return "reset_expired";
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
      return call("/auth/v1/signup?redirect_to=" + encodeURIComponent(appUrl()), body).then(function (r) {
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
      /* redirect_to brings the reset link back to this app, where handleReturn picks the
         tokens out of the hash. The project must allowlist this URL in its auth settings,
         otherwise the mailer falls back to the configured site URL (docs/accounts.md). */
      return call("/auth/v1/recover?redirect_to=" + encodeURIComponent(appUrl()), { email: email }).then(function (r) {
        if (r.ok) st.notice = "rec_sent"; else st.err = message(r);
        return st;
      }).catch(function () { st.err = "offline"; return st; });
    },
    onChange: function (f) { if (typeof f === "function") listeners.push(f); },
    /* Called once at boot, before routing. Returns what the URL carried so the app can
       open the right screen; the tokens themselves never leave this module. */
    handleReturn: function () {
      var r;
      try { r = parseReturn(location.hash, location.search); } catch (e) { return { kind: "none" }; }
      if (r.kind === "none") return r;
      if (r.kind === "error") { st.err = r.code; scrub("#/signin"); return r; }
      if (r.kind === "recovery") {
        pending = r; st.recovery = true; st.err = ""; scrub("#/reset");
        return { kind: "recovery" };
      }
      if (r.kind === "token_hash") {
        scrub(r.type === "recovery" ? "#/reset" : "#/profile");
        st.busy = true;
        return call("/auth/v1/verify", { type: r.type, token_hash: r.tokenHash }).then(function (res) {
          st.busy = false;
          if (res.ok && res.j.access_token && r.type === "recovery") {
            pending = { access: res.j.access_token, refresh: res.j.refresh_token || "", expiresIn: res.j.expires_in || 3600 };
            st.recovery = true; st.err = "";
            if (window.App && App.refreshAuth) App.refreshAuth();
            return { kind: "recovery" };
          }
          if (res.ok && res.j.access_token) { adopt(res.j); st.notice = "signed_in"; return { kind: "session" }; }
          st.err = message(res) === "reset_expired" ? "reset_expired" : "reset_invalid";
          if (window.App && App.refreshAuth) App.refreshAuth();
          return { kind: "error", code: st.err };
        }).catch(function () { st.busy = false; st.err = "offline"; return { kind: "error", code: "offline" }; });
      }
      /* confirmation / magic-link session: adopt only after the server confirms who it is */
      scrub("#/profile"); st.busy = true;
      return call("/auth/v1/user", null, r.access, "GET").then(function (res) {
        st.busy = false;
        if (res.ok && res.j && res.j.id) {
          adopt({ access_token: r.access, refresh_token: r.refresh, expires_in: r.expiresIn, user: res.j });
          st.notice = "signed_in";
          if (window.App && App.refreshAuth) App.refreshAuth();
          return { kind: "session" };
        }
        st.err = "reset_expired";
        if (window.App && App.refreshAuth) App.refreshAuth();
        return { kind: "error", code: st.err };
      }).catch(function () { st.busy = false; st.err = "offline"; return { kind: "error", code: "offline" }; });
    },
    updatePassword: function (password) {
      if (!pending || !pending.access) { st.err = "reset_expired"; return Promise.resolve(st); }
      st.busy = true; st.err = ""; st.notice = "";
      var tok = pending;
      return call("/auth/v1/user", { password: password }, tok.access, "PUT").then(function (r) {
        st.busy = false;
        if (r.ok) {
          pending = null; st.recovery = false;
          adopt({ access_token: tok.access, refresh_token: tok.refresh, expires_in: tok.expiresIn, user: r.j });
          st.notice = "pass_changed";
        } else {
          st.err = message(r);
          if (st.err === "reset_expired") { pending = null; st.recovery = false; }
        }
        return st;
      }).catch(function () { st.busy = false; st.err = "offline"; return st; });
    },
    signOut: function () {
      gen++;
      var s = st.user;
      st.user = null; write(null); st.err = ""; st.notice = "signed_out"; pending = null; st.recovery = false; notify();
      if (s && s.access) call("/auth/v1/logout", {}, s.access).catch(function () {});
      if (window.App && App.refreshAuth) App.refreshAuth();
      return st;
    }
  };
  Auth._parseReturn = parseReturn;   // exposed for mocked tests only; tokens stay inside
  Auth.restore();
  Auth.handleReturn();
  window.RockAuth = Auth;
})();
