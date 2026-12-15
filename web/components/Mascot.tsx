type Pose = "sit" | "wave" | "jump";

const OCTO = "var(--octo)";
const DARK = "var(--octo-dark)";
const INK = "var(--ink)";
const CHEEK = "var(--cheek)";

// Tentacles, drawn as thick round strokes that curl at the tip.
const FRONT = [
  "M36 74 C30 88 20 96 26 106 C29 111 35 108 33 104",
  "M48 78 C46 92 40 102 44 108 C47 112 52 109 50 105",
  "M60 80 C62 92 56 100 60 108 C62 112 67 110 66 106",
  "M72 78 C74 92 80 102 76 108 C73 112 68 109 70 105",
  "M84 74 C90 88 100 96 94 106 C91 111 85 108 87 104",
];
const BACK_LEFT = "M30 68 C16 78 10 90 16 98";
const BACK_RIGHT = "M90 68 C104 78 110 90 104 98";
const WAVING = "M90 64 C104 58 110 46 104 34 C101 29 95 31 98 36";
const SWIMMING = [
  "M36 74 C24 84 12 86 8 80",
  "M46 78 C40 94 30 104 22 106",
  "M60 80 C60 96 58 106 56 112",
  "M74 78 C80 94 90 104 98 106",
  "M84 74 C96 84 108 86 112 80",
];

/** Polpi's original octopus mascot, drawn inline so it follows the theme tokens. */
export function Mascot({ pose = "sit", className = "" }: { pose?: Pose; className?: string }) {
  return (
    <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
      <g fill="none" strokeLinecap="round" strokeLinejoin="round" strokeWidth="9">
        {pose !== "jump" && <path d={BACK_LEFT} stroke={DARK} />}
        {pose === "sit" && <path d={BACK_RIGHT} stroke={DARK} />}
        {(pose === "jump" ? SWIMMING : FRONT).map((d) => (
          <path key={d} d={d} stroke={OCTO} />
        ))}
        {pose === "wave" && <path d={WAVING} stroke={OCTO} />}
      </g>

      {/* Head */}
      <path d="M24 62 C24 30 42 14 60 14 C78 14 96 30 96 62 C96 78 82 84 60 84 C38 84 24 78 24 62 Z" fill={OCTO} />
      <ellipse cx="48" cy="26" rx="10" ry="5" fill="#fff" opacity="0.25" transform="rotate(-20 48 26)" />
      <g fill={DARK} opacity="0.45">
        <circle cx="78" cy="27" r="3.5" />
        <circle cx="86" cy="38" r="2.5" />
        <circle cx="38" cy="38" r="2" />
      </g>

      {/* Eyes */}
      <circle cx="47" cy="52" r="10" fill="#fff" />
      <circle cx="73" cy="52" r="10" fill="#fff" />
      <circle cx="49" cy="54" r="5" fill={INK} />
      <circle cx="75" cy="54" r="5" fill={INK} />
      <circle cx="51" cy="52" r="1.6" fill="#fff" />
      <circle cx="77" cy="52" r="1.6" fill="#fff" />

      {/* Cheeks and smile */}
      <ellipse cx="35" cy="66" rx="6" ry="3.8" fill={CHEEK} opacity="0.85" />
      <ellipse cx="85" cy="66" rx="6" ry="3.8" fill={CHEEK} opacity="0.85" />
      <path d="M53 67 Q60 74 67 67" stroke={INK} strokeWidth="3" fill="none" strokeLinecap="round" />
    </svg>
  );
}

/** Head only, for the logo and small spots. */
export function MascotHead({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <g stroke={OCTO} strokeWidth="7" strokeLinecap="round" fill="none">
        <path d="M18 44 C14 50 12 54 15 59" />
        <path d="M32 47 C33 52 30 56 32 60" />
        <path d="M46 44 C50 50 52 54 49 59" />
      </g>
      <path d="M8 34 C8 15 20 5 32 5 C44 5 56 15 56 34 C56 44 46 49 32 49 C18 49 8 44 8 34 Z" fill={OCTO} />
      <circle cx="24" cy="29" r="6.5" fill="#fff" />
      <circle cx="40" cy="29" r="6.5" fill="#fff" />
      <circle cx="25.5" cy="30.5" r="3.4" fill={INK} />
      <circle cx="41.5" cy="30.5" r="3.4" fill={INK} />
      <ellipse cx="15" cy="38" rx="4" ry="2.6" fill={CHEEK} />
      <ellipse cx="49" cy="38" rx="4" ry="2.6" fill={CHEEK} />
      <path d="M27 38 Q32 43 37 38" stroke={INK} strokeWidth="2.6" fill="none" strokeLinecap="round" />
    </svg>
  );
}
