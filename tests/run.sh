#!/bin/sh
# Runs both test projects: the check (no display) and the window (always on a
# virtual display, never on the person's screen).
#
# It uses ../bintana/build/bintana when there is one, else the bintana on PATH;
# BINTANA=/path/to/bintana chooses another. HOURS_KEEP=<dir> keeps the
# pictures the tests paint.
set -e
here=$(cd "$(dirname "$0")" && pwd)
sib="$here/../../bintana/build/bintana"
if [ -n "$BINTANA" ]; then bin=$BINTANA; elif [ -x "$sib" ]; then bin=$sib; else bin=$(command -v bintana); fi
echo "using $bin"
# The words are the msgids and the dates C's, so the expected text is fixed;
# the machine's zone is Buenos Aires, so "today" and Zone.Local are known.
export LC_ALL=C.UTF-8 LANGUAGE=C TZ=America/Argentina/Buenos_Aires
cfg=$(mktemp -d)
trap 'rm -rf "$cfg"' EXIT
echo "== check"; XDG_CONFIG_HOME="$cfg" "$bin" "$here/check"
echo "== ui";    XDG_CONFIG_HOME="$cfg" xvfb-run -a "$bin" "$here/ui"
