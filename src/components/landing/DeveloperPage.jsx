import { Button } from "@/components/ui";
import { DEV_STEPS, GITHUB_URL, STACK } from "@/lib/landingContent";
import { SiteShell, PageTag, PageTitle, Block, Card } from "./SiteShell";

const MONO = { fontFamily: "var(--mono)" };

const SETUP_COMMANDS = `git clone ${GITHUB_URL}
cd stackvibe-development
npm install
cp env.example .env.local   # add your keys
npm run dev`;

export const DeveloperPage = () => {
  return (
    <SiteShell>
      <PageTag>Developer</PageTag>
      <PageTitle
        title="Built by one person, to learn."
        text="Here’s who made StackVibe, what it’s made of, and how a prompt turns into a site."
      />

      <div className="mt-8 flex items-center gap-5 max-[560px]:flex-col max-[560px]:items-start">
        <div className="flex size-18 flex-none items-center justify-center rounded-[18px] border border-white/10 bg-white/6 text-2xl font-extrabold">
          HR
        </div>
        <div>
          <h2 className="text-xl font-bold">Harsh Rajput</h2>
          <p className="mt-0.5 mb-3 text-sm text-(--gray-400)">Developer · building StackVibe as a learning project</p>
          <Button variant="outline" size="sm" href={GITHUB_URL} target="_blank" rel="noopener noreferrer">
            View on GitHub
          </Button>
        </div>
      </div>

      <Block title="How it works" text="From a sentence to a live site, in four steps.">
        <div className="space-y-3">
          {DEV_STEPS.map((step, index) => (
            <div key={step.title} className="flex gap-3.5">
              <span className="flex size-8.5 flex-none items-center justify-center rounded-[10px] border border-white/10 bg-white/4 text-xs text-(--gray-400)" style={MONO}>
                {index + 1}
              </span>
              <div>
                <h3 className="text-[15px] font-semibold">{step.title}</h3>
                <p className="text-sm text-(--gray-400)">{step.text}</p>
              </div>
            </div>
          ))}
        </div>
      </Block>

      <Block title="Tech stack" text="Nothing exotic. Mostly tools I wanted to get better at.">
        <div className="flex flex-wrap gap-2">
          {STACK.map((item) => (
            <span key={item} className="rounded-md border border-white/8 bg-white/4 px-2.5 py-1.5 text-xs text-(--gray-400)" style={MONO}>
              {item}
            </span>
          ))}
        </div>
      </Block>

      <Block title="Free model, real limits" text="What the AI limits mean for you.">
        <div className="grid grid-cols-2 gap-3.5 max-[800px]:grid-cols-1">
          <pre className="overflow-x-auto rounded-xl border border-white/8 bg-white/4 p-4 text-[13px] leading-7 text-(--gray-400)" style={MONO}>
{`model    free, via OpenRouter
limits   requests per minute / day
on hit   pause, progress saved
resume   continue from last file`}
          </pre>
          <Card title="Be kind to the limit">
            <ul className="list-disc space-y-1 pl-4.5">
              <li>Start with small, clear prompts</li>
              <li>If it pauses, wait a bit and resume</li>
              <li>Big sites may take a few tries</li>
            </ul>
          </Card>
        </div>
      </Block>

      <Block title="Run it yourself" text="The code is open. You’ll need your own free OpenRouter key.">
        <pre className="overflow-x-auto rounded-xl border border-white/8 bg-white/4 p-4 text-[13px] leading-7 text-(--gray-400)" style={MONO}>
          {SETUP_COMMANDS}
        </pre>
      </Block>

      <Block title="Found a bug?" text="Open an issue on GitHub. Feedback helps me learn.">
        <Button variant="secondary" href={`${GITHUB_URL}/issues`} target="_blank" rel="noopener noreferrer">
          Open GitHub issues
        </Button>
      </Block>
    </SiteShell>
  );
};
