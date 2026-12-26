// Hand-drawn SVG illustrations — no image files, no dependency, nothing to load.
//
//   <Illustration name="cost" />   one spot scene per feature (240 × 150)
//   <BridgeScene />                the wide landing-page panorama
//
// All of them are decorative, so they are hidden from screen readers. Motion
// uses .art-float / .art-drift, which prefers-reduced-motion switches off.
import { useId } from "react";

const C = {
  ink: "#312e81",
  deep: "#4338ca",
  brand: "#6366f1",
  soft: "#a5b4fc",
  pale: "#e0e7ff",
  white: "#ffffff",
  line: "#c7d2fe",
  sky: "#38bdf8",
  skyPale: "#bae6fd",
  green: "#10b981",
  greenPale: "#a7f3d0",
  amber: "#f59e0b",
  amberPale: "#fde68a",
  coral: "#fb7185",
  skin: "#c98d63",
  skinDark: "#a86f48",
  hair: "#1e1b4b",
};

/* ----------------------------------------------------------- small parts */

function Blob({ fill = C.pale }) {
  return <path d="M34 78C28 40 66 14 112 18s96 4 104 48-26 72-84 74S40 118 34 78Z" fill={fill} opacity=".75" />;
}

function Ground() {
  return <ellipse cx="120" cy="136" rx="92" ry="6" fill={C.soft} opacity=".35" />;
}

function Cloud({ x, y, s = 1, fill = C.white, className }) {
  return (
    <g className={className}>
      <path transform={`translate(${x} ${y}) scale(${s})`} fill={fill}
        d="M8 20a8 8 0 0 1 1-16 11 11 0 0 1 20-1 9 9 0 0 1 9 17Z" />
    </g>
  );
}

function Pin({ x, y, s = 1, fill = C.coral }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M0 0C-9-11-12-16-12-22a12 12 0 0 1 24 0c0 6-3 11-12 22Z" fill={fill} />
      <circle cy="-22" r="4.6" fill={C.white} />
    </g>
  );
}

function Coin({ x, y, r = 13, sign = "৳", fill = C.amber }) {
  return (
    <g>
      <circle cx={x} cy={y} r={r} fill={fill} />
      <circle cx={x} cy={y} r={r - 3} fill="none" stroke={C.white} strokeOpacity=".65" strokeWidth="1.4" />
      <text x={x} y={y + r * 0.38} textAnchor="middle" fontSize={r * 1.1} fontWeight="700" fill={C.white}>{sign}</text>
    </g>
  );
}

