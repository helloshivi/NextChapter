#!/usr/bin/env node
/*
 * NextChapter showcase: weekly job refresh.
 * Runs on GitHub Actions every Monday. Reads public job boards (no keys, no sign-in), sorts jobs into 7 fields,
 * picks about 10 per field, and writes data/jobs.json plus two growing CSV files for dashboards.
 * Run locally with: node fetch-jobs.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
// Works whether the files sit together in one folder or in scripts/ and site/ folders
const HERE = path.dirname(fileURLToPath(import.meta.url));
const firstFile = (...ps) => ps.find(p => fs.existsSync(p)) || ps[0];
const NC = require(firstFile(path.join(HERE, 'core.js'), path.join(HERE, '../site/assets/core.js')));
const SOURCES = JSON.parse(fs.readFileSync(firstFile(path.join(HERE, 'sources.json'), path.join(HERE, '../scripts/sources.json')), 'utf8'));
const DATA = fs.existsSync(path.join(HERE, 'index.html')) ? path.join(HERE, 'data') : path.join(HERE, '../site/data');
const PER_FIELD = 10;
const MIN_TOTAL = 40;          // fewer than this: keep last week's jobs and flag the run
const MAX_AGE_DAYS = 60;
const FIXTURES = process.env.NC_FIXTURES || '';   // tests only: read saved responses instead of the web
const NOW = process.env.NC_NOW ? new Date(process.env.NC_NOW) : new Date();
const UA = 'NextChapter-showcase/1.0 (weekly job refresh on GitHub Actions)';

/* ---------- fetching ---------- */

function fixtureName(url) { return url.replace(/^https?:\/\//, '').replace(/[^a-z0-9]+/gi, '_').slice(0, 180) + '.json'; }

async function getText(url) {
  if (FIXTURES) {
    const f = path.join(FIXTURES, fixtureName(url));
    if (!fs.existsSync(f)) return { ok: false, status: 404, text: '' };
    return { ok: true, status: 200, text: fs.readFileSync(f, 'utf8') };
  }
  let last = { ok: false, status: 0, text: '', error: '' };
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA, 'Accept': 'application/json' }, signal: AbortSignal.timeout(30000) });
      const text = await r.text();
      last = { ok: r.ok, status: r.status, text };
      if (r.ok || r.status < 500) return last;
    } catch (e) {
      last = { ok: false, status: 0, text: '', error: String(e && e.message || e) };
    }
    await new Promise(res => setTimeout(res, 2500));
  }
  return last;
}

async function pool(items, n, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); }
  }));
  return out;
}

/* ---------- cleaning ---------- */

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', hellip: '…', bull: '•', middot: '·', euro: '€', pound: '£', rupee: '₹' };
function decode(s) {
  return String(s || '').replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') { const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return isFinite(n) ? String.fromCodePoint(n) : m; }
    return ENT[e.toLowerCase()] !== undefined ? ENT[e.toLowerCase()] : m;
  });
}
function stripHtml(s) {
  s = String(s || '');
  if (/&lt;\/?[a-z]/i.test(s)) s = decode(s);
  s = s.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<(br|\/p|\/li|\/h\d|\/div|\/ul|\/ol)[^>]*>/gi, '\n')
    .replace(/<li[^>]*>/gi, '\n- ').replace(/<[^>]+>/g, ' ');
  return decode(s).replace(/[ \t ]+/g, ' ').replace(/\s*\n\s*/g, '\n').replace(/\n{2,}/g, '\n').trim();
}
function clean(s) { return String(s || '').replace(/\s+/g, ' ').trim(); }

/* ---------- pay ---------- */

const FX_INR = { INR: 1, USD: 85, GBP: 108, EUR: 92, SGD: 63, AUD: 55, CAD: 62, NZD: 51, CHF: 96, AED: 23.1, SAR: 22.6,
  QAR: 23.3, ZAR: 4.7, PLN: 21, BRL: 15, MXN: 4.7, HKD: 10.9, MYR: 19, JPY: 0.56, SEK: 8, DKK: 12.3, NOK: 7.8 };
