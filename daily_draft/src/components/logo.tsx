import Link from "next/link";

export function Logo({ className = "", mark = false }: { className?: string; mark?: boolean }) {
  return (
    <Link
      href="/"
      aria-label="DailyDraft"
      className={`inline-flex items-center gap-2.5 text-foreground ${className}`}
    >
      <svg
        viewBox="0 0 200 200"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={mark ? "size-10 shrink-0" : "size-8 shrink-0"}
        aria-hidden="true"
      >
        <path d="M100 63.58L1.5 0V102.74H198.5V0L100 63.58Z" fill="#FF5F38" />
        <path d="M100 200L198.5 102.74L100 63.58L1.5 102.74L100 200Z" fill="#9F1900" />
        <path d="M78.3896 178.66L99.9996 200L121.61 178.66L99.9996 157.18L78.3896 178.66Z" fill="black" />
        <path d="M1.5 102.74L100 63.58L198.5 102.74L100 157.18L1.5 102.74Z" fill="#F02600" />
      </svg>
      {mark ? null : (
        <span className="font-sans text-[1.15rem] leading-none font-bold tracking-[-0.04em]">
          DailyDraft
          <span className="text-primary">.</span>
        </span>
      )}
    </Link>
  );
}