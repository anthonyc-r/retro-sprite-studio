# Production deployment

Public URL: https://sprite.tonyo.tech
SSH host: `debian@server`

The production build is served directly by Nginx; no Node service is needed.
Models remain in the visitor’s browser.

- Site config: `/etc/nginx/sites-available/sprite.tonyo.tech` (enabled by symlink).
- Web root: `/var/www/sprite.tonyo.tech/current`.
- Initial release: `/var/www/sprite.tonyo.tech/releases/20260924-initial`.
- HTTPS: Let’s Encrypt certificate `sprite.tonyo.tech`, managed by Certbot with its existing renewal timer. HTTP redirects to HTTPS.
- Hashed assets cache for one year; index.html requires revalidation.

## Updating

Run `pnpm test` and `pnpm build` locally. Package only `dist/`, disabling macOS metadata with `COPYFILE_DISABLE=1 tar --no-xattrs -czf release.tar.gz -C dist .` on macOS. Upload and extract into a new uniquely named release directory under the releases path above. Give Nginx read/traverse access. Atomically replace the current symlink with a symlink to that release. Keep the previous release to allow rollback. Static updates do not require an Nginx reload.

Do not overwrite the live site configuration with an HTTP-only template: Certbot has added HTTPS configuration. For config changes, run `sudo nginx -t` before `sudo systemctl reload nginx`. Leave other virtual hosts unchanged.

Verify HTTPS, JavaScript and Draco asset URLs, and an in-browser export after updating. To roll back, switch current to the previous release.

Initial deployment checks: 12 tests and production build passed; HTTP redirects to HTTPS; app, JavaScript and Draco assets return 200. Existing Nginx site configuration checksums were unchanged and planner/yonder returned their prior response codes.
