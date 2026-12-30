# Plans

One line per plan. The agent adds a line when it writes a plan and updates the status at close-out.

| # | Plan | Status |
|---|------|--------|
| 01 | [Design system](01-design-system.md) | done |
| 02 | [Studio (read only, sample data)](02-studio.md) | done |
| 03 | [Sign in, sign up and the account menu (Clerk)](03-auth.md) | done |
| 04 | [The database: first migration, dev data, studio reads from Postgres](04-database.md) | done |
| 05 | [Product photo uploads (Cloudinary): signed direct upload, server check on Generate, signed URLs](05-uploads.md) | done |
| 06 | [Real ads: Image Generation (GPT Image 2.5 Flare), 2 variations per prompt, live status and retry](06-generate.md) | done |
| 07 | [Art direction: product read on upload (AI Vision), a versioned creative brief per variation, empty prompts](07-art-direction.md) | done |
| 08 | [Edits and versions: Edit (Image Generation), Background and Remove (generative effects) on the selected ad, a version strip with branches](08-edits-and-versions.md) | done |
| 09 | [Teams (Clerk Organizations): create, invite, accept, switch Personal and teams, shared team chats with each sender shown](09-teams.md) | done |
| 10 | [Headline, resize and download: a signed headline overlay, 4:5 smart crop, a 16:9 generative fill made once per image, named JPG downloads](10-headline-resize-download.md) | done |
| 11 | [Pricing page: Free, Pro and Team from one plan catalog, no payments yet](11-pricing.md) | done |
| 12 | [Billing (Clerk Billing): Pro for a person, Team for a team, charged on queue, refunded on failure, never twice or over the limit](12-billing.md) | done |
| 13 | [Profile page, delete chat and delete account (Personal images and data first, Clerk last, retryable; team chats stay; a team's only admin is refused)](13-profile-and-deletion.md) | approved |
