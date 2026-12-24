export default function SantaFly() {
  return (
    <div className="santa-fly" aria-hidden="true">
      <svg viewBox="0 0 220 70" xmlns="http://www.w3.org/2000/svg">
        <g fill="#E4333F">
          <path d="M70,40 L48,34" stroke="#E4333F" strokeWidth={2} fill="none" />
          <path d="M20,46 L14,60 M28,48 L24,62 M36,46 L40,60 M30,40 L36,52" stroke="#E4333F" strokeWidth={3} fill="none" strokeLinecap="round" />
          <ellipse cx={28} cy={38} rx={17} ry={9} />
          <path d="M42,34 C48,30 50,24 48,18 C53,20 56,26 54,32 L46,36 Z" />
          <path d="M48,18 L44,8 M48,18 L52,9 M44,8 L40,6 M44,8 L46,3 M52,9 L56,6 M52,9 L54,4" stroke="#E4333F" strokeWidth={2} fill="none" strokeLinecap="round" />
          <path d="M11,36 C7,34 6,38 9,41 Z" />
          <ellipse cx={140} cy={36} rx={11} ry={13} />
          <path d="M70,46 C70,38 76,34 86,34 L140,34 C150,34 156,38 156,46 L150,52 C150,54 148,56 146,56 L78,56 C76,56 74,54 74,52 Z" />
          <path d="M70,46 C62,46 58,42 60,36 C61,33 65,32 67,35 C65,38 66,42 70,43 Z" />
          <path d="M66,58 L154,58 C158,58 160,60 158,63 L64,63 C62,60 63,58 66,58 Z" />
          <path d="M92,22 C92,33 98,38 109,38 C118,38 124,34 124,24 L124,38 L92,38 Z" />
          <circle cx={106} cy={14} r={8} />
          <path d="M98,12 C97,4 104,-1 112,2 C116,4 117,8 114,11 C109,7 102,8 98,12 Z" />
          <circle cx={114} cy={2} r={3} />
        </g>
      </svg>
    </div>
  );
}