const PERIOD_MULT = { hour: 1800, day: 220, week: 46, month: 12, year: 1 };
const SYM = { USD: '$', GBP: '£', EUR: '€', INR: '₹', CAD: 'CA$', AUD: 'A$', SGD: 'S$' };
const CUR_WORDS = { '$': 'USD', '£': 'GBP', '€': 'EUR', '₹': 'INR', 'rs': 'INR', 'inr': 'INR', 'usd': 'USD', 'gbp': 'GBP', 'eur': 'EUR',
  'aed': 'AED', 'sar': 'SAR', 'sgd': 'SGD', 's$': 'SGD', 'aud': 'AUD', 'a$': 'AUD', 'cad': 'CAD', 'c$': 'CAD', 'ca$': 'CAD', 'chf': 'CHF', 'nzd': 'NZD' };
function periodWord(p) {
  p = String(p || '').toLowerCase();
  if (/^(hour|hr|hourly|per-hour)/.test(p) || /hour/.test(p)) return 'hour';
  if (/^(day|daily)/.test(p)) return 'day';
  if (/^week/.test(p)) return 'week';
  if (/^(month|mo)/.test(p) || /month/.test(p)) return 'month';
  return 'year';
}
function parsePay(t) {
  t = String(t || '').replace(/—/g, '–');
  let m = t.match(/(\d{1,3}(?:\.\d+)?)\s*(?:-|–|to)\s*(\d{1,3}(?:\.\d+)?)\s*(lpa|l\.p\.a|lacs?|lakhs?)\b/i);
  if (m) return { min: parseFloat(m[1]) * 1e5, max: parseFloat(m[2]) * 1e5, cur: 'INR', period: 'year' };
  const num = '(\\d{1,3}(?:,\\d{2,3})+|\\d+(?:\\.\\d+)?)\\s?(k|m)?';
  const cur = '(\\$|£|€|₹|rs\\.?|inr|usd|gbp|eur|aed|sar|sgd|s\\$|aud|a\\$|cad|ca\\$|c\\$|chf|nzd)';
  const re = new RegExp(cur + '\\s?' + num + '\\s*(?:usd|gbp|eur|cad|aud)?\\s*(?:-|–|to)\\s*(?:' + cur + ')?\\s?' + num +
    '\\s*(?:usd|gbp|eur|cad|aud|inr)?\\s*(?:\\/|per|an|a)?\\s*(hour|hr|year|yr|annum|month|mo|day|week|pa|p\\.a)?', 'i');
  m = t.match(re);
  if (m) {
    const v = (n, k) => parseFloat(n.replace(/,/g, '')) * (k ? (/m/i.test(k) ? 1e6 : 1000) : 1);
    const lo = v(m[2], m[3]), hi = v(m[5], m[6]);
    const code = CUR_WORDS[m[1].toLowerCase().replace(/\.$/, '')] || 'USD';
    let p = m[7] || '';
    if (/^(pa|p\.a)$/i.test(p)) p = 'year';
    let period = periodWord(p || (hi < 500 ? 'hour' : 'year'));
    if (!p && /(per month|monthly|\/month|a month)/i.test(t.slice(m.index, m.index + m[0].length + 20))) period = 'month';
    if (hi < lo || hi === 0) return null;
    return { min: lo, max: hi, cur: code, period };
  }
  return null;
}
function lpa(p) {
  const fx = FX_INR[p.cur];
  if (!fx) return { min: null, max: null };
  const k = (PERIOD_MULT[p.period] || 1) * fx / 1e5;
  const r = x => Math.round(x * k * 10) / 10;
  const lo = p.min ? r(p.min) : null, hi = p.max ? r(p.max) : null;
  return { min: lo !== null ? lo : hi, max: hi !== null ? hi : lo };
}
function fmtNum(n, cur) {
  if (cur === 'INR') return n >= 1e5 ? (Math.round(n / 1e4) / 10).toString().replace(/\.0$/, '') + 'L' : Math.round(n).toLocaleString('en-IN');
  if (n >= 1e6) return (Math.round(n / 1e5) / 10).toString().replace(/\.0$/, '') + 'm';
  if (n >= 1000) return Math.round(n / 1000) + 'k';
  return String(Math.round(n * 100) / 100);
}
function fmtPay(p) {
  if (!p) return '';
  if (p.cur === 'INR' && p.period === 'year') {
    const l = x => (Math.round(x / 1e4) / 10).toString().replace(/\.0$/, '');
    return '₹' + (p.min ? l(p.min) + '–' : 'up to ') + l(p.max) + ' LPA';
  }
  const s = SYM[p.cur] || p.cur + ' ';
  const per = { year: ' a year', month: ' a month', hour: ' an hour', day: ' a day', week: ' a week' }[p.period] || '';
  return (p.min && p.min !== p.max ? s + fmtNum(p.min, p.cur) + '–' + fmtNum(p.max, p.cur) : (p.min ? s + fmtNum(p.max, p.cur) : 'up to ' + s + fmtNum(p.max, p.cur))) + per;
}

