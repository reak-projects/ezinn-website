import "./ExploreFeatures.css";

const features = [
  {
    id: "check-in",
    title: "Customer Check In",
    description: "From reservation lookup to room access, see how guests complete a smooth, self-guided arrival.",
    visual: "check-in",
    visualLabel: "Illustration of the guest check-in experience",
  },
  {
    id: "check-out",
    title: "Customer Check Out",
    description: "Follow a guest through stay review, folio settlement, and a simple, confident departure.",
    visual: "check-out",
    visualLabel: "Illustration of the guest check-out experience",
  },
  {
    id: "extend-stay",
    title: "Extend Stay",
    description: "See how guests review availability and request more time in their room with ease.",
    visual: "extend-stay",
    visualLabel: "Illustration of the extend-stay experience",
  },
  {
    id: "need-help",
    title: "Need Help",
    description: "Explore how guests find the right assistance and connect with hotel support.",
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

export default function ExploreFeatures({ onDemoClick }) {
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
                  onClick={onDemoClick}
                  aria-label={`Request access to the ${feature.title} demo`}
                >
                  <span className="explore-feature-request-icon" aria-hidden="true">
                    <svg viewBox="0 0 24 24">
                      <rect x="5" y="10" width="14" height="11" rx="2" />
                      <path d="M8 10V7a4 4 0 0 1 8 0v3" />
                    </svg>
                  </span>
                  Request Demo Access
                  <span className="explore-feature-arrow" aria-hidden="true">→</span>
                </button>
              </div>
            </article>
          ))}
        </div>
      </div>

    </section>
  );
}
