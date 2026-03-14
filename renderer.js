// Simple store abstraction: local + Electron file + optional remote API
const APP_VERSION = '0.1.0'
const STORAGE_KEY = 'golf_rounds_v1'
let editIndex = null
let editId = null
let syncMode = 'local'
let remoteEndpoint = 'http://localhost:4000/api/rounds'

function getId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

function setDefaultDate() {
  const today = new Date().toISOString().slice(0, 10)
  const dateInput = document.getElementById('date')
  if (dateInput) dateInput.value = today
  const versionNode = document.getElementById('app-version')
  if (versionNode) versionNode.textContent = `v${APP_VERSION}`
  showStatus('Date default set to today', 'info')
}

async function localLoadRounds() {
  try {
    if (window.electron && window.electron.store && window.electron.store.load) {
      const data = await window.electron.store.load()
      return Array.isArray(data) ? data : []
    }
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? JSON.parse(raw) : []
  } catch (e) {
    console.error('Failed to load rounds', e)
    return []
  }
}

async function localSaveRounds(rounds) {
  try {
    if (window.electron && window.electron.store && window.electron.store.save) {
      await window.electron.store.save(rounds)
      return
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(rounds))
  } catch (e) {
    console.error('Failed to save rounds', e)
  }
}

async function remoteLoadRounds() {
  try {
    const response = await fetch(remoteEndpoint)
    if (!response.ok) throw new Error('Failed to fetch remote rounds')
    const data = await response.json()
    return Array.isArray(data) ? data : []
  } catch (e) {
    console.warn('Remote load failed', e)
    showStatus('Remote load failed', 'warn')
    // fallback to local for offline/downtime
    return await localLoadRounds()
  }
}

async function remoteSaveRound(round) {
  try {
    const method = round.id ? 'PUT' : 'POST'
    const url = round.id ? `${remoteEndpoint}/${round.id}` : remoteEndpoint
    const response = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(round)
    })
    if (!response.ok) throw new Error('Remote save failed')
    return await response.json()
  } catch (e) {
    console.warn('Remote save failed', e)
    showStatus('Remote save failed', 'warn')
    return null
  }
}

async function remoteDeleteRound(id) {
  try {
    const response = await fetch(`${remoteEndpoint}/${id}`, { method: 'DELETE' })
    if (!response.ok) throw new Error('Remote delete failed')
    return true
  } catch (e) {
    console.warn('Remote delete failed', e)
    showStatus('Remote delete failed', 'warn')
    return false
  }
}

async function loadRounds() {
  if (syncMode === 'remote') {
    return await remoteLoadRounds()
  }
  return await localLoadRounds()
}

async function saveRounds(rounds) {
  if (syncMode === 'remote') {
    // for remote mode, to keep server self-contained, replace all requires sequential updates
    const existing = await remoteLoadRounds()
    const idSet = new Set(existing.map(r => r.id))
    for (const r of rounds) {
      if (!r.id) r.id = getId()
      await remoteSaveRound(r)
      idSet.delete(r.id)
    }
    for (const id of idSet) {
      await remoteDeleteRound(id)
    }
    return
  }
  await localSaveRounds(rounds)
}

async function addRound(r) {
  if (syncMode === 'remote') {
    const toSave = { ...r }
    delete toSave.id
    const saved = await remoteSaveRound(toSave)
    if (saved) {
      showStatus('Round saved remotely', 'ok')
    }
    await render()
    return
  }

  if (!r.id) r.id = getId()
  const rounds = await loadRounds()
  rounds.push(r)
  await saveRounds(rounds)
  await render()
}

async function deleteRound(idx) {
  if (syncMode === 'remote') {
    const rounds = await loadRounds()
    const round = rounds[idx]
    if (round && round.id) await remoteDeleteRound(round.id)
    await render()
    return
  }
  const rounds = await loadRounds()
  rounds.splice(idx, 1)
  await saveRounds(rounds)
  await render()
}

function calculateHandicap(rounds) {
  const diffs = rounds.map(r => {
    let score = Number(r.score)
    const rating = 72.0
    const slope = 113

    if (r.holes === 9) {
      // For a 9-hole round, input rating is treated as 18-hole baseline (72) and converted to 9-hole equivalent.
      const rating9 = rating / 2
      const diff9 = (score - rating9) * 113 / slope
      const diff18 = diff9 * 2
      return parseFloat(diff18.toFixed(1))
    }

    const diff = (score - rating) * 113 / slope
    return parseFloat(diff.toFixed(1))
  }).filter(v => !isNaN(v))

  const recent = diffs.slice(-20)
  if (recent.length < 1) return null
  const sorted = recent.slice().sort((a,b)=>a-b)
  const best = sorted.slice(0, Math.min(8, sorted.length))
  const avg = best.reduce((s,n)=>s+n,0)/best.length
  return parseFloat((avg).toFixed(1))
}