/* ---------- parsers: one per source ---------- */

function asDate(x) { if (!x) return null; const d = typeof x === 'number' ? new Date(x < 1e12 ? x * 1000 : x) : new Date(x); return isNaN(d) ? null : d; }

function parseGreenhouse(d, name) {
  return (d.jobs || []).map(r => ({
    title: r.title, company: name, location: (r.location && r.location.name) || '', description: stripHtml(r.content),
    url: r.absolute_url, posted: asDate(r.first_published || r.updated_at), ats: 'Greenhouse'
  }));
}
function parseLever(d, name) {
  return (Array.isArray(d) ? d : []).map(r => {
    const cat = r.categories || {};
    const lists = (r.lists || []).map(l => (l.text || '') + '\n' + stripHtml(l.content)).join('\n');
    const sr = r.salaryRange;
    return {
      title: r.text, company: name, location: cat.location || (cat.allLocations || []).join(', '), employment: cat.commitment || '',
      remote: /remote/i.test(r.workplaceType || '') || /remote/i.test(cat.location || ''),
      description: [r.descriptionPlain || stripHtml(r.description), lists, r.additionalPlain || ''].join('\n').trim(),
      url: r.hostedUrl, posted: asDate(r.createdAt), ats: 'Lever',
      pay: sr && (sr.min || sr.max) ? { min: Number(sr.min) || 0, max: Number(sr.max) || Number(sr.min), cur: String(sr.currency || 'USD').toUpperCase(), period: periodWord(sr.interval) } : null
    };
  });
}
function parseAshby(d, name) {
  return (d.jobs || []).filter(r => r.isListed !== false).map(r => {
    const comp = r.compensation || {};
    const sal = (comp.summaryComponents || []).filter(c => /salary/i.test(c.compensationType || ''))[0];
    const locs = [r.location].concat((r.secondaryLocations || []).map(x => x.location || x)).filter(Boolean);
    return {
      title: r.title, company: name, location: locs.slice(0, 3).join('; '), employment: r.employmentType || '',
      remote: (r.isRemote === true || /remote/i.test(r.workplaceType || '')) && !/hybrid|onsite/i.test(r.workplaceType || ''),
      description: r.descriptionPlain || stripHtml(r.descriptionHtml), url: r.jobUrl, posted: asDate(r.publishedAt), ats: 'Ashby',
      pay: sal && (sal.minValue || sal.maxValue) ? { min: Number(sal.minValue) || 0, max: Number(sal.maxValue) || Number(sal.minValue), cur: String(sal.currencyCode || 'USD').toUpperCase(), period: periodWord(sal.interval) } : null,
      payText: comp.compensationTierSummary || ''
    };
  });
}
function parseRemotive(d) {
  return (d.jobs || []).map(r => {
    const loc = String(r.candidate_required_location || '');
    return {
      title: r.title, company: r.company_name, remote: true, remoteRegion: /worldwide|anywhere/i.test(loc) ? 'Worldwide' : loc,
      location: loc ? 'Remote: ' + loc : 'Remote', employment: String(r.job_type || '').replace(/_/g, ' '),
      description: stripHtml(r.description), url: r.url, posted: asDate(r.publication_date), board: 'Remotive', payText: r.salary || ''
    };
  });
}
function parseJobicy(d) {
  return (d.jobs || []).map(r => {
    const geo = String(r.jobGeo || '');
    return {
      title: decode(r.jobTitle), company: decode(r.companyName), remote: true, remoteRegion: /anywhere|worldwide/i.test(geo) ? 'Worldwide' : geo,
      location: geo ? 'Remote: ' + geo : 'Remote', employment: [].concat(r.jobType || []).join(' '),
      description: stripHtml(r.jobDescription || r.jobExcerpt), url: r.url, posted: asDate(r.pubDate), board: 'Jobicy',
      pay: Number(r.salaryMax || r.salaryMin) ? { min: Number(r.salaryMin) || 0, max: Number(r.salaryMax) || Number(r.salaryMin), cur: String(r.salaryCurrency || 'USD').toUpperCase(), period: periodWord(r.salaryPeriod) } : null
    };
  });
}
function parseHimalayas(d) {
  return (d.jobs || []).map(r => {
    const restr = (r.locationRestrictions || []).map(x => typeof x === 'string' ? x : (x && (x.name || x.country)) || '').filter(Boolean).join(', ');
    return {
      title: r.title, company: r.companyName, remote: true, remoteRegion: restr || 'Worldwide', location: restr ? 'Remote: ' + restr : 'Remote',
      employment: String(r.employmentType || ''), description: stripHtml(r.description || r.excerpt), url: r.applicationLink || r.guid,
      posted: asDate(r.pubDate), board: 'Himalayas',
      pay: Number(r.maxSalary || r.minSalary) ? { min: Number(r.minSalary) || 0, max: Number(r.maxSalary) || Number(r.minSalary), cur: String(r.currency || 'USD').toUpperCase(), period: periodWord(r.salaryPeriod || 'year') } : null
    };
  });
}
function parseArbeitnow(d) {
  return (d.data || []).map(r => ({
    title: r.title, company: r.company_name, remote: r.remote === true, remoteRegion: r.remote === true ? 'Europe' : '',
    location: (r.remote === true ? 'Remote: ' : '') + String(r.location || ''), employment: [].concat(r.job_types || []).join(' '),
    description: stripHtml(r.description), url: r.url, posted: asDate(r.created_at), board: 'Arbeitnow'
  }));
}

