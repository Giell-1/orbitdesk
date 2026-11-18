/**
 * Ambient backdrop layer: a sparse network of connected nodes that reads as
 * data/connectivity infrastructure. Coordinates are generated once from a
 * seeded PRNG so server and client markup match exactly.
 *
 * The layer is fixed and painted at z-index -1 inside the isolated app shell,
 * so it sits above the shell background grid but behind all content.
 */

const VIEW_W = 1600;
const VIEW_H = 1000;

type NetNode = { x: number; y: number; hub: boolean };
type NetLink = { x1: number; y1: number; x2: number; y2: number };
type Network = { nodes: NetNode[]; links: NetLink[] };

type NetworkOptions = {
  seed: number;
  cols: number;
  rows: number;
  skip: number;
  maxDistance: number;
  linksPerNode: number;
};

/** mulberry32 — tiny deterministic PRNG. */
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

function buildNetwork({ seed, cols, rows, skip, maxDistance, linksPerNode }: NetworkOptions): Network {
  const rand = seeded(seed);
  const nodes: NetNode[] = [];

  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      if (rand() < skip) continue;
      nodes.push({
        x: ((col + 0.5) / cols) * VIEW_W + (rand() - 0.5) * 110,
        y: ((row + 0.5) / rows) * VIEW_H + (rand() - 0.5) * 86,
        hub: false,
      });
    }
  }

  // A handful of accent hubs, spread out rather than clustered.
  nodes.forEach((node, index) => {
    node.hub = index % 14 === 5;
  });

  const links: NetLink[] = [];
  const seen = new Set<string>();

  nodes.forEach((node, index) => {
    const nearest = nodes
      .map((other, otherIndex) => ({ other, otherIndex, distance: Math.hypot(other.x - node.x, other.y - node.y) }))
      .filter(entry => entry.otherIndex !== index && entry.distance < maxDistance)
      .sort((a, b) => a.distance - b.distance)
      .slice(0, linksPerNode);

    nearest.forEach(({ other, otherIndex }) => {
      const key = index < otherIndex ? `${index}:${otherIndex}` : `${otherIndex}:${index}`;
      if (seen.has(key)) return;
      seen.add(key);
      links.push({ x1: node.x, y1: node.y, x2: other.x, y2: other.y });
    });
  });

  return { nodes, links };
}

const AMBIENT = buildNetwork({
  seed: 20261118,
  cols: 10,
  rows: 7,
  skip: 0.2,
  maxDistance: 270,
  linksPerNode: 2,
});

/** Denser triangulated mesh used as the administrator dashboard backdrop. */
const MESH = buildNetwork({
  seed: 20261120,
  cols: 13,
  rows: 9,
  skip: 0.12,
  maxDistance: 265,
  linksPerNode: 3,
});

type AmbientNetworkProps = {
  variant?: "ambient" | "mesh";
  className?: string;
};

export default function AmbientNetwork({ variant = "ambient", className }: AmbientNetworkProps) {
  const network = variant === "mesh" ? MESH : AMBIENT;
  const classes = [
    "od-ambient-network",
    variant === "mesh" ? "od-mesh-network" : "",
    className ?? "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <svg
      className={classes}
      viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
    >
      <g className="od-net-links">
        {network.links.map((link, index) => (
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
      <g className="od-net-nodes">
        {network.nodes.map((node, index) =>
          node.hub ? (
            <g key={index} className="od-net-hub" style={{ animationDelay: `${(index % 5) * 2.2}s` }}>
              <circle className="od-net-hub-ring" cx={node.x} cy={node.y} r={9} />
              <circle className="od-net-hub-dot" cx={node.x} cy={node.y} r={2.6} />
            </g>
          ) : (
            <circle key={index} className="od-net-dot" cx={node.x} cy={node.y} r={1.7} />
          ),
        )}
      </g>
    </svg>
  );
}
