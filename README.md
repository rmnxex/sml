# PT Sejalan Maju Langgeng

Company website, consultation form, and owner inbox built as a Cloudflare Worker for ChatGPT Sites.

## Add to GitHub

Extract the archive and add its contents, including the hidden `.openai` directory and `.gitignore` file, at the root of a new repository. The archive contains source code. Create a private repository if access should be limited to your team.

GitHub stores the code. The consultation form and owner inbox require a Worker runtime, a D1 database, and trusted sign-in. For a new ChatGPT Sites deployment, register a new Site to obtain its project ID and set the owner email as a runtime secret.

## Build and test

Use Node.js 24 or later. Run `npm run build` to generate `dist/server/index.js`, then `npm test`. The tests run the deployed Worker code against the production migration in an in-memory SQLite database.

## Runtime configuration

- `DB` is the D1 binding. Apply the SQL migration in `drizzle/` before serving traffic. ChatGPT Sites applies migrations during publication.
- `SML_ADMIN_EMAIL` is a server-side secret containing the owner's sign-in email.
- ChatGPT Sites supplies authenticated identity at its edge. Keep the Worker behind that edge. For a different host, replace the identity integration with a trusted server-side authentication adapter before deploying.
- `/kontak` provides a copyable office address and a consultation form for signed-in visitors. The earlier `/konsultasi` link forwards to the form. `/admin` lets the configured owner read inquiries and update their status. Staff replies are handled outside the site.

The public marketing content, styles, and images are in `public/`. The Worker handles request validation, access controls, submission limits, and database queries.