/* ---------- tagging ---------- */

const BIG = ['google', 'alphabet', 'microsoft', 'amazon', 'meta', 'apple', 'netflix', 'stripe', 'airbnb', 'uber', 'salesforce', 'adobe', 'oracle',
  'ibm', 'databricks', 'openai', 'spotify', 'coinbase', 'palantir', 'pinterest', 'reddit', 'dropbox', 'datadog', 'cloudflare', 'mongodb',
  'twilio', 'okta', 'figma', 'notion', 'robinhood', 'discord', 'duolingo', 'instacart', 'lyft', 'atlassian', 'linkedin', 'phonepe', 'flipkart'];

function typeOf(j) {
  const all = NC.matchText((j.employment || '') + ' | ' + j.title);
  const desc = NC.matchText(String(j.description || '').slice(0, 800));
  if (/\b(freelance|freelancer|per article|gig)\b/.test(all)) return 'Freelance';
  if (/\b(contractor|temporary|temp|fixed term|contract)\b/.test(all) && !/\bcontract (manager|management|specialist|analyst)\b/.test(all)) return 'Contract';
  if (/\b(contract role|contract position|contract basis|\d+ month contract)\b/.test(desc)) return 'Contract';
  if (/\b(part time|parttime|parttime)\b/.test(all)) return 'Part-time';
  return 'Full-time';
}

