#!/usr/bin/env python3
"""One photo through the app's own identification, one JSON line out.
Usage: python3 build/photo_check.py IMAGE [--serve]
Prints {photo, top, score, second, margin, confident, route, top6}. Exit 1 on failure.
Each run launches its own Chrome on its own port, so a hang costs one photo, not the run.
Run the set: for f in *.jpg; do timeout 45 python3 build/photo_check.py "$f"; done"""
import json, sys, time, subprocess, urllib.request, websocket, os, base64, socket

PORT = int(os.environ.get("PORT", "8772"))
BASE = "http://127.0.0.1:%d/app/" % PORT

def free_port():
    s = socket.socket(); s.bind(("127.0.0.1", 0)); p = s.getsockname()[1]; s.close(); return p

def main(path):
    try:
        urllib.request.urlopen("http://127.0.0.1:%d/app/" % PORT, timeout=2)
    except Exception:
        root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        subprocess.Popen([sys.executable, "-m", "http.server", str(PORT)], cwd=root,
                         stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        time.sleep(1.5)
    cdp = free_port()
    chrome = subprocess.Popen(["google-chrome", "--headless=new", "--no-sandbox", "--disable-gpu",
                               "--hide-scrollbars",
                               "--remote-debugging-port=%d" % cdp, "--window-size=390,1400", "about:blank"],
                              stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    ws = None
    try:
        url = None
        for _ in range(60):
            try:
                for t in json.load(urllib.request.urlopen("http://127.0.0.1:%d/json/list" % cdp, timeout=2)):
                    if t.get("type") == "page": url = t["webSocketDebuggerUrl"]; break
                if url: break
            except Exception: pass
            time.sleep(0.3)
        if not url: raise SystemExit("no devtools page")
        ws = websocket.create_connection(url, timeout=60); n = [0]
        def cmd(m, **p):
            n[0] += 1; ws.send(json.dumps({"id": n[0], "method": m, "params": p}))
            while True:
                r = json.loads(ws.recv())
                if r.get("id") == n[0]: return r.get("result", {})
        def ev(e):
            return cmd("Runtime.evaluate", expression=e, returnByValue=True).get("result", {}).get("value")
        cmd("Page.enable"); cmd("Runtime.enable")
        cmd("Page.navigate", url=BASE); time.sleep(6)
        if not ev("typeof setPhoto === 'function'"): raise SystemExit("setPhoto missing")
        with open(path, "rb") as fh:
            data = "data:image/jpeg;base64," + base64.b64encode(fh.read()).decode()
        ev("S.match=null; setPhoto(%s)" % json.dumps(data))
        got = None; t0 = time.time()
        while time.time() - t0 < 120:
            time.sleep(0.5)
            got = ev("S.match && S.match.rocks && S.match.rocks.length ? JSON.stringify({r:S.match.rocks.slice(0,6).map(x=>[x.obj.en||x.obj.id, Math.round(x.score*1000)/1000]), c:S.match.confident, route:S.route}) : null")
            if got: break
        if not got: raise SystemExit("no match in 30s")
        d = json.loads(got); r = d["r"]
        out = {"photo": os.path.basename(path), "top": r[0][0], "score": r[0][1],
               "second": r[1][0] if len(r) > 1 else None,
               "margin": round(r[0][1] - r[1][1], 3) if len(r) > 1 else None,
               "confident": bool(d["c"]), "route": d["route"], "top6": r}
        print(json.dumps(out, ensure_ascii=False), flush=True)
    finally:
        try:
            if ws: ws.close()
        except Exception: pass
        chrome.terminate()
        try: chrome.wait(timeout=5)
        except Exception: chrome.kill()

if __name__ == "__main__":
    main(sys.argv[1])