function Plane({ x, y, s = 1, r = 0, fill = C.brand }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`} fill={fill}>
      <path d="M-22-3h30c8 0 14 2 14 4s-6 4-14 4h-30l-8-12h6Z" />
      <path d="M-4 3h10l-12 14h-6ZM-2-3h8l-9-10h-5Z" opacity=".75" />
    </g>
  );
}

// Head and shoulders, for the people-centred features.
function Person({ x, y, s = 1, top = C.brand, skin = C.skin, long = false }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      {long && <path d="M-15-34c0-24 30-24 30 0v22h-30Z" fill={C.hair} />}
      <path d="M-24 22c0-22 10-28 24-28s24 6 24 28Z" fill={top} />
      <rect x="-5" y="-14" width="10" height="13" rx="5" fill={C.skinDark} />
      <circle cy="-24" r="12" fill={skin} />
      <path d="M-12.500-25c0-17 25-17 25 0-5-1-8-4-10-7-3 4-9 7-15 7Z" fill={C.hair} />
    </g>
  );
}

function Tick({ x, y, r = 8, fill = C.green }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r={r} fill={fill} />
      <path d={`M${-r * 0.42} 0l${r * 0.3} ${r * 0.34} ${r * 0.56}-${r * 0.66}`} fill="none" stroke={C.white}
        strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </g>
  );
}

function GradCap({ x, y, s = 1 }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M-20 4v14c0 9 40 9 40 0V4Z" fill={C.deep} />
      <path d="M0-14 40 2 0 18-40 2Z" fill={C.ink} />
      <path d="M0 2l30 5v18" fill="none" stroke={C.amber} strokeWidth="2.600" strokeLinecap="round" />
      <circle cx="30" cy="27" r="4" fill={C.amber} />
    </g>
  );
}

/* ---------------------------------------------------------- spot scenes */

const SCENES = {
  dashboard: (
    <>
      <Blob />
      <Ground />
      <path d="M30 134 92 58l34 40 22-26 60 62Z" fill={C.soft} />
      <path d="M92 58l17 20-10 6-9-6-10 7-4-7Z" fill={C.white} />
      <path d="M96 134c40-8 6-22 34-30s18-14 18-32" fill="none" stroke={C.white} strokeWidth="4" strokeDasharray="7 6" strokeLinecap="round" />
      <path d="M148 73V38" stroke={C.ink} strokeWidth="3" strokeLinecap="round" />
      <path d="M149 38h28l-8 9 8 9h-28Z" fill={C.coral} />
      <circle cx="190" cy="36" r="11" fill={C.amberPale} />
      <Cloud x={42} y={30} className="art-drift" />
      <GradCap x={62} y={112} s={0.55} />
    </>
  ),
  decision: (
    <>
      <Blob />
      <Ground />
      <rect x="54" y="94" width="42" height="40" rx="5" fill={C.soft} />
      <rect x="99" y="72" width="42" height="62" rx="5" fill={C.brand} />
      <rect x="144" y="106" width="42" height="28" rx="5" fill={C.line} />
      <g fill={C.white} fontSize="17" fontWeight="800" textAnchor="middle">
        <text x="75" y="120">2</text><text x="120" y="100">1</text><text x="165" y="126">3</text>
      </g>
      <Pin x={75} y={90} s={0.95} fill={C.sky} />
      <g className="art-float"><Pin x={120} y={67} s={1.25} /></g>
      <Pin x={165} y={102} s={0.85} fill={C.green} />
      <path d="M38 50h16M38 58h10M186 46h18M192 54h12" stroke={C.soft} strokeWidth="3" strokeLinecap="round" />
    </>
  ),
  cost: (
    <>
      <Blob fill={C.amberPale} />
      <Ground />
      <rect x="62" y="66" width="106" height="68" rx="12" fill={C.deep} />
      <path d="M62 82c0-10 6-16 14-18l66-16c8-2 14 3 14 10v10H76Z" fill={C.brand} />
      <rect x="132" y="90" width="44" height="22" rx="11" fill={C.soft} />
      <circle cx="145" cy="101" r="4.500" fill={C.ink} />
      <g className="art-float"><Coin x={92} y={34} r={15} /></g>
      <Coin x={190} y={60} r={13} sign="$" fill={C.green} />
      <path d="M116 30c18-9 42-6 58 10m0 0-1-10m1 10-10-1" fill="none" stroke={C.brand} strokeWidth="2.600" strokeLinecap="round" strokeLinejoin="round" />
      <Coin x={46} y={122} r={11} />
      <path d="M74 122h40" stroke={C.soft} strokeWidth="2" strokeDasharray="4 4" />
    </>
  ),
  eligibility: (
    <>
      <Blob fill={C.greenPale} />
      <Ground />
      <rect x="58" y="26" width="84" height="108" rx="10" fill={C.deep} />
      <rect x="65" y="35" width="70" height="92" rx="5" fill={C.white} />
      <rect x="84" y="20" width="32" height="15" rx="5" fill={C.soft} />
      <g stroke={C.line} strokeWidth="5" strokeLinecap="round"><path d="M92 56h34M92 78h28M92 100h32" /></g>
      <Tick x={79} y={56} /><Tick x={79} y={78} /><Tick x={79} y={100} fill={C.amber} />
      <circle cx="176" cy="96" r="32" fill={C.white} />
      <circle cx="176" cy="96" r="27" fill={C.coral} />
      <circle cx="176" cy="96" r="18" fill={C.white} />
      <circle cx="176" cy="96" r="9" fill={C.coral} />
      <g className="art-float"><path d="m176 96 32-34m-3-9-1 13 13-1 9-10-11 1 1-12Z" fill={C.amber} stroke={C.ink} strokeWidth="2.400" strokeLinejoin="round" /></g>
    </>
  ),
  scholarships: (
    <>
      <Blob fill={C.amberPale} />
      <Ground />
      <rect x="70" y="86" width="100" height="48" rx="7" fill={C.brand} />
      <rect x="62" y="72" width="116" height="20" rx="6" fill={C.deep} />
      <path d="M112 72h16v62h-16Z" fill={C.amber} />
      <g className="art-float"><GradCap x={120} y={42} s={1.05} /></g>
      <Coin x={52} y={54} r={12} /><Coin x={194} y={58} r={11} sign="$" fill={C.green} />
      <g fill={C.coral}><circle cx="70" cy="26" r="3" /><circle cx="180" cy="28" r="3" /></g>
      <g fill={C.sky}><circle cx="40" cy="88" r="3" /><circle cx="204" cy="92" r="3" /></g>
    </>
  ),
  mentors: (
    <>
      <Blob />
      <Ground />
      <Person x={78} y={112} s={1.05} top={C.brand} />
      <Person x={162} y={112} s={1.05} top={C.green} long />
      <path d="M52 24h54a8 8 0 0 1 8 8v18a8 8 0 0 1-8 8H86l-9 10-1-10H52a8 8 0 0 1-8-8V32a8 8 0 0 1 8-8Z" fill={C.white} />
      <path d="M57 36h44M57 46h28" stroke={C.soft} strokeWidth="4" strokeLinecap="round" />
      <g className="art-float">
        <path d="M136 16h52a8 8 0 0 1 8 8v20a8 8 0 0 1-8 8h-22l-8 11-3-11h-19a8 8 0 0 1-8-8V24a8 8 0 0 1 8-8Z" fill={C.deep} />
        <path d="m162 24 3.200 6.400 7 1-5 5 1.200 7-6.400-3.400-6.400 3.400 1.200-7-5-5 7-1Z" fill={C.amberPale} />
      </g>
    </>
  ),
  map: (
    <>
      <Blob fill={C.skyPale} />
      <Ground />
      <circle cx="120" cy="82" r="50" fill={C.brand} />
      <g fill={C.greenPale}>
        <path d="M84 50c12-10 28-8 32 0s-8 12-6 20-14 14-22 6-14-16-4-26Z" />
        <path d="M130 84c10-8 28-4 32 6s-10 28-22 26-20-24-10-32Z" />
        <path d="M134 40c10-2 20 6 24 14s-12 6-18 2-14-14-6-16ZM86 104c8-2 14 4 14 10s-8 6-14 0-6-9 0-10Z" />
      </g>
      <path d="M92 68c14-34 48-36 62-14M92 68c18 30 44 34 54 30" fill="none" stroke={C.white} strokeWidth="2.400" strokeDasharray="5 5" strokeLinecap="round" />
      <Pin x={92} y={68} /><Pin x={156} y={56} fill={C.amber} s={0.9} />
      <g className="art-float"><Pin x={148} y={98} fill={C.green} s={0.9} /></g>
      <Cloud x={24} y={96} s={0.9} className="art-drift" /><Cloud x={184} y={28} s={0.8} />
    </>
  ),
  survival: (
    <>
      <Blob fill={C.greenPale} />
      <Ground />
      <path d="M36 134V88l24-18 24 18v46Z" fill={C.white} />
      <path d="M30 90 60 66l30 24" fill="none" stroke={C.coral} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="53" y="108" width="14" height="26" rx="3" fill={C.deep} />
      <rect x="100" y="86" width="52" height="48" fill={C.soft} />
      <path d="M102 86c0-16 14-22 24-34 10 12 24 18 24 34Z" fill={C.green} />
      <path d="M126 52V42" stroke={C.amber} strokeWidth="2.600" strokeLinecap="round" />
      <path d="M116 134v-20a10 10 0 0 1 20 0v20Z" fill={C.ink} />
      <rect x="156" y="66" width="9" height="68" fill={C.line} /><path d="M154 66c0-8 6-10 6.500-16 .5 6 6.500 8 6.500 16Z" fill={C.green} />
      <rect x="172" y="104" width="46" height="26" rx="6" fill={C.amber} />
      <path d="M178 110h9v8h-9ZM191 110h9v8h-9ZM204 110h9v8h-9Z" fill={C.white} />
      <circle cx="183" cy="131" r="5" fill={C.ink} /><circle cx="207" cy="131" r="5" fill={C.ink} />
      <g className="art-float"><Pin x={195} y={92} s={1.1} /></g>
      <Cloud x={62} y={26} className="art-drift" />
    </>
  ),
  advisor: (
    <>
      <Blob fill={C.skyPale} />
      <Ground />
      <circle cx="70" cy="42" r="16" fill={C.amber} />
      <Cloud x={72} y={38} s={1.15} className="art-drift" />
      <g fill={C.soft}><rect x="44" y="92" width="22" height="42" rx="2" /><rect x="96" y="100" width="20" height="34" rx="2" /></g>
      <path d="M81 134V74m-6 0h12" stroke={C.deep} strokeWidth="5" strokeLinecap="round" /><ellipse cx="81" cy="80" rx="9" ry="5" fill={C.deep} />
      <path d="M81 72V56" stroke={C.deep} strokeWidth="2.400" strokeLinecap="round" />
      <g fill={C.white}><path d="M49 99h4v5h-4ZM57 99h4v5h-4ZM49 110h4v5h-4ZM57 110h4v5h-4ZM101 107h4v5h-4ZM108 107h4v5h-4Z" /></g>
      <g className="art-float">
        <path d="M132 40h66a10 10 0 0 1 10 10v36a10 10 0 0 1-10 10h-38l-14 14v-14h-14a10 10 0 0 1-10-10V50a10 10 0 0 1 10-10Z" fill={C.brand} />
        <path d="M136 56h54M136 68h42M136 80h30" stroke={C.white} strokeWidth="4.500" strokeLinecap="round" opacity=".9" />
      </g>
      <path d="m212 26 3 8 8 3-8 3-3 8-3-8-8-3 8-3Z" fill={C.amber} />
    </>
  ),
  visa: (
    <>
      <Blob />
      <Ground />
      <g transform="rotate(9 160 80)">
        <rect x="118" y="38" width="88" height="46" rx="7" fill={C.white} />
        <path d="M176 38v46" stroke={C.line} strokeWidth="2" strokeDasharray="4 4" />
        <path d="M128 52h34M128 62h22M128 72h28" stroke={C.soft} strokeWidth="4" strokeLinecap="round" />
        <Plane x={191} y={60} s={0.42} r={-40} fill={C.sky} />
      </g>
      <rect x="66" y="34" width="72" height="100" rx="9" fill={C.green} />
      <circle cx="102" cy="74" r="19" fill="none" stroke={C.amberPale} strokeWidth="3" />
      <path d="M83 74h38M102 55c-11 12-11 26 0 38m0-38c11 12 11 26 0 38" fill="none" stroke={C.amberPale} strokeWidth="2" />
      <path d="M84 110h36M90 119h24" stroke={C.amberPale} strokeWidth="4" strokeLinecap="round" />
      <g className="art-float">
        <circle cx="168" cy="112" r="20" fill={C.white} />
        <circle cx="168" cy="112" r="20" fill="none" stroke={C.coral} strokeWidth="3.500" strokeDasharray="6 3" />
        <path d="m159 112 6 7 12-14" fill="none" stroke={C.coral} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </>
  ),
  risk: (
    <>
      <Blob fill={C.greenPale} />
      <Ground />
      <path d="M52 66h56v56a12 12 0 0 1-12 12H64a12 12 0 0 1-12-12Z" fill={C.white} />
      <path d="M52 94h56v28a12 12 0 0 1-12 12H64a12 12 0 0 1-12-12Z" fill={C.amberPale} />
      <rect x="48" y="58" width="64" height="11" rx="5" fill={C.deep} />
      <Coin x={68} y={120} r={10} /><Coin x={90} y={116} r={10} /><Coin x={78} y={102} r={10} />
      <g className="art-float"><Coin x={80} y={38} r={12} /></g>
      <g><rect x="130" y="110" width="18" height="24" rx="4" fill={C.line} /><rect x="154" y="92" width="18" height="42" rx="4" fill={C.soft} /><rect x="178" y="68" width="18" height="66" rx="4" fill={C.brand} /></g>
      <path d="m132 88 24-18 14 6 28-32m0 0-12 1m12-1v12" fill="none" stroke={C.green} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  jobs: (
    <>
      <Blob />
      <Ground />
      <path d="M84 62V52a9 9 0 0 1 9-9h26a9 9 0 0 1 9 9v10" fill="none" stroke={C.ink} strokeWidth="6" />
      <rect x="50" y="60" width="112" height="74" rx="11" fill={C.deep} />
      <path d="M50 88h112" stroke={C.brand} strokeWidth="5" /><rect x="96" y="81" width="20" height="15" rx="4" fill={C.amber} />
      <g className="art-float" >
        <rect x="136" y="26" width="76" height="48" rx="7" fill={C.white} />
        <rect x="136" y="26" width="76" height="12" rx="6" fill={C.coral} />
        <circle cx="152" cy="55" r="8" fill={C.soft} />
        <path d="M168 50h34M168 60h24" stroke={C.line} strokeWidth="4" strokeLinecap="round" />
      </g>
      <Tick x={208} y={76} r={10} />
    </>
  ),
  path: (
    <>
      <Blob fill={C.skyPale} />
      <Ground />
      <path d="M50 130c70 4 108-12 72-30s-28-36 46-44" fill="none" stroke={C.ink} strokeWidth="17" strokeLinecap="round" opacity=".85" />
      <path d="M50 130c70 4 108-12 72-30s-28-36 46-44" fill="none" stroke={C.white} strokeWidth="2.400" strokeDasharray="7 7" />
      <Pin x={74} y={124} s={0.85} fill={C.sky} /><Pin x={132} y={102} s={0.9} fill={C.amber} />
      <path d="M176 58V20" stroke={C.ink} strokeWidth="3.500" strokeLinecap="round" />
      <path className="art-float" d="M178 20h32l-9 10 9 10h-32Z" fill={C.green} />
      <GradCap x={62} y={52} s={0.7} />
      <path d="M186 128v-14m-10 14v-9m20 9v-9" stroke={C.green} strokeWidth="5" strokeLinecap="round" />
    </>
  ),
  compatibility: (
    <>
      <Blob />
      <Ground />
      <rect x="44" y="34" width="106" height="98" rx="11" fill={C.white} />
      <g strokeWidth="6" strokeLinecap="round">
        <path d="M58 58h78M58 83h78M58 108h78" stroke={C.pale} />
        <path d="M58 58h54" stroke={C.brand} /><path d="M58 83h28" stroke={C.sky} /><path d="M58 108h64" stroke={C.green} />
      </g>
      <g fill={C.white} strokeWidth="4"><circle cx="112" cy="58" r="8" stroke={C.brand} /><circle cx="86" cy="83" r="8" stroke={C.sky} /><circle cx="122" cy="108" r="8" stroke={C.green} /></g>
      <g className="art-float"><path d="M180 104c-26-18-32-30-26-42 6-11 20-10 26 1 6-11 20-12 26-1 6 12 0 24-26 42Z" fill={C.coral} /><path d="m169 75 8 9 15-17" fill="none" stroke={C.white} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" /></g>
    </>
  ),
  email: (
    <>
      <Blob />
      <Ground />
      <path d="M52 74 108 34l56 40v60H52Z" fill={C.deep} />
      <rect x="64" y="44" width="88" height="70" rx="5" fill={C.white} />
      <path d="M76 58h40M76 69h62M76 80h52" stroke={C.line} strokeWidth="4.500" strokeLinecap="round" />
      <path d="m52 76 56 34 56-34v52a6 6 0 0 1-6 6H58a6 6 0 0 1-6-6Z" fill={C.brand} />
      <path d="M150 78c16 6 30-2 34-18" fill="none" stroke={C.soft} strokeWidth="2.600" strokeDasharray="5 5" strokeLinecap="round" />
      <g className="art-float"><path d="m214 22-50 20 17 7 5 17Z" fill={C.sky} /><path d="m214 22-33 27 5 17Z" fill={C.ink} opacity=".35" /></g>
    </>
  ),
  forum: (
    <>
      <Blob fill={C.skyPale} />
      <Ground />
      <Person x={66} y={116} s={0.82} top={C.coral} long /><Person x={176} y={116} s={0.82} top={C.sky} />
      <Person x={121} y={112} s={1} top={C.brand} skin="#b97b52" />
      <path d="M36 24h50a7 7 0 0 1 7 7v16a7 7 0 0 1-7 7H70l-8 9-1-9H36a7 7 0 0 1-7-7V31a7 7 0 0 1 7-7Z" fill={C.white} />
      <path d="M40 35h42M40 44h26" stroke={C.soft} strokeWidth="4" strokeLinecap="round" />
      <g className="art-float">
        <path d="M148 18h50a7 7 0 0 1 7 7v18a7 7 0 0 1-7 7h-18l-7 10-2-10h-23a7 7 0 0 1-7-7V25a7 7 0 0 1 7-7Z" fill={C.deep} />
        <path d="m158 25 9 10h-5v8h-8v-8h-5Z" fill={C.greenPale} /><path d="M176 31h18M176 39h12" stroke={C.soft} strokeWidth="3.500" strokeLinecap="round" />
      </g>
    </>
  ),
  universities: (
    <>
      <Blob />
      <Ground />
      <path d="M48 70 120 32l72 38Z" fill={C.deep} />
      <rect x="54" y="70" width="132" height="10" fill={C.soft} />
      <g fill={C.white}><rect x="62" y="80" width="13" height="42" /><rect x="86" y="80" width="13" height="42" /><rect x="141" y="80" width="13" height="42" /><rect x="165" y="80" width="13" height="42" /></g>
      <path d="M108 122V98a12 12 0 0 1 24 0v24Z" fill={C.ink} />
      <rect x="48" y="122" width="144" height="12" rx="3" fill={C.soft} />
      <circle cx="120" cy="56" r="7" fill={C.amber} />
      <path d="M120 32V12" stroke={C.ink} strokeWidth="2.600" /><path className="art-float" d="M121 12h22l-6 6 6 6h-22Z" fill={C.coral} />
      <g fill={C.green}><circle cx="34" cy="112" r="12" /><circle cx="207" cy="112" r="12" /></g>
      <path d="M34 134v-16M207 134v-16" stroke={C.ink} strokeWidth="3" />
      <Cloud x={42} y={26} s={0.9} className="art-drift" />
    </>
  ),
  bookings: (
    <>
      <Blob />
      <Ground />
      <rect x="54" y="34" width="108" height="100" rx="11" fill={C.white} />
      <path d="M54 58V45a11 11 0 0 1 11-11h86a11 11 0 0 1 11 11v13Z" fill={C.brand} />
      <path d="M80 26v16M136 26v16" stroke={C.ink} strokeWidth="6" strokeLinecap="round" />
      <g fill={C.pale}>
        {[0, 1, 2, 3].flatMap((c) => [0, 1, 2].map((r) => <rect key={`${c}${r}`} x={65 + c * 23} y={67 + r * 21} width="16" height="14" rx="4" />))}
      </g>
      <rect x="88" y="88" width="16" height="14" rx="4" fill={C.green} />
      <g className="art-float"><circle cx="176" cy="104" r="27" fill={C.deep} /><circle cx="176" cy="104" r="21" fill={C.white} /><path d="M176 91v14l9 6" fill="none" stroke={C.coral} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" /></g>
    </>
  ),
  connections: (
    <>
      <Blob fill={C.greenPale} />
      <Ground />
      <path d="M66 98 120 46l56 52Z" fill="none" stroke={C.brand} strokeWidth="3" strokeDasharray="6 6" />
      {[[120, 48, C.brand, false], [64, 100, C.coral, true], [178, 100, C.sky, false]].map(([x, y, top, long]) => (
        <g key={x}><circle cx={x} cy={y} r="29" fill={C.white} /><Person x={x} y={y + 8} s={0.68} top={top} long={long} /></g>
      ))}
      <g className="art-float"><path d="M121 104c-13-9-16-15-13-21 3-5.500 10-5 13 .5 3-5.500 10-6 13-.5 3 6 0 12-13 21Z" fill={C.coral} /></g>
    </>
  ),
  lost: (
    <>
      <Blob fill={C.skyPale} />
      <path d="M36 116c30-20 56 14 78-8s-22-40-2-50 40 6 58-4" fill="none" stroke={C.soft} strokeWidth="3" strokeDasharray="6 7" strokeLinecap="round" />
      <g className="art-float"><Plane x={184} y={48} s={0.95} r={-16} /></g>
      <Cloud x={46} y={34} s={1.1} className="art-drift" /><Cloud x={150} y={92} s={1.3} />
      <text x="34" y="112" fontSize="30" fontWeight="800" fill={C.coral}>?</text>
    </>
  ),
};

export default function Illustration({ name, className }) {
  if (!SCENES[name]) return null;
  return (
    <svg viewBox="0 0 240 150" className={className} aria-hidden="true" focusable="false">
      {SCENES[name]}
    </svg>
  );
}

/* ---------------------------------------------------------- panorama */

function Palm({ x, y, s = 1 }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M0 0c-3-24-2-44 5-66" fill="none" stroke="#92603a" strokeWidth="5" strokeLinecap="round" />
      <path d="M5-66c-10-14-26-12-32-2 12-4 22-2 32 2Zm0 0c10-14 26-12 32-2-12-4-22-2-32 2Zm0 0c-16-2-26 8-24 20 6-10 14-16 24-20Zm0 0c16-2 26 8 24 20-6-10-14-16-24-20Zm0 0c-2-14 6-22 16-22-4 8-8 14-16 22Z" fill="#059669" />
    </g>
  );
}

function Windows({ x, y, cols, rows, dx = 13, dy = 17, fill = C.amberPale }) {
  return Array.from({ length: cols * rows }, (_, i) => (
    <rect key={i} x={x + (i % cols) * dx} y={y + Math.floor(i / cols) * dy} width="6" height="8" rx="1" fill={fill}
      opacity={(i * 7) % 5 === 0 ? 0.35 : 0.95} />
  ));
}

// Home on the left (river boat, palms, Shaheed Minar), a campus city on the
// right, and the bridge between them: the product's name as a picture.
export function BridgeScene({ className }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  return (
    <svg viewBox="0 0 1200 400" preserveAspectRatio="xMidYMax slice" className={className} aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={`${id}sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#c7d2fe" /><stop offset=".55" stopColor="#fde2d4" /><stop offset="1" stopColor="#fef3c7" />
        </linearGradient>
        <linearGradient id={`${id}water`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7dd3fc" /><stop offset="1" stopColor="#6366f1" />
        </linearGradient>
      </defs>
      <rect width="1200" height="400" fill={`url(#${id}sky)`} />
      <circle cx="600" cy="236" r="74" fill="#fdba74" opacity=".45" /><circle cx="600" cy="236" r="52" fill="#fb923c" opacity=".8" />

      <g opacity=".9">
        <Cloud x={130} y={56} s={2.200} className="art-drift" /><Cloud x={455} y={92} s={1.500} />
        <Cloud x={800} y={52} s={2} className="art-drift" /><Cloud x={1050} y={104} s={1.500} />
      </g>

      {/* flight path */}
      <path d="M250 200C400 40 690 20 850 110" fill="none" stroke={C.white} strokeWidth="3.500" strokeDasharray="10 10" strokeLinecap="round" />
      <g className="art-float"><Plane x={640} y={55} s={1.500} r={6} fill={C.deep} /></g>

      {/* distant hills and water */}
      <path d="M0 304c120-46 230-40 340-8s520 16 620-10 170-24 240 4v110H0Z" fill="#a5b4fc" opacity=".55" />
      <rect y="306" width="1200" height="94" fill={`url(#${id}water)`} />
      <path d="M560 322h80M540 338h120M568 354h64M584 370h32" stroke="#fed7aa" strokeWidth="4" strokeLinecap="round" opacity=".8" />

      {/* bridge */}
      <g stroke={C.ink} fill="none">
        <path d="M330 292C400 285 420 175 452 170c70 92 226 92 296 0 32 5 52 115 122 122" strokeWidth="5" />
        <path d="M480 202v88M510 224v66M540 237v53M570 243v47M600 245v45M630 243v47M660 237v53M690 224v66M720 202v88M424 212v78M398 254v36M776 212v78M802 254v36" strokeWidth="2" opacity=".7" />
      </g>
      <g fill={C.deep}>
        <rect x="446" y="160" width="12" height="176" rx="3" /><rect x="742" y="160" width="12" height="176" rx="3" />
        <rect x="438" y="326" width="28" height="14" rx="3" /><rect x="734" y="326" width="28" height="14" rx="3" />
      </g>
      <rect x="290" y="288" width="620" height="10" rx="3" fill={C.ink} />

      {/* student with backpack and suitcase, walking across */}
      <g transform="translate(585 288)">
        <path d="M-3-20-10 0M3-20 10 0" stroke={C.ink} strokeWidth="6" strokeLinecap="round" />
        <rect x="-17" y="-45" width="12" height="22" rx="5" fill={C.coral} />
        <rect x="-8" y="-48" width="16" height="30" rx="7" fill={C.green} />
        <circle cy="-57" r="8.500" fill={C.skin} /><path d="M-9-57c-1-14 18-14 18-2-6 0-9-2-11-4-1 3-4 5-7 6Z" fill={C.hair} />
        <path d="M-4-40-24-20" stroke={C.green} strokeWidth="5" strokeLinecap="round" />
        <path d="M-25-20v-4" stroke={C.ink} strokeWidth="2.500" />
        <rect x="-35" y="-19" width="19" height="17" rx="3" fill={C.amber} />
      </g>

      {/* home bank */}
      <path d="M0 296c80-14 210-14 330-2l24 22c-80 16-230 24-354 20Z" fill="#34d399" />
      <path d="M0 324c120 6 250-2 340-12l-10 14c-90 16-220 22-330 18Z" fill="#059669" />
      <g>
        <rect x="28" y="222" width="46" height="76" fill="#f9a8b4" /><rect x="78" y="194" width="50" height="104" fill="#fdba74" />
        <Windows x={35} y={232} cols={3} rows={3} fill={C.white} /><Windows x={86} y={206} cols={3} rows={4} fill={C.white} />
      </g>
      <g fill="none" stroke={C.white} strokeWidth="7">
        <path d="M176 294v-52h20v52M202 294v-70l8-16h22l8 16v70M246 294v-52h20v52M221 210v84" />
      </g>
      <circle cx="221" cy="246" r="19" fill="#ef4444" /><rect x="164" y="290" width="114" height="8" rx="2" fill={C.white} />
      <Palm x={146} y={298} s={1.100} /><Palm x={300} y={300} s={0.900} /><Palm x={16} y={302} s={0.900} />
      <g className="art-drift">
        <path d="M216 352c40 14 86 14 128-4-8 20-30 28-62 28s-56-8-66-24Z" fill="#78350f" />
        <path d="M250 352c4-20 48-20 54-1Z" fill={C.amber} /><path d="M284 334V292c24 8 30 26 28 40Z" fill={C.coral} />
      </g>

      {/* campus bank */}
      <path d="M1200 296c-80-14-190-14-306-2l-24 22c80 16 210 24 330 20Z" fill="#34d399" />
      <path d="M1200 324c-120 6-236-2-326-12l10 14c90 16 206 22 316 18Z" fill="#059669" />
      <g fill={C.brand}><rect x="1128" y="180" width="46" height="116" /><rect x="1082" y="214" width="42" height="82" fill={C.soft} /></g>
      <Windows x={1135} y={192} cols={3} rows={5} /><Windows x={1089} y={226} cols={3} rows={3} fill={C.white} />
      <path d="M1056 296V120" stroke={C.ink} strokeWidth="7" /><path d="M1056 120V78" stroke={C.ink} strokeWidth="3" />
      <path d="M1036 150h40l-7 15h-26Z" fill={C.ink} />
      <rect x="930" y="170" width="30" height="126" fill="#fcd9b6" /><path d="M926 170 945 128l19 42Z" fill={C.deep} />
      <circle cx="945" cy="190" r="10" fill={C.white} /><path d="M945 184v6l4 3" stroke={C.ink} strokeWidth="2" fill="none" strokeLinecap="round" />
      <rect x="960" y="232" width="80" height="64" fill="#fde8d0" /><path d="M954 234 1000 206l46 28Z" fill={C.deep} />
      <g fill={C.white}><rect x="968" y="242" width="8" height="46" /><rect x="984" y="242" width="8" height="46" /><rect x="1008" y="242" width="8" height="46" /><rect x="1024" y="242" width="8" height="46" /></g>
      <path d="M994 296v-24a6 6 0 0 1 12 0v24Z" fill={C.ink} />
      <g fill="#059669"><circle cx="908" cy="276" r="15" /><circle cx="1184" cy="276" r="17" /></g>
      <path d="M908 298v-18M1184 298v-18" stroke="#78350f" strokeWidth="4" />
    </svg>
  );
}
