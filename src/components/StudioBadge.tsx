/** The studio's mark and name, shown at the end of the settings. Takes its colour from the text around it. */
export function StudioBadge({ className = "" }: { className?: string }) {
  return (
    <div
      className={`flex items-center justify-center gap-2.5 py-6 text-sm opacity-70 ${className}`}
    >
      <svg
        viewBox="136 122 240 180"
        width="32"
        height="24"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path
          strokeWidth="14"
          d="M190 130q-22 0-22 22v38q0 22-22 22 22 0 22 22v38q0 22 22 22M322 130q22 0 22 22v38q0 22 22 22-22 0-22 22v38q0 22-22 22"
        />
        <path strokeWidth="13" d="M204 275V155l104 120V155" />
        <circle cx="308" cy="285" r="10" fill="currentColor" stroke="none" />
      </svg>
      <span>NullPointer Studio</span>
    </div>
  );
}
