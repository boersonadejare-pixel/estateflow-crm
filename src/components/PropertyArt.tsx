import { useState } from "react";
import { Property } from "../types";

// Photos in assets/properties (named by property ID) or uploaded in the app are used first;
// otherwise an original illustration, so listings have imagery with no external assets or licences.
const files = import.meta.glob("../assets/properties/*.{jpg,jpeg,png,webp}", { eager: true, query: "?url", import: "default" }) as Record<string, string>;
const bundled = Object.fromEntries(Object.entries(files).map(([path, url]) => [path.split("/").pop()!.split(".")[0], url]));
const skies = [["#9fc4ee", "#e8f2fc"], ["#b9c4e8", "#f7eef2"], ["#f3cf9a", "#fdf3e4"], ["#a9cfdd", "#eef7f8"], ["#14294a", "#5f7bb0"]];

export function PropertyArt({ property: p }: { property: Property }) {
  const photo = bundled[p.id] ?? p.image;
  // A photo that cannot load (offline, or blocked by the host) gives way to the illustration.
  const [failed, setFailed] = useState<string | null>(null);
  if (photo && photo !== failed) return <img className="art" src={photo} alt={p.title} loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(photo)} />;
  const n = /^PR\d+$/.test(p.id) ? Number(p.id.slice(2)) : [...p.id].reduce((a, c) => a + c.charCodeAt(0), 0);
  const [a, b] = skies[n % skies.length];
  const dusk = n % skies.length === 4;
  const glass = dusk ? "#fcd34d" : "#60a5fa";
  const wall = ["#ffffff", "#f1f5f9", "#e7e0d6"][n % 3];
  const id = `sky-${p.id}`;
  const win = (x: number, y: number, w: number, h: number, k: string) => <rect key={k} x={x} y={y} width={w} height={h} rx="1.5" fill={glass} opacity={0.85} />;
  let body;
  if (p.type === "Land") {
    body = (<>
      <path d="M0 140 Q100 105 200 135 T400 125 V220 H0Z" fill="#86a86b" />
      <path d="M0 165 Q140 140 260 170 T400 160 V220 H0Z" fill="#6b8f52" />
      {Array.from({ length: 11 }, (_, i) => <rect key={i} x={40 + i * 32} y={168} width="4" height="24" fill="#f8fafc" />)}
      <rect x="40" y="175" width="324" height="3" fill="#f8fafc" />
    </>);
  } else if (p.type === "Apartment" || p.type === "Penthouse" || p.type === "Commercial") {
    const tall = p.type === "Commercial";
    body = (<>
      <rect x="50" y="90" width="70" height="100" fill="#64748b" opacity=".35" />
      <rect x="290" y="70" width="60" height="120" fill="#64748b" opacity=".35" />
      <rect x="130" y="45" width="140" height="145" fill={tall ? "#163a63" : wall} />
      {p.type === "Penthouse" && <><rect x="155" y="22" width="90" height="24" fill="#0f2a4a" />{win(162, 28, 76, 14, "top")}</>}
      {[0, 1, 2, 3, 4].map((r) => [0, 1, 2, 3].map((c) => win(140 + c * 32, 55 + r * 25, tall ? 28 : 22, tall ? 21 : 15, `${r}-${c}`)))}
      {!tall && [0, 1, 2, 3, 4].map((r) => <rect key={r} x="126" y={72 + r * 25} width="148" height="3" fill="#475569" />)}
    </>);
  } else {
    const units = p.type === "Terrace" ? [50, 150, 250] : [95];
    const w = p.type === "Terrace" ? 98 : 210;
    body = units.map((x, i) => (
      <g key={x}>
        <rect x={x} y={88} width={w} height={102} fill={i % 2 ? "#e2e8f0" : wall} />
        <rect x={x - 3} y={80} width={w + 6} height={10} fill="#1e293b" />
        <rect x={x + w * 0.55} y={66} width={w * 0.45} height={124} fill="#334155" opacity={p.type === "Terrace" ? 0.18 : 1} />
        {win(x + 12, 100, w * 0.34, 30, "a")}{win(x + w * 0.62, 100, w * 0.28, 30, "b")}{win(x + w * 0.62, 145, w * 0.28, 24, "c")}
        <rect x={x + 16} y={148} width={w * 0.2} height={42} fill="#92633f" />
      </g>
    ));
  }
  return (
    <svg className="art" viewBox="0 0 400 220" preserveAspectRatio="xMidYMid slice" role="img" aria-label={`Illustration of ${p.title}`}>
      <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={a} /><stop offset="1" stopColor={b} /></linearGradient></defs>
      <rect width="400" height="220" fill={`url(#${id})`} />
      <circle cx={290 + (n % 4) * 26} cy="34" r="18" fill={dusk ? "#f8fafc" : "#fff"} opacity=".8" />
      {body}
      {p.type !== "Land" && <><rect y="188" width="400" height="32" fill="#cbd5e1" /><rect y="188" width="400" height="5" fill="#4d7c5a" /></>}
      {[30, 370].map((x) => <g key={x}><rect x={x - 2} y={160} width="4" height="34" fill="#6b4f3a" /><circle cx={x} cy={154} r="17" fill="#3f7a55" /></g>)}
    </svg>
  );
}
