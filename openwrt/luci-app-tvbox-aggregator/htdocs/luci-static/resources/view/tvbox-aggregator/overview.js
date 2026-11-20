'use strict';
'require view';
'require form';
'require uci';
'require ui';
'require poll';
'require rpc';
'require fs';

var SERVICE = 'tvbox-aggregator';
var RCD = '/etc/rc.d/S95tvbox-aggregator';

var callServiceList = rpc.declare({
	object: 'service', method: 'list', params: [ 'name', 'verbose' ], expect: { }
});
var callServiceStart = rpc.declare({
	object: 'service', method: 'start', params: [ 'name' ], expect: { }
});
var callServiceStop = rpc.declare({
	object: 'service', method: 'stop', params: [ 'name' ], expect: { }
});
var callServiceRestart = rpc.declare({
	object: 'service', method: 'restart', params: [ 'name' ], expect: { }
});
var callServiceEnable = rpc.declare({
	object: 'service', method: 'enable', params: [ 'name' ], expect: { }
});
var callServiceDisable = rpc.declare({
	object: 'service', method: 'disable', params: [ 'name' ], expect: { }
});

function apiBase() {
	var port = uci.get('tvbox-aggregator', 'main', 'port') || '5678';
	return location.protocol + '//' + location.hostname + ':' + port;
}

function fetchStatus() {
	return fetch(apiBase() + '/status-data', { cache: 'no-store' })
		.then(function (r) {
			if (!r.ok) throw new Error('HTTP ' + r.status);
			return r.json();
		});
}

function fetchRunning() {
	return callServiceList(SERVICE, true).then(function (list) {
		var s = list ? list[SERVICE] : null;
		return !!(s && s.instances && Object.keys(s.instances).length > 0);
	}).catch(function () { return false; });
}

function fetchEnabled() {
	return fs.stat(RCD).then(function () { return true; }).catch(function () { return false; });
}

function triggerRefresh() {
	var token = uci.get('tvbox-aggregator', 'main', 'admin_token') || '';
	return fetch(apiBase() + '/refresh', {
		method: 'POST',
		headers: { 'Authorization': 'Bearer ' + token }
	}).then(function (r) {
		if (!r.ok) throw new Error('HTTP ' + r.status);
		return r.json();
	});
}

