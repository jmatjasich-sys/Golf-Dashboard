const { spawn } = require('child_process')
const http = require('http')

async function waitForServer(url, retries = 10, delay = 500) {
  for (let i = 0; i < retries; i++) {
    try {
      await new Promise((resolve, reject) => {
        const req = http.get(url, res => {
          if (res.statusCode >= 200 && res.statusCode < 300) return resolve()
          reject(new Error(`HTTP ${res.statusCode}`))
        })
        req.on('error', reject)
        req.setTimeout(2000, () => {
          req.destroy()
          reject(new Error('timeout'))
        })
      })
      return
    } catch (e) {
      await new Promise(r => setTimeout(r, delay))
    }
  }
  throw new Error('Remote server not reachable: ' + url)
}

async function main() {
  console.log('Starting verification run...')
  const server = spawn('node', ['server.js'], { stdio: 'inherit' })
  process.on('SIGINT', () => server.kill('SIGINT'))

  try {
    await waitForServer('http://localhost:4000/api/rounds')
    console.log('Remote API at http://localhost:4000/api/rounds is reachable')

    console.log('Running unit endpoint check...')
    await new Promise((resolve, reject) => {
      http.get('http://localhost:4000/api/rounds', res => {
        let body = ''
        res.on('data', chunk => body += chunk)
        res.on('end', () => {
          console.log('API response:', body)
          resolve()
        })
      }).on('error', reject)
    })

    console.log('Verification complete. Starting Electron...')
    const app = spawn('npx', ['electron', '.'], { stdio: 'inherit' })
    app.on('exit', code => {
      console.log('Electron exited with', code)
      server.kill('SIGINT')
      process.exit(code)
    })
  } catch (err) {
    console.error(err)
    server.kill('SIGINT')
    process.exit(1)
  }
}

main()