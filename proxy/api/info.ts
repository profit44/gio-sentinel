import { infoHandler } from '../lib/handlers.js'
export function GET(req: Request) {
  return infoHandler(req)
}
