# Grand Quest relay

1. Install Node.js (nodejs.org) and make a free Cloudflare account.
2. In this folder run: `npx wrangler login`, then `npx wrangler deploy`.
3. Copy the `https://gq-relay.<name>.workers.dev` address it prints and give it to Claude (the game uses it as `wss://gq-relay.<name>.workers.dev`).
