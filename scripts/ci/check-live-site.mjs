/**
 * GET the public critical path, Netlify embeds, sitemap, and GAS health endpoint.
 * The homepage must contain the office number 239-332-2245.
 *
 * URLs come from page code, routers, and .gas-config.json, not from guessed slugs.
 * Retired paths that 404 today are intentionally absent:
 *   /portal-start, /get-someone-out, /portal
 *
 * Disable: GitHub → Actions → "Live site uptime" → Disable workflow.
 */
import fs from 'node:fs'

const HOME_PHONE = '239-332-2245'
const TIMEOUT_MS = 20000
const USER_AGENT = 'ShamrockSiteCheck/1.0 (+https://www.shamrockbailbonds.biz)'

const gasConfig = JSON.parse(fs.readFileSync(new URL('../../.gas-config.json', import.meta.url), 'utf8'))
const gasVerMatch = String(gasConfig.version || '').match(/@(\d+)\b/)
const expectedGasVersion = gasVerMatch ? `V${gasVerMatch[1]}` : null

const PAGES = [
  {
    name: 'Home',
    url: 'https://www.shamrockbailbonds.biz/',
    source: 'src/pages/Home.c1dmp.js and seo/sitemap-generator.js',
    requirePhone: true,
  },
  {
    name: 'Contact',
    url: 'https://www.shamrockbailbonds.biz/contact',
    source: 'src/pages/Contact.ilgty.js pageUrl',
  },
  {
    name: 'How bail works',
    url: 'https://www.shamrockbailbonds.biz/how-bail-works',
    source: 'src/pages/How Bail Works.lrh65.js (start buttons open the paperwork launchpad)',
  },
  {
    name: 'Communication preferences',
    url: 'https://www.shamrockbailbonds.biz/communication-preferences',
    source: 'src/pages/Communication Preferences.zc3fn.js',
  },
  {
    name: 'Bail school',
    url: 'https://www.shamrockbailbonds.biz/bail-school',
    source: 'src/pages/Bail School.i7eev.js',
    forbidText: ['free 1-year'],
  },
  {
    name: 'First appearance',
    url: 'https://www.shamrockbailbonds.biz/first-appearance',
    source: 'src/pages/First Appearance.eo050.js',
  },
  {
    name: 'Lee County bail bonds',
    url: 'https://www.shamrockbailbonds.biz/florida-bail-bonds/lee',
    source: 'src/pages/Florida Counties (Item).ygoim.js',
  },
  {
    name: 'Portal landing',
    url: 'https://www.shamrockbailbonds.biz/portal-landing',
    source: 'src/pages/portal-landing.bagfn.js and src/backend/routers.js',
  },
  {
    name: 'Portal defendant',
    url: 'https://www.shamrockbailbonds.biz/portal-defendant',
    source: 'src/pages/portal-defendant.skg9y.js',
  },
  {
    name: 'Portal indemnitor',
    url: 'https://www.shamrockbailbonds.biz/portal-indemnitor',
    source: 'src/pages/portal-indemnitor.k53on.js',
  },
  {
    name: 'Portal staff',
    url: 'https://www.shamrockbailbonds.biz/portal-staff',
    source: 'src/pages/portal-staff.qs9dx.js',
  },
  {
    name: 'Bond start (paperwork launchpad)',
    url: 'https://paperwork.shamrockbailbonds.biz/',
    source: 'src/public/portal-config.js PAPERWORK_APP_URL (replaces retired /portal-start)',
  },
  {
    name: 'Wix XML sitemap',
    url: 'https://www.shamrockbailbonds.biz/_functions/sitemap',
    source: 'src/backend/http-functions.js get_sitemap',
    expectXml: true,
  },
  {
    name: 'Embed: bail school',
    url: 'https://shamrock-embeds.netlify.app/bail-school.html',
    source: 'netlify-embeds/bail-school.html',
  },
  {
    name: 'Embed: first appearance',
    url: 'https://shamrock-embeds.netlify.app/first-appearance.html',
    source: 'netlify-embeds/first-appearance.html',
  },
  {
    name: 'Embed: communication preferences',
    url: 'https://shamrock-embeds.netlify.app/communication-preferences.html',
    source: 'netlify-embeds/communication-preferences.html',
    requireNoIndex: true,
  },
  {
    name: 'Embed: defendant dashboard',
    url: 'https://shamrock-embeds.netlify.app/defendant-dashboard.html',
    source: 'netlify-embeds/defendant-dashboard.html',
    requireNoIndex: true,
  },
  {
    name: 'Embed: indemnitor dashboard',
    url: 'https://shamrock-embeds.netlify.app/indemnitor-dashboard.html',
    source: 'netlify-embeds/indemnitor-dashboard.html',
    requireNoIndex: true,
  },
  {
    name: 'Embed: portal login',
    url: 'https://shamrock-embeds.netlify.app/portal-login.html',
    source: 'netlify-embeds/portal-login.html',
    requireNoIndex: true,
  },
  {
    name: 'GAS Web App health',
    url: `${gasConfig.gasWebAppUrl}?action=health`,
    source: '.gas-config.json gasWebAppUrl',
    expectJsonHealth: true,
    expectedVersion: expectedGasVersion,
  },
]

