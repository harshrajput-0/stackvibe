import { Clock } from "lucide-react";
import { Container } from "@/components/ui";

const CHIPS = ["Free model", "OpenRouter", "Progress saved"];

export const FreeModelNote = () => {
  return (
    <Container as="section" id="free" className="scroll-mt-20 py-18">
      <div className="grid grid-cols-2 items-center gap-10 max-[800px]:grid-cols-1">
        <div>
          <h2 className="text-[clamp(26px,3.5vw,34px)] leading-[1.1] font-extrabold tracking-[-0.03em]">
            Honest about the limits.
          </h2>
          <p className="mt-3 max-w-120 text-[15px] text-(--gray-400)">
            StackVibe runs on a free AI model through OpenRouter, so there are
            usage limits. When one is hit, generation pauses. Your finished
            files stay saved, and you can resume later.
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            {CHIPS.map((chip) => (
              <span key={chip} className="rounded-md border border-white/8 bg-white/4 px-2.5 py-1.5 text-xs text-(--gray-400)" style={{ fontFamily: "var(--mono)" }}>
                {chip}
              </span>
            ))}
          </div>
        </div>

        {/* Looks like the real "AI limit reached" screen in the builder */}
        <div className="rounded-2xl border border-white/8 bg-white/4 p-6.5">
          <div className="mb-4 flex size-9.5 items-center justify-center rounded-[10px] border border-white/15">
            <Clock size={18} strokeWidth={1.8} />
          </div>
          <h3 className="text-[17px] font-bold">AI limit reached</h3>
          <p className="mt-1.5 text-[13px] text-(--gray-400)">
            The free AI model has hit its limit for now. Your progress is saved, so nothing is lost.
          </p>
          <div className="mt-5 flex gap-1" aria-hidden="true">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <span key={n} className={`h-2 flex-1 rounded-xs ${n <= 4 ? "bg-white" : "bg-white/15"}`} />
            ))}
          </div>
          <p className="mt-2 text-xs text-(--gray-400)">4 of 6 files done · resume anytime</p>
        </div>
      </div>
    </Container>
  );
};
