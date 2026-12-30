// 智能体办公室：WorkBuddy 账号卡片（登录入口 + 账号信息展示）
const $ = id => document.getElementById(id)
let data = null, error = '', inflight = false

const containers = () => [...document.querySelectorAll('[data-wb-account]')]
const visible = () => containers().some(el => {
  const dialog = el.closest('dialog')
  return dialog ? dialog.open : true
})
function esc(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]))
}
function mask(uid) {
  const s = String(uid || '')
  return s.length > 12 ? s.slice(0, 8) + '…' + s.slice(-4) : s
}
function fmtDate(ms) {
  if (!ms) return '—'
  const d = new Date(ms)
  const p = n => String(n).padStart(2, '0')
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate())
}
function num(v) {
  const n = Number(v)
  if (!Number.isFinite(n)) return '—'
  return (Math.round(n * 100) / 100).toLocaleString('zh-CN')
}
function html() {
  if (error) {
    return '<div class="wbAccRow"><div class="wbAccMain"><strong>账号状态读取失败</strong><small>' + esc(error) + '</small></div><button data-wb-action="refresh">重试</button></div>'
  }
  if (!data) return '<div class="wbAccRow"><div class="wbAccMain"><strong>正在读取账号信息…</strong></div></div>'
  const account = data.account || {}, login = data.login || {}
  if (login.state === 'waiting') {
    const link = login.url ? '<small><a class="wbAccLink" href="' + esc(login.url) + '" target="_blank" rel="noopener">若浏览器窗口未弹出，点此打开授权页面 ↗</a></small>' : ''
    return '<div class="wbAccRow"><div class="wbAccMain"><strong>等待在浏览器完成登录…</strong><small>已打开独立的授权窗口；在该窗口用要接入的 WorkBuddy 账号登录，成功后窗口会自动关闭并保存账号信息。</small>' + link + '</div><button data-wb-action="cancel">取消登录</button></div>'
  }
  if (account.loggedIn) {
    const initial = [...String(account.nickname || 'W')][0] || 'W'
    const expired = !!account.sessionExpired
    const badge = expired ? '<span class="wbAccBadge wbAccBadgeErr">登录已失效</span>' : '<span class="wbAccBadge">已登录</span>'
    const lines = []
    if (account.uin) lines.push('账号：' + esc(account.uin))
    else if (account.uid) lines.push('账号 ID：' + esc(mask(account.uid)))
    if (account.email) lines.push('邮箱：' + esc(account.email))
    if (account.phone) lines.push('手机：' + esc(account.phone))
    lines.push('令牌有效期至：' + fmtDate(account.expiresAt))
    const billing = data.billing || {}, checkin = data.checkin || {}
    let creditLine = ''
    if (billing.available) {
      creditLine = '<small class="wbAccCredit">剩余积分：<b>' + num(billing.remaining) + '</b> / ' + num(billing.total) +
        '（已用 ' + num(billing.used) + ' · ' + esc(billing.plan || '') + '）</small>'
    } else if (billing.reason && billing.reason !== '尚未登录 WorkBuddy 账号') {
      creditLine = '<small class="wbAccErr">积分：' + esc(billing.reason) + '</small>'
    }
    let checkLine = ''
    if (checkin.status === 'claimed') {
      checkLine = '今日自动签到成功' + (Number(checkin.credit) > 0 ? '，+' + num(checkin.credit) + ' 积分' : '') +
        (Number(checkin.streak) > 0 ? '（连续 ' + checkin.streak + ' 天）' : '')
    } else if (checkin.status === 'done') {
      checkLine = '今日已签到' + (Number(checkin.credit) > 0 ? '，+' + num(checkin.credit) + ' 积分' : '')
    } else if (checkin.status === 'inactive') {
      checkLine = '当前账号未开放每日签到'
    } else if (checkin.status === 'ineligible') {
      checkLine = '暂不符合签到条件' + (checkin.message ? '：' + checkin.message : '')
    } else if (checkin.status === 'error') {
      checkLine = '自动签到未成功：' + (checkin.message || '稍后重试')
    }
    return '<div class="wbAccRow"><span class="wbAccAvatar" aria-hidden="true">' + esc(initial) + '</span>' +
      '<div class="wbAccMain"><strong>' + esc(account.nickname) + ' ' + badge + '</strong>' +
      (expired ? '<small class="wbAccErr">当前登录凭证已失效（该账号可能在其它设备或窗口登录后被顶下线），请点「重新登录」完成浏览器授权后再派单。</small>' : '') +
      '<small>' + lines.join(' · ') + '</small>' + creditLine +
      (checkLine ? '<small>每日签到：' + esc(checkLine) + '</small>' : '') +
      '<small>账号使用独立凭证，不会影响桌面端已登录的账号。</small></div>' +
      '<div class="wbAccActions"><button data-wb-action="refresh">刷新</button><button data-wb-action="login"' + (expired ? ' class="ink"' : '') + '>重新登录</button></div></div>'
  }
  let err = ''
  if (login.state === 'error' && login.error) err = '<small class="wbAccErr">' + esc(login.error) + '</small>'
  else if (login.state === 'expired') err = '<small class="wbAccErr">上次登录链接已过期，请重新发起。</small>'
  return '<div class="wbAccRow"><div class="wbAccMain"><strong>尚未登录 WorkBuddy 账号</strong>' +
    '<small>点击「登录 WorkBuddy 账号」后会在独立浏览器窗口打开授权页。请用要接入办公室的 WorkBuddy 账号登录（不要用桌面端正在登录的账号），成功后窗口会自动关闭。</small>' +
    err + '</div><button class="ink" data-wb-action="login">登录 WorkBuddy 账号</button></div>'
}
function render() {
  for (const el of containers()) el.innerHTML = html()
}
async function refresh() {
  if (inflight) return
  inflight = true
  try {
    const res = await fetch('/workbuddy/account')
    if (!res.ok) throw Error('服务返回 ' + res.status)
    data = await res.json()
    error = ''
  } catch (e) {
    error = '未能连接本机服务：' + (e && e.message ? e.message : e)
  } finally {
    inflight = false
  }
  render()
}
async function act(action) {
  try {
    if (action === 'login') {
      const res = await fetch('/workbuddy/login', {method: 'POST', headers: {'Content-Type': 'text/plain'}, body: ''})
      const json = await res.json().catch(() => ({}))
      if (!res.ok || json.error) throw Error(json.error || '发起登录失败')
      error = ''
    } else if (action === 'cancel') {
      await fetch('/workbuddy/login/cancel', {method: 'POST', headers: {'Content-Type': 'text/plain'}, body: ''})
    }
  } catch (e) {
    error = String((e && e.message) || e)
  }
  await refresh()
}
document.addEventListener('click', e => {
  const btn = e.target.closest('[data-wb-action]')
  if (!btn) return
  const action = btn.dataset.wbAction
  if (action === 'refresh') { refresh(); return }
  btn.disabled = true
  act(action).finally(() => { btn.disabled = false })
})
function openAccount() {
  const dialog = $('accountDialog')
  if (!dialog.open) dialog.showModal()
  refresh()
}
const openButton = $('openAccount')
if (openButton) openButton.onclick = openAccount
const closeButton = $('accountClose')
if (closeButton) closeButton.onclick = () => $('accountDialog').close()
refresh()
setInterval(() => { if (visible()) refresh() }, 2000)
