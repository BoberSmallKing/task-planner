export default function Mascot({ className = '' }) {
  return <span className={`login-mascot ${className}`} aria-hidden="true">
    <span className="mascot-body">
      <span className="mascot-eye"><span /></span>
    </span>
    <span className="mascot-leg left" />
    <span className="mascot-leg right" />
  </span>
}
