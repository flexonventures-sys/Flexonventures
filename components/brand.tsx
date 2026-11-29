// Flexon brand mark + wordmark, linking home. Used by every React page header.
export function Brand({ href = "/", label, size = 28, className = "" }: { href?: string; label?: string; size?: number; className?: string }) {
  return (
    <a href={href} className={`flex shrink-0 items-center gap-2 text-white ${className}`} aria-label={label ? `Flexon ${label} home` : "Flexon home"}>
      <img src="/brand/flexon-mark-96.png" alt="" width={size} height={size} className="rounded-md" style={{ width: size, height: size }} />
      <b className="font-display text-xl font-black tracking-wide">FLEXON</b>
      {label && <small className="font-sans text-xs font-normal opacity-60">{label}</small>}
    </a>
  );
}
