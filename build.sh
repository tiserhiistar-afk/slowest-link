#!/bin/bash
# Builds the packages for both processor types.
#   ./build.sh            both
#   ./build.sh x86_64     one of them
# Needs: Go 1.24 or later, python3, dpkg-deb, bzip2.
# All file times are fixed: the same source and the same tools give the same packages, bit for bit.
set -euo pipefail
export SOURCE_DATE_EPOCH=1767225600 LC_ALL=C.UTF-8
cd "$(dirname "$0")"

get() { python3 -c "import json;print(json.load(open('app.json'))['$1'])"; }
ID=$(get id); VERSION=$(get version); REPO=$(get repo); MAINTAINER=$(get maintainer)
OUT=build/output
rm -rf build && mkdir -p "$OUT"

# The page.
rm -rf build/webui && cp -r webui build/webui
sed -i "s/@VERSION@/${VERSION}/g" build/webui/index.html
tar --sort=name --mtime='2026-01-01 00:00Z' --owner=0 --group=0 --numeric-owner --mode=u=rwX,go=rX \
    -cjf webui.bz2 -C build/webui .

for PLATFORM in ${1:-x86_64 aarch64}; do
    case "$PLATFORM" in
        x86_64)  ARCH=amd64 ;;
        aarch64) ARCH=arm64 ;;
        *) echo "unknown platform: $PLATFORM" >&2; exit 1 ;;
    esac
    ROOT="build/$PLATFORM"; APP="$ROOT/usr/local/$ID"
    mkdir -p "$APP"/{bin,images/icons,init.d,data,logs} "$ROOT/DEBIAN"

    (cd src && CGO_ENABLED=0 GOOS=linux GOARCH=$ARCH \
        go build -trimpath -buildvcs=false -ldflags "-s -w -X main.version=$VERSION" -o "../$APP/bin/$ID" .)
    python3 tools/lang.py
    python3 tools/config.py "$PLATFORM" > "$APP/config.ini"
    cp "$ID.lang" "$ID.env" webui.bz2 LICENSE "$APP/"
    cp THIRD-PARTY.md "$APP/"
    cp "images/icons/$ID.svg" "$APP/images/icons/"
    cp "init.d/$ID.service" "$APP/init.d/"

    sed -e "s/@VERSION@/$VERSION/" -e "s/@ARCH@/$ARCH/" -e "s|@REPO@|$REPO|" \
        -e "s/@MAINTAINER@/$MAINTAINER/" DEBIAN/control > "$ROOT/DEBIAN/control"
    cp DEBIAN/postinst DEBIAN/prerm DEBIAN/postrm "$ROOT/DEBIAN/"
    find "$ROOT" -type d -exec chmod 755 {} +
    find "$ROOT" -type f -exec chmod 644 {} +
    chmod 755 "$APP/bin/$ID" "$ROOT/DEBIAN/"{postinst,prerm,postrm}

    find "$ROOT" -exec touch -h -d "@$SOURCE_DATE_EPOCH" {} +
    dpkg-deb -Zxz --build --root-owner-group "$ROOT" "$OUT/${ID}_${PLATFORM}.deb" >/dev/null
done
(cd "$OUT" && sha256sum ./*.deb > SHA256SUMS)
ls -l "$OUT"
