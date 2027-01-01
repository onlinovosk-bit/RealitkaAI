import { checkExistingBlog, formatSeoReport } from '../lib/blog-seo-check'

// Spustenie: npm run seo:check (alebo npm run seo:check -- --json). Exit 1 pri chybe.
const args = process.argv.slice(2)
const unknown = args.filter((arg) => arg !== '--json')
if (unknown.length > 0) {
  console.error(`Neznámy argument: ${unknown.join(' ')}. Povolený je len --json.`)
  process.exit(2)
}

const report = checkExistingBlog()
console.log(args.includes('--json') ? JSON.stringify(report, null, 2) : formatSeoReport(report))
process.exitCode = report.status === 'PASS' ? 0 : 1
