import { tokensHandler } from '../lib/handlers.js'
export function GET(req: Request) {
  return tokensHandler(req)
}
