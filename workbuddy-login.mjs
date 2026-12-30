// WorkBuddy 独立账号：浏览器授权、账号信息与令牌保存。
// 账号与桌面端互相独立，不会影响桌面端已登录的账号。
import {chromium} from 'playwright-core'
import {randomBytes} from 'node:crypto'
import {mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {dirname, join} from 'node:path'
import {fileURLToPath} from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const endpoint = 'https://copilot.tencent.com'
const ua = 'WorkBuddy/5.13.2'
const anon = {'X-No-Authorization': 'true', 'X-No-User-Id': 'true', 'X-No-Enterprise-Id': 'true'}
const sleep = ms => new Promise(r => setTimeout(r, ms))

function root() {
  return process.env.SYA_WORKBUDDY_ROOT || join(dirname(here), 'codebuddy-cli')
}
export function authFile() {
  return process.env.SYA_WORKBUDDY_AUTH_FILE || join(root(), 'wb-auth.info')
}
async function api(method, path, headers = {}, body) {
  const res = await fetch(endpoint + path, {
    method,
    headers: {'Content-Type': 'application/json', Accept: 'application/json', 'User-Agent': ua, ...headers},
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  })
  const text = await res.text()
  let json = null
  try { json = JSON.parse(text) } catch {}
  return {status: res.status, json}
}

// 只返回可展示的账号信息，不暴露任何令牌。
export function accountInfo() {
  let state
  try { state = JSON.parse(readFileSync(authFile(), 'utf8')) } catch { return {loggedIn: false} }
  const auth = state.auth || {}, a = state.account || {}
  if (!auth.accessToken) return {loggedIn: false}
  const out = {
    loggedIn: true,
    nickname: String(a.nickname || a.name || a.username || 'WorkBuddy 账号').slice(0, 40),
    uid: String(a.uid || a.userId || ''),
    uin: a.uin != null ? String(a.uin) : '',
    domain: String(auth.domain || 'www.workbuddy.cn'),
    expiresAt: Number(auth.expiresAt) || 0,
    canRefresh: !!auth.refreshToken,
  }
  if (a.email) out.email = String(a.email)
  if (a.mobile || a.phone) out.phone = String(a.mobile || a.phone)
  return out
}

let current = null
export function loginInfo() {
  if (!current) return {state: 'idle'}
  return {state: current.status, url: current.url, error: current.error || '', startedAt: current.startedAt}
}

async function finish(item, status, error = '') {
  if (current !== item) return
  item.status = status
  item.error = error
  const ctx = item.context
  item.context = null
  if (ctx) await ctx.close().catch(() => {})
  if (item.profile) {
    try { rmSync(item.profile, {recursive: true, force: true}) } catch {}
    item.profile = null
  }
}

export async function cancelLogin() {
  if (current && current.status === 'waiting') {
    await finish(current, 'cancelled', '')
    return true
  }
  return false
}

async function poll(item) {
  while (current === item && item.status === 'waiting') {
    if (Date.now() > item.deadline) return finish(item, 'expired', '登录链接已过期，请重新发起登录')
    let r = null
    try { r = await api('GET', '/v2/plugin/auth/token?state=' + encodeURIComponent(item.state), anon) } catch {}
    const data = r && r.json && r.json.data
    if (data && data.accessToken) return complete(item, data)
    await sleep(1500)
  }
}

async function complete(item, t) {
  let account = null
  try {
    const a = await api('GET', '/v2/plugin/login/account?state=' + encodeURIComponent(item.state), {
      Authorization: 'Bearer ' + t.accessToken,
      'X-Domain': t.domain || 'www.workbuddy.cn',
      'X-No-User-Id': 'true', 'X-No-Enterprise-Id': 'true',
    })
    account = (a.json && a.json.data) || null
  } catch {}
  const now = Date.now()
  const auth = {
    accessToken: t.accessToken,
    expiresIn: t.expiresIn,
    refreshExpiresIn: t.refreshExpiresIn,
    refreshToken: t.refreshToken,
    tokenType: t.tokenType || 'Bearer',
    sessionState: t.sessionState || '',
    domain: t.domain || 'www.workbuddy.cn',
    lastRefreshTime: now,
    expiresAt: now + (t.expiresIn || 2419200) * 1000,
    refreshExpiresAt: now + (t.refreshExpiresIn || 2591999) * 1000,
  }
  const payload = {account: account || {}, auth, accounts: [{...(account || {}), lastLogin: true}]}
  const file = authFile()
  mkdirSync(dirname(file), {recursive: true})
  writeFileSync(file + '.tmp', JSON.stringify(payload, null, 2))
  renameSync(file + '.tmp', file)
  await finish(item, 'success')
}

async function launchBrowser(item) {
  const profile = mkdtempSync(join(tmpdir(), 'sya-wb-login-'))
  item.profile = profile
  let ctx
  try {
    ctx = await chromium.launchPersistentContext(profile, {
      channel: process.platform === 'win32' ? 'msedge' : undefined,
      headless: false,
      viewport: {width: 1080, height: 800},
    })
  } catch (e) {
    if (process.platform === 'win32' && /msedge|Chromium|Executable/i.test(String(e && e.message))) {
      ctx = await chromium.launchPersistentContext(profile, {headless: false})
    } else {
      throw e
    }
  }
  if (current !== item || item.status !== 'waiting') {
    await ctx.close().catch(() => {})
    return
  }
  item.context = ctx
  ctx.on('close', () => {
    if (current === item && item.status === 'waiting') {
      item.status = 'cancelled'
      item.error = '登录窗口已关闭'
    }
  })
  const page = ctx.pages()[0] || await ctx.newPage()
  await page.goto(item.url, {waitUntil: 'domcontentloaded'}).catch(() => {})
  await poll(item)
}

export async function startLogin() {
  if (current && current.status === 'waiting' && Date.now() - current.startedAt < 30 * 60 * 1000) return loginInfo()
  if (current) await finish(current, 'cancelled', '')
  let res
  try {
    res = await api('POST', '/v2/plugin/auth/state?platform=workbuddy', {
      ...anon, 'X-No-Department-Info': 'true',
    }, {})
  } catch {
    throw Error('无法连接 WorkBuddy 登录服务，请检查网络后重试')
  }
  const data = res.json && res.json.data
  if (!data || !data.state || !data.authUrl) throw Error('获取 WorkBuddy 登录地址失败（' + res.status + '）')
  const url = new URL(data.authUrl)
  url.searchParams.set('version', '5.13.2')
  url.searchParams.set('loginSessionId', randomBytes(8).toString('hex'))
  const item = {
    state: data.state, url: url.toString(), status: 'waiting', error: '',
    startedAt: Date.now(), deadline: Date.now() + 30 * 60 * 1000, context: null, profile: null,
  }
  current = item
  launchBrowser(item).catch(async e => {
    if (current === item && item.status === 'waiting') {
      item.status = 'error'
      item.error = '无法打开浏览器窗口：' + String((e && e.message) || e).slice(0, 120)
      if (item.profile) { try { rmSync(item.profile, {recursive: true, force: true}) } catch {} item.profile = null }
    }
  })
  return loginInfo()
}
