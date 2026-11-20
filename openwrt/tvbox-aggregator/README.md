# tvbox-aggregator —— OpenWrt / ImmortalWrt ipk

把 [`tvbox-source-aggregator`](https://gitee.com/gongwenjia/tvbox-source-aggregator) 这个 Node 服务端装成 OpenWrt 软件包，
不跑 Docker、不依赖 Cloudflare Worker，直接在路由器上由 procd 托管。

## 适配情况

- 目标：ImmortalWrt 24.10.6（openwrt-24.10 分支，opkg + ipk），JDCloud RE-CP-03 / mediatek-filogic / aarch64
- 包架构：`all`（服务端是单文件纯 JS bundle，任何能跑 node 的架构都能用：aarch64 / arm / mips / x86）
- 运行时依赖：`node`（OpenWrt 官方 feed 里的 node 包，`opkg install node`）
- 存储：默认落到 JSON 文件（`/etc/tvbox-aggregator/tvbox-data.json`）。
  没有打包 `better-sqlite3`（native 模块，交叉编译很麻烦），程序检测不到会自动降级到 JSON，功能一致。

## 版本号规则

与 TvPower 项目统一：**`v<北京时间日期>_<当日序号>`**，例如 `v2026.11.20_1`。

- 同日再打一次包自动变成 `_2`、`_3`…，跨日重置为 `_1`
- 序号 = 当天已有的 `v日期_*` git tag 数 + 当天已产出的包数 + 1，CI 和本地构建都不会撞号
- ipk 的 `Version` 字段、文件名、Release tag 全部用这同一个字符串
- 也可以用 `VERSION_OVERRIDE=v2026.11.20_9 ./build-ipk.sh` 手动指定

## 安装

两个包：`tvbox-aggregator`（服务本体）+ `luci-app-tvbox-aggregator`（LuCI 界面，依赖前者）。

```sh
# 1. 装 node 运行时（约 30MB+，装之前先看 /overlay 剩余空间）
opkg update
opkg install node

# 2. 两个 ipk 一起装（放同一目录，让 opkg 自己解析依赖）
opkg install ./tvbox-aggregator_v2026.11.20_2_all.ipk ./luci-app-tvbox-aggregator_v2026.11.20_2_all.ipk

# 3. 启动 / 开机自启
/etc/init.d/tvbox-aggregator enable
/etc/init.d/tvbox-aggregator start
```

LuCI 里也可以：系统 → 软件包 → 上传软件包安装（两个都传），装完在 系统 → 启动项 里启用 `tvbox-aggregator`。

首次安装会自动建 `/etc/tvbox-aggregator` 并把 `admin_token` 换成随机串，查看方式：

```sh
uci get tvbox-aggregator.main.admin_token
```

## LuCI 界面

装完 luci 包后，后台多出 **服务 → TVBox 聚合**：

- **服务控制**：显示运行中 / 已停止，支持启动、停止、重启、开关开机自启（走 ubus 调 procd，不用 SSH）
- **运行状态**：最近聚合时间、手动源 / 采集站源 / 直播源数量、合并后站点数、解析数、直播频道数，10 秒自动刷新
- **立即聚合**：网页上直接触发一次抓取+测速，跑完弹提示（用 UCI 里的管理口令调 `/refresh`）
- **参数配置**：启用开关、监听端口、数据目录、管理口令、刷新口令、定时 cron
- **保存并应用**：写完 UCI 后通过 ubus 重启 `tvbox-aggregator` 服务，配置立刻生效
- 另有「打开完整管理后台」直达 `:5678/admin`（源管理、黑白名单、测速、配置编辑器都在那边）

> 为了这个页面，分支里给服务端加了跨端口 CORS（`Access-Control-Allow-Origin: *` + OPTIONS 预检 + 允许 `Authorization` 头）。
> 因为 LuCI 页面在 80 端口、服务在 5678，不放开就没法读状态和触发 `/refresh`。只在局域网内网可达，介意的话可以改成固定 Origin。

## 配置（UCI）

`/etc/config/tvbox-aggregator`：

| 选项 | 默认 | 说明 |
| --- | --- | --- |
| `enabled` | `1` | 是否随系统启动 |
| `port` | `5678` | 监听端口 |
| `data_dir` | `/etc/tvbox-aggregator` | 数据目录（配置、源列表、缓存都在这，sysupgrade 保留） |
| `admin_token` | 随机生成 | 后台口令 |
| `refresh_token` | 空 | `/refresh` 接口的校验口令，留空不校验 |
| `cron_schedule` | `0 5 * * *` | 定时聚合的 cron 表达式，程序内调度 |
| `speed_timeout_ms` / `site_timeout_ms` / `fetch_timeout_ms` | 空 | 三个超时，留空用程序默认 |

改完配置：

```sh
uci set tvbox-aggregator.main.port='5678'
uci commit tvbox-aggregator
/etc/init.d/tvbox-aggregator restart
```

## 两种编译方式

**A. 本机直接出 ipk（不需要 SDK，推荐）**

```sh
./build-ipk.sh
# 产物：
#   dist/tvbox-aggregator_v2026.11.20_2_all.ipk
#   dist/luci-app-tvbox-aggregator_v2026.11.20_2_all.ipk
```

需要本机有 node/npm、tar/gzip。脚本会先 `npm run build:node` 生成 bundle，再按 24.10 的 ipk 格式打包 —— 
注意 **22.03 之后 ipk 不是 ar 归档**，而是 gzip tar：`./debian-binary` + `./data.tar.gz` + `./control.tar.gz`（这个顺序），
用 `ar` 打出来的包 opkg 会报 `Malformed package file`。bundle 会同时存到 `openwrt/tvbox-aggregator/prebuilt/server.js`。

**B. OpenWrt SDK / 固件源码树里编**

```sh
ln -s $(pwd)/openwrt/tvbox-aggregator ~/openwrt/package/tvbox-aggregator
ln -s $(pwd)/openwrt/luci-app-tvbox-aggregator ~/openwrt/package/luci-app-tvbox-aggregator
make package/tvbox-aggregator/compile V=s
make package/luci-app-tvbox-aggregator/compile V=s
# 产物：bin/packages/<arch>/base/*.ipk
```

## 升级与卸载

```sh
opkg install tvbox-aggregator_<新版本>_all.ipk   # 覆盖升级，/etc/config 会保留
/etc/init.d/tvbox-aggregator stop
opkg remove tvbox-aggregator                     # 配置和数据目录默认保留，需要清就手动删 /etc/tvbox-aggregator
```

## 注意

- node 在这类路由器上常驻大约 40–70MB 内存，512MB 内存的机器跑得动，但别和一堆重服务挤在一起。
- 聚合任务（抓源、测速）是 CPU/网络突发，放在 `cron_schedule` 的凌晨时段更稳。
- 端口别和 LuCI（80/443）、其他代理面板冲突。
