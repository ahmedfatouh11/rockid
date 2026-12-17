#!/usr/bin/env python3
"""DEPRECATED: use test/benchmark/run.js (see test/benchmark/README.md).

This script used to drive the app and read S.match.rocks[].obj — the colour
matcher's old shape — so it measured neither the frozen identifier nor any
labelled accuracy. It now delegates to the benchmark runner's unlabelled
--photos mode so old commands still work but measure the real pipeline.
For labelled top-1/top-3/family scoring, use a manifest:

    node test/benchmark/run.js --manifest bench/manifest.json --browser --out predictions.json
"""
import os
import subprocess
import sys

if __name__ == "__main__":
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    runner = os.path.join(root, "test", "benchmark", "run.js")
    print("nine_check.py is deprecated; delegating to test/benchmark/run.js --photos",
          file=sys.stderr)
    sys.exit(subprocess.call(["node", runner, "--photos"] + sys.argv[1:]))
