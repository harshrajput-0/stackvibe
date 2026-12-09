# StackVibe

StackVibe is an AI-powered web app builder. Describe a site in plain words, watch the files get written, preview it live, then publish it to a public link or download it as a ZIP.

It is a personal learning project that runs on a free model through [OpenRouter](https://openrouter.ai/), so usage has limits. When a limit is hit, generation pauses, finished files stay saved, and you can resume later.

**[Open the live app](https://stackvibe.vercel.app)** · **[See sites built with it](#-made-with-stackvibe)**


---

## 🌐 Made with StackVibe

These sites were all built with StackVibe from a short prompt. Click any of them to open the live site.

| Site | What it is | Live link |
| --- | --- | --- |
| **Cartline** | Shopping cart: add and remove products, change quantities, total updates automatically | [Open](https://stackvibe.vercel.app/e633c8ff/cartline) |
| **Libra** | Library system for browsing, searching and managing books | [Open](https://stackvibe.vercel.app/e633c8ff/libra) |
| **Dark portfolio** | Dark-themed personal portfolio with projects, skills and a contact form | [Open](https://stackvibe.vercel.app/e633c8ff/dark-portfolio-with-projects) |
| **Coffee shop** | Café landing page with story, menu, hours and a visit section | [Open](https://stackvibe.vercel.app/e633c8ff/coffee-shop) |
| **To-do app** | Daily planner where you add, tick, edit and clear tasks | [Open](https://stackvibe.vercel.app/e633c8ff/todo-app) |
| **Margin** | Clean writing blog with a post list and an archive page | [Open](https://stackvibe.vercel.app/e633c8ff/margin) |
| **MERN stack portfolio** | Light-mode portfolio for a MERN stack developer (the one shown in the demo video) | [Open](https://stackvibe.vercel.app/e633c8ff/mern-portfolio) |

> These are first-draft results from a free model, not hand-polished sites. Some rough edges are expected.

---

## 🧠 How it works

1. **You write a prompt.** The builder sends it to the API together with your project ID.
2. **The model plans the files.** A free OpenRouter model returns a list of files (path, purpose, imports, exports). The plan is validated with a Zod schema, and `App.js` and `styles.css` are always added if the model forgets them.
3. **Each file is generated, checked and saved.** Files are written in parallel (up to 6 at a time by default). Every file goes through an auto-fixer for common AI mistakes (unclosed void tags, markdown code fences, wrong import paths) and a Babel syntax check. If the syntax is invalid, the model gets one more try with the error message. Each finished file is saved to MongoDB straight away.
4. **A safety net runs at the end.** Any relative import that points to a file that was never generated is stubbed out, so the preview doesn't crash on a missing module.
5. **Preview, change, publish, export.** [Sandpack](https://sandpack.codesandbox.io/) renders the live preview. Chat requests become `create` / `update` / `delete` file operations on the existing project. You can also edit the code directly, then publish to a link or download a ZIP.

**When the free model's rate limit is hit,** the project is marked as limited instead of failing. Files that were already generated are kept, and you can resume from where it stopped. A single file that failed can be retried on its own.

---

## 🚀 Features

**Builder**

- **Interactive AI prompting:** Turn natural-language prompts into structured web app files.
- **In-browser code preview & editing:** Inspect generated files, see a live preview, and request changes via chat or by editing the code yourself.
- **Resumable generation:** Files are saved as they finish, so hitting the free model's limit doesn't lose progress. Failed files can be retried individually.
- **Project management:** Create, save and retrieve projects by unique ID or custom URL slug.
- **Publish & share:** Publish a project to a live URL (`/<owner-prefix>/<slug>`). Slugs only need to be unique within your own account, and renaming a slug moves the live link automatically.
- **Export & download:** Download completed projects as a ZIP that runs locally (see [Run a downloaded project](#run-a-downloaded-project)).
- **Authentication:** Sign-in and sign-up flows (Clerk) with social auth / SSO callback support.
- **Responsive workspace UI:** Drag-and-drop resizable panels for chat, code and live preview.
- **Logo:** One `<Logo />` component (`size`, `color="black|white"`, `animated`) matching `app/favicon.ico`; standalone SVGs in `public/logos/`.
- **Branded placeholders:** Projects without a thumbnail show the StackVibe mark on a black ground.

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
- **AI:** [Vercel AI SDK](https://ai-sdk.dev/) with OpenRouter, Zod for validating the model's file plan, `@babel/parser` for syntax checks
- **Preview:** [Sandpack](https://sandpack.codesandbox.io/)
- **Export:** JSZip + file-saver
- **Tooling:** ESLint, Prettier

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
   git clone https://github.com/harshrajput-0/stackvibe.git
   cd stackvibe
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
   | `OPENROUTER_MODEL` | Yes | Model id, e.g. a free OpenRouter model. Falls back to `openrouter/free` if unset |
   | `NEXT_PUBLIC_SITE_URL` | No | Canonical site URL for metadata, sitemap and robots. Defaults to `https://stackvibe.vercel.app` |
   | `NEXT_PUBLIC_URL` | No | Host shown in the address bar and slug field for published projects. Defaults to `stackvibe.vercel.app` (use `http://localhost:3000` locally, as in `env.example`) |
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

### Run a downloaded project

The **Download** button in the builder gives you a ZIP of the generated site as a plain React + [Vite](https://vite.dev/) project. You own the code and can run it anywhere.

```bash
unzip your-project.zip -d your-project
cd your-project
npm install
npm run dev
```

The ZIP contains your generated files under `src/`, plus a `package.json` (React 19, Vite), `index.html` and `vite.config.js`. `npm run build` creates a production build you can host on any static host.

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
│   ├── controllers/        # Backend business logic (create, generate, resume, revise, publish)
│   ├── hooks/              # Custom React hooks (chat, generation, resizable panels)
│   ├── lib/
│   │   ├── generation/     # AI prompts, code validator, syntax check, diff calculators
│   │   ├── utils/          # Formatting, ZIP downloads, slug & public URL utilities
│   │   ├── validators/     # Zod schemas (AI output, sign-in/up forms, project details)
│   │   ├── landingContent.js  # All copy for landing / About / Developer pages
│   │   └── seo.js          # pageMetadata() helper (title, Open Graph, Twitter)
│   ├── models/             # Mongoose models (User, Project, Message, PlannedFiles)
│   └── proxy.js            # Clerk middleware and route matcher
├── env.example             # Environment variables template
├── next.config.mjs         # Next.js config (currently the defaults)
├── package.json
└── postcss.config.mjs
```

---

## ✏️ Editing the marketing pages

- **Copy:** edit `src/lib/landingContent.js` (examples, steps, tech stack, FAQ, GitHub URL, site URL). No component changes needed.
- **New page:** create `src/app/<name>/page.js`, export `metadata = pageMetadata({ title, description })` from `src/lib/seo.js`, add the path to `src/app/sitemap.js`, and add the slug to `src/lib/reservedSlugs.js` so the legacy `/<slug>` lookup skips it.
- **Example thumbnails:** add a `.webp` to `public/examples/` and an entry to `EXAMPLES` in `src/lib/landingContent.js`.
- **Share image:** replace `public/og-image.png` (1200×630).

## 🔍 SEO & crawling

- Every page sets its own title, description, Open Graph and Twitter metadata through `pageMetadata()`.
- `robots.txt` allows crawling except `/dashboard`, `/builder` and `/api`.
- `sitemap.xml` lists the home, About and Developer pages.
- `.txt` and `.xml` files bypass the Clerk middleware (see `src/proxy.js`) so crawlers can read them while signed out.

---

## 🔗 Project URLs & Publishing

Every project has a **slug** (its URL name, e.g. `coffee-shop`). You can change it from the dashboard's edit-project dialog.

| What | URL |
| --- | --- |
| Builder | `/builder/<slug>` |
| Live (published) site | `/<ownerHandle>/<slug>`, e.g. `/e633c8ff/coffee-shop` |

How it works:

- **Owner prefix (`ownerHandle`):** a short, stable hash of the user's Clerk id (see `src/lib/utils/ownerHandle.js`). Because the prefix is different for every user, **slugs only need to be unique within one account**. Two users can both publish `coffee-shop`. The real user id is never shown in URLs.
- **Always up to date:** the live URL is built from the project's *current* slug (see `src/lib/utils/publicUrl.js`), so renaming the slug updates the live link, the dashboard link and the builder preview address bar.
- **Renaming a published site:** the previous prefixed URL stops working. The edit dialog warns you before saving.
- **Old links:** sites published before prefixes existed (`/<slug>`) redirect to the new `/<ownerHandle>/<slug>` URL. Older projects get their prefix filled in automatically the first time their owner opens the dashboard or builder.
- **Reserved slugs:** names like `about`, `developer`, `dashboard` and `api` are never looked up as legacy `/<slug>` sites (see `src/lib/reservedSlugs.js`).
- **Database:** `Project` has a unique index on `(owner, slug)`. If you're upgrading an existing database, make sure it has no duplicate slugs for a single user, or the index can't be built.

---

## ⚠️ Known limits

- It runs on a free model, so generation can pause when the provider's rate limit is reached. Resume it later from the builder.
- The model sometimes writes imperfect code. The validator fixes common mistakes, but a generated site may still need a tweak in chat or in the code view.
- This is a learning project, not a product. Features may change and bugs are expected.

---

## 👨‍💻 Author

Built by [Harsh Rajput](https://github.com/harshrajput-0) as a solo project to learn how AI code generation works end to end.
