import { readFile, writeFile, mkdir, rm, lstat } from 'node:fs/promises';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { assemble, build as buildBlog, fetchPosts, clean, escape, render, validateConfig as validateBlog } from './blog.mjs';

export const VERSION = '2.1.0';
export const statusPath = '/sitehoney-status.json';
const json = value => JSON.stringify(value).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
const digest = rows => createHash('sha256').update(JSON.stringify(rows)).digest('hex');
const time = value => { const date = new Date(value); if (!value || !Number.isFinite(date.getTime())) throw new Error('Invalid publication timestamp.'); return date.toISOString(); };
const pathValid = value => typeof value === 'string' && /^\/[a-z0-9-]+(?:\/[a-z0-9-]+)*$/.test(value) && !['assets','sitehoney','integrations','docs'].includes(value.split('/')[1]);
export function validateConfig(c) {
  if (c.basePath !== undefined && c.basePath !== "" && !/^\/[a-z0-9-]+(?:\/[a-z0-9-]+)*$/.test(c.basePath)) throw new Error("Invalid website base path.");
  if (c.version !== 2 || (c.blogPath !== '' && !pathValid(c.blogPath)) || (c.jobsPath !== '' && !pathValid(c.jobsPath)) || (!c.blogPath && !c.jobsPath)) throw new Error('Invalid content publishing configuration.');
  if (c.blogPath && c.jobsPath && (c.blogPath === c.jobsPath || c.blogPath.startsWith(c.jobsPath + '/') || c.jobsPath.startsWith(c.blogPath + '/'))) throw new Error('Content output paths overlap.');
  validateBlog({ ...c, version: 1, blogPath: c.blogPath || c.jobsPath });
  return c;
}
function unpackValue(v) {
  if ('stringValue' in v) return v.stringValue;
  if ('timestampValue' in v) return time(v.timestampValue);
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('nullValue' in v) return null;
  if (v.mapValue) return Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([key, value]) => [key, unpackValue(value)]));
  throw new Error('Unsupported public job field.');
}
export async function fetchJobs(c, fetcher = fetch) {
  const jobs = []; let last;
  for (let page = 0; page < 100; page++) {
    const structuredQuery = { from: [{ collectionId: 'jobs' }], orderBy: [{ field: { fieldPath: '__name__' }, direction: 'ASCENDING' }], limit: 100,
      ...(last ? { startAt: { values: [{ referenceValue: last }], before: false } } : {}) };
    let response;
    for (let attempt = 0; attempt < 3; attempt++) {
      response = await fetcher(`https://firestore.googleapis.com/v1/projects/${c.projectId}/databases/(default)/documents/published/${c.siteId}:runQuery?key=${encodeURIComponent(c.apiKey)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ structuredQuery }), signal: AbortSignal.timeout(20000) });
      if (response.ok || (response.status !== 429 && response.status < 500)) break;
    }
    if (!response.ok) throw new Error(`Published vacancies fetch failed (${response.status}). Previous deployment preserved.`);
    const rows = await response.json();
    if (!Array.isArray(rows) || rows.some(r => r.error)) throw new Error('Invalid vacancies response.');
    const docs = rows.filter(r => r.document).map(r => r.document);
    jobs.push(...docs.map(d => Object.fromEntries(Object.entries(d.fields).map(([k, v]) => [k, unpackValue(v)]))));
    if (docs.length < 100) return jobs;
    last = docs.at(-1).name;
  }
  throw new Error('Vacancy limit exceeded; extend pagination before deploying.');
}
export function validateJobs(jobs) {
  const slugs = new Set();
  for (const j of jobs) {
    const c = j.content;
    if (j.schemaVersion !== 1 || typeof j.id !== 'string' || !Number.isSafeInteger(Number(j.version)) || Number(j.version) < 1
      || !c || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(c.slug) || c.slug.length > 100 || slugs.has(c.slug)
      || typeof c.title !== 'string' || !c.title.trim() || c.title.length > 180 || typeof c.html !== 'string' || c.html.length > 150000 || !clean(c.html).replace(/<[^>]*>/g, '').trim()
      || !['','FULL_TIME','PART_TIME','CONTRACTOR','TEMPORARY','INTERN','OTHER'].includes(c.employmentType)
      || !['','onsite','hybrid','remote'].includes(c.arrangement) || typeof c.confidential !== 'boolean'
      || (c.country !== '' && !/^[A-Z]{2}$/.test(c.country))
      || !['HOUR','DAY','WEEK','MONTH','YEAR'].includes(c.salaryPeriod) || !/^[A-Z]{3}$/.test(c.currency)
      || ((c.salaryMin === null) !== (c.salaryMax === null))
      || (c.salaryMin !== null && (!Number.isFinite(c.salaryMin) || !Number.isFinite(c.salaryMax) || c.salaryMin < 0 || c.salaryMax < c.salaryMin || c.salaryMax > 1e9))) throw new Error('Invalid or duplicate published vacancy.');
    if (c.applyUrl) { const u = new URL(c.applyUrl); if (u.protocol !== 'https:' || u.username || u.password) throw new Error('Unsafe application link.'); }
    if (c.applyEmail && !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(c.applyEmail)) throw new Error('Invalid application email.');
    for (const [key,max] of [['salaryText',250],['applyPhone',80],['schedule',250],['postedDate',10]]) if (c[key] !== undefined && (typeof c[key] !== 'string' || c[key].length > max)) throw new Error('Invalid optional job detail.');
    time(j.datePosted); time(j.updatedAt); if (c.closesAt !== null) time(c.closesAt);
    slugs.add(c.slug);
  }
  return jobs;
}
export function sourceVersions(rows, jobs = false) {
  return rows.map(p => ({ id: p.id, slug: jobs ? p.content.slug : p.slug, version: String(p.version), updatedAt: time(p.updatedAt) }))
    .sort((a,b) => a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0);
}
export function expectedPlugins(c, posts, jobs, now) {
  const plugins = {};
  if (c.blogPath) plugins.blog = { digest: digest(sourceVersions(posts)), count: posts.length };
  if (c.jobsPath) {
    const active = jobs.filter(j => j.content.closesAt === null || Date.parse(j.content.closesAt) > now);
    const deadlines = active.map(j => j.content.closesAt).filter(Boolean).map(time).sort();
    plugins.jobs = { digest: digest(sourceVersions(jobs, true)), activeDigest: digest(sourceVersions(active, true)), count: active.length, nextExpiryAt: deadlines[0] || null };
  }
  return plugins;
}
export async function needsBuild({ config, posts, jobs, marker, now = Date.now() }) {
  validateConfig(config); validateJobs(jobs);
  const expected = expectedPlugins(config, posts, jobs, now);
  return !marker || marker.schemaVersion !== 2 || marker.siteId !== config.siteId || marker.integrationVersion !== VERSION
    || JSON.stringify(marker.plugins) !== JSON.stringify(expected);
}
async function safeManagedDirectory(outDir, path) {
  let directory = resolve(outDir);
  for (const segment of path.split('/').filter(Boolean)) {
    directory = join(directory, segment);
    try { if ((await lstat(directory)).isSymbolicLink()) throw new Error('Managed output cannot contain symlinks.'); }
    catch (e) { if (e.code !== 'ENOENT') throw e; }
  }
  return directory;
}
export async function build({ config, posts = [], jobs = [], outDir, packageDir, now = Date.now() }) {
  const c = validateConfig(config); validateJobs(jobs);
  if (!Number.isFinite(now)) throw new Error('Invalid build cutoff.');
  if (c.blogPath) {
    await safeManagedDirectory(outDir, c.blogPath);
    await buildBlog({ config: { ...c, version: 1 }, posts, outDir, packageDir });
  }
  const plugins = expectedPlugins(c, posts, jobs, now);
  if (c.jobsPath) {
    const jobsDir = await safeManagedDirectory(outDir, c.jobsPath);
    const active = jobs.filter(j => !j.content.closesAt || Date.parse(j.content.closesAt) > now)
      .sort((a,b) => b.datePosted.localeCompare(a.datePosted) || a.id.localeCompare(b.id));
    const detail = await readFile(join(packageDir, 'templates', 'job.html'), 'utf8');
    const listing = await readFile(join(packageDir, 'templates', 'jobs.html'), 'utf8');
    await rm(jobsDir, { recursive: true, force: true }); await mkdir(jobsDir, { recursive: true });
    const urls = [];
    const basePath = c.basePath || "";
    const publicJobsPath = basePath + c.jobsPath;
    const common = { basePath, siteName: c.siteName, jobsUrl: publicJobsPath + '/', cssUrl: basePath + (c.blogPath ? c.blogPath + '/blog.css' : c.jobsPath + '/jobs.css') };
    if (!c.blogPath) await writeFile(join(jobsDir, 'jobs.css'), await readFile(join(packageDir, 'templates', 'blog.css')));
    for (const j of active) {
      const job = j.content, url = c.origin + publicJobsPath + '/' + job.slug + '/';
      const organization = { '@type': 'Organization', name: job.confidential ? 'confidential' : job.employer };
      const schema = { '@context': 'https://schema.org', '@type': 'JobPosting', title: job.title, description: clean(job.html), datePosted: job.postedDate ? time(job.postedDate) : time(j.datePosted),
        ...(job.sector ? {industry:job.sector} : {}), ...(job.employer || job.confidential ? {hiringOrganization: organization} : {}), ...(job.employmentType ? {employmentType: job.employmentType} : {}), identifier: { '@type': 'PropertyValue', name: c.siteName, value: job.reference || j.id },
        ...(job.closesAt ? { validThrough: time(job.closesAt) } : {}),
        ...(job.arrangement === 'remote' && job.eligibleCountry ? { jobLocationType: 'TELECOMMUTE', applicantLocationRequirements: { '@type': 'Country', name: job.eligibleCountry } }
          : job.location ? { jobLocation: { '@type': 'Place', address: { '@type': 'PostalAddress', addressLocality: job.location, ...(job.country ? {addressCountry:job.country} : {}) } } } : {}),
        ...(job.salaryMin !== null ? { baseSalary: { '@type': 'MonetaryAmount', currency: job.currency, value: { '@type': 'QuantitativeValue', minValue: job.salaryMin, maxValue: job.salaryMax, unitText: job.salaryPeriod } } } : {}) };
      const salary = job.salaryText || (job.salaryMin === null ? '' : `${job.currency} ${job.salaryMin}–${job.salaryMax} per ${job.salaryPeriod.toLowerCase()}`);
      const meta = [job.confidential ? 'Confidential employer' : job.employer, job.location, job.sector, job.arrangement, job.employmentType.replaceAll('_',' ').toLowerCase(), salary, job.schedule].filter(Boolean);
      const metadataHtml = meta.map(text => `<p>${escape(text)}</p>`).join('') + (job.postedDate ? `<p>Posted: ${escape(job.postedDate)}</p>` : '') + (job.closesAt ? `<p>Closing: ${escape(time(job.closesAt))}</p>` : '');
      const contactsHtml = (job.applyEmail ? `<p>Email: <a href="mailto:${escape(job.applyEmail)}">${escape(job.applyEmail)}</a></p>` : '') + (job.applyPhone ? `<p>Phone: <a href="tel:${escape(job.applyPhone.replace(/[^+0-9]/g,''))}">${escape(job.applyPhone)}</a></p>` : '') + (job.applyUrl ? `<p><a href="${escape(job.applyUrl)}" rel="noopener noreferrer">Apply for this job</a></p>` : '');
      const values = { ...common, metadataHtml, contactsHtml, summaryHtml:job.summary ? `<p>${escape(job.summary)}</p>` : '', title: job.title, seoTitle: job.seoTitle || job.title, description: job.seoDescription || job.summary,
        canonical: url, employer: organization.name, location: job.arrangement === 'remote' ? `Remote (${job.eligibleCountry})` : `${job.location}, ${job.country} (${job.arrangement})`,
        salary, employmentType: job.employmentType.replaceAll('_', ' ').toLowerCase(), datePosted: time(j.datePosted).slice(0,10),
        closesAt: job.closesAt ? time(job.closesAt) : 'No closing date specified', articleHtml: clean(job.html), structuredData: json(schema),
        applyUrl: job.applyUrl || 'mailto:' + job.applyEmail };
      const directory = join(jobsDir, job.slug); await mkdir(directory); await writeFile(join(directory, 'index.html'), render(detail, values));
      urls.push({ url, lastmod: time(j.updatedAt) });
    }
    const index = active.map(({content:job}) => Object.fromEntries(Object.entries({title:job.title,url:publicJobsPath+'/'+job.slug+'/',industry:job.sector,summary:job.summary,location:job.location,salary:job.salaryText || (job.salaryMin !== null ? `${job.currency} ${job.salaryMin} - ${job.salaryMax}` : ''),employmentType:job.employmentType,arrangement:job.arrangement}).filter(([,value]) => value !== '' && value !== undefined)));
    await writeFile(join(jobsDir,'jobs-index.json'), JSON.stringify(index));
    const pageSize = 25, pages = Math.max(1, Math.ceil(active.length / pageSize));
    for (let page = 1; page <= pages; page++) {
      const pageUrl = c.origin + publicJobsPath + '/' + (page === 1 ? '' : `page/${page}/`);
      const cards = active.slice((page-1)*pageSize, page*pageSize).map(j => {
        const job = j.content;
        const icons = {
          location: '<path d="M20 10c0 6-8 11-8 11S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
          salary: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="12" cy="12" r="3"/><path d="M6 9h.01M18 15h.01"/>',
          employment: '<rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 12a24 24 0 0 0 18 0M12 11v3"/>',
          arrangement: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1ZM9 21v-8h6v8"/>',
          schedule: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'
        };
        const salary = job.salaryText || (job.salaryMin == null ? '' : `${job.currency} ${job.salaryMin}?${job.salaryMax} per ${job.salaryPeriod.toLowerCase()}`);
        const details = [
          ['location', 'Location', job.location],
          ['salary', 'Pay', salary],
          ['employment', 'Employment type', job.employmentType.replaceAll('_',' ').toLowerCase()],
          ['arrangement', 'Work arrangement', job.arrangement],
          ['schedule', 'Schedule', job.schedule]
        ].filter(([, , value]) => value);
        const metadata = details.map(([icon,label,value]) => `<li><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${icons[icon]}</svg><span><span class="sr-only">${escape(label)}: </span>${escape(value)}</span></li>`).join('');
        return `<article class="vacancy-card" data-industry="${escape(job.sector || '')}"><a class="vacancy-card-link" href="${escape(publicJobsPath+'/'+job.slug+'/')}">${job.sector ? `<p class="vacancy-industry">${escape(job.sector)}</p>` : ''}<h2>${escape(job.title)}</h2>${metadata ? `<ul class="vacancy-meta">${metadata}</ul>` : ''}${job.summary ? `<p class="vacancy-summary">${escape(job.summary)}</p>` : ''}<span class="vacancy-view">View vacancy</span></a></article>`;
      }).join('') || '<p>No vacancies are currently open.</p>';
      const nav = Array.from({ length: pages }, (_, i) => `<a href="${escape(publicJobsPath + '/' + (i ? `page/${i+1}/` : ''))}">${i+1}</a>`).join(' ');
      const directory = page === 1 ? jobsDir : join(jobsDir, 'page', String(page)); await mkdir(directory, { recursive: true });
      await writeFile(join(directory, 'index.html'), render(listing, { ...common, canonical: pageUrl, cards: cards + `<nav aria-label="Vacancy pages">${nav}</nav>` }));
      urls.push({ url: pageUrl });
    }
    const xml = '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + urls.map(u => `<url><loc>${escape(u.url)}</loc>${u.lastmod ? `<lastmod>${u.lastmod}</lastmod>` : ''}</url>`).join('') + '</urlset>\n';
    await writeFile(join(jobsDir,'sitemap.xml'), xml);
    const robotsPath = join(outDir, 'robots.txt'); let robots = '';
    try { robots = await readFile(robotsPath, 'utf8'); } catch (e) { if (e.code !== 'ENOENT') throw e; }
    const line = `Sitemap: ${c.origin}${basePath}${c.jobsPath}/sitemap.xml`;
    if (!robots.includes(line)) await writeFile(robotsPath, robots.trimEnd() + '\n' + line + '\n');
  }
  try { await readFile(join(outDir,'404.html')); } catch (e) { if (e.code !== 'ENOENT') throw e; await writeFile(join(outDir,'404.html'), '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="robots" content="noindex"><title>Page not found</title><h1>Page not found</h1></html>'); }
  const marker = { schemaVersion: 2, integrationVersion: VERSION, siteId: c.siteId, generatedAt: new Date(now).toISOString(), requestId: process.env.SITEHONEY_REQUEST_ID || '', plugins };
  await writeFile(join(outDir, 'sitehoney-status.json'), JSON.stringify(marker)); await writeFile(join(outDir, '.nojekyll'), '');
  return marker;
}
export async function main() {
  const packageDir = dirname(fileURLToPath(import.meta.url)), args = process.argv.slice(2);
  const option = (name, fallback) => args.includes(name) ? args[args.indexOf(name)+1] : fallback;
  const config = validateConfig(JSON.parse(await readFile(join(packageDir,'sitehoney.json'),'utf8')));
  const [posts, jobs] = await Promise.all([config.blogPath ? fetchPosts({ ...config, version: 1 }) : [], config.jobsPath ? fetchJobs(config) : []]);
  validateJobs(jobs);
  const now = Date.now();
  if (args.includes('--verify-output')) {
    const marker = JSON.parse(await readFile(join(resolve(option('--out','_site')),'sitehoney-status.json'),'utf8'));
    if (await needsBuild({config,posts,jobs,marker,now})) throw new Error('Published source changed during the build. Retry with the latest content.');
    console.log('Output matches the current published source.'); return;
  }
  if (args.includes('--check')) {
    const response = await fetch(config.origin + (config.basePath || "") + statusPath, { cache: 'no-store', signal: AbortSignal.timeout(15000) });
    if (!response.ok && response.status !== 404) throw new Error('Cannot verify deployed content marker.');
    const marker = response.ok ? await response.json() : null;
    const needed = await needsBuild({ config, posts, jobs, marker, now });
    if (process.env.GITHUB_OUTPUT) await writeFile(process.env.GITHUB_OUTPUT, `needed=${needed}\n`, { flag: 'a' });
    console.log(needed ? 'Content rebuild required.' : 'Content is current.'); return;
  }
  const outDir = resolve(option('--out','_site')), siteDir = resolve(option('--site','.'));
  await assemble(siteDir, outDir, packageDir);
  await build({ config, posts, jobs, outDir, packageDir, now });
  console.log('Generated SEO content for ' + config.siteId);
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main().catch(e => { console.error(e.message); process.exitCode = 1; });
