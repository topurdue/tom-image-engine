Tom Image Engine

Upload index.js and wrangler.jsonc to the ROOT of a NEW GitHub repository named tom-image-engine.

Then connect that repository to your existing Cloudflare Worker:
Workers & Pages > tom-image-engine > Settings > Builds > Connect.

Build directory: /
Deploy command: npx wrangler deploy

After connecting, add OPENAI_API_KEY in the Worker Settings > Variables and Secrets as an encrypted Secret. Never put the key in GitHub or in index.js.

This is an ONLINE image-generation endpoint. It does not intentionally save prompts or generated images. OpenAI processes the request under its API data policies. Add rate limiting before public sharing.
