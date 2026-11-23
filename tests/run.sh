#!/bin/sh
# Runs both test projects: the check (no display) and the window (never on the
# person's screen when it can be helped: a virtual display on Linux, a private
# desktop on Windows).
#
# It uses ../bintana/build/bintana when there is one, else the bintana on PATH;
# BINTANA=/path/to/bintana chooses another. HOURS_KEEP=<dir> keeps the
# pictures the tests paint.
set -e
here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/.." && pwd)

windows=
case "$(uname -s)" in
    MINGW*|MSYS*|CYGWIN*) windows=1 ;;
esac

sib="$root/../bintana/build/bintana"
[ -n "$windows" ] && sib="$sib.exe"
if [ -n "$BINTANA" ]; then bin=$BINTANA; elif [ -x "$sib" ]; then bin=$sib; else bin=$(command -v bintana); fi
echo "using $bin"

# The window test needs the application's forms and resources beside its own
# project.btp, since a .form is looked for under the project being run. They
# are copied, not linked -- a symlink arrives on a Windows checkout as a text
# file holding the path -- afresh every run, so they cannot go stale; .gitignore
# keeps them out of the repository.
ui="$here/ui"
for f in "$root"/forms/*.form; do
    rm -rf "$ui/$(basename "$f")"
    cp "$f" "$ui/"
done
for r in app.css icons po; do
    rm -rf "${ui:?}/$r"
    cp -R "$root/$r" "$ui/$r"
done

# The words are the msgids and the dates C's, so the expected text is fixed;
# the machine's zone is Buenos Aires, so "today" and Zone.Local are known.
export LC_ALL=C.UTF-8 LANGUAGE=C TZ=America/Argentina/Buenos_Aires
cfg=$(mktemp -d)
trap 'rm -rf "$cfg"' EXIT
export XDG_CONFIG_HOME="$cfg"

echo "== check"; "$bin" "$here/check"

echo "== ui"
if [ -z "$windows" ]; then
    xvfb-run -a "$bin" "$ui"
else
    # The runtime's private desktop (tests/win-desktop.c), which its own runner
    # builds beside the binary: the windows open where nobody sees them. And no
    # IME, as the runtime's suite does: GTK's Win32 IME filter crashes on a
    # context already destroyed.
    export GTK_IM_MODULE=${GTK_IM_MODULE-none}
    helper="$(dirname "$bin")/win-desktop.exe"
    if [ -x "$helper" ]; then
        "$helper" "$bin" "$ui"
    else
        echo "no $helper (the runtime's tests/run.sh builds it): this run uses the real screen" >&2
        "$bin" "$ui"
    fi
fi
