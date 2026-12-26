import type { Metadata } from "next";
import { ArrowLeft, ArrowUpRight, Gamepad2, HardDrive, Headphones, Monitor, Video } from "lucide-react";
import { SiteFooter } from "../site-footer";
import { AMAZON_DISCLOSURE, gearCategories, gearSearchUrl } from "./links";

export const metadata: Metadata = {
  title: "Gaming Gear | GoldenGames Nexus",
  description: "Practical buying guidance for PlayStation storage, controllers, audio, capture cards and display accessories.",
};

const icons = { storage: HardDrive, controllers: Gamepad2, headsets: Headphones, capture: Video, external: HardDrive, display: Monitor };

export default function GamingGearPage() {
  return (
    <main className="gear-page">
      <header className="sub-header">
        <a className="brand" href="/" aria-label="GoldenGames Nexus home"><span className="brand-mark"><img src="/goldengames-logo.png" alt="" /></span><span><b>GOLDENGAMES</b><em>NEXUS v1.1.0</em></span></a>
        <a href="/"><ArrowLeft size={17} /> Back to news</a>
      </header>
      <section className="gear-content" aria-labelledby="gear-title">
        <div className="gear-hero">
          <span className="gear-kicker">GOLDENGAMES NEXUS / GAMING GEAR</span>
          <h1 id="gear-title">Upgrade your <span>gaming setup.</span></h1>
          <p>Explore practical equipment categories for PlayStation players and content creators. Compare specifications and compatibility before choosing what works for you.</p>
        </div>
        <aside className="gear-disclosure" role="note" aria-label="Affiliate disclosure">
          <strong>Affiliate disclosure</strong>
          <p>{AMAZON_DISCLOSURE} The links below lead to Amazon search results and may earn us a commission on eligible purchases.</p>
        </aside>
        <div className="gear-heading"><h2>Explore gaming equipment</h2><p>Buying considerations for each category, not personal product test results.</p></div>
        <div className="gear-grid">
          {gearCategories.map(category => {
            const Icon = icons[category.id];
            return <article className="gear-card" key={category.id}>
              <div className="gear-icon"><Icon size={29} aria-hidden="true" /></div>
              <span className="gear-label">{category.label}</span>
              <h3>{category.name}</h3>
              <p>{category.detail}</p>
              <a className="gear-button" href={gearSearchUrl(category.query)} rel="sponsored nofollow noopener noreferrer" target="_blank">Browse on Amazon <ArrowUpRight size={17} aria-hidden="true" /></a>
              <small>Paid link · Amazon.com</small>
            </article>;
          })}
        </div>
        <div className="gear-note"><h2>Before you buy</h2><p>Product prices, availability and seller terms are provided by Amazon. Check the manufacturer’s current compatibility information. Our news, downloads and editorial coverage stay separate from these affiliate links.</p><p className="gear-support-links">Official PlayStation guidance: <a href="https://www.playstation.com/en-us/support/hardware/ps5-install-m2-ssd/" target="_blank" rel="noopener noreferrer">M.2 SSD compatibility</a> · <a href="https://www.playstation.com/en-us/support/hardware/ps5-extended-storage/" target="_blank" rel="noopener noreferrer">USB storage</a> · <a href="https://www.playstation.com/en-us/support/hardware/pair-headset-with-playstation/" target="_blank" rel="noopener noreferrer">Wireless headsets</a>.</p></div>
      </section>
      <SiteFooter />
    </main>
  );
}
