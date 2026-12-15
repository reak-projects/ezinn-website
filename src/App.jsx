import { lazy, Suspense, useState } from "react";
import Navbar from "./components/Navbar";
import Hero from "./sections/Hero";
import ProductDemo from "./sections/ProductDemo";
import ExploreFeatures from "./sections/ExploreFeatures";
import PublicSimulatorPreview from "./sections/PublicSimulatorPreview";
import HowItWorks from "./sections/HowItWorks";
import Product from "./sections/Product";
import Benefits from "./sections/Benefits";
import GuestExperience from "./sections/GuestExperience";
import FAQ from "./sections/FAQ";
import CTA from "./sections/CTA";
import Footer from "./sections/Footer";
import SupportWidget from "./components/SupportWidget";
import DemoModal from "./components/DemoModal";

const LocalSimulator = import.meta.env.DEV
  ? lazy(() => import("./components/simulator/Simulator"))
  : null;

export default function App() {
  const [isDemoModalOpen, setIsDemoModalOpen] = useState(false);
  const isDemoRoute = window.location.pathname.replace(/\/+$/, "") === "/demo";

  if (isDemoRoute) {
    if (!import.meta.env.DEV || !LocalSimulator) {
      return (
        <main className="demo-route-unavailable">
          <h1>Private demo unavailable</h1>
          <p>Private demo access is not enabled for this deployment.</p>
        </main>
      );
    }

    return (
      <Suspense fallback={<main className="demo-route-unavailable">Loading simulator…</main>}>
        <LocalSimulator />
      </Suspense>
    );
  }

  return (
    <div className="app-root">
      <Navbar onDemoClick={() => setIsDemoModalOpen(true)} />
      <main>
        <Hero onDemoClick={() => setIsDemoModalOpen(true)} />
        <ProductDemo />
        <ExploreFeatures onDemoClick={() => setIsDemoModalOpen(true)} />
        <PublicSimulatorPreview onDemoClick={() => setIsDemoModalOpen(true)} />
        <HowItWorks />
        <Product />
        <Benefits />
        <GuestExperience />
        <FAQ />
        <CTA onDemoClick={() => setIsDemoModalOpen(true)} />
      </main>
      <Footer />
      <SupportWidget />
      <DemoModal isOpen={isDemoModalOpen} onClose={() => setIsDemoModalOpen(false)} />
    </div>
  );
}