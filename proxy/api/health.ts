import { healthHandler } from '../lib/handlers.js'
export function GET() {
  return healthHandler()
}
