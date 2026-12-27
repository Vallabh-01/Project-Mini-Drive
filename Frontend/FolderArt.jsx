// The three sheets echo the file types in the workspace.
export default function FolderArt() {
  return (
    <svg className="art" viewBox="0 0 540 334" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="cover" x1="0" y1="0" x2=".85" y2="1">
          <stop stopColor="#4fb8c6" />
          <stop offset=".55" stopColor="#158da6" />
          <stop offset="1" stopColor="#006c88" />
        </linearGradient>
        <linearGradient id="sheet" x1="0" y1="0" x2=".7" y2="1">
          <stop stopColor="#ffffff" />
          <stop offset="1" stopColor="#e0eff6" />
        </linearGradient>
        <filter id="paper-shadow" x="-40%" y="-40%" width="180%" height="190%">
          <feDropShadow
            dy="10"
            dx="-2"
            stdDeviation="9"
            floodColor="#133c53"
            floodOpacity=".26"
          />
        </filter>
        <path id="glint" d="M0-14Q1-1 13 0 1 1 0 14-1 1-13 0-1-1 0-14Z" />
      </defs>
      <g transform="rotate(-6 270 180)">
        <path
          filter="url(#paper-shadow)"
          d="M124 267 111 103Q110 89 124 89H211L236 112H416Q431 112 429 129L414 267Z"
          fill="#124965"
        />
        <g transform="rotate(-15 229 198)" filter="url(#paper-shadow)">
          <rect
            x="140"
            y="62"
            width="134"
            height="157"
            rx="10"
            fill="url(#sheet)"
          />
          <path
            d="M158 85h42m-42 13h75m-75 12h87m-87 12h66m-66 12h86"
            stroke="#91b9c9"
            strokeWidth="5"
            strokeLinecap="round"
          />
          <path
            d="M158 85h42"
            stroke="#124965"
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
            fill="#ffbe72"
          />
          <circle cx="353" cy="121" r="43" fill="#19364b" />
          {[35, 29, 23].map((r) => (
            <circle key={r} cx="353" cy="121" r={r} stroke="#49647b" />
          ))}
          <circle cx="353" cy="121" r="15" fill="#ffcf92" />
          <circle cx="353" cy="121" r="3" fill="#19364b" />
        </g>
        <g transform="rotate(7 264 155)" filter="url(#paper-shadow)">
          <rect
            x="197"
            y="27"
            width="145"
            height="166"
            rx="10"
            fill="url(#sheet)"
          />
          <rect x="207" y="37" width="125" height="121" rx="4" fill="#d2eef4" />
          <path
            d="M224 56h56"
            stroke="#124965"
            strokeWidth="6"
            strokeLinecap="round"
          />
          <g fill="#228aa1">
            <rect x="221" y="98" width="17" height="31" rx="3" />
            <rect x="247" y="78" width="17" height="51" rx="3" />
            <rect x="273" y="88" width="17" height="41" rx="3" fill="#48b7bd" />
            <rect x="299" y="64" width="17" height="65" rx="3" fill="#006c88" />
          </g>
        </g>
        <path
          filter="url(#paper-shadow)"
          d="M103 147Q101 132 116 132H227Q236 132 243 140L258 154H420Q437 154 434 172L416 276Q414 291 398 291H141Q125 291 123 275Z"
          fill="url(#cover)"
          stroke="#8cdae5"
          strokeWidth="1.4"
        />
        <path
          d="M240 231h50a14 14 0 0 0 0-28 23 23 0 0 0-44-3 16 16 0 0 0-6 31Z"
          stroke="#f5fcff"
          strokeWidth="5"
          strokeLinejoin="round"
        />
      </g>
      <g fill="#48b7bd">
        <use href="#glint" transform="translate(85 88) scale(1.3)" />
        <use href="#glint" transform="translate(106 64) scale(.62)" />
        <use href="#glint" transform="translate(463 206)" />
      </g>
    </svg>
  );
}
