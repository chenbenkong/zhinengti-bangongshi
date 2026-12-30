// WorkBuddy 账号积分：余额查询与每日自动签到。
// 接口与 WorkBuddy 桌面端一致，使用当前独立账号的访问令牌。
import {readFileSync} from 'node:fs'
import {authFile} from './workbuddy-login.mjs'

const endpoint = 'https://copilot.tencent.com'
const cliUA = 'WorkBuddy/5.13.2'
const electronUA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) WorkBuddy/5.13.2 Chrome/138.0.7204.251 Electron/37.10.3 Safari/537.36'

function credentials() {
  try {
    const state = JSON.parse(readFileSync(authFile(), 'utf8'))
    const auth = state.auth || {}
    if (!auth.accessToken) return null
    return {access: auth.accessToken, uid: state.account?.uid || '', domain: auth.domain || 'www.workbuddy.cn'}
  } catch { return null }
}

async function meter(path, {body = {}, checkin = false} = {}) {
  const cred = credentials()
  if (!cred) return {ok: false, code: 'not-logged-in', message: '尚未登录 WorkBuddy 账号'}
  let res
  try {
    res = await fetch(endpoint + path, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json', Accept: 'application/json',
        'User-Agent': checkin ? electronUA : cliUA,
        Authorization: 'Bearer ' + cred.access,
        'X-User-Id': cred.uid, 'X-Domain': cred.domain,
        'X-Product': 'SaaS', 'X-IDE-Type': 'WorkBuddy',
        ...(checkin ? {} : {'Accept-Language': 'zh'}),
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    })
  } catch {
    return {ok: false, code: 'network', message: '无法连接 WorkBuddy 积分服务'}
  }
  let env = null
  try { env = await res.json() } catch {}
  const code = Number.parseInt(env?.code, 10) || 0
  if (!res.ok || code) {
    return {ok: false, code: code || res.status, status: res.status, message: String(env?.msg || env?.message || ('HTTP ' + res.status)).slice(0, 160)}
  }
  return {ok: true, data: env?.data ?? null}
}

function capacity(v) {
  if (v == null || v === '') return 0
  const n = Number(v)
  return Number.isFinite(n) ? n : 0
}

// 解析积分汇总：套餐基础积分 + 赠送/活动/充值积分 + 无固定总额的预付费余额。
export function summarizeCredits(sum) {
  if (!sum || typeof sum !== 'object') return null
  const hasTotal = g => g && g.CycleTotalCapacity != null && g.CycleTotalCapacity !== ''
  let total = 0, used = 0, left = 0
  const groups = Array.isArray(sum.CreditGroups) ? sum.CreditGroups.filter(hasTotal) : []
  for (const g of groups) {
    total += capacity(g.CycleTotalCapacity)
    used += capacity(g.CycleUsedCapacity)
  }
  for (const p of Array.isArray(sum.Packages) ? sum.Packages : []) {
    if (hasTotal(p)) {
      if (!groups.length) {
        total += capacity(p.CycleTotalCapacity)
        used += capacity(p.CycleUsedCapacity)
      }
    } else if (p && p.CycleRemainCapacity != null && p.CycleRemainCapacity !== '') {
      left += capacity(p.CycleRemainCapacity)
    }
  }
  if (!total && Number.isFinite(Number(sum.TotalCredits)) && Number(sum.TotalCredits) > 0) {
    total = Number(sum.TotalCredits)
  }
  const remaining = Math.max(0, total - used) + left
  return {
    total: Math.round(total * 100) / 100,
    used: Math.round(used * 100) / 100,
    remaining: Math.round(remaining * 100) / 100,
    paid: !!sum.IsPaidUser,
    plan: sum.IsPaidUser ? '付费套餐' : '免费套餐',
  }
}

let billCache = null, billAt = 0, billInflight = null
export function invalidateBilling() { billCache = null; billAt = 0 }

export async function billingInfo(force = false) {
  if (!credentials()) return {available: false, reason: '尚未登录 WorkBuddy 账号'}
  if (!force && billCache && Date.now() - billAt < 60 * 1000) return billCache
  if (billInflight) return billInflight
  billInflight = (async () => {
    const res = await meter('/billing/meter/get-user-resource-summary')
    let out
    if (res.ok) {
      const parsed = summarizeCredits(res.data)
      out = parsed ? {available: true, ...parsed, at: Date.now()} : {available: false, reason: '积分数据为空'}
    } else {
      out = {available: false, reason: res.message, code: res.code}
    }
    billCache = out
    billAt = Date.now()
    return out
  })()
  try { return await billInflight } finally { billInflight = null }
}

let checkinCache = null, checkinAt = 0, checkinInflight = null
export function checkinInfo() {
  return checkinCache || {status: 'unknown'}
}

async function runCheckin() {
  const res = await meter('/v2/billing/meter/checkin-activity-status', {checkin: true})
  if (!res.ok) {
    if (res.code === 1001) return {status: 'done', today: true, message: '今日已签到'}
    if (res.code === 'not-logged-in') return {status: 'not-logged-in'}
    return {status: 'error', message: res.message}
  }
  const status = res.data || {}
  if (!status.active) return {status: 'inactive', message: '当前账号未开放每日签到'}
  const today = status.today_checked_in ?? status.todayCheckedIn
  if (today) {
    const credit = Number(status.today_credit ?? status.daily_credit)
    return {status: 'done', today: true, ...(credit > 0 ? {credit} : {}), message: '今日已签到'}
  }
  const claim = await meter('/v2/billing/meter/daily-checkin', {checkin: true})
  if (claim.ok) {
    const credit = Number(claim.data?.credit), streak = Number(claim.data?.streak_days)
    return {
      status: 'claimed', today: true,
      ...(credit > 0 ? {credit} : {}), ...(streak > 0 ? {streak} : {}),
      message: claim.data?.message ? String(claim.data.message) : '签到成功',
    }
  }
  if (claim.code === 1001) return {status: 'done', today: true, message: '今日已签到'}
  if (claim.code === 1002) return {status: 'ineligible', message: claim.message || '当前账号暂不符合签到条件'}
  if (claim.code === 1003) return {status: 'inactive', message: claim.message || '当前账号未开放每日签到'}
  return {status: 'error', message: claim.message || '签到失败'}
}

// 自动签到：每天首次调用时查询并领取，结果缓存 10 分钟；重复调用不会重复领取。
export async function ensureCheckin(force = false) {
  if (!credentials()) return {status: 'not-logged-in'}
  if (!force && checkinCache && Date.now() - checkinAt < 10 * 60 * 1000) return checkinCache
  if (checkinInflight) return checkinInflight
  checkinInflight = (async () => {
    let out
    try { out = await runCheckin() } catch { out = {status: 'error', message: '签到请求失败'} }
    out.at = Date.now()
    checkinCache = out
    checkinAt = Date.now()
    if (out.status === 'claimed') invalidateBilling()
    return out
  })()
  try { return await checkinInflight } finally { checkinInflight = null }
}

export function resetBillingState() {
  billCache = null; billAt = 0; checkinCache = null; checkinAt = 0
}