function calculateROI(rounds) {
  const membershipCost = 1275
  const deerRun9 = 30
  const deerRun18 = 40
  const deerRounds = rounds.filter(r => r.courseType === 'Deer Run')
  let count9 = 0, count18 = 0
  for (const r of deerRounds) {
    if (r.holes == 9) count9++
    else count18++
  }
  const value = count9 * deerRun9 + count18 * deerRun18
  const net = value - membershipCost
  const valuePerRound = deerRounds.length ? (value / deerRounds.length) : 0
  const roundsToBreakEven = net >= 0 ? 0 : Math.ceil((membershipCost - value) / deerRun18)
  return { membershipCost, count9, count18, totalRounds: deerRounds.length, value, net, valuePerRound, roundsToBreakEven }
}

function showStatus(text, type='ok') {
  const status = document.getElementById('status-text')
  if (!status) return
  status.textContent = text
  status.className = type
}

function setEditRound(idx) {
  editIndex = idx
  loadRounds().then(rounds => {
    const r = rounds[idx]
    if (!r) return
    editId = r.id || null
    document.getElementById('date').value = r.date
    document.getElementById('course').value = r.course
    document.getElementById('course-type').value = r.courseType
    document.getElementById('holes-9').checked = (r.holes === 9)
    document.getElementById('score').value = r.score
    document.querySelector('#round-form button[type="submit"]').textContent = 'Save Round'
    showStatus('Editing existing round', 'info')
  })
}

function clearEdit() {
  editIndex = null
  document.getElementById('round-form').reset()
  setDefaultDate()
  document.querySelector('#round-form button[type="submit"]').textContent = 'Add Round'
  showStatus('Ready', 'ok')
}

async function render() {
  showStatus('Loading data...', 'info')
  try {
    const rounds = await loadRounds()
    const tbody = document.querySelector('#round-table tbody')
    tbody.innerHTML = ''
  rounds.forEach((r, idx) => {
    const tr = document.createElement('tr')
    tr.innerHTML = `<td>${r.date}</td><td>${r.course}</td><td>${r.holes}</td><td>${r.score}</td><td>${r.rating}</td><td>${r.slope}</td><td><button data-idx='${idx}' class='edit'>Edit</button> <button data-idx='${idx}' class='delete'>Delete</button></td>`
    tbody.appendChild(tr)
  })

  document.querySelectorAll('.delete').forEach(btn => btn.addEventListener('click', e => {
    const idx = parseInt(e.target.dataset.idx, 10)
    deleteRound(idx)
  }))

  document.querySelectorAll('.edit').forEach(btn => btn.addEventListener('click', e => {
    const idx = parseInt(e.target.dataset.idx, 10)
    setEditRound(idx)
  }))

  const handicap = calculateHandicap(rounds)
  document.getElementById('handicap').textContent = handicap === null ? '--' : handicap

  const roi = calculateROI(rounds)
  document.getElementById('roi-summary').innerHTML = `
    <div>Deer Run rounds: ${roi.totalRounds} (9h: ${roi.count9}, 18h: ${roi.count18})</div>
    <div>Value: $${roi.value}</div>
    <div>Net: $${roi.net}</div>
    <div>Value / round: $${roi.valuePerRound.toFixed(2)}</div>
    <div>Rounds to break-even (est): ${roi.roundsToBreakEven}</div>
  `

  // ensure status updates after render
  updateOnlineStatus()
  showStatus('Ready', 'ok')
  const fill = document.querySelector('.progress-fill')
  const percent = Math.min(100, Math.round((roi.value / roi.membershipCost) * 100))
  fill.style.width = percent + '%'

  try {
    updateCharts(rounds)
  } catch (err) {
    console.warn('Chart update failed, likely offline or Chart.js missing:', err)
    showStatus('Charts unavailable (offline)', 'warn')
  }

  showStatus(`Ready (${rounds.length} rounds)`, 'ok')
  return true
  } catch (err) {
    console.error('Render error:', err)
    showStatus('Render error — check console', 'warn')
  }
}

