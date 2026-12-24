# Putting the portal live

Four steps, in this order. Never put passwords, team lists or client files in this repository: it is public.

## 1. Server

Rent an **Ubuntu 24.04** server with **2 GB RAM and 50 GB storage or more**, in India if offered. Turn on the provider's own backups or snapshots.
If the provider has a firewall page, allow ports **22, 80 and 443** only. Note the server's **IP address** (four numbers with dots).

## 2. Web address, at BigRock

1. Log in to BigRock, open **studiomeso.co.in**, then **Manage DNS** (names vary a little by panel).
2. **Add A Record**. Name: `portal`. Address: the server's IP. Save.
3. Do not touch any other record. The others run your website and email.

It usually works within an hour, and can take up to a day or two.

## 3. Google sign-in

Use a studiomeso.co.in Google account.

1. Open https://console.cloud.google.com/auth/clients and create a project called `Studio MESO portal`.
2. If asked to set up the app first: name it `Studio MESO portal`, and choose **Internal** as the audience, so only studiomeso.co.in accounts can use it.
3. **Create client**. Type: **Web application**.
4. Under **Authorized JavaScript origins** add `https://portal.studiomeso.co.in` (nothing after `.in`). Leave redirect addresses empty.
5. Copy the **Client ID**. It ends in `.apps.googleusercontent.com`. The client secret is not needed.

## 4. Install

Open the server's console from the provider's website, log in as root, and run these one at a time:

```bash
apt-get update && apt-get install -y git
```

```bash
git clone -b claude/team-dashboard https://github.com/reversetornado/studio-meso-web.git /opt/portal
```

```bash
cd /opt/portal/potamia && ./portal setup
```

It asks for the address, the Client ID, your name and your work email. It makes its own passwords and keeps them in `.env` on the server.
**Save a copy of `.env` in your password manager.** Then open https://portal.studiomeso.co.in and sign in.

If Google says `origin_mismatch`, recheck step 3.4. Google can take from five minutes to a few hours to notice a change.

## First day checklist

- [ ] You can sign in. A personal Gmail account cannot.
- [ ] Add the pilot people on the **Team** desk with their work email and role.
- [ ] A designer sees no Finance desk and cannot approve a purchase order.
- [ ] On a phone: open the site and add it to the Home Screen. On iPhone use Safari, Share, **Add to Home Screen**, and open it from there.
- [ ] On the Today desk tap **Turn on alerts**. A test alert arrives within a minute.
- [ ] Add a photo to a project. The founder and GM see it on **Overview**.
- [ ] `./portal test-restore` says "Backup works".

Do not run `potamia demo` on the live server. It loads made-up numbers.

## Looking after it

Run these in `/opt/portal/potamia`:

| Command | What it does |
|---|---|
| `./portal status` | Is it running, and when was the newest backup |
| `./portal backup` | Make a backup now. One is made every day anyway, and kept for 14 days. Photos and PDFs are copied once and kept |
| `./portal test-restore` | Prove the newest backup works, without touching live data. Do this monthly |
| `./portal restore FILE` | Go back to a backup. It first saves the current data |
| `./portal update` | Back up, then get the newest version |
| `./portal import` | Load the Excel and PDF files placed in the `inbox` folder |
| `./portal logs` | Recent messages, for when something is wrong |

Phone alerts, photos and sign-in all run from this server. Nothing else needs renting.

Daily backups sit on the same server. If the server itself is lost, only the provider's backups from step 1 can bring it back.

When someone leaves: Team desk, open the person, untick **Working here now**. They lose access at once.
