import { Header } from "./Header";
import { Hero } from "./Hero";
import { HowItWorks } from "./HowItWorks";
import { Examples } from "./Examples";
import { FreeModelNote } from "./FreeModelNote";
import { AboutTeaser } from "./AboutTeaser";
import { Faq } from "./Faq";
import { FinalCta } from "./FinalCta";
import { Footer } from "./Footer";

// The page now scrolls, so it uses min-h-screen instead of h-screen.
export const LandingPage = () => {
  return (
    <div className="flex min-h-screen flex-col bg-gray-950 text-white">
      <Header />
      <main className="flex-1">
        <Hero />
        <HowItWorks />
        <Examples />
        <FreeModelNote />
        <AboutTeaser />
        <Faq />
        <FinalCta />
      </main>
      <Footer />
    </div>
  );
};
