import { Button, Container } from "@/components/ui";
import { STACK } from "@/lib/landingContent";

export const AboutTeaser = () => {
  return (
    <div className="border-y border-white/8 bg-white/2">
      <Container as="section" id="about" className="scroll-mt-20 py-18">
        <div className="grid grid-cols-2 items-center gap-10 max-[800px]:grid-cols-1">
          <div>
            <h2 className="text-[clamp(26px,3.5vw,34px)] leading-[1.1] font-extrabold tracking-[-0.03em]">
              A learning project, built in the open.
            </h2>
            <p className="mt-3 max-w-120 text-[15px] text-(--gray-400)">
              StackVibe is made by one developer to learn how AI code generation
              really works. It’s not a company or a finished product, so expect
              rough edges.
            </p>
            <div className="mt-6 flex gap-3">
              <Button variant="outline" href="/about">About</Button>
              <Button variant="outline" href="/developer">Developer</Button>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {STACK.map((item) => (
              <span key={item} className="rounded-md border border-white/8 bg-white/4 px-2.5 py-1.5 text-xs text-(--gray-400)" style={{ fontFamily: "var(--mono)" }}>
                {item}
              </span>
            ))}
          </div>
        </div>
      </Container>
    </div>
  );
};
