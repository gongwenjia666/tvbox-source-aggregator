# OpenWrt / ImmortalWrt 软件包定义（ipk）
# 用法：把本目录（openwrt/tvbox-aggregator）软链或拷贝到 OpenWrt SDK 的 package/ 下再编译
#   ln -s $(pwd)/openwrt/tvbox-aggregator ~/openwrt/package/tvbox-aggregator
#   make package/tvbox-aggregator/compile
# 说明：服务端为单文件 JS bundle（prebuilt/server.js 由仓库根 build-ipk.sh 生成），
# 因此无需在 SDK 内跑 npm，ipk 架构为 all，任何跑得动 node 的架构都能用。

include $(TOPDIR)/rules.mk

PKG_NAME:=tvbox-aggregator
# 版本号与 TvPower 一致：v<北京时间日期>_<当日序号>（手动出包由 build-ipk.sh 计算，
# SDK 内只能取日期部分；需要精确序号时用 make PKG_VERSION=v2026.11.20_2 ...）
PKG_VERSION:=$(or $(VERSION_NAME),v$(shell TZ=Asia/Shanghai date +%Y.%m.%d)_1)
PKG_RELEASE:=1

PKG_LICENSE:=MIT
PKG_MAINTAINER:=gongwenjia <gongwenjia@foxmail.com>
PKG_BUILD_DIR:=$(BUILD_DIR)/$(PKG_NAME)-$(PKG_VERSION)

include $(INCLUDE_DIR)/package.mk

define Package/tvbox-aggregator
  SECTION:=net
  CATEGORY:=Network
  TITLE:=TVBox 配置源聚合服务
  URL:=https://gitee.com/gongwenjia/tvbox-source-aggregator
  DEPENDS:=+node115
  PKGARCH:=all
endef

define Package/tvbox-aggregator/description
  把多个 TVBox 订阅源聚合为一个稳定配置地址，内置定时刷新、测速、去重、管理后台。
  纯 JS 实现，依赖系统的 node 运行时。
endef

define Build/Prepare
	mkdir -p $(PKG_BUILD_DIR)
	$(CP) $(CURDIR)/prebuilt/server.js $(PKG_BUILD_DIR)/server.js
endef

define Build/Compile
endef

define Package/tvbox-aggregator/install
	$(INSTALL_DIR) $(1)/usr/lib/tvbox-aggregator
	$(INSTALL_BIN) $(PKG_BUILD_DIR)/server.js $(1)/usr/lib/tvbox-aggregator/server.js
	$(INSTALL_DIR) $(1)/etc/init.d
	$(INSTALL_BIN) ./files/etc/init.d/tvbox-aggregator $(1)/etc/init.d/tvbox-aggregator
	$(INSTALL_DIR) $(1)/etc/config
	$(INSTALL_CONF) ./files/etc/config/tvbox-aggregator $(1)/etc/config/tvbox-aggregator
	$(INSTALL_DIR) $(1)/etc/uci-defaults
	$(INSTALL_BIN) ./files/etc/uci-defaults/95-tvbox-aggregator $(1)/etc/uci-defaults/95-tvbox-aggregator
	$(INSTALL_DIR) $(1)/lib/upgrade/keep.d
	$(INSTALL_DATA) ./files/lib/upgrade/keep.d/tvbox-aggregator $(1)/lib/upgrade/keep.d/tvbox-aggregator
endef

define Package/tvbox-aggregator/conffiles
/etc/config/tvbox-aggregator
endef

define Package/tvbox-aggregator/postinst
#!/bin/sh
[ -n "$${IPKG_INSTROOT}" ] && exit 0
/etc/init.d/tvbox-aggregator enable 2>/dev/null
/etc/init.d/tvbox-aggregator restart 2>/dev/null
rm -rf /tmp/luci-indexcache /tmp/luci-modulecache 2>/dev/null
exit 0
endef

define Package/tvbox-aggregator/prerm
#!/bin/sh
[ -n "$${IPKG_INSTROOT}" ] && exit 0
/etc/init.d/tvbox-aggregator stop 2>/dev/null
/etc/init.d/tvbox-aggregator disable 2>/dev/null
exit 0
endef

$(eval $(call BuildPackage,tvbox-aggregator))
