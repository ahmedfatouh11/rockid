#!/usr/bin/env python3
"""Assemble the public site into _site/.

Pages publishes the whole branch by default, which puts the build scripts, the docs
and the test suite on the open web. This script copies only what the site serves.
Nothing is deleted from the repository; the allowlist lives here.

    python3 build/publish.py            # build ./_site
    python3 build/publish.py --list     # print what would be published, copy nothing
"""
import os
import shutil
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, '_site')

# Directories and files the site serves. Everything else in the repo stays private.
INCLUDE_DIRS = ['app', 'enc', 'fonts', 'guide']
INCLUDE_FILES = [
    'index.html',
    'sw.js',
    'manifest.webmanifest',
    'favicon-16.png',
    'favicon-32.png',
    'favicon-48.png',
]
# Files that only matter to GitHub Pages itself, kept so Jekyll never runs.
INCLUDE_DOT = ['.nojekyll']


def walk():
    """Yield (relative path, absolute path) for every file to publish."""
    for d in INCLUDE_DIRS:
        base = os.path.join(ROOT, d)
        for dirpath, dirnames, filenames in os.walk(base):
            dirnames[:] = sorted(x for x in dirnames if not x.startswith('.'))
            for f in sorted(filenames):
                if f.startswith('.'):
                    continue
                full = os.path.join(dirpath, f)
                yield os.path.relpath(full, ROOT), full
    for f in INCLUDE_FILES + INCLUDE_DOT:
        full = os.path.join(ROOT, f)
        if os.path.exists(full):
            yield f, full


def main():
    listing = list(walk())
    if '--list' in sys.argv:
        for rel, _ in listing:
            print(rel)
        print('---- %d files' % len(listing), file=sys.stderr)
        return 0

    if os.path.isdir(OUT):
        shutil.rmtree(OUT)
    os.makedirs(OUT, exist_ok=True)
    total = 0
    for rel, full in listing:
        dest = os.path.join(OUT, rel)
        os.makedirs(os.path.dirname(dest), exist_ok=True)
        shutil.copy2(full, dest)
        total += os.path.getsize(full)
    print('published %d files, %.1f MB, into _site/' % (len(listing), total / 1048576.0))
    return 0


if __name__ == '__main__':
    sys.exit(main())
