# Studio OS on your own accounts

The same page, with its own database, sign in and server.

| Who | What it does here |
|---|---|
| GitHub | Keeps this code. No names, prices or keys are in it |
| Supabase | The database, the sign in, the files and a copy every night |
| Vercel | Shows the page and runs the small server in `api/` |
| Google Cloud | Lets each person connect their own Gmail and Calendar |
| Claude API | Reads drawings, writes the bill of quantities, searches for tenders |

## Set it up, in this order

1. **Supabase**: make a project (Mumbai region). Open SQL Editor, paste `supabase/migrations/0001_studio_os.sql`, Run. Then the same with `0002_push.sql`.
2. **Google Cloud**: make a project. Switch on *Gmail API* and *Google Calendar API*. In *Google Auth Platform* choose *Internal* if the studio has Google Workspace. Without Workspace choose *External* and add each person as a test user; Google then asks them to sign in again every 7 days until the app is verified.
   Add the scopes `gmail.readonly`, `gmail.compose`, `calendar.events`. Make an *OAuth client* of type *Web*, with the redirect address that Supabase shows under Authentication, Sign In / Providers, Google.
3. **Supabase, Authentication**: switch on Google and paste the client ID and secret. Under URL Configuration put the site's address.
4. **Vercel**: import this repository, set *Root Directory* to `potamia/cloud`, and add the values of `.env.example`. The two alert keys come from `npx web-push generate-vapid-keys`, once. Deploy.
5. **People**: in Supabase SQL Editor add each person, in the same order as in the OS:
   `insert into os.staff (id, email, name, role) values (0, 'name@studio.com', 'Name', 'a');`  a = admin, m = manager who sees money, e = everyone else.
6. **The page**: in Supabase, Storage, `files`, make a folder `app` and upload the built page as `index.html`, with its pictures (`pt/`, `intro.mp4`, the SOP pictures). It holds real names, so it lives there and not in this repository. Only signed in staff can open it.
7. **Old data**: `node tools/move-data.mjs copy.json staff.json > seed.sql`, then run `seed.sql` in the SQL Editor.

## Who sees what

The database decides, not the page. What a person may not see is never sent to them.

| | Admin | Manager | Everyone else |
|---|---|---|---|
| Bills, project value, clients, bank | yes | yes | no |
| Bill of quantities | yes | yes | only the person who does it for that project |
| A tender | yes | if named in it | if named in it |
| Bank and papers of a person | yes | yes | only their own |
| Making someone an admin | yes | no | no |

## See the files of a project

Supabase, Table Editor, schema `os`: `project_comments`, `project_activity`, `project_bills`, `clients`, `vendors`. For everything of one project: `select os.project_file(0);`
It works both ways: change a row in `os.docs` and the OS changes on every open screen. `os.history` keeps what was there before.

## Alerts

The page can be installed like an app, on phones and computers, and rings also when it is closed. Each person presses *Turn on alerts* once, in Settings. On an iPhone it first has to be on the Home Screen (Share, Add to Home Screen).
Only the people named in a notice get it, an employee never gets an amount, and signing out stops the alerts on that device.

## Not in it yet

Canva designs inside the page need a Canva developer app of the studio. Until then the link opens Canva itself.

## Check it

`npm install && npm test` for the server. `supabase/test/run.sh` for the permissions, on any empty Postgres.