const SKIP_TITLE = /\b(intern|internship|working student|werkstudent|trainee|apprentice|apprenticeship|praktikum|praktikant|co ?op|volunteer|unpaid)\b/;

function enrich(r, src) {
  const title = clean(r.title);
  if (!title || !r.url || !/^https?:\/\//.test(r.url)) return null;
  if (SKIP_TITLE.test(NC.matchText(title))) return null;
  const field = NC.fieldOf(title);
  if (!field) return null;
  const level = NC.levelOf(title);
  if (level >= 5) return null;
  const posted = r.posted;
  if (posted && (NOW - posted) / 86400000 > MAX_AGE_DAYS) return null;
  const description = String(r.description || '');
  const place = NC.placeOf({ title, location: r.location, remote: r.remote, remoteRegion: r.remoteRegion, description });
  const text = title + '\n' + description;
  const yrs = NC.yearsAsked(text);
  // skills: this field's own first, then the rest; at most 12
  const found = NC.skillsIn(text);
  const own = NC.fieldSkills(field);
  const skills = found.filter(s => own.indexOf(s) > -1).concat(found.filter(s => own.indexOf(s) < 0)).slice(0, 12);
  const bd = NC.matchText(description);
  let pay = r.pay && r.pay.max ? r.pay : null;
  if (!pay) pay = parsePay((r.payText || '') + '\n' + title + '\n' + description.slice(0, 6000));
  let pl = pay ? lpa(pay) : { min: null, max: null };
  if (pl.max !== null && (pl.max > 500 || pl.max < 1)) { pay = null; pl = { min: null, max: null }; }
  const companyNorm = NC.matchText(r.company);
  const loc = clean(r.location).slice(0, 90) || (place.remote ? 'Remote' : '');
  return {
    id: crypto.createHash('sha1').update(r.url).digest('hex').slice(0, 12),
    title, company: clean(r.company) || 'Company not named', location: place.remote && place.world ? 'Remote (worldwide)' : loc,
    country: place.remote ? ['Remote'].concat(place.countries).join(', ') : (place.countries.join(', ') || ''),
    countries: place.countries, areas: place.areas, region: place.region, remote: place.remote, world: place.world, unclear: place.unclear,
    type: typeOf({ title, employment: r.employment, description }), field, level,
    yrsLo: yrs ? yrs.lo : null, yrsHi: yrs ? yrs.hi : null, skills, langs: NC.languagesAsked(description),
    visa: NC.VISA_RE.test(bd), noVisa: NC.NO_VISA_RE.test(bd), thin: description.length < 160,
    big: BIG.some(b => NC.has(companyNorm, b)),
    pay: fmtPay(pay), payMin: pl.min, payMax: pl.max,
    posted: posted ? posted.toISOString() : null, url: r.url,
    source: r.board ? r.board : (clean(r.company) + ' careers'), group: r.board ? 'Job boards' : 'Company portals',
    via: r.board || r.ats || '', _fs: NC.isFullStackTitle(title), _len: description.length
  };
}

/* ---------- picking 10 per field ---------- */

function isoWeek(d) {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return t.getUTCFullYear() + '-W' + String(Math.ceil(((t - y0) / 86400000 + 1) / 7)).padStart(2, '0');
}
function rand(seed) { // stable 0..1 from a string
  const h = crypto.createHash('md5').update(seed).digest();
  return h.readUInt32BE(0) / 4294967296;
}
function indiaFriendly(j) {
  if (j.remote) return j.world || j.countries.indexOf('India') > -1 || j.areas.indexOf('APAC') > -1;
  return j.countries.indexOf('India') > -1;
}
function placeBucket(j) {
  if (indiaFriendly(j)) return 'India';
  if (j.remote) return j.world ? 'World' : 'Remote:' + (j.countries[0] || j.areas[0] || '?');
  return j.countries[0] || '?';
}

function pick(poolByField, recent, week) {
  const picked = [], perCo = {};
  NC.FIELDS.forEach(field => {
    const list = (poolByField[field] || []).map(j => {
      let r = rand(week + j.id) * 12;
      if (j._len >= 400) r += 10;
      if (j.skills.length >= 3) r += 8;
      if (j.pay) r += 6;
      const age = j.posted ? (NOW - new Date(j.posted)) / 86400000 : 30;
      r += age <= 14 ? 8 : age <= 30 ? 4 : 0;
      if (field === 'Full stack' && j._fs) r += 14;
      if (recent.has(j.id)) r -= 30;
      if (j.unclear) r -= 4;
      return { j, r };
    }).sort((a, b) => b.r - a.r).map(x => x.j);
    const chosen = [], coField = {}, perBucket = {};
    const ok = j => (coField[j.company] || 0) < 2 && (perCo[j.company] || 0) < 3;
    const take = j => { chosen.push(j); coField[j.company] = (coField[j.company] || 0) + 1; perCo[j.company] = (perCo[j.company] || 0) + 1; perBucket[placeBucket(j)] = (perBucket[placeBucket(j)] || 0) + 1; };
    // 1) up to 4 that someone in India can actually do
    for (const j of list) { if (chosen.length >= 4) break; if (indiaFriendly(j) && ok(j)) take(j); }
    // 2) the rest, with no more than 3 from any one other place
    for (const j of list) {
      if (chosen.length >= PER_FIELD) break;
      if (chosen.indexOf(j) > -1 || !ok(j)) continue;
      const b = placeBucket(j);
      if (b !== 'India' && (perBucket[b] || 0) >= 3) continue;
      take(j);
    }
    // 3) still short: relax the place limit
    for (const j of list) {
      if (chosen.length >= PER_FIELD) break;
      if (chosen.indexOf(j) > -1 || !ok(j)) continue;
      take(j);
    }
    picked.push(...chosen);
  });
  return picked;
}

/* ---------- files ---------- */

function readJson(f, dflt) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return dflt; } }
function csvCell(v) { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }
function writeCsv(file, header, rows, week) {
  let lines = [];
  if (fs.existsSync(file)) lines = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean);
  if (!lines.length || lines[0] !== header.join(',')) lines = [header.join(',')];
  lines = [lines[0]].concat(lines.slice(1).filter(l => !l.startsWith(week + ','))); // a re-run in the same week replaces that week
  rows.forEach(r => lines.push(r.map(csvCell).join(',')));
  fs.writeFileSync(file, lines.join('\n') + '\n');
}
function median(a) { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2 * 10) / 10; }
function nextMonday(d) {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 2, 17));
  do { t.setUTCDate(t.getUTCDate() + 1); } while (t.getUTCDay() !== 1);
  return t;
}

