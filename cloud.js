(() => {
  const $ = id => document.getElementById(id)
  const cfg = globalThis.SYA_CLOUD_CONFIG
  const sdk = globalThis.WorkBuddyCloud
  let cloud = null
  let redirected = false
  let pollTimer = null

  const loginView = $('loginView'), connectView = $('connectView')
  const wbLogin = $('wbLogin'), logoutBtn = $('logoutBtn')
  const loginMessage = $('loginMessage'), message = $('message')
  const connPill = $('connPill'), connHint = $('connHint')
  const pairBox = $('pairBox'), pairCode = $('pairCode'), pairBtn = $('pairBtn')
  const enterBtn = $('enterBtn'), userName = $('userName')

  const CALLBACK_KEYS = ['code', 'state', 'provider', 'error', 'error_description']
  function appUrl() {
    const url = new URL(location.href)
    url.pathname = '/'
    for (const key of CALLBACK_KEYS) url.searchParams.delete(key)
    return url.pathname + url.search + url.hash
  }
  function cleanCallbackUrl() {
    const url = new URL(location.href)
    for (const key of CALLBACK_KEYS) url.searchParams.delete(key)
    history.replaceState(null, '', url.pathname + url.search + url.hash)
  }
  function showLogin(text = '') {
    connectView.hidden = true
    loginView.hidden = false
    logoutBtn.hidden = true
    loginMessage.textContent = text
    wbLogin.disabled = !cloud
    if (pollTimer) { clearInterval(pollTimer); pollTimer = null }
  }
  function showConnect(name) {
    loginView.hidden = true
    connectView.hidden = false
    logoutBtn.hidden = false
    loginMessage.textContent = ''
    userName.textContent = name || '已登录用户'
  }
  function showError(text) { message.textContent = text || ''; message.className = 'error' }
  function showMessage(text) { message.textContent = text || ''; message.className = 'ok' }

  async function postJson(path, body) {
    const res = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) })
    let data = null
    try { data = await res.json() } catch {}
    return { ok: res.ok, status: res.status, data }
  }

  async function syncSession() {
    if (!cloud) return false
    let token = null
    try { token = await cloud.auth.getAccessToken() } catch {}
    if (!token) return false
    const { data: session } = await cloud.auth.getSession()
    const name = session?.user?.name || session?.user?.email || '已登录用户'
    const result = await postJson('/cloud/auth', { token })
    if (!result.ok) {
      showLogin(result.data?.error || '登录状态校验失败，请重新登录。')
      return false
    }
    showConnect(result.data?.user?.name || name)
    startStatusPolling()
    return true
  }

  async function startStatusPolling() {
    if (pollTimer) clearInterval(pollTimer)
    const check = async () => {
      try {
        const res = await fetch('/cloud/status', { cache: 'no-store' })
        if (!res.ok) return
        const data = await res.json()
        if (!data.loggedIn) { showLogin('登录已失效，请重新登录。'); return }
        if (data.connected) {
          connPill.textContent = '已连接'
          connPill.className = 'pill ok'
          connHint.textContent = data.device ? ('已连接到 ' + data.device) : '已连接到你本机的办公室服务'
          pairBox.hidden = true
          enterBtn.hidden = false
          if (!redirected) {
            redirected = true
            showMessage('本机已连接，正在进入办公室…')
            setTimeout(() => location.replace(appUrl()), 450)
          }
        } else {
          connPill.textContent = '尚未连接'
          connPill.className = 'pill'
          connHint.innerHTML = '请在你本机的工程目录运行 <code>node connector.mjs</code>，终端会显示 6 位配对码。'
          pairBox.hidden = false
          enterBtn.hidden = true
        }
      } catch {}
    }
    await check()
    pollTimer = setInterval(check, 2000)
  }

  async function boot() {
    if (!cfg || !sdk || typeof sdk.createWorkBuddyCloud !== 'function') {
      showLogin('登录组件加载失败，请检查网络后刷新重试。')
      return
    }
    cloud = sdk.createWorkBuddyCloud({
      endpoint: cfg.endpoint,
      oauthRelayBaseUrl: cfg.oauthRelayBaseUrl,
      publishableKey: cfg.publishableKey,
    })

    const url = new URL(location.href)
    const hasCode = url.searchParams.has('code')
    const hasError = url.searchParams.has('error')
    if (hasCode || hasError) {
      const provider = url.searchParams.get('provider')
      if (hasError && !hasCode) {
        const failure = url.searchParams.get('error_description') || url.searchParams.get('error') || '授权被取消'
        cleanCallbackUrl()
        showLogin('WorkBuddy 登录未完成：' + failure)
        return
      }
      if (provider !== 'workbuddy') {
        cleanCallbackUrl()
        showLogin('授权回调缺少有效的登录方式，请重新登录。')
        return
      }
      const handler = cloud.auth.handleWorkBuddyCallback
      if (typeof handler !== 'function') {
        showLogin('当前登录组件不支持 WorkBuddy 账号登录，请稍后重试。')
        return
      }
      const { data: session, error } = await handler.call(cloud.auth)
      if (error) {
        cleanCallbackUrl()
        showLogin('WorkBuddy 登录失败：' + (error.message || '请重新登录'))
        return
      }
      if (!session) {
        cleanCallbackUrl()
        showLogin('登录未完成，请重新点击登录。')
        return
      }
      cleanCallbackUrl()
      await syncSession()
      return
    }

    const { data: session } = await cloud.auth.getSession()
    if (session) { await syncSession(); return }
    showLogin()
  }

  wbLogin.addEventListener('click', async () => {
    if (!cloud) return
    loginMessage.textContent = ''
    wbLogin.disabled = true
    try {
      const back = new URL(location.href)
      back.pathname = '/'
      for (const key of CALLBACK_KEYS) back.searchParams.delete(key)
      const { data, error } = await cloud.auth.signInWithOAuth({ provider: 'workbuddy', redirectTo: back.toString() })
      if (error) showLogin(error.message || '发起 WorkBuddy 登录失败')
      else if (data?.url) location.assign(data.url)
      else showLogin('未获取到登录地址，请稍后重试。')
    } catch (e) {
      showLogin('发起登录失败：' + (e?.message || '请检查网络'))
    } finally { wbLogin.disabled = false }
  })

  pairBtn.addEventListener('click', async () => {
    const code = pairCode.value.replace(/\D/g, '')
    if (code.length !== 6) { showError('请输入 6 位数字配对码'); pairCode.focus(); return }
    pairBtn.disabled = true
    showError('')
    try {
      const res = await postJson('/cloud/pair', { code })
      if (!res.ok) showError(res.data?.error || '配对失败，请检查配对码是否正确或已过期')
      else { showMessage('配对成功，正在连接本机…'); pairCode.value = '' }
    } catch { showError('网络异常，请稍后重试') }
    finally { pairBtn.disabled = false }
  })

  enterBtn.addEventListener('click', () => location.replace(appUrl()))

  logoutBtn.addEventListener('click', async () => {
    try { await postJson('/cloud/logout', {}) } catch {}
    try { await cloud?.auth?.signOut() } catch {}
    location.replace(appUrl())
  })

  boot().catch(e => showLogin('初始化登录页面失败：' + (e?.message || '请刷新重试')))
})()
