/**
 * Source list shared by the media pipeline and the test suite.
 * Paths are relative to ziad-karam-hero/LANDING PAGE VIDEOS/.
 */
/**
 * Every real media file in the source folder must be listed here (or in ALIASES).
 * kind 'master' = 1080p original → re-encoded; kind 'web' = already web-encoded → copied as-is.
 */
export const SOURCES = [
  { slug: 'eram-group-showreel',            file: 'eram group showreel vid final.mp4',         kind: 'master' },
  { slug: 'burghr-new-branch',              file: 'Burghr New branch Vid.mp4',                 kind: 'master' },
  { slug: 'el-santo-reel',                  file: 'EL SANTO REEL.mp4',                         kind: 'master' },
  { slug: 'elevate-reel-branding',          file: 'Elevate Reel 1 branding.mp4',               kind: 'master' },
  { slug: 'eram-media-ep01-brand-identity', file: 'Eram meida ep 01 (brand identity).mp4',     kind: 'master' },
  { slug: 'post-7-pool',                    file: 'POST 7 POOL.mp4',                           kind: 'master' },
  { slug: 'tbm-demand-attention',           file: 'TBM demand attention.mp4',                  kind: 'master' },
  { slug: 'club-01-type-animation',         file: 'club 01 type animation.mp4',                kind: 'master' },
  { slug: 'eram-group-02',                  file: 'eram group vid 02.mp4',                     kind: 'master' },
  { slug: 'eram-media-eid-fitr',            file: 'eram media eid fitr vid.mp4',               kind: 'master' },
  { slug: 'eram-media-ep02-positioning',    file: 'eram media ep 02 positioning vid.mp4',      kind: 'master' },
  { slug: 'eram-soft-01',                   file: 'eram soft video 01.mp4',                    kind: 'master' },
  { slug: 'outrun-deadlines',               file: 'outrun deadlines.mp4',                      kind: 'master' },
  { slug: 'saudi-national-day',             file: 'saudi national day.mp4',                    kind: 'master' },
  { slug: 'tbm-branding-motion',            file: 'tbm branding motion 15s.mp4',               kind: 'master' },
  { slug: 'vip-baloot-tamatem',             file: 'landing page/VIP Baloot Tamatem agency.mp4', kind: 'master' },
  ...[
    'arcan-calendar', 'burghr-cola', 'burghr-food', 'burghr-website', 'club-01',
    'el-santo-tacos-motion', 'elevate-site', 'eramex-cities-routes', 'eramex-eid', 'eramex-vsl',
    'eramgroup-brands', 'erammedia-cube-journey', 'erammedia-egypt-branding', 'marmar-logo',
    'mascot-animation', 'mega-home-logo', 'nafisa', 'summer-is-here', 'tbm-logo', 'tbm-shapes-motion',
  ].map(slug => ({ slug, file: `${slug}/full.mp4`, kind: 'web' })),
];
/** Source files that are intentionally represented by another entry (verified duplicates). */
export const ALIASES = {
  'Logo animation.gif': 'marmar-logo', // frame-identical to marmar-logo/full.mp4 (see AUDIT.md §5)
};
/** Files that are derived assets of a 'web' entry, not separate pieces. */
export const DERIVED = /(^|\/)(preview\.mp4|poster\.jpg)$/;
