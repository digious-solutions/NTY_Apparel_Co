# Welcome to your Lovable project

## Klaviyo signup welcome flow

New signups are added to the Klaviyo signup list by the backend. Before deploying,
run `backend/migrations/create_klaviyo_signup_queue.sql` on the backend MySQL
database, then set `KLAVIYO_PRIVATE_API_KEY` and `KLAVIYO_SIGNUP_LIST_ID` in the
backend environment. Use the list ID (not its name) and a private API key with
`profiles:write` and `lists:write` permissions. Restart the backend after setup.
The migration must be applied before deploying: signup fails if the queue table
is missing.

The backend sends the signup email, first and last name, full name
(`nty_full_name`) and account ID (`nty_user_id`), never the password. It creates
or updates the profile and adds it to the list without granting marketing
consent. Configure and enable a list-triggered Klaviyo flow and template;
Klaviyo's consent and suppression rules determine whether a message is sent.
An existing profile already in the list may not trigger a new list-join flow.
Only new signups through the signup endpoint are queued; account claims and
invites retain their existing behavior.

The queue retries failures automatically while the backend is running; inspect
backend logs and the `klaviyo_signup_queue` table if profiles are not arriving.
SMTP remains in use for OTP and other transactional emails.

## Klaviyo lift application flows

Before deploying, run `backend/migrations/create_klaviyo_application_queue.sql`
on the backend MySQL database. The application submission and status changes
require this table; without it they will fail and roll back. Add the six list
IDs from `backend/.env.example` to the backend environment, and give the private
API key `events:write` in addition to `profiles:write` and `lists:write`.
Restart the backend after setup.

Each received, approved or rejected application creates a queued profile/list
update and a Klaviyo event. The six event metric names are:

```
NTY Bench Press Application received
NTY Bench Press Application approved
NTY Bench Press Application rejected
NTY Deadlift Application received
NTY Deadlift Application approved
NTY Deadlift Application rejected
```

Configure six **metric-triggered** flows using those exact names, not list-join
flows, and disable old list-triggered application emails to avoid duplicates.
In their email templates use `{{ event.weight_lbs }}` for the application tier
and `{{ event.lift_type }}` for the lift. The event also includes
`application_id`, `status`, and `full_name`. Event data is captured at each
transition, so multiple applications retain their own weight. A legacy `Both`
application produces one event and list addition per lift.

Queue failures are logged and retried while the backend runs. List addition does
not grant marketing consent, and Klaviyo flow filters, suppression and consent
rules still determine whether emails are sent. Klaviyo accepts events for
asynchronous processing; acceptance alone does not confirm delivery. This
integration covers the backend application submission and approval/rejection
routes; it does not backfill older records. A failed earlier job for an
application and lift must succeed before a later status job for that same
application and lift is processed.

## Project info

**URL**: https://lovable.dev/projects/REPLACE_WITH_PROJECT_ID

## How can I edit this code?

There are several ways of editing your application.

**Use Lovable**

Simply visit the [Lovable Project](https://lovable.dev/projects/REPLACE_WITH_PROJECT_ID) and start prompting.

Changes made via Lovable will be committed automatically to this repo.

**Use your preferred IDE**

If you want to work locally using your own IDE, you can clone this repo and push changes. Pushed changes will also be reflected in Lovable.

The only requirement is having Node.js & npm installed - [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating)

Follow these steps:

```sh
# Step 1: Clone the repository using the project's Git URL.
git clone <YOUR_GIT_URL>

# Step 2: Navigate to the project directory.
cd <YOUR_PROJECT_NAME>

# Step 3: Install the necessary dependencies.
npm i

# Step 4: Start the development server with auto-reloading and an instant preview.
npm run dev
```

**Edit a file directly in GitHub**

- Navigate to the desired file(s).
- Click the "Edit" button (pencil icon) at the top right of the file view.
- Make your changes and commit the changes.

**Use GitHub Codespaces**

- Navigate to the main page of your repository.
- Click on the "Code" button (green button) near the top right.
- Select the "Codespaces" tab.
- Click on "New codespace" to launch a new Codespace environment.
- Edit files directly within the Codespace and commit and push your changes once you're done.

## What technologies are used for this project?

This project is built with:

- Vite
- TypeScript
- React
- shadcn-ui
- Tailwind CSS

## How can I deploy this project?

Simply open [Lovable](https://lovable.dev/projects/REPLACE_WITH_PROJECT_ID) and click on Share -> Publish.

## Can I connect a custom domain to my Lovable project?

Yes, you can!

To connect a domain, navigate to Project > Settings > Domains and click Connect Domain.

Read more here: [Setting up a custom domain](https://docs.lovable.dev/features/custom-domain#custom-domain)
