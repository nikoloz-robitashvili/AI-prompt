# Promptly

A minimalist dark-themed web app for saving, organizing and searching AI prompts. Sign in with your account and your library is available on every device.

**Live demo:** https://nikoloz-robitashvili.github.io/AI-prompt/

## Features

- Account sign up and sign in (email and password)
- Cloud sync: prompts, categories and parameters are available on all your devices
- Organize prompts by category (Text, Video, Image, Audio)
- Add, rename and delete categories and their parameters
- Create, edit, duplicate and delete prompts
- Search by title, text, tags and parameters
- Mark favorites and sort prompts
- Copy a prompt with one click
- Export and import your data as a JSON backup

> The app interface is in Georgian.

## Tech Stack

- HTML, CSS and vanilla JavaScript (no frameworks, no build step)
- [Supabase](https://supabase.com) for authentication and the database
- GitHub Pages for hosting

## Project Structure

```text
index.html
assets/                  logo and favicon
css/                     styles
js/                      application logic
  config.js              Supabase URL and publishable key
supabase-schema.sql      database tables and security policies
```

## Setup

To run your own copy:

1. Create a free project at [supabase.com](https://supabase.com).
2. In the Supabase dashboard, open **SQL Editor**, paste the contents of `supabase-schema.sql` and click **Run**.
3. Open **Authentication → Sign In / Providers** and make sure **Email** is enabled.
4. Open **Project Settings → API Keys** and copy your **Project URL** and **Publishable key**.
5. Paste both values into `js/config.js`.
6. Open `index.html` in your browser, or deploy the folder with GitHub Pages.
7. For a deployed site, open **Authentication → URL Configuration** in Supabase and set **Site URL** to your site address.

## Security

- Row Level Security is enabled on all tables, so each user can read and write only their own data.
- The publishable key in `js/config.js` is meant to be public.
- Never put a `secret` or `service_role` key in this project or commit it to GitHub.
- Do not commit exported JSON backups, because they contain your prompts.

## Backups

Use the JSON export button regularly to keep a local backup, and the import button to restore it.