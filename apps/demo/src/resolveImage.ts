export async function resolveImage(query: string): Promise<string> {
  await new Promise((resolve) => setTimeout(resolve, 280));
  const label = query.slice(0, 42);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="280" viewBox="0 0 640 280">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#fb923c"/>
        <stop offset="0.55" stop-color="#fdba74"/>
        <stop offset="1" stop-color="#0f766e"/>
      </linearGradient>
    </defs>
    <rect width="640" height="280" fill="url(#g)"/>
    <circle cx="470" cy="92" r="36" fill="#fff7ed"/>
    <path d="M0 190 C 120 150, 220 220, 340 180 S 520 150, 640 190 L 640 280 L 0 280 Z" fill="#134e4a"/>
    <text x="24" y="40" fill="#fff7ed" font-family="sans-serif" font-size="20">${escapeXml(label)}</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function escapeXml(value: string): string {
  return value.replace(/[<>&"]/g, (ch) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" })[ch] ?? ch);
}
