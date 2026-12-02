import { Button } from "@/components/ui";
import { HOW_STEPS } from "@/lib/landingContent";
import { SiteShell, PageTag, PageTitle, Block, Card } from "./SiteShell";

export const AboutPage = () => {
  return (
    <SiteShell>
      <PageTag>Learning project · not a product</PageTag>
      <PageTitle
        title="A small experiment in building sites with AI."
        text="StackVibe lets you describe a website in plain words, then watch it get written, previewed and published. It’s a hands-on way for me to learn how AI code generation really works. It’s not a company, and not a finished product."
      />
      <div className="mt-7 flex gap-3">
        <Button variant="secondary" href="/sign-up">Try the builder</Button>
        <Button variant="outline" href="/developer">How it’s built</Button>
      </div>

      <Block title="What you can do" text="The basics, kept simple on purpose.">
        <div className="grid grid-cols-3 gap-3.5 max-[800px]:grid-cols-1">
          {HOW_STEPS.map((step) => (
            <Card key={step.title} title={step.title}>{step.text}</Card>
          ))}
        </div>
      </Block>

      <Block title="Runs on a free AI model">
        <div className="rounded-xl border border-white/8 border-l-(--doty) border-l-3 bg-white/4 p-5 text-sm text-(--gray-400)">
          StackVibe uses a free model through OpenRouter, so there are usage limits. Models may also be deprecated or removed by their providers, which can temporarily interrupt generation until a replacement is configured. When usage limits are reached, generation pauses. Your finished files are already saved, and you can resume later. Results may be slower or less polished than paid tools, and that’s okay.
        </div>

      </Block>

      <Block title="Why it exists" text="To learn, in public. Each part is a chance to practice something real.">
        <div className="grid grid-cols-2 gap-3.5 max-[800px]:grid-cols-1">
          <Card title="What I’m practicing">
            <ul className="list-disc space-y-1 pl-4.5">
              <li>Prompting and structured AI output</li>
              <li>Handling rate limits gracefully</li>
              <li>Auth, databases and publishing flows</li>
            </ul>
          </Card>
          <Card title="What to expect">
            <ul className="list-disc space-y-1 pl-4.5">
              <li>Free to use, no card needed</li>
              <li>Bugs and rough edges</li>
              <li>Things change as I learn</li>
            </ul>
          </Card>
        </div>
      </Block>
    </SiteShell>
  );
};
