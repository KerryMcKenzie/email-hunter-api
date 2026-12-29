# Email Hunter - REST API Project

A one-page app that uses the [Hunter.io](https://hunter.io) REST API to:

1. **Find a company's domain**: enter a company name to get its domain, email format (e.g. `{first}.{last}@stripe.com`), and sample emails (Domain Search API).
2. **Find an employee's email**: enter a first and last name to get their email, a confidence score, and its verification status (Email Finder API).
3. **Verify an email**: check whether any address is deliverable, with a confidence score and a breakdown of the checks: format, MX records, SMTP, disposable, accept-all (Email Verifier API).

Only sample emails with a confidence score of 75% or higher are shown.

Built with vanilla HTML/CSS/JavaScript and a small Node/Express server. The server keeps your API key out of the browser. 

## Setup

Requires Node.js 18+.

```bash
npm install
cp .env.example .env     # then paste your key from https://hunter.io/api-keys
npm start
```

Open http://localhost:3000.

## How the API key is protected

- The browser only talks to this server (`/api/domain-search`, `/api/email-finder`, `/api/email-verifier`). The server adds the key from `.env` before calling Hunter, so the key never appears in the page or network requests.
- `.env` is git-ignored. Only `.env.example` is committed.
- **Public mode:** set `REQUIRE_USER_KEY=true`. Visitors must paste their own Hunter key (kept in `sessionStorage`, sent in an `X-Hunter-Key` header), and your key is never used.
- **Rate limit:** each IP can make 20 API requests per 15 minutes.

## Deploying

Deploy to any Node host (e.g. Render). Set `REQUIRE_USER_KEY=true` in the host's environment settings for a public demo, or set `HUNTER_API_KEY` there if it's private.

## Notes

Hunter's free plan includes 25 searches and 50 verifications per month. Domain Search returns at most 10 emails on the free plan.
