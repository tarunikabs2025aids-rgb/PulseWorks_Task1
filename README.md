# PulseWorks AI — Secure Enterprise Workspace

A responsive SaaS dashboard starter built with React, Vite, JavaScript, Tailwind CSS and Zod.

## Included
- Responsive application shell with top navigation and collapsible sidebar
- Dynamic system banner showing live date/time and workspace status
- Dashboard overview with task metrics, progress and task cards
- Task creation form with strict Zod client-side validation
- Search, status filtering, task completion and deletion
- Demo data stored in browser localStorage
- `.env.example` with safe placeholders for future integrations

## Run locally
1. Install Node.js 18+.
2. Extract the ZIP and open this folder in VS Code.
3. In the terminal run:

```bash
npm install
```

4. Copy `.env.example` to `.env` (optional for this demo).
5. Start the app:

```bash
npm run dev
```

6. Open the local URL printed by Vite (usually http://localhost:5173).

## Production build
```bash
npm run build
npm run preview
```

## Validation rules
- Title: 3–80 characters
- Description: up to 300 characters
- Priority: Low, Medium or High
- Status: To do, In progress or Done
- Due date: required and cannot be in the past
- Assignee: valid email address

## Notes
This is a front-end starter/demo. Authentication, cloud storage, backend persistence,
real-time collaboration and RAG document AI are planned integration points and are
not represented as production-connected services. Do not place API secrets in Vite
client-side environment variables; use a backend for secrets.
