#!/bin/sh
# Stellt den Ordner release/ zusammen: Paket der lokalen Ablage (ZIP), ablage.gs für Google und die PDFs.
# Aufruf: sh bauen/release.sh   (vorher: node bauen/bauen.mjs und die Anleitungen bauen)
cd "$(dirname "$0")/.." || exit 1
set -e
node bauen/bauen.mjs
node docs/handbuch/bauen.mjs >/dev/null
node docs/notfallplan/bauen.mjs >/dev/null
node docs/probefest/bauen.mjs >/dev/null
rm -rf lokal/paket
node lokal/paket.mjs >/dev/null
mkdir -p release
rm -f release/guthabenkasse-lokal.zip
(cd lokal && python3 -c "
import zipfile, os
z = zipfile.ZipFile('../release/guthabenkasse-lokal.zip', 'w', zipfile.ZIP_DEFLATED)
for r, d, f in os.walk('paket'):
    for n in sorted(f): z.write(os.path.join(r, n), os.path.join('guthabenkasse-lokal', os.path.relpath(os.path.join(r, n), 'paket')))
z.close()")
cp ablage.gs release/ablage.gs
cp docs/handbuch/Guthabenkasse-Anleitung.pdf docs/handbuch/Guthabenkasse-Kurzkarten.pdf docs/notfallplan/Notfallplan-Guthabenkasse.pdf docs/probefest/Probefest-Plan.pdf release/
V=$(grep -o "const VERSION = '[0-9.]*'" bauen/bauen.mjs | grep -o "[0-9.]*")
echo "Fassung $V, Skriptfassung $(grep -o 'SKRIPT_VERSION = \"[0-9.]*\"' ablage.gs | grep -o '[0-9.]*')" > release/VERSION.txt
ls -la release
