# Promptly

A minimalist dark-themed web app for saving, organizing and searching AI prompts.

**Live demo:** https://nikoloz-robitashvili.github.io/AI-prompt/

## Features

- Organize prompts by category (Text, Video, Image, Audio)
- Add, rename and delete categories and their parameters
- Create, edit, duplicate and delete prompts
- Search by title, text, tags and parameters
- Mark favorites and sort prompts
- Copy a prompt with one click
- Export and import your data as JSON
- Sync prompts, categories and parameters with Supabase

> The app interface is in Georgian.

## Tech Stack

HTML, CSS and vanilla JavaScript. No frameworks or build step. Supabase provides authentication and cloud storage.

## Supabase Setup

1. Create a project at [supabase.com](https://supabase.com/).
2. In the Supabase dashboard, open **SQL Editor**, paste the contents of `supabase-schema.sql`, and run it. This creates the tables, user-scoped Row Level Security policies and atomic library-sync function.
3. In **Project Settings → API**, copy the Project URL and the `anon` public key.
4. Open `js/config.js` and replace the clearly marked placeholders:
   ```js
   window.PROMPTLY_SUPABASE_CONFIG = {
     url: "YOUR_SUPABASE_PROJECT_URL",
     anonKey: "YOUR_SUPABASE_ANON_KEY"
   };
   ```
5. In **Authentication → URL Configuration**, add your deployed GitHub Pages URL to the allowed redirect/site URLs. Configure email confirmation to match your preferred sign-up flow.

The app loads the Supabase JavaScript client from its CDN. The project URL and public anon key are intended for browser use; Row Level Security restricts each account to its own rows. Do not put private credentials in the client configuration.

## Run Locally

Open `index.html` in a browser after configuring Supabase. You can also serve the repository with any static file server; no installation or build command is needed. On first sign-in, if the cloud library is empty and this browser has saved data, the app offers to upload it.

## Enable GitHub Pages

1. Push the repository, including your configured `js/config.js`, to GitHub.
2. Open the repository **Settings → Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**, select the branch containing the app and the repository root (`/`), then save.
4. Add the published URL to the Supabase Authentication URL configuration.

Because this is a static app, GitHub Pages serves the HTML, CSS and JavaScript directly; there is no build step.

## Data and Backups

The app keeps a local cache for quick loading and offline access, and syncs changes to the signed-in user's Supabase account when online. If a cloud save fails, the app reports the problem and keeps the local copy. JSON export and import remain available as backups.