function formatDateKey(dateStr) {
  const d = new Date(dateStr)
  if (isNaN(d)) return null
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`
}

function chartDataForHandicap(rounds) {
  const history = []
  rounds.forEach((r, idx) => {
    const local = rounds.slice(0, idx+1)
    const handicap = calculateHandicap(local)
    if (handicap !== null) {
      history.push({ date: r.date, handicap })
    }
  })
  return history
}

function chartDataForRoundsPerMonth(rounds) {
  const counts = {}
  rounds.forEach(r => {
    const key = formatDateKey(r.date)
    if (!key) return
    counts[key] = (counts[key] || 0) + 1
  })
  const labels = Object.keys(counts).sort()
  const values = labels.map(k => counts[k])
  return { labels, values }
}

function chartDataForScoreDistribution(rounds) {
  const bins = ["<70","70-74","75-79","80-84","85-89","90+"]
  const counts = [0,0,0,0,0,0]
  rounds.forEach(r => {
    const s = r.score
    if (s < 70) counts[0]++
    else if (s < 75) counts[1]++
    else if (s < 80) counts[2]++
    else if (s < 85) counts[3]++
    else if (s < 90) counts[4]++
    else counts[5]++
  })
  return { labels: bins, values: counts }
}

let charts = {}

function createOrUpdateChart(id, type, data, options) {
  if (charts[id]) {
    charts[id].data = data
    charts[id].options = options
    charts[id].update()
    return
  }
  const ctx = document.getElementById(id).getContext('2d')
  charts[id] = new Chart(ctx, { type, data, options })
}

function updateCharts(rounds) {
  if (typeof Chart === 'undefined') {
    showStatus('Chart.js not loaded; charts disabled', 'warn')
    return
  }
  const handicapHistory = chartDataForHandicap(rounds)
  createOrUpdateChart('handicapTrendChart', 'line', {
    labels: handicapHistory.map(item => item.date),
    datasets: [{ label: 'Est. Handicap', borderColor: '#2563eb', backgroundColor: 'rgba(37,99,235,0.15)', data: handicapHistory.map(item => item.handicap), tension: 0.25 }]
  }, { responsive: true, plugins: { legend: { display: false }}, scales: { y: { beginAtZero: false }}})

  const roundsPerMonth = chartDataForRoundsPerMonth(rounds)
  createOrUpdateChart('roundsMonthChart', 'bar', {
    labels: roundsPerMonth.labels,
    datasets: [{ label: 'Rounds', backgroundColor: '#10b981', data: roundsPerMonth.values }]
  }, { responsive: true, plugins: { legend: { display: false }}, scales: { y: { beginAtZero: true, ticks: { stepSize: 1 }}}})

  const scoreDist = chartDataForScoreDistribution(rounds)
  createOrUpdateChart('scoreDistributionChart', 'bar', {
    labels: scoreDist.labels,
    datasets: [{ label: 'Rounds', backgroundColor: '#f59e0b', data: scoreDist.values }]
  }, { responsive: true, plugins: { legend: { display: false }}, scales: { y: { beginAtZero: true, ticks: { stepSize: 1 }}}})
}

async function exportCsv() {
  const rounds = await loadRounds()
  if (!rounds.length) {
    alert('No rounds to export')
    return
  }
  const headers = ['Date', 'Course', 'CourseType', 'Holes', 'Score', 'Rating', 'Slope']
  const rows = rounds.map(r => [r.date, r.course, r.courseType, r.holes, r.score, r.rating, r.slope])
  const csv = [headers, ...rows].map(r => r.map(v => '"' + String(v).replace(/"/g, '""') + '"').join(',')).join('\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `golf_rounds_${new Date().toISOString().slice(0,10)}.csv`
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}

document.getElementById('export-csv').addEventListener('click', exportCsv)

function updateOnlineStatus() {
  const online = navigator.onLine
  if (online) {
    showStatus('Online', 'ok')
  } else {
    showStatus('Offline — using cached data', 'warn')
  }
}

window.addEventListener('online', updateOnlineStatus)
window.addEventListener('offline', updateOnlineStatus)

const syncModeSelect = document.getElementById('sync-mode-select')
const remoteEndpointInput = document.getElementById('remote-endpoint')
const testRemoteButton = document.getElementById('test-remote')

if (syncModeSelect) {
  syncModeSelect.value = syncMode
  syncModeSelect.addEventListener('change', (e) => setSyncMode(e.target.value))
}

if (remoteEndpointInput) {
  remoteEndpointInput.value = remoteEndpoint
  remoteEndpointInput.addEventListener('blur', (e) => setRemoteEndpoint(e.target.value.trim()))
}

if (testRemoteButton) {
  testRemoteButton.addEventListener('click', () => testRemote())
}

function setSyncMode(mode) {
  syncMode = mode
  const syncIndicator = document.getElementById('sync-indicator')
  if (syncIndicator) syncIndicator.textContent = `Mode: ${mode}`
  showStatus(`Sync mode: ${mode}`, 'info')
  render()
}

function setRemoteEndpoint(url) {
  remoteEndpoint = url
  const remoteEndpointInput = document.getElementById('remote-endpoint')
  if (remoteEndpointInput) remoteEndpointInput.value = url
  showStatus('Remote URL set', 'info')
}

async function testRemote() {
  try {
    const response = await fetch(remoteEndpoint)
    if (!response.ok) throw new Error('Remote endpoint not accessible')
    await response.json()
    showStatus('Remote endpoint OK', 'ok')
  } catch (err) {
    console.warn(err)
    showStatus('Remote endpoint failed', 'warn')
  }
}

const refreshButton = document.getElementById('refresh-button')
const updatePwaButton = document.getElementById('update-button')

refreshButton.addEventListener('click', async () => {
  showStatus('Refreshing...', 'info')
  await render()
  updateOnlineStatus()
  showStatus('Refreshed', 'ok')
})

if (updatePwaButton) {
  updatePwaButton.addEventListener('click', async () => {
    showStatus('Checking for app update...', 'info')
    if (navigator.serviceWorker) {
      const reg = await navigator.serviceWorker.getRegistration()
      if (reg) {
        await reg.update()
        if (reg.installing) {
          reg.installing.addEventListener('statechange', () => {
            if (reg.installing.state === 'installed') {
              reg.installing.postMessage({ type: 'SKIP_WAITING' })
            }
          })
        }
        if (reg.waiting) {
          reg.waiting.postMessage({ type: 'SKIP_WAITING' })
        }
        showStatus('Update checked; reloading', 'ok')
        window.location.reload()
      } else {
        showStatus('No service worker registration found', 'warn')
      }
    } else {
      showStatus('Service worker not available', 'warn')
    }
  })
}

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('service-worker.js').then(reg => {
    console.log('Service worker registered', reg)
    // Ensure we reload on controller change (new SW activated)
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      console.log('Service worker controller changed; reloading')
      window.location.reload()
    })
  }).catch(err => console.warn('ServiceWorker registration failed', err))
}

updateOnlineStatus()
setDefaultDate()

const pull = document.getElementById('pull-to-refresh')
let pullStartY = null
let pullTriggered = false

window.addEventListener('touchstart', (e) => {
  const scrollTop = window.scrollY || document.documentElement.scrollTop || document.body.scrollTop || 0
  if (scrollTop === 0) {
    pullStartY = e.touches[0].clientY
    pullTriggered = false
  }
})

window.addEventListener('touchmove', (e) => {
  if (pullStartY === null) return
  const delta = e.touches[0].clientY - pullStartY
  if (delta > 10) {
    pull.style.display = 'block'
    pull.style.height = `${Math.min(100, delta)}px`
    if (delta > 70) {
      pull.textContent = 'Release to refresh'
      pullTriggered = true
    } else {
      pull.textContent = 'Pull to refresh'
      pullTriggered = false
    }
  }
})

window.addEventListener('touchend', (e) => {
  if (pullStartY === null) return
  pull.style.height = '0px'
  pull.style.display = 'none'
  if (pullTriggered) {
    showStatus('Refreshing...', 'info')
    render().then(() => {
      updateOnlineStatus()
      showStatus('Refreshed', 'ok')
    })
  }
  pullStartY = null
  pullTriggered = false
})

const courseInput = document.getElementById('course')
courseInput.addEventListener('change', () => {
  const value = courseInput.value
  const option = document.querySelector(`#course-presets option[value="${value}"]`)
  if (option) {
    const rating = option.dataset.rating
    const slope = option.dataset.slope
    if (rating) document.getElementById('rating').value = rating
    if (slope) document.getElementById('slope').value = slope
  }
})

document.getElementById('round-form').addEventListener('submit', async (e) => {
  e.preventDefault()
  const r = {
    date: document.getElementById('date').value,
    course: document.getElementById('course').value,
    courseType: document.getElementById('course-type').value,
    holes: document.getElementById('holes-9').checked ? 9 : 18,
    score: parseInt(document.getElementById('score').value, 10),
    rating: 72.0,
    slope: 113
  }

  if (editIndex !== null) {
    if (syncMode === 'remote') {
      const round = { ...r }
      if (editId) round.id = editId
      await remoteSaveRound(round)
      editId = null
      editIndex = null
      document.querySelector('#round-form button[type="submit"]').textContent = 'Add Round'
      showStatus('Remote round updated', 'ok')
      await render()
      e.target.reset()
      return
    }

    const rounds = await loadRounds()
    rounds[editIndex] = r
    await saveRounds(rounds)
    editIndex = null
    document.querySelector('#round-form button[type="submit"]').textContent = 'Add Round'
    showStatus('Round updated', 'ok')
  } else {
    await addRound(r)
    showStatus('Round added', 'ok')
  }

  e.target.reset()
  setDefaultDate()
})

setDefaultDate()
render()
