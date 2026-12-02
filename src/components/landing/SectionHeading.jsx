// Small heading used by every landing section.
export function SectionHeading({ title, text, center = false }) {
  return (
    <div className={center ? "mx-auto mb-9 max-w-140 text-center" : "mb-9 max-w-140"}>
      <h2 className="text-[clamp(26px,3.5vw,34px)] leading-[1.1] font-extrabold tracking-[-0.03em]">
        {title}
      </h2>
      {text && <p className="mt-2.5 text-[15px] text-(--gray-400)">{text}</p>}
    </div>
  );
}
