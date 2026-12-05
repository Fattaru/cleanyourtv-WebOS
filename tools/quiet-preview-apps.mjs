// Sample app names and fictional icons for the two local previews.
const quietNames = [
  'Apple TV',
  'ARD Mediathek',
  'ZDFmediathek',
  'Plex',
  'Spotify',
  'Twitch',
  'DAZN',
  'Browser',
  'Fotos',
  'Musik',
  'LG Content Store',
  'YouTube',
];
export const quietApps = [
  { id: 'netflix', title: 'Netflix', mark: 'N', size: 146, color: '#f24b56' },
  { id: 'amazon', title: 'Prime Video', mark: 'prime', size: 65, color: '#72cfff' },
  { id: 'org.jellyfin.webos', title: 'Jellyfin', color: '#a399ff' },
  ...quietNames.map((title, i) => ({ id: 'app.' + i, title, hue: (i * 47) % 360 })),
];
export const quietInputs = [
  { hdmiPlugIn: true, label: 'Spielkonsole', port: 1, appId: 'hdmi1' },
  { hdmiPlugIn: true, label: 'Apple TV', port: 2, appId: 'hdmi2' },
  { hdmiPlugIn: false, label: 'HDMI 3', port: 3, appId: 'hdmi3' },
  { hdmiPlugIn: false, label: 'HDMI 4', port: 4, appId: 'hdmi4' },
];

export function quietIcon(app) {
  const initials = app.title
    .split(' ')
    .slice(0, 2)
    .map(word => word.charAt(0).toUpperCase())
    .join('');
  const mark =
    app.id === 'org.jellyfin.webos'
      ? '<path d="M128 43 216 191H40z M128 102l37 63H91z" fill-rule="evenodd" fill="#a399ff"/>'
      : `<text x="128" y="113" dominant-baseline="central" text-anchor="middle" fill="${app.color || '#fff'}" font-family="Arial,sans-serif" font-size="${app.size || 96}" font-weight="700">${app.mark || initials}</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">
    <rect width="256" height="256" fill="${app.color ? '#0d1218' : 'hsl(' + app.hue + ',28%,19%)'}"/>
    ${mark}
  </svg>`;
}
