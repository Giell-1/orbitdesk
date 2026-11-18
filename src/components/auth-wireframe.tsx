/**
 * Wireframe-wave accent for the auth showcase panel: a small mesh of
 * horizontal waves with vertical struts and a few nodes, echoing the
 * node-network backdrop used across the dashboard modules.
 *
 * Rendered inside `.auth-showcase`, which isolates it so it paints above
 * the panel background but behind the stage content.
 */

const VIEW_W = 700;
const VIEW_H = 740;

type Wave = { base: number; amp: number; freq: number; phase: number };

const WAVES: Wave[] = [
  { base: 452, amp: 18, freq: 1.15, phase: 0.3 },
  { base: 505, amp: 24, freq: 1.35, phase: 1.7 },
  { base: 560, amp: 20, freq: 1.05, phase: 3.0 },
  { base: 615, amp: 27, freq: 1.45, phase: 4.4 },
];

const COLUMNS = [70, 210, 350, 490, 630];

function yAt(wave: Wave, x: number) {
  return wave.base + Math.sin((x / VIEW_W) * Math.PI * 2 * wave.freq + wave.phase) * wave.amp;
}

function pathFor(wave: Wave) {
  const points: string[] = [];
  for (let x = -20; x <= VIEW_W + 20; x += 20) {
    points.push(`${x} ${yAt(wave, x).toFixed(1)}`);
  }
  return `M${points.join(" L")}`;
}

const WAVE_PATHS = WAVES.map(pathFor);

const STRUTS = WAVES.slice(0, -1).flatMap((wave, index) =>
  COLUMNS.map(x => ({
    x,
    y1: yAt(wave, x),
    y2: yAt(WAVES[index + 1], x),
  })),
);

const NODES = [
  ...COLUMNS.map(x => ({ x, y: yAt(WAVES[0], x), hub: false })),
  ...COLUMNS.map(x => ({ x, y: yAt(WAVES[2], x), hub: false })),
];

NODES[1].hub = true;
NODES[8].hub = true;

export default function AuthWireframe({ className = "" }: { className?: string }) {
  return (
    <svg
      className={`auth-wireframe ${className}`.trim()}
      viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
      focusable="false"
    >
      <g className="auth-wave-mesh">
        {STRUTS.map((strut, index) => (
          <line key={index} x1={strut.x} y1={strut.y1} x2={strut.x} y2={strut.y2} />
        ))}
        {WAVE_PATHS.map((path, index) => (
          <path key={index} d={path} />
        ))}
      </g>
      <g className="auth-wave-nodes">
        {NODES.map((node, index) =>
          node.hub ? (
            <g key={index} className="auth-wave-pulse">
              <circle className="auth-wave-hub" cx={node.x} cy={node.y} r={7} />
              <circle className="auth-wave-hub-dot" cx={node.x} cy={node.y} r={2.2} />
            </g>
          ) : (
            <circle key={index} className="auth-wave-node" cx={node.x} cy={node.y} r={1.8} />
          ),
        )}
      </g>
    </svg>
  );
}
