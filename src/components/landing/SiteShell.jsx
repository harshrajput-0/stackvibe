import { Header } from "./Header";
import { Footer } from "./Footer";

// Shared frame for the About and Developer pages.
export const SiteShell = ({ children }) => {
  return (
    <div className="flex min-h-screen flex-col bg-gray-950 text-white">
      <Header />
      <main className="mx-auto w-full max-w-240 flex-1 px-12 py-14 max-[720px]:px-5">
        {children}
      </main>
      <Footer />
    </div>
  );
};

// Small pieces reused on both pages.
export const PageTag = ({ children }) => (
  <span className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/10 px-3 py-1 text-xs text-(--gray-400)" style={{ fontFamily: "var(--mono)" }}>
    {children}
  </span>
);

export const PageTitle = ({ title, text }) => (
  <>
    <h1 className="max-w-160 text-[clamp(34px,5vw,52px)] leading-[1.05] font-extrabold tracking-[-0.035em]">{title}</h1>
    <p className="mt-4.5 max-w-140 text-[17px] text-(--gray-400)">{text}</p>
  </>
);

export const Block = ({ title, text, children }) => (
  <section className="mt-14">
    <h2 className="text-[22px] font-bold tracking-[-0.02em]">{title}</h2>
    {text && <p className="mt-1.5 mb-5 max-w-140 text-[15px] text-(--gray-400)">{text}</p>}
    {!text && <div className="mb-5" />}
    {children}
  </section>
);

export const Card = ({ title, children }) => (
  <div className="rounded-2xl border border-white/8 bg-white/4 p-5.5">
    {title && <h3 className="mb-1.5 text-[15px] font-semibold">{title}</h3>}
    <div className="text-sm text-(--gray-400)">{children}</div>
  </div>
);
