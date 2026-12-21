export function LogoMark({ className = "size-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <rect width="32" height="32" rx="8" fill="#13264b" />
      <path d="M9 9v14h9" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <path d="M16 9l7 7m0-7l-7 7" stroke="#b28a4c" strokeWidth="2.6" strokeLinecap="round" fill="none" />
    </svg>
  );
}
export function Logo({ dark = false }: { dark?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <LogoMark />
      <span className={`text-[15px] font-semibold tracking-[0.18em] ${dark ? "text-white" : "text-navy-900"}`}>LEXCONTROL</span>
    </span>
  );
}
