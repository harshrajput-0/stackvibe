import { Container } from "@/components/ui";
import { HOW_STEPS } from "@/lib/landingContent";
import { SectionHeading } from "./SectionHeading";

export const HowItWorks = () => {
  return (
    <Container as="section" id="how" className="scroll-mt-20 py-18">
      <SectionHeading
        title="From a sentence to a live site."
        text="Three steps. You describe it, StackVibe builds it, you share it."
      />
      <div className="grid grid-cols-3 gap-3.5 max-[800px]:grid-cols-1">
        {HOW_STEPS.map((step, index) => (
          <div key={step.title} className="rounded-2xl border border-white/8 bg-white/4 p-5.5">
            <span className="text-xs text-(--gray-400)" style={{ fontFamily: "var(--mono)" }}>
              0{index + 1}
            </span>
            <h3 className="mt-3.5 text-[15px] font-semibold">{step.title}</h3>
            <p className="mt-1.5 text-sm text-(--gray-400)">{step.text}</p>
          </div>
        ))}
      </div>
    </Container>
  );
};
