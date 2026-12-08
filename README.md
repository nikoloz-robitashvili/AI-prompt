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

> The app interface is in Georgian.

## Tech Stack

HTML, CSS and vanilla JavaScript. No frameworks, build step or backend.

## Getting Started

1. Clone the repository:
   ```bash
   git clone https://github.com/nikoloz-robitashvili/AI-prompt.git
   ```
2. Open `index.html` in your browser.

## Project Structure

```text
index.html
css/    styles
js/     application logic
```

## Data Storage

Prompts are saved in your browser's localStorage. They are not synced between browsers or devices, and clearing site data deletes them. Use JSON export to keep a backup.