return view.extend({
	load: function () {
		return uci.load('tvbox-aggregator').then(function () {
			return Promise.all([
				fetchStatus().catch(function () { return null; }),
				fetchRunning(),
				fetchEnabled()
			]);
		});
	},

	render: function (data) {
		var status = data[0], running = data[1], enabled = data[2];

		// ─── 服务控制 ────────────────────────────────
		var stateLabel = E('strong', {}, running ? _('运行中') : _('已停止'));
		var stateHint = E('span', { 'style': 'margin-left:.5em;opacity:.8' },
			running ? '5678' : _('未监听'));

		function setState(run, en) {
			running = run;
			enabled = en;
			stateLabel.textContent = run ? _('运行中') : _('已停止');
			stateLabel.style.color = run ? 'var(--success-color, #2e7d32)' : 'var(--error-color, #c62828)';
			stateHint.textContent = run ? (uci.get('tvbox-aggregator', 'main', 'port') || '5678') : _('未监听');
			btnEnable.textContent = en ? _('关闭开机自启') : _('开启开机自启');
		}

		function busy(fn) {
			return function (ev) {
				var b = ev.currentTarget;
				if (b.disabled) return;
				b.disabled = true;
				return fn().then(function () {
					return Promise.all([ fetchRunning(), fetchEnabled() ]);
				}).then(function (r) {
					setState(r[0], r[1]);
					return fetchStatus().then(applyStatus).catch(function () { });
				}).catch(function (e) {
					ui.addNotification(null, E('p', {}, _('操作失败：') + e.message), 'error');
				}).finally(function () {
					b.disabled = false;
				});
			};
		}

		var btnStart = E('button', {
			'class': 'btn cbi-button cbi-button-apply',
			'click': busy(function () { return callServiceStart(SERVICE); })
		}, _('启动'));

		var btnStop = E('button', {
			'class': 'btn cbi-button cbi-button-reset',
			'click': busy(function () { return callServiceStop(SERVICE); })
		}, _('停止'));

		var btnRestart = E('button', {
			'class': 'btn cbi-button',
			'click': busy(function () { return callServiceRestart(SERVICE); })
		}, _('重启'));

		var btnEnable = E('button', {
			'class': 'btn cbi-button',
			'click': busy(function () {
				return enabled ? callServiceDisable(SERVICE) : callServiceEnable(SERVICE);
			})
		}, enabled ? _('关闭开机自启') : _('开启开机自启'));

		setState(running, enabled);

		var controlBox = E('div', { 'class': 'cbi-section' }, [
			E('h3', {}, _('服务控制')),
			E('p', {}, [ _('当前状态：'), stateLabel, stateHint ]),
			E('div', { 'style': 'display:flex;gap:.5em;flex-wrap:wrap' }, [
				btnStart, btnStop, btnRestart, btnEnable
			])
		]);

		// ─── 运行状态 ────────────────────────────────
		var cells = {};
		var rowDefs = [
			['lastUpdate', _('最近聚合时间')],
			['sourceCount', _('手动源')],
			['macCMSCount', _('采集站源')],
			['liveSourceCount', _('直播源')],
			['sites', _('合并后站点')],
			['parses', _('解析接口')],
			['lives', _('直播频道')]
		];

		var rows = rowDefs.map(function (d) {
			cells[d[0]] = E('td', {}, '—');
			return E('tr', { 'class': 'tr' }, [
				E('td', { 'class': 'th' }, d[1]),
				cells[d[0]]
			]);
		});

		function applyStatus(s) {
			rowDefs.forEach(function (d) {
				var v = s ? s[d[0]] : null;
				cells[d[0]].textContent = (v === null || v === undefined || v === '') ? '—' : String(v);
			});
		}
		applyStatus(status);

		var apiHint = E('p', { 'class': 'cbi-section-descr' },
			_('状态来自 5678 端口的 /status-data；全是“—”通常是服务没起来或端口不通。'));

		var busyRefresh = false;
		var btnRefreshAgg = E('button', {
			'class': 'btn cbi-button cbi-button-apply',
			'click': function (ev) {
				if (busyRefresh) return;
				busyRefresh = true;
				ev.currentTarget.disabled = true;
				ui.showModal(_('正在聚合'), [ E('p', { 'class': 'spinning' }, _('等待服务端完成抓取与测速…')) ]);
				triggerRefresh().then(function () {
					return fetchStatus();
				}).then(function (s) {
					applyStatus(s);
					ui.hideModal();
					ui.addNotification(null, E('p', {}, _('聚合完成')), 'success');
				}).catch(function (e) {
					ui.hideModal();
					ui.addNotification(null, E('p', {},
						_('聚合失败：') + e.message + (running ? '' : _('（服务未运行，先点上面的“启动”）'))), 'error');
				}).finally(function () {
					busyRefresh = false;
					ev.currentTarget.disabled = false;
				});
			}
		}, _('立即聚合'));

		var btnReload = E('button', {
			'class': 'btn cbi-button',
			'click': function () {
				fetchStatus().then(applyStatus).catch(function () {
					applyStatus(null);
					ui.addNotification(null, E('p', {}, _('获取状态失败，服务可能未运行')), 'error');
				});
			}
		}, _('刷新状态'));

		var statusBox = E('div', { 'class': 'cbi-section' }, [
			E('h3', {}, _('运行状态')),
			E('table', { 'class': 'table' }, [ E('tbody', {}, rows) ]),
			apiHint,
			E('div', { 'style': 'margin-top:.75em;display:flex;gap:.5em;flex-wrap:wrap' }, [
				btnRefreshAgg,
				btnReload,
				E('a', {
					'class': 'btn cbi-button',
					'href': apiBase() + '/admin',
					'target': '_blank',
					'rel': 'noopener'
				}, _('打开完整管理后台'))
			])
		]);

		poll.add(function () {
			return Promise.all([ fetchStatus().catch(function () { return null; }), fetchRunning() ])
				.then(function (r) {
					applyStatus(r[0]);
					setState(r[1], enabled);
				});
		}, 10);

		// ─── 配置表单 ────────────────────────────────
		var m = new form.Map('tvbox-aggregator', _('TVBox 聚合服务'),
			_('把多个 TVBox 订阅源聚合成一个稳定地址，由 procd 托管运行。'));

		var s = m.section(form.NamedSection, 'main', 'tvbox-aggregator', _('基础设置'));
		s.anonymous = true;

		var o = s.option(form.Flag, 'enabled', _('启用服务'),
			_('关闭后开机不会自启，已运行的进程需手动停止。'));
		o.rmempty = false;
		o.default = '1';

		o = s.option(form.Value, 'port', _('监听端口'));
		o.datatype = 'port';
		o.placeholder = '5678';
		o.rmempty = false;

		o = s.option(form.Value, 'data_dir', _('数据目录'),
			_('配置、源列表和缓存都存放于此，sysupgrade 会保留。'));
		o.placeholder = '/etc/tvbox-aggregator';

		o = s.option(form.Value, 'admin_token', _('管理口令'),
			_('后台 /admin 和 /refresh 接口使用，首次安装时自动生成。'));
		o.password = true;
		o.rmempty = false;

		o = s.option(form.Value, 'refresh_token', _('刷新口令（可选）'),
			_('仅用于 /refresh 外部触发，留空表示只校验管理口令。'));
		o.password = true;

		o = s.option(form.Value, 'cron_schedule', _('定时聚合 cron'),
			_('标准 5 段 cron，例如 0 5 * * * 表示每天 05:00。'));
		o.placeholder = '0 5 * * *';

		return m.render().then(function (node) {
			node.insertBefore(controlBox, node.firstChild);
			node.insertBefore(statusBox, controlBox.nextSibling);
			return node;
		});
	},

	handleSaveApply: function (ev, mode) {
		return this.super('handleSaveApply', [ev, mode]).then(function () {
			return callServiceRestart(SERVICE);
		}).then(function () {
			ui.addNotification(null, E('p', {}, _('服务已重启，新配置生效')), 'info');
		}).catch(function (e) {
			ui.addNotification(null, E('p', {}, _('重启服务失败：') + e.message), 'error');
		});
	}
});
