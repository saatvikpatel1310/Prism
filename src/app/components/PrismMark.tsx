/** The Prism mark: a beam of light entering a prism and leaving as a spectrum. */
export function PrismMark({ size = 28, class: className }: { size?: number; class?: string }) {
  const gradient = `pg${size}`;
  return (
    <svg class={className} width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#ff6382" />
          <stop offset="0.2" stop-color="#ff9d5c" />
          <stop offset="0.4" stop-color="#f5c451" />
          <stop offset="0.6" stop-color="#3ddc97" />
          <stop offset="0.8" stop-color="#62aeff" />
          <stop offset="1" stop-color="#a496ff" />
        </linearGradient>
      </defs>
      <path d="M1 19.5 L12.5 17" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" opacity="0.9" />
      <g class="rays">
        <path d="M21 15.2 L35 9.5 L35 25.5 L21.6 19.4 Z" fill={`url(#${gradient})`} opacity="0.95" />
      </g>
      <path
        d="M17 4.5 L28.5 27.5 H5.5 Z"
        stroke="currentColor"
        stroke-width="1.8"
        stroke-linejoin="round"
        fill="var(--surface, #15151b)"
        fill-opacity="0.35"
      />
    </svg>
  );
}
