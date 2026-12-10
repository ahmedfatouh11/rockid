# Rebuilding RockID

Two artefacts come out of this tree: the website (published from the repo root by GitHub Pages) and the
Android APK (a WebView wrapper around the same web app). Everything below is what actually worked; the
version numbers at the bottom are the ones the last build used.

The build scripts still carry the original absolute paths, `~/rockid2/...`. Reproduce that layout before
running them, or edit the paths in `build/site/build_pages.py` (`SITE`), `build/site/build.py` (`ROOT`)
and `build/wrap/prep_assets.sh`.

## Layout the scripts expect

```
~/rockid2/
  web/            build/site/* copied here, plus:
    photos_hi/    1400px source photographs, one per type (m_<id>.jpg, r_<id>.jpg) - not in this repo
    photos_hi_orig/
  wrap/           build/wrap/* copied here
    assets/www/   filled by prep_assets.sh - not in this repo
  src/com/ahmed/rockid/   the native Java screens and the credit tables
  res/drawable-nodpi/     900px library photographs used by the native screens
  sdk/, jdk17/            the Android build tools
/downloads/
  rockid-site/    build output for the site - not in this repo
  rockid-release-c387c349.jks   the signing keystore - NOT in this repo, see Signing
```

The published site in this repo is the *output*: `index.html`, `app/`, `enc/`, `guide/`, `fonts/` at the
root are generated, so do not hand-edit them. Edit `build/site/landing.py`, `build/site/app.css`,
`build/site/app.js`, `build/site/ui.js` or `build/site/build_pages.py` and rebuild.

## 1. Build the site

```
cd ~/rockid2/web
python3 build.py          # data.json for the app, single-file build, credit tables
python3 build_pages.py    # landing, /enc/, /guide/, /app/, PWA manifest + service worker, hero crops
```

`build.py` must run first: `build_pages.py` reads the data it writes. Output lands in `/downloads/rockid-site/`.

`build_pages.py` also regenerates the two hero crops, `enc/hero-800.jpg` and `enc/hero-1400.jpg`, from
`~/rockid2/web/photos_hi/m_azurite.jpg`. If that file is missing the step is skipped and the hero falls
back to a single background image, so check the console line `hero: 800 and 1400 wide crops written`.

## 2. Publish the site

```
cd /downloads
git clone https://github.com/ahmedfatouh11/rockid.git push-rockid
cd push-rockid
rsync -a --delete --exclude=.git /downloads/rockid-site/ ./
rm -f _r.html _ph.html probe.html app/st.html   # local render/test leftovers
touch .nojekyll
git add -A && git commit -m "..." && git push origin main
```

GitHub Pages serves `main` at the repo root with the legacy builder (`build_type: legacy`). A build takes
40-60 seconds; check it with the API rather than guessing:

```
curl -s -H "Authorization: token $TOK" \
  "https://api.github.com/repos/ahmedfatouh11/rockid/pages/builds?per_page=3"
```

Each entry names the commit and says `built` or `errored`. If it says `errored`, the legacy builder gives
no log. A `POST` to `/repos/ahmedfatouh11/rockid/pages/builds` re-triggers one. Twice during the photo
work a build errored and the retriggered build of the same tree succeeded, so retry once before assuming
the tree is bad. Moving this repo to the Actions deployment needs a token with the `workflow` scope; the
`repo`-scoped token used so far cannot push `.github/workflows/`.

Verify what is actually live by comparing bytes, not by eye:

```
curl -s "https://ahmedfatouh11.github.io/rockid/enc/m_hematite.jpg?cb=$RANDOM" | md5sum
md5sum /downloads/rockid-site/enc/m_hematite.jpg
```

## 3. Build the APK

```
cd ~/rockid2/wrap
./prep_assets.sh      # copies /downloads/rockid-site/app/ to assets/www/ and inlines data.json
./build.sh            # aapt2 -> javac -> d8 -> zip -> zipalign -> apksigner
```

Output: `~/rockid2/wrap/out/RockID-web.apk`. Copy it somewhere stable and check it before shipping:

```
unzip -p out/RockID-web.apk assets/www/photos/m_hematite.jpg | md5sum   # must match the site file
```

`inline_data.py` exists because the WebView loads `file://` and `fetch('data.json')` is refused there, so
the data is inlined into `index.html` as `window.__DATA__`.

Bump `android:versionCode` and `android:versionName` in `build/wrap/AndroidManifest.xml` for every build
the user installs. Package is `com.ahmed.rockid`; with the same signing certificate and a higher version
code it installs over the previous APK as an update.

## Signing

The release APK is signed with the keystore at `/home/sandbox/lithos-signing/lithos-release.jks`, alias
`lithos`. Updates must be signed with that same key: a build signed with any other key cannot install over
the existing app, and the user has to uninstall first. **Neither the keystore nor its passphrase is in this
repository, and the repository is public - never commit either.**

The earlier keystore, `/downloads/rockid-release-c387c349.jks` (alias `rockid`), is gone. Version 3.5 was
the first release signed with the new key above, so anyone still on an older build has to uninstall before
installing it. Certificate the current builds use, SHA-256:
`4ad760cb583c1ef06f340f2a0ac95588a317f15fa8bb203ffc470b039791f3de`

## 4. The matcher harness

`build/harness/mk_selftest.py` writes `app/st.html`, a copy of the app page with a script that measures the
whole library with the real in-browser matcher and prints the result as `<pre id="ST">`. Serve the site
locally and read it with headless Chrome:

```
cd /downloads/rockid-site && python3 -m http.server 8765 &
python3 build/harness/mk_selftest.py
google-chrome --headless=new --disable-gpu --window-size=900,1200 --virtual-time-budget=180000 \
  --dump-dom http://localhost:8765/app/st.html | grep -o '<pre id="ST">.*</pre>'
```

Each row is `[kind, id, topMatch, isCorrect, score, secondMatch]` for `normal` and for `degraded` (a copy
blurred, shrunk to 200px and re-encoded at jpeg 0.55). The number to watch is `normal`: every type's own
photo must return that type first, 78/78.

`build/harness/swap_test.py` installs a candidate photo for a type, re-runs the harness, and keeps it only
if the type still returns itself first and does not lose a match it had on the degraded copy:
`python3 swap_test.py gneiss r /path/to/candidate.jpg`. `fetch_cands2.py` (with `cand_types.json`) pulls
candidate photographs from Wikimedia Commons with their licence and author; only CC0, public domain and
CC BY files are kept, and every accepted file gets an entry in `photo_licences.json` and in the credit
tables (`src/com/ahmed/rockid/PhotoCredits.java`, `RockCredits.java`), which is where the credit page reads
from.

## Versions used for the last build

- javac 17.0.13 (JDK at `~/jdk17`)
- aapt2 / d8 / zipalign / apksigner 34.0.0 (`~/sdk/build-tools/34.0.0`)
- Android platform 34 (`~/sdk/platforms/android-34/android.jar`), minSdk 21, targetSdk 34
- Python 3.10.12, Pillow and numpy for the image work
- Google Chrome 157 headless for renders and for the matcher harness
