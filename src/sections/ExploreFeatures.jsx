import { useCallback, useEffect, useRef, useState } from "react";
import "./ExploreFeatures.css";

const features = [
  {
    id: "check-in",
    title: "Customer Check In",
    description: "From reservation lookup to room access, see how guests complete a smooth, self-guided arrival.",
    video: "/videos/check-in-demo.mp4",
    visual: "check-in",
    visualLabel: "Illustration of the guest check-in experience",
  },
  {
    id: "check-out",
    title: "Customer Check Out",
    description: "Follow a guest through stay review, folio settlement, and a simple, confident departure.",
    video: "/videos/check-out-demo.mp4",
    visual: "check-out",
    visualLabel: "Illustration of the guest check-out experience",
  },
  {
    id: "extend-stay",
    title: "Extend Stay",
    description: "See how guests review availability and request more time in their room with ease.",
    video: "/videos/extend-stay-demo.mp4",
    visual: "extend-stay",
    visualLabel: "Illustration of the extend-stay experience",
  },
  {
    id: "need-help",
    title: "Need Help",
    description: "Explore how guests find the right assistance and connect with hotel support.",
    video: "/videos/need-help-demo.mp4",
    visual: "need-help",
    visualLabel: "Illustration of the guest help experience",
  },
];

function FeatureVisual({ type, label }) {
  const icons = {
    "check-in": (
      <>
        <path d="M24 33h16v18H24zM28 39h8M28 44h5" />
        <path d="m43 43 4 4 8-9" />
      </>
    ),
    "check-out": (
      <>
        <path d="M25 31h17v21H25zM29 37h9M29 42h6" />
        <path d="M44 39h12m-5-5 5 5-5 5" />
      </>
    ),
    "extend-stay": (
      <>
        <rect x="25" y="30" width="27" height="24" rx="3" />
        <path d="M25 37h27M32 27v7M45 27v7M38.5 41v9M34 45.5h9" />
      </>
    ),
    "need-help": (
      <>
        <path d="M24 33a14 14 0 0 1 28 0v9a5 5 0 0 1-5 5h-3v-9h8M24 38h8v9h-3a5 5 0 0 1-5-5z" />
        <path d="M36 53h7" />
      </>
    ),
  };

  return (
    <div className={`explore-visual explore-visual-${type}`} role="img" aria-label={label}>
      <div className="explore-visual-glow" />
      <div className="explore-device">
        <div className="explore-device-top">
          <span />
          <span />
          <span />
        </div>
        <div className="explore-device-screen">
          <span className="explore-screen-mark">e</span>
          <svg viewBox="0 0 80 80" aria-hidden="true">
            {icons[type]}
          </svg>
          <span className="explore-screen-line explore-screen-line-long" />
          <span className="explore-screen-line" />
        </div>
        <span className="explore-device-base" />
      </div>
      <span className="explore-visual-caption">EZINN GUEST EXPERIENCE</span>
    </div>
  );
}

function FeatureVideoModal({ feature, onClose, triggerRef }) {
  const dialogRef = useRef(null);
  const closeButtonRef = useRef(null);
  const videoRef = useRef(null);
  const [videoUnavailable, setVideoUnavailable] = useState(false);

  const closeModal = useCallback(() => {
    const video = videoRef.current;
    if (video) {
      video.pause();
      video.removeAttribute("src");
      video.load();
    }
    onClose();
  }, [onClose]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    const triggerElement = triggerRef.current;
    document.body.style.overflow = "hidden";
    closeButtonRef.current?.focus();

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        closeModal();
        return;
      }

      if (event.key !== "Tab") return;
      const focusableElements = dialogRef.current?.querySelectorAll(
        'button:not(:disabled), video[controls], a[href], [tabindex]:not([tabindex="-1"])'
      );
      if (!focusableElements?.length) return;

      const firstElement = focusableElements[0];
      const lastElement = focusableElements[focusableElements.length - 1];
      if (event.shiftKey && document.activeElement === firstElement) {
        event.preventDefault();
        lastElement.focus();
      } else if (!event.shiftKey && document.activeElement === lastElement) {
        event.preventDefault();
        firstElement.focus();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      triggerElement?.focus();
    };
  }, [closeModal, triggerRef]);

  return (
    <div className="feature-video-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) closeModal();
    }}>
      <section
        ref={dialogRef}
        className="feature-video-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="feature-video-title"
      >
        <div className="feature-video-header">
          <div>
            <span className="section-tag">EZinn Feature Demo</span>
            <h2 id="feature-video-title">{feature.title}</h2>
          </div>
          <button
            ref={closeButtonRef}
            className="feature-video-close"
            type="button"
            aria-label="Close video"
            onClick={closeModal}
          >
            <span aria-hidden="true">×</span>
          </button>
        </div>

        <div className={`feature-video-frame${videoUnavailable ? " is-unavailable" : ""}`}>
          {videoUnavailable ? (
            <div className="feature-video-coming-soon" role="status">
              <span className="feature-video-play-icon" aria-hidden="true">▶</span>
              <h3>Demo video coming soon</h3>
              <p>We’re preparing this step-by-step feature walkthrough.</p>
            </div>
          ) : (
            <video
              ref={videoRef}
              className="feature-video-player"
              src={feature.video}
              controls
              autoPlay
              playsInline
              preload="metadata"
              aria-label={`${feature.title} demo video`}
              onError={() => setVideoUnavailable(true)}
            />
          )}
        </div>
        <p className="feature-video-description">{feature.description}</p>
      </section>
    </div>
  );
}

export default function ExploreFeatures() {
  const [activeFeature, setActiveFeature] = useState(null);
  const triggerRef = useRef(null);

  const openFeatureVideo = (feature, event) => {
    triggerRef.current = event.currentTarget;
    setActiveFeature(feature);
  };

  const closeFeatureVideo = () => setActiveFeature(null);

  return (
    <section id="explore-features" className="explore-features section-padding" aria-labelledby="explore-features-title">
      <div className="container">
        <div className="explore-features-heading">
          <span className="section-tag">Explore EZinn</span>
          <h2 className="section-title" id="explore-features-title">A smoother stay, at every step.</h2>
          <p className="section-subtitle">
            Discover how guests can take care of the essentials with a simple, intuitive self-service experience.
          </p>
        </div>

        <div className="explore-feature-grid">
          {features.map((feature) => (
            <article className="explore-feature-card" key={feature.id}>
              <FeatureVisual type={feature.visual} label={feature.visualLabel} />
              <div className="explore-feature-content">
                <h3>{feature.title}</h3>
                <p>{feature.description}</p>
                <button
                  type="button"
                  className="explore-feature-action"
                  onClick={(event) => openFeatureVideo(feature, event)}
                  aria-label={`Watch ${feature.title} demo video`}
                >
                  <span className="explore-feature-play" aria-hidden="true">▶</span>
                  Watch Demo Video
                  <span className="explore-feature-arrow" aria-hidden="true">→</span>
                </button>
              </div>
            </article>
          ))}
        </div>
      </div>

      {activeFeature && (
        <FeatureVideoModal
          feature={activeFeature}
          onClose={closeFeatureVideo}
          triggerRef={triggerRef}
        />
      )}
    </section>
  );
}
