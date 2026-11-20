#!/bin/sh
# 不依赖 OpenWrt SDK，直接在本机把项目打成可 opkg 安装的 ipk（主程序 + LuCI 界面两个包）
# 依赖：node/npm（构建 bundle）、tar/gzip（打包）
# 产物：dist/tvbox-aggregator_<ver>_all.ipk、dist/luci-app-tvbox-aggregator_<ver>_all.ipk

set -e

ROOT=$(cd "$(dirname "$0")" && pwd)
PKG=tvbox-aggregator
LUCI_PKG=luci-app-tvbox-aggregator
PKG_FILES="$ROOT/openwrt/$PKG/files"
LUCI_DIR="$ROOT/openwrt/$LUCI_PKG"
PREBUILT="$ROOT/openwrt/$PKG/prebuilt/server.js"
ARCH=all
WORK="$ROOT/.ipk-build"

mkdir -p "$ROOT/dist"

# ─── 版本号：与 TvPower 一致 —— v<北京时间日期>_<当日序号> ───────
# 例：v2026.11.20_1，同日再构建递增 _2、_3…，跨日重置为 _1
# 序号 = 当天已有 tag 数 + 当天已产出包数 + 1（tag 计数兼容 CI 发布习惯）
DATE=$(TZ=Asia/Shanghai date +%Y.%m.%d)
TAG_SEQ=$(git -C "$ROOT" tag -l "v${DATE}_*" 2>/dev/null | sort -u | wc -l)
DIST_SEQ=$(ls "$ROOT/dist" 2>/dev/null | grep -o "v${DATE}_[0-9]*" | sort -u | wc -l)
SEQ=$(( TAG_SEQ + DIST_SEQ + 1 ))
VERSION="v${DATE}_${SEQ}"
# 兼容旧版：允许外部用 VERSION=xxx 覆盖
VERSION=${VERSION_OVERRIDE:-$VERSION}
echo "==> 版本：$VERSION"

pack_ipk() {
	name="$1"; depends="$2"; desc="$3"; data_dir="$4"
	with_work="$WORK/$name"
	rm -rf "$with_work/control" "$with_work/debian-binary" "$with_work/control.tar.gz" "$with_work/data.tar.gz"
	mkdir -p "$with_work/control"

	size=$(du -sb "$data_dir" | cut -f1)

	{
		echo "Package: $name"
		echo "Version: $VERSION"
		echo "Depends: $depends"
		echo "Section: net"
		echo "Priority: optional"
		echo "Architecture: $ARCH"
		echo "Installed-Size: $size"
		echo "Maintainer: gongwenjia <gongwenjia@foxmail.com>"
		echo "Description: $desc"
		echo "Source: https://gitee.com/gongwenjia/tvbox-source-aggregator"
	} > "$with_work/control/control"

	if [ -f "$with_work/conffiles" ]; then
		cp "$WORK/$name/conffiles" "$with_work/control/conffiles"
	fi

	printf '2.0\n' > "$with_work/debian-binary"
	tar --owner=0 --group=0 --numeric-owner -czf "$with_work/control.tar.gz" -C "$with_work/control" .
	tar --owner=0 --group=0 --numeric-owner -czf "$with_work/data.tar.gz" -C "$data_dir" .

	out="$ROOT/dist/${name}_${VERSION}_${ARCH}.ipk"
	rm -f "$out"
	# OpenWrt 22.03+ / 24.10 的 ipk 不是 ar 归档，而是 gzip tar：
	# ./debian-binary ./data.tar.gz ./control.tar.gz（这个顺序），opkg 只认这种
	tar --owner=0 --group=0 --numeric-owner -czf "$out" \
		-C "$with_work" ./debian-binary ./data.tar.gz ./control.tar.gz
	echo "    -> $out"
}

echo "==> 构建 node bundle"
npm --prefix "$ROOT" run build:node >/dev/null
cp "$ROOT/dist/server.js" "$PREBUILT"

# ─── 主程序包 ─────────────────────────────────────────
echo "==> 打包 $PKG"
D="$WORK/$PKG/data"
rm -rf "$WORK/$PKG" "$D"
mkdir -p "$D/usr/lib/$PKG" "$D/etc/init.d" "$D/etc/config" "$D/etc/uci-defaults" "$D/lib/upgrade/keep.d"
cp "$PREBUILT" "$D/usr/lib/$PKG/server.js"
cp "$PKG_FILES/etc/init.d/$PKG" "$D/etc/init.d/$PKG"
cp "$PKG_FILES/etc/config/$PKG" "$D/etc/config/$PKG"
cp "$PKG_FILES/etc/uci-defaults/95-$PKG" "$D/etc/uci-defaults/95-$PKG"
cp "$PKG_FILES/lib/upgrade/keep.d/$PKG" "$D/lib/upgrade/keep.d/$PKG"
chmod 755 "$D/usr/lib/$PKG/server.js" "$D/etc/init.d/$PKG" "$D/etc/uci-defaults/95-$PKG"
chmod 644 "$D/etc/config/$PKG" "$D/lib/upgrade/keep.d/$PKG"
printf '/etc/config/%s\n' "$PKG" > "$WORK/$PKG/conffiles"
pack_ipk "$PKG" "node" "TVBox 配置源聚合服务（OpenWrt / ImmortalWrt）；把多个订阅源合并为一个稳定地址，含定时刷新、测速、去重与管理后台。纯 JS，运行时依赖 node。" "$D"

# ─── LuCI 界面包 ──────────────────────────────────────
echo "==> 打包 $LUCI_PKG"
D2="$WORK/$LUCI_PKG/data"
rm -rf "$WORK/$LUCI_PKG" "$D2"
mkdir -p "$D2/www/luci-static/resources/view/tvbox-aggregator" "$D2/usr/share/luci/menu.d" "$D2/usr/share/rpcd/acl.d"
cp "$LUCI_DIR/htdocs/luci-static/resources/view/tvbox-aggregator/overview.js" \
	"$D2/www/luci-static/resources/view/tvbox-aggregator/overview.js"
cp "$LUCI_DIR/root/usr/share/luci/menu.d/$LUCI_PKG.json" "$D2/usr/share/luci/menu.d/$LUCI_PKG.json"
cp "$LUCI_DIR/root/usr/share/rpcd/acl.d/$LUCI_PKG.json" "$D2/usr/share/rpcd/acl.d/$LUCI_PKG.json"
chmod 644 "$D2/www/luci-static/resources/view/tvbox-aggregator/overview.js" \
	"$D2/usr/share/luci/menu.d/$LUCI_PKG.json" "$D2/usr/share/rpcd/acl.d/$LUCI_PKG.json"
pack_ipk "$LUCI_PKG" "luci-base, tvbox-aggregator" "TVBox 聚合服务的 LuCI 界面（状态查看、参数配置、手动触发聚合）。" "$D2"

rm -rf "$WORK"
echo "==> 全部完成"
