#!/usr/bin/env python3
"""Run the app's own photo identification on a set of images and print the ranked answer.
Usage: nine_check.py IMG [IMG ...]
Prints, per image: top answer, margin over second, whether the app is confident or declining.
This is the regression gate for the library and the matcher: run it before and after any change.
It drives the app's real pipeline (setPhoto -> startRock -> S.match), not a reimplementation."""
import json, sys, time, subprocess, urllib.request, websocket, os, base64

PORT = int(os.environ.get("PORT", "8772"))
CDP = int(os.environ.get("CDP", str(9300 + os.getpid() % 400)))
BASE = os.environ.get("BASE", "http://127.0.0.1:%d/app/" % PORT)

def serve_if_needed():
    try:
        urllib.request.urlopen("http://127.0.0.1:%d/app/" % PORT, timeout=2); return None
    except Exception:
        root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        p = subprocess.Popen([sys.executable, "-m", "http.server", str(PORT)], cwd=root,
                             stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        time.sleep(1.2); return p

def main(paths, wait=45.0):
    srv = serve_if_needed()
    chrome = subprocess.Popen(["google-chrome", "--headless=new", "--no-sandbox", "--disable-gpu",
                               "--hide-scrollbars", "--remote-debugging-port="+str(CDP),
                               "--window-size=390,1400", "about:blank"],
                              stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    ws_url = None
    for _ in range(50):
        try:
            for t in json.load(urllib.request.urlopen("http://127.0.0.1:%d/json/list"%CDP)):
                if t.get("type") == "page": ws_url = t["webSocketDebuggerUrl"]; break
            if ws_url: break
        except Exception: pass
        time.sleep(0.4)
    ws = websocket.create_connection(ws_url, timeout=120); n = [0]
    def cmd(m, **p):
        n[0] += 1; ws.send(json.dumps({"id": n[0], "method": m, "params": p}))
        while True:
            r = json.loads(ws.recv())
            if r.get("id") == n[0]: return r.get("result", {})
    def ev(e):
        return cmd("Runtime.evaluate", expression=e, returnByValue=True, awaitPromise=True).get("result", {}).get("value")
    cmd("Page.enable"); cmd("Runtime.enable")
    if os.environ.get("METRICS", "0") == "1":
        cmd("Emulation.setDeviceMetricsOverride", width=390, height=1400, deviceScaleFactor=1, mobile=True)
    cmd("Page.navigate", url=BASE); time.sleep(7)
    if not ev("typeof setPhoto === 'function'"):
        raise SystemExit("setPhoto not found in the app build")
    out = []
    for p in paths:
        cmd("Page.navigate", url=BASE); time.sleep(6)   # one photo per page load: the shape that works
        with open(p, "rb") as fh:
            url = "data:image/jpeg;base64," + base64.b64encode(fh.read()).decode()
        ev("S.match=null; setPhoto(%s)" % json.dumps(url))
        got = None
        t0 = time.time()
        while time.time() - t0 < wait:
            time.sleep(0.5)
            got = ev("S.match && S.match.rocks && S.match.rocks.length ? JSON.stringify({r:S.match.rocks.slice(0,6).map(x=>[x.obj.en||x.obj.id, Math.round(x.score*1000)/1000]), c:S.match.confident, route:S.route, busy:S.busy}) : null")
            if got: break
        if not got:
            out.append({"photo": os.path.basename(p), "error": "no match within %ds" % wait}); continue
        d = json.loads(got); r = d["r"]
        out.append({"photo": os.path.basename(p), "top": r[0][0], "score": r[0][1],
                    "second": r[1][0] if len(r) > 1 else None,
                    "margin": round(r[0][1] - r[1][1], 3) if len(r) > 1 else None,
                    "confident": bool(d["c"]), "route": d["route"], "top6": r})
        print(json.dumps(out[-1], ensure_ascii=False), flush=True)
    ws.close(); chrome.terminate()
    if srv: srv.terminate()
    return out

if __name__ == "__main__":
    res = main(sys.argv[1:])
    for x in res:
        if "error" in x: print("%-24s ERROR %s" % (x["photo"], x["error"])); continue
        print("%-24s top=%-16s %-7s second=%-16s %-7s margin=%-7s confident=%-5s route=%s" %
              (x["photo"], x["top"], x["score"], x["second"], "", x["margin"], x["confident"], x["route"]))
    print(json.dumps(res, ensure_ascii=False))
