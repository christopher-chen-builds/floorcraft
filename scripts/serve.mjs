import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'

const types = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml' }
export async function start() {
  const server = createServer(async (req, res) => {
    const route = req.url.split(/[?#]/)[0]
    const name =
      route === '/floorcraft/' || route === '/'
        ? 'index.html'
        : route.replace(/^\/(floorcraft\/)?/, '')
    const match = /^([a-z]+)\.(js|html|css|svg)$/.exec(name)
    if (match) {
      try {
        const file = await readFile('dist/' + name)
        res.writeHead(200, { 'Content-Type': types[match[2]], 'Cache-Control': 'no-store' })
        return res.end(file)
      } catch {}
    }
    res.writeHead(404).end()
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const url = 'http://127.0.0.1:' + server.address().port + '/floorcraft/'
  return { server, url }
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) console.log((await start()).url)
