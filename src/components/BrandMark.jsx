export default function BrandMark({ className = 'text-xl', inkClass = 'text-obs-ink' }) {
  return (
    <span className={`font-sans font-bold tracking-[-0.04em] ${inkClass} ${className}`}>
      VLT<span className="text-obs-accent">.</span>
    </span>
  );
}
