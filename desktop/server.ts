import type { AddressInfo } from 'node:net'
import { createServer } from 'vite'

export type ServerMessage =
  | { type: 'ready'; port: number }
  | { type: 'error'; message: string }

const [root, port, access] = process.argv.slice(2)
const send = (message: ServerMessage) => process.parentPort.postMessage(message)

try {
  const server = await createServer({
    root,
    server: {
      port: Number(port),
      host: access === 'network' ? true : 'localhost',
      open: false,
    },
  })
  await server.listen()
  const address = server.httpServer?.address() as AddressInfo
  send({ type: 'ready', port: address.port })
} catch (error) {
  send({
    type: 'error',
    message: error instanceof Error ? (error.stack ?? error.message) : String(error),
  })
}
