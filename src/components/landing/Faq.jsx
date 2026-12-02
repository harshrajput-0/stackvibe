"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { Container } from "@/components/ui";
import { FAQ } from "@/lib/landingContent";
import { SectionHeading } from "./SectionHeading";

export const Faq = () => {
  // Index of the open question. null means all are closed.
  const [openIndex, setOpenIndex] = useState(null);

  const toggle = (index) => {
    setOpenIndex(openIndex === index ? null : index);
  };

  return (
    <Container as="section" id="faq" className="scroll-mt-20 max-w-190 py-18">
      <SectionHeading title="Questions" text="Quick answers." />

      {FAQ.map((item, index) => {
        const isOpen = openIndex === index;

        return (
          <div key={item.q} className="border-b border-white/8">
            <button
              type="button"
              onClick={() => toggle(index)}
              aria-expanded={isOpen}
              className="flex w-full cursor-pointer items-center justify-between gap-4 py-4 text-left font-semibold"
            >
              {item.q}
              <Plus
                size={18}
                className={`flex-none text-(--gray-400) transition-transform duration-300 motion-reduce:transition-none ${isOpen ? "rotate-45" : ""}`}
              />
            </button>

            {/* The row grows from 0fr to 1fr, which animates the height smoothly */}
            <div
              className={`grid transition-all duration-300 ease-out motion-reduce:transition-none ${
                isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
              }`}
            >
              <div className="overflow-hidden">
                <p className="max-w-150 pb-4 text-[14.5px] text-(--gray-400)">{item.a}</p>
              </div>
            </div>
          </div>
        );
      })}
    </Container>
  );
};
