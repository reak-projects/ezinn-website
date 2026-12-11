import "./ProductDemo.css";

export default function ProductDemo() {
  return (
    <section className="product-demo-section section-padding" aria-labelledby="product-demo-title">
      <div className="container">
        <div className="product-demo-heading">
          <span className="section-tag">Real Product Demo</span>
          <h2 className="section-title" id="product-demo-title">
            See the EZinn check-in experience.
          </h2>
          <p className="section-subtitle">
            Watch a guest complete a check-in with the EZinn self-service experience.
          </p>
        </div>
        <video
          className="product-demo-player"
          src="/full_video.mp4"
          controls
          autoPlay
          muted
          playsInline
          preload="metadata"
          aria-label="EZinn guest check-in demo"
        />
      </div>
    </section>
  );
}
