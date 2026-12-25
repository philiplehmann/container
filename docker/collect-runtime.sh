#!/bin/sh
# Collects what a distroless runtime image needs from the Debian packages of a build stage:
#
#   collect-runtime.sh <dest> <path>...
#
#   file (executable or shared library)  copied with every shared library it links (ldd)
#   directory                            copied recursively
#
# glibc is skipped, the distroless base images own it. Libraries loaded with dlopen are invisible to
# ldd: pass them as a path. The packages the files belong to are recorded in
# <dest>/var/lib/dpkg/status.d, as the distroless base images do, so SBOMs and vulnerability
# scanners still see them.
set -eu

dest="$1"
shift
status_dir="$dest/var/lib/dpkg/status.d"
mkdir -p "$status_dir"

# Packages owning a path. /lib is a symlink to /usr/lib, but some packages still list /lib/...
owners() {
  { dpkg -S "$1" 2>/dev/null || dpkg -S "${1#/usr}" 2>/dev/null || true; } |
    grep -v '^diversion ' | sed -e 's/: \/.*$//' -e 's/, /\n/g' -e 's/:[a-z0-9]*//g' | sort -u
}

register() {
  for package in "$@"; do
    [ -e "$status_dir/$package" ] && continue
    dpkg-query --status "$package" >"$status_dir/$package"
    copyright="/usr/share/doc/$package/copyright"
    if [ -e "$copyright" ]; then
      mkdir -p "$dest/usr/share/doc/$package"
      cp -L "$copyright" "$dest$copyright"
    fi
  done
}

# Copies a file under the name it is looked up by (the soname), with symlinks resolved.
copy_file() {
  path="$(realpath "$(dirname "$1")")/$(basename "$1")"
  packages="$(owners "$(realpath "$1")")"
  if [ -z "$packages" ]; then
    echo "no package owns $1" >&2
    exit 1
  fi
  [ "$packages" = libc6 ] && return
  mkdir -p "$dest$(dirname "$path")"
  cp -L --preserve=mode,timestamps "$path" "$dest$path"
  # shellcheck disable=SC2086 # one argument per package
  register $packages
}

for path in "$@"; do
  if [ -d "$path" ]; then
    mkdir -p "$dest$(dirname "$path")"
    cp -a "$path" "$dest$(dirname "$path")/"
    # shellcheck disable=SC2046 # one argument per package
    register $(owners "$path")
    continue
  fi
  copy_file "$path"
  libraries="$(ldd "$path")"
  if echo "$libraries" | grep 'not found' >&2; then
    exit 1
  fi
  for library in $(echo "$libraries" | awk '$2 == "=>" { print $3 }'); do
    copy_file "$library"
  done
done
