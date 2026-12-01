import { Button, Container } from "@/components/ui";

export const FinalCta = () => {
  return (
    <Container as="section" className="py-18 text-center">
      <h2 className="mx-auto max-w-120 text-[clamp(26px,3.5vw,34px)] leading-[1.1] font-extrabold tracking-[-0.03em]">
        Ready to try an idea?
      </h2>
      <p className="mx-auto mt-3 mb-7 max-w-110 text-[15px] text-(--gray-400)">
        Write a sentence, get a site. Free, no card.
      </p>
      <Button variant="secondary" href="/sign-up">
        Start building — it’s free
      </Button>
    </Container>
  );
};
