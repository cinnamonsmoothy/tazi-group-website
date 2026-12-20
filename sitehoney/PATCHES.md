# Adaptations to the official v2.1.0 kit

The upstream source is the kit linked from https://app.sitehoney.co.uk/docs/content-integration/v2.1.0/. The downloaded checksums.json is retained as the upstream reference; customized files differ intentionally.

- build.mjs: optional validated basePath configuration prefixes public vacancy URLs, stylesheet URLs, pagination, index entries, sitemap and robots entries, and scheduled marker fetches. Managed output remains /jobs. Empty/omitted basePath retains root-site behaviour. Templates receive an escaped basePath token.
- blog.mjs: normalize the Git safe.directory argument to forward slashes, enabling the kit's Git-tracked source assembly on Windows without changing global Git settings.
- templates/jobs.html and templates/job.html: TAZI branding, normal site navigation, footer, mobile menu, static listing/detail tokens and canonical/structured data preserved.
- templates/blog.css: imports the shared assets/vacancies.css using a relative path that works on both domain-root and GitHub project hosting. Blog publishing is disabled.

The official publishing/check/output verification protocol remains in place. The generated marker is served at the website base path. **Portal-side confirmation is still required**: the public v2.1.0 documentation does not describe a basePath configuration. Its publishing service must use /tazi-group-website/sitehoney-status.json when verifying this project's deployment. The website code cannot change the external portal's marker URL calculation. A real publication/update/close/delete and scheduled-expiry check after deployment is mandatory before reporting live synchronization as verified.

- Deployment dependency correction: pin htmlparser2 to the published 12.0.0 release; the upstream lockfile referenced an unavailable 12.1.0 tarball. Regenerated the lockfile and reran lifecycle/sanitization tests.
