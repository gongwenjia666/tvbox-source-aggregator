#!/bin/sh
# 不依赖 OpenWrt SDK，直接在本机把项目打成可 opkg 安装的 ipk
# 依赖：node/npm（构建 bundle）、ar/tar/gzip（打包）
# 产物：dist/tvbox-aggregator_<version>_all.ipk

set -e

ROOT=$(cd "$(dirname "$0")" && pwd)
PKG=tvbox-aggregator
PKG_FILES="$ROOT/openwrt/$PKG/files"
PREBUILT="$ROOT/openwrt/$PKG/prebuilt/server.js"
VERSION=$(node -p "require('$ROOT/package.json').version")
ARCH=all
OUT="$ROOT/dist/${PKG}_${VERSION}_${ARCH}.ipk"
WORK="$ROOT/.ipk-build"

echo "==> 构建 node bundle"
npm run build:node >/dev/null
cp "$ROOT/dist/server.js" "$PREBUILT"

echo "==> 准备 ipk 目录结构"
rm -rf "$WORK"
mkdir -p "$WORK/control" "$WORK/data"

mkdir -p "$WORK/data/usr/lib/$PKG" "$WORK/data/etc/init.d" "$WORK/data/etc/config" \
	"$WORK/data/etc/uci-defaults" "$WORK/data/lib/upgrade/keep.d"
cp "$PREBUILT" "$WORK/data/usr/lib/$PKG/server.js"
cp "$PKG_FILES/etc/init.d/$PKG" "$WORK/data/etc/init.d/$PKG"
cp "$PKG_FILES/etc/config/$PKG" "$WORK/data/etc/config/$PKG"
cp "$PKG_FILES/etc/uci-defaults/95-$PKG" "$WORK/data/etc/uci-defaults/95-$PKG"
cp "$PKG_FILES/lib/upgrade/keep.d/$PKG" "$WORK/data/lib/upgrade/keep.d/$PKG"
chmod 644 "$WORK/data/lib/upgrade/keep.d/$PKG"
chmod 755 "$WORK/data/usr/lib/$PKG/server.js" "$WORK/data/etc/init.d/$PKG" "$WORK/data/etc/uci-defaults/95-$PKG"
chmod 644 "$WORK/data/etc/config/$PKG"

SIZE=$(du -sb "$WORK/data" | cut -f1)

cat > "$WORK/control/control" <<EOF
Package: $PKG
Version: $VERSION
Depends: node
Section: net
Priority: optional
Architecture: $ARCH
Installed-Size: $SIZE
Maintainer: gongwenjia <gongwenjia@foxmail.com>
Description: TVBox 配置源聚合服务（OpenWrt / ImmortalWrt）
 把多个 TVBox 订阅源聚合为一个稳定地址，内置定时刷新、测速、去重与管理后台。
 纯 JS 实现，运行时依赖系统 node 包。
Source: https://gitee.com/gongwenjia/tvbox-source-aggregator
EOF

cat > "$WORK/control/conffiles" <<EOF
/etc/config/$PKG
EOF

printf '2.0\n' > "$WORK/debian-binary"

echo "==> 打包 ar"
tar --owner=0 --group=0 --numeric-owner -czf "$WORK/control.tar.gz" -C "$WORK/control" .
tar --owner=0 --group=0 --numeric-owner -czf "$WORK/data.tar.gz" -C "$WORK/data" .

rm -f "$OUT"
ar rc "$OUT" "$WORK/debian-binary" "$WORK/control.tar.gz" "$WORK/data.tar.gz"
rm -rf "$WORK"

echo "==> 完成：$OUT"
