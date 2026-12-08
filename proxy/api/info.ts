import { infoHandler } from '../lib/handlers'
export function GET(req: Request) {
  return infoHandler(req)
}
