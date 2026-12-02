import Image from "next/image";
import { ExternalLink } from "lucide-react";
import { Container } from "@/components/ui";
import { EXAMPLES } from "@/lib/landingContent";
import { SectionHeading } from "./SectionHeading";

export const Examples = () => {
  return (
    <div className="border-y border-white/8 bg-white/2">
      <Container as="section" id="examples" className="scroll-mt-20 py-18">
        <SectionHeading
          title="Made with StackVibe."
          text="Three small sites built with the free model. Click one to open the live site."
        />
        <div className="grid grid-cols-3 gap-3.5 max-[900px]:grid-cols-1">
          {EXAMPLES.map((example) => (
            <a
              key={example.url}
              href={example.url}
              target="_blank"
              rel="noopener noreferrer"
              className="group block overflow-hidden rounded-2xl border border-white/8 bg-white/4 transition-colors hover:border-white/25"
            >
              <div className="relative aspect-video overflow-hidden border-b border-white/8">
                <Image
                  src={example.image}
                  alt={`Preview of the ${example.title} site`}
                  fill
                  sizes="(max-width: 900px) 100vw, 340px"
                  className="object-cover object-top transition-transform duration-300 group-hover:scale-[1.03]"
                />
              </div>
              <div className="p-5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[15px] font-semibold">{example.title}</h3>
                  <ExternalLink size={15} className="text-(--gray-400) group-hover:text-white" />
                </div>
                <p className="mt-1.5 text-sm text-(--gray-400)">{example.description}</p>
              </div>
            </a>
          ))}
        </div>
      </Container>
    </div>
  );
};
