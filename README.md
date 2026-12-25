# Poll App

Poll App is a responsive survey app built as part of the Developer Akademie training program. Anyone can create surveys and vote without signing in.

## Features

- Browse active and past surveys, filter by category, and see which surveys end soon.
- Create single-choice and multiple-choice questions with two to six answers each.
- Vote more than once while a survey is active and see results update in real time.
- View closed surveys and their final results in read-only mode.

## Tech stack

Angular 22, TypeScript, HTML, SCSS, and Supabase (PostgreSQL and Realtime).

## Local setup

Use Node.js 22.22.3 or later in the 22.x series, 24.15.0 or later in the 24.x series, or 26.x. The project uses npm 10.9.2 and requires a Supabase project.

```sh
git clone https://github.com/Fu1rkan/Poll-App.git
cd Poll-App
npm ci
```

### Supabase configuration

Copy [environment.example.ts](src/environments/environment.example.ts) to `src/environments/environment.ts`. Set `supabaseUrl` to your project URL and `supabasePublishableKey` to your publishable key (`sb_publishable_…`).

Git ignores this file, but its values are visible in the browser. Never use a secret key, service role key, or database password.

### Database setup

For a new Supabase project, run each script separately in the SQL Editor in this order.

1. [schema.sql](supabase/schema.sql) creates the tables and configures Row Level Security and Realtime.
2. [create-survey.sql](supabase/create-survey.sql) adds the function for publishing surveys.
3. [submit-survey.sql](supabase/submit-survey.sql) adds the function for submitting votes.
4. [seed.sql](supabase/seed.sql) optionally adds sample surveys.

## Development

Run `npm start` and open [localhost:4200](http://localhost:4200).

## Production build

Run `npm run build`. The browser files are written to `dist/poll-app/browser/`.

For deployment to the Developer Akademie server, run `npm run build:da`. This sets the base href to `/angular-projects/poll-app/` and uses the same output directory.
