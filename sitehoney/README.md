# TAZI vacancies ? SiteHoney v2.1.0

Official kit: https://app.sitehoney.co.uk/docs/content-integration/v2.1.0/

## Production configuration

`sitehoney.json` contains Tazi Group's supplied public production settings. The production Firestore feed was fetched and the generated output verified successfully; at implementation time it contained no published vacancies. Numeric version 2, integrationVersion 2.1.0, jobsPath /jobs and defaultBranch main are preserved. blogPath is empty because this repository has no blog integration. Never add admin credentials or private GitHub keys.

GitHub Pages currently serves https://cinnamonsmoothy.github.io/tazi-group-website/ (a project site), using legacy branch publishing. The supplied origin remains https://cinnamonsmoothy.github.io. An additive `basePath` value of /tazi-group-website prefixes public URLs without changing the generated jobs directory. See PATCHES.md. Publishing must switch to GitHub Actions when these changes are deployed.

The source jobs/index.html is a local browsing fallback, not a vacancy feed. The production generator replaces all of /jobs with published listings and static detail pages. No sample vacancies are deployed.

## Build and deploy

1. `npm ci --prefix sitehoney` (Windows: npm.cmd).
2. `node sitehoney/build.mjs --site . --out _site`.
3. `node sitehoney/build.mjs --verify-output --out _site`.
4. Deploy **_site** through `.github/workflows/sitehoney-pages.yml`. The generator copies Git-tracked source files, so all website changes and assets must be committed before the production build.
5. Set GitHub Pages source to GitHub Actions. Install the SiteHoney Publishing GitHub App for cinnamonsmoothy/tazi-group-website. A SiteHoney administrator must save this repository, branch main and version 2.1.0 in Tazi's portal connection after deployment. Confirm production portal/backend services support v2.1.0. Also confirm the portal checks deployment markers at /tazi-group-website/sitehoney-status.json: the documentation describes root hosting only, so portal-side marker URL handling for project sites is not verified by this repository change.

Keep the workflow's scheduled check, request marker and output verification. Source failures stop deployment and preserve the last successful site. The hourly schedule removes expired vacancies on its next successful deployment; it is not an exact expiry timer.

## Verification

`node --test sitehoney/integration.test.mjs` builds isolated fixtures under .sitehoney-preview (never production configuration). Tests cover blank optional fields, sanitization, pagination, sitemap/index updates, update/close/delete and expiry.

Before launch, publish one real vacancy from the production portal and verify listing, detail, /jobs/jobs-index.json, sitemap and /sitehoney-status.json. Save a draft edit (public page must remain unchanged), publish the update, close, delete and test scheduled expiry. Removed detail URLs must return genuine HTTP 404s. Confirm a failed build preserves the previous deployment.

Application email, phone and HTTPS URL are shown only when supplied for that vacancy. SiteHoney does not store candidate CVs or track applications. Branding is in templates/job.html, templates/jobs.html and ../assets/vacancies.css; preserve the kit's sanitized raw tokens, canonical links and structured data.