async function checkPage(page) {
  const started = Date.now()
  const acceptHeader = page.expectJsonHealth
    ? 'application/json'
    : page.expectXml
      ? 'application/xml,text/xml'
      : 'text/html,application/xhtml+xml'
  try {
    const response = await fetch(page.url, {
      redirect: 'follow',
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: {
        'User-Agent': USER_AGENT,
        Accept: acceptHeader,
      },
    })
    const body = await response.text()
    const ms = Date.now() - started
    const problems = []
    if (response.status !== 200) {
      problems.push(`HTTP ${response.status} (final URL ${response.url})`)
    }
    if (page.expectJsonHealth) {
      let parsed = null
      try {
        parsed = JSON.parse(body)
      } catch (err) {
        problems.push(`invalid JSON health payload: ${err.message}`)
      }
      if (parsed) {
        if (parsed.success !== true) {
          problems.push(`health success !== true (${JSON.stringify(parsed)})`)
        }
        if (!parsed.version || typeof parsed.version !== 'string') {
          problems.push('health payload missing version')
        } else if (page.expectedVersion && parsed.version !== page.expectedVersion) {
          problems.push(`expected GAS version ${page.expectedVersion}, got ${parsed.version}`)
        }
      }
    } else {
      if (body.length < 500) {
        problems.push(`body is only ${body.length} bytes`)
      }
      if (page.expectXml && !body.includes('<urlset') && !body.includes('<sitemapindex')) {
        problems.push('XML sitemap missing <urlset> or <sitemapindex>')
      }
      if (page.requirePhone && !body.includes(HOME_PHONE)) {
        problems.push(`homepage is missing ${HOME_PHONE}`)
      }
      if (Array.isArray(page.forbidText)) {
        const lowerBody = body.toLowerCase()
        for (const phrase of page.forbidText) {
          if (lowerBody.includes(phrase.toLowerCase())) {
            problems.push(`forbidden text found: ${JSON.stringify(phrase)}`)
          }
        }
      }
    }
    if (page.requireNoIndex) {
      const robotsTag = (response.headers.get('x-robots-tag') || '').toLowerCase()
      if (!robotsTag.includes('noindex')) {
        problems.push(`missing x-robots-tag noindex header (got ${JSON.stringify(robotsTag)})`)
      }
    }
    return { page, ms, status: response.status, finalUrl: response.url, problems }
  } catch (err) {
    return {
      page,
      ms: Date.now() - started,
      status: 0,
      finalUrl: page.url,
      problems: [err.name === 'TimeoutError' ? `timed out after ${TIMEOUT_MS}ms` : err.message],
    }
  }
}

const results = await Promise.all(PAGES.map(checkPage))
const failures = results.filter((result) => result.problems.length > 0)

for (const result of results) {
  const mark = result.problems.length ? 'FAIL' : 'OK'
  console.log(`${mark} ${result.status} ${result.ms}ms ${result.page.url}`)
  for (const problem of result.problems) console.log(`  - ${problem}`)
}

if (failures.length > 0) {
  const lines = [
    'Critical-path check failed for https://www.shamrockbailbonds.biz',
    '',
    ...failures.flatMap((result) => [
      `- ${result.page.name}: ${result.page.url}`,
      `  source: ${result.page.source}`,
      ...result.problems.map((problem) => `  ${problem}`),
    ]),
    '',
    'The office number 239-332-2245 must appear on the homepage.',
  ]
  const report = lines.join('\n')
  fs.writeFileSync('uptime-failure.txt', report)
  console.error(report)
  process.exit(1)
}

console.log(`Critical path OK (${results.length} endpoints, homepage contains ${HOME_PHONE})`)
