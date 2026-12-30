/* Minimal geometric HomePilot mark: a crisp roofline enclosing a directional
 * compass/navigation chevron. Works cleanly in monochrome at 20–28px.
 */
export function BrandMark({ size = 24 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M3.5 10.6 12 3.8l8.5 6.8"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M6.2 9.5V18a2 2 0 0 0 2 2h7.6a2 2 0 0 0 2-2V9.5"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="m10.1 14.9 1.9-4.1 1.9 4.1-1.9-.9-1.9.9Z"
        fill="var(--accent)"
      />
    </svg>
  );
}
