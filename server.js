const express = require('express')
const cors = require('cors')
const fs = require('fs').promises
const path = require('path')

const app = express()
app.use(cors())
app.use(express.json())

// Serve static website content (index.html, JS, CSS, icons, etc.)
app.use(express.static(path.join(__dirname)))

const dbPath = path.join(__dirname, 'remoteRounds.json')

async function loadRounds() {
  try {
    const raw = await fs.readFile(dbPath, 'utf8')
    return JSON.parse(raw)
  } catch (err) {
    if (err.code === 'ENOENT') return []
    throw err
  }
}

async function saveRounds(rounds) {
  await fs.writeFile(dbPath, JSON.stringify(rounds, null, 2), 'utf8')
}

app.get('/api/rounds', async (req, res) => {
  const rounds = await loadRounds()
  res.json(rounds)
})

app.post('/api/rounds', async (req, res) => {
  const rounds = await loadRounds()
  const round = req.body
  if (!round.id) round.id = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
  rounds.push(round)
  await saveRounds(rounds)
  res.status(201).json(round)
})

app.put('/api/rounds/:id', async (req, res) => {
  const id = req.params.id
  const rounds = await loadRounds()
  const idx = rounds.findIndex(r => r.id === id)
  if (idx === -1) return res.status(404).json({ error: 'Not found' })
  rounds[idx] = { ...rounds[idx], ...req.body, id }
  await saveRounds(rounds)
  res.json(rounds[idx])
})

app.delete('/api/rounds/:id', async (req, res) => {
  const id = req.params.id
  let rounds = await loadRounds()
  const countBefore = rounds.length
  rounds = rounds.filter(r => r.id !== id)
  if (rounds.length === countBefore) return res.status(404).json({ error: 'Not found' })
  await saveRounds(rounds)
  res.json({ success: true })
})

const PORT = process.env.PORT || 4000
app.listen(PORT, () => {
  console.log(`Remote golf API running at http://localhost:${PORT}/api/rounds`)
})
