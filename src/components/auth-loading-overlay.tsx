import Image from "next/image";

type Props = {
  title: string;
  description: string;
};

export default function AuthLoadingOverlay({ title, description }: Props) {
  return (
    <div className="auth-loading-overlay auth-loading-overlay-v2" role="status" aria-live="polite">
      <div className="auth-loading-grid" />

      <section className="auth-loading-card auth-loading-card-v2">
        <div className="auth-loading-visual">
          <div className="auth-loader-ring auth-loader-ring-one" />
          <div className="auth-loader-ring auth-loader-ring-two" />
          <div className="auth-loader-ring auth-loader-ring-three" />

          <div className="auth-loader-logo">
            <Image
              src="/orbitdesk-logo.png"
              alt="OrbitDesk"
              width={845}
              height={520}
              priority
            />
          </div>

          <span className="auth-loader-particle auth-particle-one" />
          <span className="auth-loader-particle auth-particle-two" />
          <span className="auth-loader-particle auth-particle-three" />
        </div>

        <div className="auth-loading-status">
          <span className="auth-loading-status-dot" />
          SECURE CONNECTION IN PROGRESS
        </div>

        <h2>{title}</h2>
        <p>{description}</p>

        <div className="auth-loading-progress">
          <span />
        </div>

        <div className="auth-loading-checkpoints">
          <span><i /> SECURE</span>
          <span><i /> VERIFY</span>
          <span><i /> CONNECT</span>
        </div>

        <div className="auth-loading-bottom">
          ORBITDESK <span>•</span> ICT SUPPORT SYSTEM
        </div>
      </section>
    </div>
  );
}
