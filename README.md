# StackVibe

StackVibe is an AI-powered web app builder. Describe a site in plain words, watch the files get written, preview it live, then publish it to a public link or download it as a ZIP.

It is a personal learning project that runs on a free model through [OpenRouter](https://openrouter.ai/), so usage has limits. When a limit is hit, generation pauses, finished files stay saved, and you can resume later.

---

## 🚀 Features

**Builder**

- **Interactive AI Prompting:** Turn natural-language prompts into structured web app files.
- **In-Browser Code Preview & Editing:** Inspect generated files, see a live preview, and request changes via chat.
- **Resumable generation:** Files are saved as they finish, so hitting the free model's limit doesn't lose progress.
- **Project Management:** Create, save and retrieve projects by unique ID or custom URL slug.
- **Publish & Share:** Publish a project to a live URL (`/<owner-prefix>/<slug>`). Slugs only need to be unique within your own account, and renaming a slug moves the live link automatically.
- **Export & Download:** Download completed projects as ZIP files.
- **Authentication:** Sign-in and sign-up flows (Clerk) with social auth / SSO callback support.
- **Responsive Workspace UI:** Drag-and-drop resizable panels for chat, code and live preview.
- **Logo:** One `<Logo />` component (`size`, `color="black|white"`, `animated`) matching `app/favicon.ico`; standalone SVGs in `public/logos/`.
- **Branded Placeholders:** Projects without a thumbnail show the StackVibe mark on a black ground.

**Marketing site**

- **Landing page:** Hero, how it works, examples, free-model note, about teaser, FAQ and a final call to action.
- **`/about` and `/developer` pages:** What the project is, the tech stack, how a prompt becomes a site, and how to run it yourself.
- **Custom 404 page** with quick links back into the site.
- **Responsive navigation** with a mobile menu.
- **SEO & sharing:** Per-page titles and descriptions, Open Graph / Twitter cards, `robots.txt`, `sitemap.xml` and `llms.txt`.

---

## 🛠️ Tech Stack

- **Framework:** [Next.js](https://nextjs.org/) 16 (App Router) with React 19
- **Styling:** [Tailwind CSS](https://tailwindcss.com/) v4 & PostCSS
- **Auth:** [Clerk](https://clerk.com/)
- **Database:** MongoDB via Mongoose
- **AI:** [Vercel AI SDK](https://ai-sdk.dev/) with OpenRouter, Zod for validating the model's file plan
- **Preview:** [Sandpack](https://sandpack.codesandbox.io/)
- **Export:** JSZip + file-saver
- **Tooling:** ESLint, Prettier

---

## 📂 Project Structure

```text
stackvibe/
├── public/                 # Static assets
│   ├── examples/           # Example site thumbnails (webp) for the landing page
│   ├── logos/              # Standalone logo SVGs (static + animated)
│   ├── llms.txt            # Plain-text site summary for LLM crawlers
│   └── og-image.png        # Share-preview image (1200×630)
├── src/
│   ├── api-client/         # Client-side API wrappers (chat, generation, project)
│   ├── app/                # Next.js App Router
│   │   ├── (auth)/         #   sign-in, sign-up
│   │   ├── about/          #   /about
│   │   ├── developer/      #   /developer
│   │   ├── builder/        #   builder workspace
│   │   ├── dashboard/      #   project list
│   │   ├── api/            #   API routes
│   │   ├── [slug]/[projectSlug]/  # published sites
│   │   ├── not-found.js    #   custom 404
│   │   ├── robots.js       #   /robots.txt
│   │   └── sitemap.js      #   /sitemap.xml
│   ├── components/
│   │   ├── auth/           # Sign in, Sign up, SSO callbacks
│   │   ├── builder/        # Code editor, Chat panel, Preview pane, File tree
│   │   ├── dashboard/      # Project list, Prompt box, Top navigation
│   │   ├── landing/        # Landing sections, About/Developer pages, SiteShell,
│   │   │                   #   Header, MobileMenu, Footer, NotFoundPage
│   │   ├── shared/         # Components used across areas (PromptDemo, SiteSandbox)
│   │   └── ui/             # Buttons, Inputs, Container, Logo, Brand icons
│   ├── controllers/        # Backend business logic
│   ├── hooks/              # Custom React hooks (chat, generation, resizable panels)
│   ├── lib/
│   │   ├── generation/     # AI prompt engines, schema validators, diff calculators
│   │   ├── utils/          # Formatting, ZIP downloads, slug & public URL utilities
│   │   ├── landingContent.js  # All copy for landing / About / Developer pages
│   │   └── seo.js          # pageMetadata() helper (title, Open Graph, Twitter)
│   ├── models/             # Mongoose models (User, Project, Message, PlannedFiles)
│   └── proxy.js            # Clerk middleware and route matcher
├── env.example             # Environment variables template
├── next.config.mjs         # Images, security headers
├── package.json
└── postcss.config.mjs
```

---

## ⚙️ Getting Started

### Prerequisites

- **Node.js** 20.9 or later (required by Next.js 16)
- **npm** (or yarn / pnpm)
- **MongoDB:** local instance or MongoDB Atlas connection string
- A **Clerk** application and an **OpenRouter** API key

### Installation

1. **Clone the repository:**
   ```bash
   git clone https://github.com/harshrajput-0/stackvibe-development.git
   cd stackvibe-development
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Configure environment variables:**
   ```bash
   cp env.example .env.local
   ```

   | Variable | Required | Description |
   | --- | --- | --- |
   | `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Yes | Clerk publishable key |
   | `CLERK_SECRET_KEY` | Yes | Clerk secret key |
   | `NEXT_PUBLIC_CLERK_SIGN_IN_URL` | Yes | `/sign-in` |
   | `NEXT_PUBLIC_CLERK_SIGN_UP_URL` | Yes | `/sign-up` |
   | `MONGODB_URI` | Yes | MongoDB connection string |
   | `OPENROUTER_KEY` | Yes | OpenRouter API key |
   | `OPENROUTER_MODEL` | Yes | Model id, e.g. a free OpenRouter model |
   | `NEXT_PUBLIC_SITE_URL` | No | Canonical site URL for metadata, sitemap and robots. Defaults to `https://stackvibe.vercel.app` |
   | `NEXT_PUBLIC_URL` | No | Host shown in published project URLs. Defaults to `stackvibe.vercel.app` |
   | `AI_MAX_CONCURRENCY` | No | Max parallel AI file generations. Defaults to `6` |

4. **Run the development server:**
   ```bash
   npm run dev
   ```

5. Open [http://localhost:3000](http://localhost:3000).

### Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run build` | Production build |
| `npm start` | Run the production build |
| `npm run lint` | Lint with ESLint |
| `npm run format` | Format with Prettier |

---

## ✏️ Editing the marketing pages

- **Copy:** edit `src/lib/landingContent.js` (examples, steps, tech stack, FAQ, GitHub URL, site URL). No component changes needed.
- **New page:** create `src/app/<name>/page.js`, export `metadata = pageMetadata({ title, description })` from `src/lib/seo.js`, add the path to `src/app/sitemap.js`, and add the slug to `src/lib/reservedSlugs.js` so the legacy `/<slug>` lookup skips it.
- **Example thumbnails:** add a `.webp` to `public/examples/` and an entry to `EXAMPLES`.
- **Share image:** replace `public/og-image.png` (1200×630).

## 🔍 SEO, performance & security

- `next/image` serves AVIF/WebP with a one-year cache TTL.
- Every page sets its own title, description, Open Graph and Twitter metadata through `pageMetadata()`.
- `robots.txt` allows crawling except `/dashboard`, `/builder` and `/api`.
- `next.config.mjs` removes `X-Powered-By` and sets `X-Content-Type-Options`, `Referrer-Policy` and `Permissions-Policy` on all routes.
- `.txt` and `.xml` files bypass the Clerk middleware (see `src/proxy.js`) so crawlers can read them while signed out.

---

## 🔗 Project URLs & Publishing

Every project has a **slug** (its URL name, e.g. `coffee-shop`). You can change it from the dashboard's edit-project dialog.

| What | URL |
| --- | --- |
| Builder | `/builder/<slug>` |
| Live (published) site | `/<ownerHandle>/<slug>`, e.g. `/a3f9c21b/coffee-shop` |

How it works:

- **Owner prefix (`ownerHandle`):** a short, stable hash of the user's Clerk id (see `src/lib/utils/ownerHandle.js`). Because the prefix is different for every user, **slugs only need to be unique within one account**. Two users can both publish `coffee-shop`. The real user id is never shown in URLs.
- **Always up to date:** the live URL is built from the project's *current* slug (see `src/lib/utils/publicUrl.js`), so renaming the slug updates the live link, the dashboard link and the builder preview address bar.
- **Renaming a published site:** the previous prefixed URL stops working. The edit dialog warns you before saving.
- **Old links:** sites published before prefixes existed (`/<slug>`) redirect to the new `/<ownerHandle>/<slug>` URL. Older projects get their prefix filled in automatically the first time their owner opens the dashboard or builder.
- **Reserved slugs:** names like `about`, `developer`, `dashboard` and `api` are never looked up as legacy `/<slug>` sites (see `src/lib/reservedSlugs.js`).
- **Database:** `Project` has a unique index on `(owner, slug)`. If you're upgrading an existing database, make sure it has no duplicate slugs for a single user, or the index can't be built.