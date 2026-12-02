// All the text for the landing, About and Developer pages lives here,
// so you can edit wording without touching the components.

export const GITHUB_URL = "https://github.com/harshrajput-0/stackvibe";

// Sites that were built with StackVibe. Images are in public/examples/.
export const EXAMPLES = [
  {
    title: "Coffee shop",
    description: "A warm café site with story, menu, hours and a visit section.",
    image: "/examples/coffee.webp",
    url: "https://stackvibe.vercel.app/e633c8ff/coffee-shop",
  },
  {
    title: "Dark portfolio",
    description: "A dark developer portfolio with projects, skills and contact.",
    image: "/examples/portfolio.webp",
    url: "https://stackvibe.vercel.app/e633c8ff/dark-portfolio-with-projects",
  },
  {
    title: "To-do app",
    description: "A daily planner where you add, tick, edit and clear tasks.",
    image: "/examples/todo-app.webp",
    url: "https://stackvibe.vercel.app/e633c8ff/todo-app",
  },
];

export const HOW_STEPS = [
  { title: "Describe", text: "Type what you want in plain words. A short, clear prompt works best." },
  { title: "Preview & tweak", text: "Watch files get written, see the live preview, and ask for changes in chat." },
  { title: "Publish or export", text: "Get a public link, or download the whole project as a ZIP." },
];

export const DEV_STEPS = [
  { title: "You write a prompt", text: "The builder sends it to the API together with your project ID." },
  { title: "The model plans the files", text: "A free OpenRouter model returns a list of files, checked with a Zod schema." },
  { title: "Code is generated and checked", text: "Each file is written, syntax-checked, and saved to MongoDB as it finishes." },
  { title: "Preview, publish, export", text: "Sandpack renders the preview. Publish to a link or download a ZIP." },
];

export const STACK = [
  "Next.js (App Router)", "React", "Tailwind CSS", "MongoDB + Mongoose",
  "Clerk auth", "Vercel AI SDK", "OpenRouter", "Sandpack", "Zod", "JSZip",
];

export const FAQ = [
  { q: "Is it really free?", a: "Yes. There is no card and no paid plan. It uses a free AI model, so usage has limits." },
  { q: "What happens when the limit is reached?", a: "Generation pauses and your finished files are kept. Come back later and resume from where it stopped." },
  { q: "Do I need to know how to code?", a: "No. Describe the site in words. You can still open the code view if you want to learn from it." },
  { q: "Can I download my site?", a: "Yes. Export the project as a ZIP, or publish it to a public link." },
  { q: "Is this a product?", a: "No, it’s a personal learning project. Features may change, and bugs are expected." },
];

// Used for the sitemap, robots.txt and page metadata.
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://stackvibe.vercel.app";