/* ---------- main ---------- */

async function main() {
  fs.mkdirSync(DATA, { recursive: true });
  const week = isoWeek(NOW);
  const reqs = [];
  for (const [id, name] of Object.entries(SOURCES.greenhouse || {})) reqs.push({ kind: 'Greenhouse', name, url: 'https://boards-api.greenhouse.io/v1/boards/' + id + '/jobs?content=true', parse: d => parseGreenhouse(d, name) });
  for (const [id, name] of Object.entries(SOURCES.lever || {})) reqs.push({ kind: 'Lever', name, url: 'https://api.lever.co/v0/postings/' + id + '?mode=json', parse: d => parseLever(d, name) });
  for (const [id, name] of Object.entries(SOURCES.ashby || {})) reqs.push({ kind: 'Ashby', name, url: 'https://api.ashbyhq.com/posting-api/job-board/' + id + '?includeCompensation=true', parse: d => parseAshby(d, name) });
  const BOARD_PARSE = { Remotive: parseRemotive, Jobicy: parseJobicy, Himalayas: parseHimalayas, Arbeitnow: parseArbeitnow };
  for (const [name, url] of Object.entries(SOURCES.boards || {})) if (BOARD_PARSE[name]) reqs.push({ kind: 'Board', name, url, parse: BOARD_PARSE[name] });

  const results = await pool(reqs, 6, async q => {
    const r = await getText(q.url);
    if (!r.ok) return { q, ok: false, status: r.status ? 'HTTP ' + r.status : (r.error || 'no answer'), raw: [] };
    try { return { q, ok: true, status: 'ok', raw: q.parse(JSON.parse(r.text)) || [] }; }
    catch (e) { return { q, ok: false, status: 'could not read: ' + String(e.message || e).slice(0, 60), raw: [] }; }
  });

  // tag, drop what can't be used, remove duplicates
  const seen = new Set(), all = [];
  for (const res of results) {
    res.kept = 0;
    for (const r of res.raw) {
      let j = null;
      try { j = enrich(r, res.q); } catch (e) { j = null; }
      if (!j) continue;
      const key = NC.titleText(j.title) + '|' + NC.matchText(j.company) + '|' + (j.countries[0] || (j.remote ? 'remote' : ''));
      if (seen.has(key)) continue;
      seen.add(key); all.push(j); res.kept++;
    }
  }
  const byField = {};
  NC.FIELDS.forEach(f => { byField[f] = all.filter(j => j.field === f); });

  const prev = readJson(path.join(DATA, 'jobs.json'), null);
  const shown = readJson(path.join(DATA, 'shown.json'), { weeks: [] });
  const recent = new Set();
  shown.weeks.filter(w => w.week !== week).slice(-2).forEach(w => w.ids.forEach(id => recent.add(id)));

  const picked = pick(byField, recent, week);
  const counts = {};
  NC.FIELDS.forEach(f => { counts[f] = picked.filter(j => j.field === f).length; });

  // run summary (shown on the Actions page)
  const lines = ['## NextChapter weekly refresh, ' + week, '', '**' + picked.length + ' jobs picked** from ' + all.length + ' usable ones.', '',
    '| Field | Usable | Picked |', '|---|---:|---:|'];
  NC.FIELDS.forEach(f => lines.push('| ' + f + ' | ' + byField[f].length + ' | ' + counts[f] + ' |'));
  lines.push('', '| Source | Type | Status | Jobs read | Usable |', '|---|---|---|---:|---:|');
  results.forEach(r => lines.push('| ' + r.q.name + ' | ' + r.q.kind + ' | ' + (r.ok ? 'ok' : '**' + r.status + '**') + ' | ' + r.raw.length + ' | ' + r.kept + ' |'));
  const failing = results.filter(r => !r.ok).map(r => r.q.name);
  if (failing.length) lines.push('', 'Not reachable this week: ' + failing.join(', ') + '. If one keeps failing, remove it from sources.json.');
  const summary = lines.join('\n');
  console.log(summary);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary + '\n');

  const enough = picked.length >= MIN_TOTAL || (!prev && picked.length >= 7);
  if (!enough) {
    const msg = '\nOnly ' + picked.length + ' jobs found, so last week\'s jobs were kept. Check the sources above.';
    console.error(msg);
    if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, msg + '\n');
    process.exitCode = 1;
    return;
  }

  // sources, in the shape the dashboard's Sources view reads
  const groups = { 'Company portals': { found: 0, added: 0, detail: [] }, 'Job boards': { found: 0, added: 0, detail: [] } };
  results.forEach(r => {
    const g = r.q.kind === 'Board' ? 'Job boards' : 'Company portals';
    groups[g].found += r.kept;
  });
  picked.forEach(j => { groups[j.group].added++; });
  const kinds = {};
  results.forEach(r => { const k = r.q.kind === 'Board' ? r.q.name : r.q.kind; kinds[k] = kinds[k] || { ok: 0, all: 0, jobs: 0, g: r.q.kind === 'Board' ? 'Job boards' : 'Company portals' }; kinds[k].all++; if (r.ok) kinds[k].ok++; kinds[k].jobs += r.kept; });
  Object.entries(kinds).forEach(([k, v]) => groups[v.g].detail.push(v.g === 'Job boards' ? k + ' ' + v.jobs : k + ' ' + v.ok + '/' + v.all + ' boards, ' + v.jobs + ' jobs'));
  const sources = {};
  Object.entries(groups).forEach(([g, v]) => {
    const hist = ((prev && prev.sources && prev.sources[g] && prev.sources[g].hist) || []).filter(h => h.week !== week);
    hist.push({ week, added: v.added });
    const bad = results.filter(r => !r.ok && (r.q.kind === 'Board') === (g === 'Job boards')).map(r => r.q.name);
    sources[g] = { at: NOW.toISOString(), found: v.found, added: v.added, detail: v.detail.join(', '), note: bad.length ? 'Not reachable: ' + bad.slice(0, 4).join(', ') + (bad.length > 4 ? ' and ' + (bad.length - 4) + ' more' : '') : '', hist: hist.slice(-8) };
  });

  const out = {
    generatedAt: NOW.toISOString(), week, nextRefresh: nextMonday(NOW).toISOString(), fields: NC.FIELDS, counts, sources,
    jobs: picked.map(j => { const o = Object.assign({}, j); delete o._fs; delete o._len; return o; })
  };
  fs.writeFileSync(path.join(DATA, 'jobs.json'), JSON.stringify(out, null, 1));
  shown.weeks = shown.weeks.filter(w => w.week !== week).concat([{ week, ids: picked.map(j => j.id) }]).slice(-4);
  fs.writeFileSync(path.join(DATA, 'shown.json'), JSON.stringify(shown));

  // growing CSVs for Data Studio, Tableau or a Google Sheet (=IMPORTDATA of the file's web address)
  writeCsv(path.join(DATA, 'market-weekly.csv'),
    ['week', 'field', 'jobs_found', 'remote_share', 'india_friendly_share', 'jobs_with_pay', 'median_pay_lpa', 'top_skills'],
    NC.FIELDS.map(f => {
      const L = byField[f];
      const n = L.length || 1;
      const pays = L.filter(j => j.payMax !== null).map(j => j.payMin !== null ? (j.payMin + j.payMax) / 2 : j.payMax);
      const sk = {};
      L.forEach(j => j.skills.forEach(s => { sk[s] = (sk[s] || 0) + 1; }));
      const top = Object.keys(sk).sort((a, b) => sk[b] - sk[a]).slice(0, 8).join('; ');
      return [week, f, L.length, Math.round(L.filter(j => j.remote).length / n * 100) / 100, Math.round(L.filter(indiaFriendly).length / n * 100) / 100,
        pays.length, median(pays), top];
    }), week);
  writeCsv(path.join(DATA, 'picks-history.csv'),
    ['week', 'field', 'title', 'company', 'location', 'country', 'remote', 'level', 'years_asked', 'pay', 'pay_min_lpa', 'pay_max_lpa', 'skills', 'source', 'url'],
    picked.map(j => [week, j.field, j.title, j.company, j.location, j.country, j.remote ? 'yes' : 'no', NC.LEVEL_NAMES[j.level],
      j.yrsLo != null ? (j.yrsHi ? j.yrsLo + '-' + j.yrsHi : j.yrsLo + '+') : '', j.pay, j.payMin, j.payMax, j.skills.join('; '), j.source, j.url]), week);
  console.log('\nWrote ' + picked.length + ' jobs to data/jobs.json');
}

main().catch(e => { console.error(e); process.exitCode = 1; });
