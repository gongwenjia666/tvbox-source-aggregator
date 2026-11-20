# LuCI 界面包（OpenWrt / ImmortalWrt，luci-24.10 JS 前端）
# 用法：把本目录软链/拷贝到 OpenWrt SDK 的 package/ 下，并确保 feeds/luci 已加载：
#   ln -s $(pwd)/openwrt/luci-app-tvbox-aggregator ~/openwrt/package/luci-app-tvbox-aggregator
#   make package/luci-app-tvbox-aggregator/compile

include $(TOPDIR)/rules.mk

PKG_NAME:=luci-app-tvbox-aggregator
PKG_VERSION:=2.0.0
PKG_RELEASE:=1

PKG_LICENSE:=MIT
PKG_MAINTAINER:=gongwenjia <gongwenjia@foxmail.com>

LUCI_TITLE:=LuCI app for TVBox Source Aggregator
LUCI_DESCRIPTION:=Web UI to configure and monitor tvbox-aggregator on the router
LUCI_DEPENDS:=+luci-base +tvbox-aggregator
LUCI_PKGARCH:=all

include $(TOPDIR)/feeds/luci/luci.mk

# $(eval $(call BuildPackage,$(PKG_NAME)))
