# Website lead capture

A form on a business website sends enquiries into EstateFlow as new leads (source **Website**, status **New**),
assigned to the agent chosen for that website.

## Deploy, using only a web browser

Do the steps in this order. Nothing here deletes or changes existing records.

### 1. Database
1. Supabase dashboard → your project → **SQL Editor** → **New query**.
2. Open `supabase/migrations/0003_website_integrations.sql`, copy all of it, paste, **Run**.
3. Expect "Success. No rows returned". It runs as one transaction and should be run once.

### 2. Server functions
**Edge Functions** → **Deploy a new function** → **Via Editor**. Do this twice.

| Function name (exact) | Code to paste | Verify JWT |
|---|---|---|
| `manage-website-integration` | `supabase/functions/manage-website-integration/index.ts` | **On** (default) |
| `submit-website-lead` | `supabase/functions/submit-website-lead/index.ts` | **Off** |

Replace the editor's sample code, then **Deploy**. For `submit-website-lead`, open the function's details and
turn **Verify JWT** off, then save. If you redeploy it later, check the switch is still off; if it is on,
every website submission fails with error 401. No secrets need to be added: Supabase provides them.

### 3. The CRM itself
Use whichever way you publish now.
- **Netlify drag and drop:** unzip `estateflow-site.zip` and drop its `index.html` folder on your site's **Deploys** page.
- **GitHub:** upload the project files to your repository (**Add file → Upload files**). In Netlify, connect the
  repository with build command `npm run build` and publish directory `dist`, and add the environment variables
  `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (your project URL and publishable key, under Supabase
  **Settings → API Keys**). Never put the secret or service-role key there.

### 4. Check it works
1. Sign in as an administrator → **Settings** → **Website integrations** → **Add website**.
2. Switch on **Demonstration integration**. The CRM's own address is filled in. Choose an agent, create, and copy the key.
3. **Send a test enquiry**, then open **Leads**. The new lead is marked **Test**. Delete it when finished.

## Connect a real website
1. **Add website** with the demonstration switch off. List each address exactly, for example
   `https://www.example.com` and `https://example.com`.
2. Copy the code shown (also in `docs/website-form.html`) into the page. The key is shown once. If it is lost,
   revoke that integration and add the website again.

The request the form sends (POST, JSON): `key`, `name`, `email`, `phone`, `message`, `property_type`
(Apartment, Detached Duplex, Terrace, Penthouse, Commercial or Land), `location`, `budget` (whole number),
and `company_website`, which must stay empty (it traps bots).

## How it is protected
- Only a SHA-256 hash of each key is stored, and the browser cannot read even the hash.
- The agency and agent always come from the integration. `agency_id` or `member_id` sent by a website are ignored.
- Only administrators of the same agency can see or edit integrations; creating and revoking go through a server function.
- Requests must come from a listed address; bodies over 10 KB are refused; fields are validated and cleaned.
- Limits per website: 5 per visitor in 10 minutes, 20 per visitor per day, 60 per hour, 300 per day.
  The same enquiry sent twice within 10 minutes is saved once.
- If the chosen agent is deactivated, enquiries are refused until you choose another. Settings shows a warning.

## What this does not protect against
The key sits in the website's source, so anyone can copy it, and a script can fake the address check.
Someone determined could send junk leads, or fill the hourly limit so that real visitors are turned away
for a while. If that happens, revoke the integration and add the website again.

The per-visitor limit depends on the visitor's address as reported to the function. It has not been checked
on a live Supabase project whether a caller can fake it; the per-website limits apply either way.

### Stronger option: send from your server
If the website has a server, post the form to it, check a CAPTCHA there, and let the server call the function.
The key then never reaches the browser. The server must send your listed address as `Origin`:

```js
await fetch("https://YOUR-PROJECT.supabase.co/functions/v1/submit-website-lead", {
  method: "POST",
  headers: { "Content-Type": "application/json", Origin: "https://www.example.com" },
  body: JSON.stringify({ key: process.env.ESTATEFLOW_KEY, name, email, phone, message }),
});
```
All enquiries then come from your server's address, so the per-visitor limits (5 in 10 minutes, 20 a day)
apply to the whole website. Raise them in the migration's `submit_website_lead` function before relying on this
for a busy site.

## Good to know
- Test leads are marked, but still count in dashboard and report figures until you delete them.
- Errors are logged under **Edge Functions → the function → Logs**.

## Tests (developers)
- `supabase/tests/website_leads_test.sql`: database rules and row level security, on a throwaway Postgres.
- `supabase/tests/functions_test.mjs`: both functions over HTTP, against a local or throwaway project only.
