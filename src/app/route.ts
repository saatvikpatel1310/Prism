/**
 * Prism lives on a single StudentVUE URL, so its pages are hash routes:
 *   #/            overview
 *   #/course/123  a class
 *   #/focus       what matters most
 *   #/gpa         GPA calculator
 *   #/settings    settings
 */
export type Route =
  | { name: 'overview' }
  | { name: 'course'; id: string }
  | { name: 'focus' }
  | { name: 'gpa' }
  | { name: 'settings' };

export function parseRoute(hash: string): Route {
  const [page, id] = hash.replace(/^#\/?/, '').split('/');
  if (page === 'course' && id) return { name: 'course', id: decodeURIComponent(id) };
  if (page === 'gpa' || page === 'focus' || page === 'settings') return { name: page };
  return { name: 'overview' };
}

export function routeHash(route: Route): string {
  if (route.name === 'course') return `#/course/${encodeURIComponent(route.id)}`;
  return route.name === 'overview' ? '#/' : `#/${route.name}`;
}

export const sameRoute = (a: Route, b: Route): boolean => routeHash(a) === routeHash(b);
