import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'

const project = new URL('../../', import.meta.url)
const requiredBackendFiles = ['backend/app.py', 'backend/service-usage.json']
const missingFiles = requiredBackendFiles.filter((path) => !existsSync(new URL(path, project)))

if (missingFiles.length) {
  console.error(`Could not start the dashboard. Missing ${missingFiles.join(', ')} under ${fileURLToPath(project)}.`)
  console.error('Keep backend/ and frontend/ side by side and follow the setup in frontend/README.md.')
  process.exit(1)
}

const venvPython = new URL(
  process.platform === 'win32' ? 'backend/.venv/Scripts/python.exe' : 'backend/.venv/bin/python',
  project,
)
const python = process.env.DASHBOARD_PYTHON ?? (existsSync(venvPython)
  ? fileURLToPath(venvPython)
  : process.platform === 'win32' ? 'python' : 'python3')
const port = process.env.DASHBOARD_API_PORT ?? '8000'

const backend = spawn(python, ['-B', '-m', 'uvicorn', 'backend.app:app', '--host', '127.0.0.1', '--port', port], {
  cwd: project,
  stdio: 'inherit',
})
let frontend
let stopping = false
function stop(code) {
  if (stopping) return
  stopping = true
  backend.kill()
  frontend?.kill()
  process.exitCode = code
}

backend.on('error', (error) => {
  console.error(`Could not start FastAPI: ${error.message}`)
  stop(1)
})
backend.on('exit', (code) => stop(code ?? 1))
process.on('SIGINT', () => stop(0))
process.on('SIGTERM', () => stop(0))

// Uvicorn loads the dataset before it accepts requests. Only expose Vite once the API responds.
const apiURL = `http://127.0.0.1:${port}/api/dashboard`
const deadline = Date.now() + 30_000
while (!stopping) {
  const response = await fetch(apiURL, { signal: AbortSignal.timeout(2000) }).catch(() => null)
  if (response) {
    await response.body?.cancel()
    if (!response.ok) {
      console.error(`FastAPI startup check returned HTTP ${response.status} at ${apiURL}`)
      stop(1)
    }
    break
  }
  if (Date.now() >= deadline) {
    console.error(`Timed out waiting for FastAPI at ${apiURL}`)
    stop(1)
    break
  }
  await delay(100)
}

if (!stopping) {
  frontend = spawn(process.execPath, [fileURLToPath(new URL('../node_modules/vite/bin/vite.js', import.meta.url)), ...process.argv.slice(2)], {
    cwd: new URL('../', import.meta.url),
    stdio: 'inherit',
  })
  frontend.on('error', (error) => {
    console.error(`Could not start Vite: ${error.message}`)
    stop(1)
  })
  frontend.on('exit', (code) => stop(code ?? 1))
}
