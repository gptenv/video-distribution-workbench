# Video Distribution Workbench

Review video distribution manifests across platforms and locales. Check required asset roles, declared hashes and sizes, version consistency, caption language, approvals, rights confirmation, configured metadata limits and scheduled timestamps.

## Use

Open the [live app](https://video-distribution-workbench.pages.dev/). Load the synthetic example or supply a manifest with \`version\`, \`assets\`, \`variants\` and optional per-platform \`policies\`. Each variant references asset IDs and declares its platform, locale, title, description, timestamp, approval version and rights confirmation.

The free browser review supports three variants. Paid batches support 50 variants and 256 KiB of metadata for US$30. Paid requests send the manifest to the service. Exports include a JSON delivery plan, review report, CSV summary and verified LoaF visual evidence capsule. No media is uploaded or published.

## API and MCP

POST JSON to \`/v1/preview\` for a free ZIP or \`/v1/pack\` for an x402 challenge. GET \`/payments\` for payment options. Stripe checkout requires the server-side \`STUDIO_STRIPE_SECRET_KEY\` secret. The MCP endpoint supports manifest audit, planning, release comparison, carrier verification, export and payment information.

Checks operate on supplied metadata. Platform policies are caller-configured and do not guarantee platform acceptance. Verify actual files, permissions and approvals before publishing. [YouTube](https://support.google.com/youtube/answer/57407) and [Vimeo](https://help.vimeo.com/hc/en-us/articles/21956884955537-How-to-add-captions-or-subtitles-to-my-video/) document their own publishing workflows.

## Development

Run \`npm ci\`, \`npm test\` and \`npm run build:pages\`. Deploy \`pages\` using Cloudflare Pages advanced mode. The LoaF implementation comes from the [MIT media lab](https://github.com/gptenv/loaf-gptgif-pngspeak-media-lab). Never commit credentials.

MIT licensed.
