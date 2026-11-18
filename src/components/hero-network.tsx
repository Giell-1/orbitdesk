/**
 * Node-network accent for the admin dashboard hero. Sits behind the hero
 * content, concentrated on the right half so the greeting copy stays clean.
 * Coordinates are derived from a seeded PRNG for SSR/hydration parity.
 */

const VIEW_W = 1200;
const VIEW_H = 240;

type HeroNode = { x: number; y: number; hub: boolean };
type HeroLink = { x1: number; y1: number; x2: number; y2: number };

function seeded(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function build() {
  const rand = seeded(77213);
  const nodes: HeroNode[] = [];

  for (let row = 0; row < 3; row += 1) {
    for (let col = 0; col < 6; col += 1) {
      if (rand() < 0.22) continue;
      nodes.push({
        x: 540 + (col / 5) * 620 + (rand() - 0.5) * 90,
        y: 36 + (row / 2) * 160 + (rand() - 0.5) * 52,
        hub: false,
      });
    }
  }

  nodes.forEach((node, index) => {
    node.hub = index === 6;
  });

  const links: HeroLink[] = [];
  const seen = new Set<string>();

  nodes.forEach((node, index) => {
    nodes
      .map((other, otherIndex) => ({ other, otherIndex, distance: Math.hypot(other.x - node.x, other.y - node.y) }))
      .filter(entry => entry.otherIndex !== index && entry.distance < 190)
      .sort((a, b) => a.distance - b.distance)
      .slice(0, 2)
      .forEach(({ other, otherIndex }) => {
        const key = index < otherIndex ? `${index}:${otherIndex}` : `${otherIndex}:${index}`;
        if (seen.has(key)) return;
        seen.add(key);
        links.push({ x1: node.x, y1: node.y, x2: other.x, y2: other.y });
      });
  });

  return { nodes, links };
}

const HERO = build();

export default function HeroNetwork() {
  return (
    <svg
      className="od-hero-network"
      viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
    >
      <g className="od-hero-links">
        {HERO.links.map((link, index) => (
          <line
            key={index}
            x1={link.x1}
            y1={link.y1}
            x2={link.x2}
            y2={link.y2}
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </g>
      <g>
        {HERO.nodes.map((node, index) =>
          node.hub ? (
            <g key={index}>
              <circle className="od-hero-hub-ring" cx={node.x} cy={node.y} r={8} />
              <circle className="od-hero-hub-dot" cx={node.x} cy={node.y} r={2.4} />
            </g>
          ) : (
            <circle key={index} className="od-hero-dot" cx={node.x} cy={node.y} r={1.7} />
          ),
        )}
      </g>
    </svg>
  );
}
