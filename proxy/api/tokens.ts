import { tokensHandler } from '../lib/handlers'
export function GET(req: Request) {
  return tokensHandler(req)
}
