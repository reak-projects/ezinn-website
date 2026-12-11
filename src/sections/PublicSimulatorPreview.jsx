import { useState } from "react";
import "./PublicSimulatorPreview.css";

const previewSteps = [
  {
    label: "Find a stay",
    title: "Start with a sample stay",
    description: "Choose the fictional example to see a short preview of the guest check-in journey.",
    action: "Show sample stay",
  },
  {
    label: "Review stay",
    title: "Review the example",
    description: "Sample guest · Example reservation · 2 nights · Standard room",
    action: "Continue preview",
  },
  {
    label: "Preview complete",
    title: "That’s the short preview",
    description: "This public preview is illustrative only. It does not look up bookings or process payments.",
  },
];

export default function PublicSimulatorPreview({ onDemoClick }) {
  const [stepIndex, setStepIndex] = useState(-1);
  const isComplete = stepIndex === previewSteps.length - 1;
  const currentStep = stepIndex >= 0 ? previewSteps[stepIndex] : null;

  const advancePreview = () => {
    setStepIndex((current) => {
      if (current === previewSteps.length - 1) return -1;
      return current + 1;
    });
  };

  return (
    <section className="public-preview-section section-padding" aria-labelledby="public-preview-title">
      <div className="container public-preview-layout">
        <div className="public-preview-copy">
          <span className="section-tag">Interactive Simulator Preview</span>
          <h2 className="section-title" id="public-preview-title">
            Try a short guest check-in preview.
          </h2>
          <p className="section-subtitle">
            Explore a few sample screens. This limited public preview is separate from the complete private simulator.
          </p>
          <p className="public-preview-notice">
            Fictional example only. No real reservations, identity documents, payments, or room access are used.
          </p>
          <button className="btn btn-primary public-preview-demo-button" type="button" onClick={onDemoClick}>
            Request Full Demo
          </button>
        </div>

        <div className="public-preview-device" aria-live="polite">
          <div className="public-preview-device-top" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
          <div className="public-preview-screen">
            <div className="public-preview-screen-brand">EZinn <span>PREVIEW</span></div>
            {currentStep ? (
              <>
                <p className="public-preview-step-count">
                  {String(stepIndex + 1).padStart(2, "0")} / {String(previewSteps.length).padStart(2, "0")}
                  <span>{currentStep.label}</span>
                </p>
                <h3>{currentStep.title}</h3>
                <p className="public-preview-screen-description">{currentStep.description}</p>
                {isComplete ? (
                  <button className="public-preview-screen-button" type="button" onClick={onDemoClick}>
                    Request Full Demo
                  </button>
                ) : (
                  <button className="public-preview-screen-button" type="button" onClick={advancePreview}>
                    {currentStep.action}
                  </button>
                )}
              </>
            ) : (
              <>
                <span className="public-preview-welcome-mark" aria-hidden="true">e</span>
                <h3>Welcome</h3>
                <p className="public-preview-screen-description">
                  Take a quick look at a fictional guest check-in.
                </p>
                <button className="public-preview-screen-button" type="button" onClick={advancePreview}>
                  Start preview
                </button>
              </>
            )}
          </div>
          <span className="public-preview-device-base" aria-hidden="true" />
          {stepIndex >= 0 && !isComplete && (
            <button className="public-preview-back-button" type="button" onClick={() => setStepIndex(-1)}>
              Start over
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
