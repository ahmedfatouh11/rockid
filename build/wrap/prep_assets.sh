#!/bin/bash
set -e
cd "$(dirname "$0")"
rsync -a --delete /downloads/rockid-site/app/ assets/www/
rm -f assets/www/_*.html
python3 inline_data.py
