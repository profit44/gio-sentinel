import { healthHandler } from '../lib/handlers'
export function GET() {
  return healthHandler()
}
