import WeddingNav from "@/components/WeddingNav";
import HeroSection from "@/components/HeroSection";
import StorySection from "@/components/StorySection";
import VenueSection from "@/components/VenueSection";
import AccommodationSection from "@/components/AccommodationSection";
import TransportSection from "@/components/TransportSection";
import GameSection from "@/components/GameSection";
import RSVPSection from "@/components/RSVPSection";
import ContactSection from "@/components/ContactSection";
import { LanguageProvider } from "@/lib/i18n";
import ScrollScenery from "@/components/ScrollScenery/ScrollScenery";
import LanguagePicker from "@/components/LanguagePicker";

const Index = () => {
  return (
    <LanguageProvider>
      <LanguagePicker />
      <div className="min-h-screen">
        <ScrollScenery />
        <div className="scenery-content">
          <WeddingNav />
          <HeroSection />
          <GameSection />
          <StorySection />
          <VenueSection />
          <AccommodationSection />
          <TransportSection />
          <RSVPSection />
          <ContactSection />
        </div>
      </div>
    </LanguageProvider>
  );
};

export default Index;
