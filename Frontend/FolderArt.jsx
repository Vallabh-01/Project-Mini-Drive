// The three sheets echo the file types in the workspace.
export default function FolderArt() {
  return (
    <svg className="art" viewBox="0 0 540 334" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="cover" x1="0" y1="0" x2=".85" y2="1">
          <stop stopColor="#cfe3a5" />
          <stop offset=".55" stopColor="#a7c988" />
          <stop offset="1" stopColor="#86af72" />
        </linearGradient>
        <linearGradient id="leaf" x1="0" y1="0" x2=".7" y2="1">
          <stop stopColor="#fffdf2" />
          <stop offset="1" stopColor="#e4e1ce" />
        </linearGradient>
        <filter id="paper-shadow" x="-40%" y="-40%" width="180%" height="190%">
          <feDropShadow
            dy="10"
            dx="-2"
            stdDeviation="9"
            floodColor="#10291f"
            floodOpacity=".26"
          />
        </filter>
        <path id="glint" d="M0-14Q1-1 13 0 1 1 0 14-1 1-13 0-1-1 0-14Z" />
      </defs>
      <g stroke="#c8daa5" strokeOpacity=".26" transform="rotate(-13 270 172)">
        <ellipse cx="270" cy="172" rx="267" ry="100" />
        <ellipse cx="270" cy="172" rx="243" ry="129" />
        <circle cx="28" cy="161" r="4" fill="#d4dca2" />
        <circle cx="490" cy="229" r="3" fill="#d4dca2" />
      </g>
      <g transform="rotate(-6 270 180)">
        <path
          filter="url(#paper-shadow)"
          d="M124 267 111 103Q110 89 124 89H211L236 112H416Q431 112 429 129L414 267Z"
          fill="#62916a"
        />
        <g transform="rotate(-15 229 198)" filter="url(#paper-shadow)">
          <rect
            x="140"
            y="62"
            width="134"
            height="157"
            rx="10"
            fill="url(#leaf)"
          />
          <path
            d="M158 85h42m-42 13h75m-75 12h87m-87 12h66m-66 12h86"
            stroke="#91a899"
            strokeWidth="5"
            strokeLinecap="round"
          />
          <path
            d="M158 85h42"
            stroke="#305744"
            strokeWidth="6"
            strokeLinecap="round"
          />
        </g>
        <g transform="rotate(19 330 214)" filter="url(#paper-shadow)">
          <rect
            x="291"
            y="64"
            width="125"
            height="150"
            rx="11"
            fill="#e5ae6b"
          />
          <circle cx="353" cy="121" r="43" fill="#253b34" />
          {[35, 29, 23].map((r) => (
            <circle key={r} cx="353" cy="121" r={r} stroke="#58705f" />
          ))}
          <circle cx="353" cy="121" r="15" fill="#f1c283" />
          <circle cx="353" cy="121" r="3" fill="#253b34" />
        </g>
        <g transform="rotate(7 264 155)" filter="url(#paper-shadow)">
          <rect
            x="197"
            y="27"
            width="145"
            height="166"
            rx="10"
            fill="url(#leaf)"
          />
          <rect x="207" y="37" width="125" height="121" rx="4" fill="#bbd5cf" />
          <circle cx="290" cy="72" r="19" fill="#fff1bf" />
          <path d="M207 94 230 69l53 59 49-33v61H207Z" fill="#759988" />
          <path d="M207 125 232 98l30 16 43-29 27 22v49H207Z" fill="#3d735c" />
          <path d="M207 139 246 116l33 13 53-17v44H207Z" fill="#224f41" />
        </g>
        <path
          filter="url(#paper-shadow)"
          d="M103 147Q101 132 116 132H227Q236 132 243 140L258 154H420Q437 154 434 172L416 276Q414 291 398 291H141Q125 291 123 275Z"
          fill="url(#cover)"
          stroke="#d8edb1"
          strokeWidth="1.4"
        />
        <path
          d="M240 231h50a14 14 0 0 0 0-28 23 23 0 0 0-44-3 16 16 0 0 0-6 31Z"
          stroke="#295b43"
          strokeWidth="5"
          strokeLinejoin="round"
        />
      </g>
      <g fill="#d6eaaa">
        <use href="#glint" transform="translate(85 88) scale(1.3)" />
        <use href="#glint" transform="translate(106 64) scale(.62)" />
        <use href="#glint" transform="translate(463 206)" />
      </g>
    </svg>
  );
}
