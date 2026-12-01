// Shared details used across every page.
export const site = {
  name: 'Lara Moseley',
  role: 'Conversation designer',
  linkedin: 'https://www.linkedin.com/in/laramoseley/',
};

// Builds a link that works under the GitHub Pages sub-path (/hello-hackday/).
export function url(path = '') {
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  return `${base}/${path.replace(/^\//, '')}`;
}
