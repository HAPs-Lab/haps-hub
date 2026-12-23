/**
 * The HAPs Hub logo, as one drawing used in the header, on the sign-in page and as the
 * browser-tab icon: a solid house with a notch for the door, in one colour.
 */
const SVG =
  "<svg xmlns='http://www.w3.org/2000/svg' viewBox='1.5 1.6 29 29'>" +
  "<path d='M4 14.4a2.6 2.6 0 0 1 1-2l9.4-7.6a2.6 2.6 0 0 1 3.2 0l9.4 7.6a2.6 2.6 0 0 1 1 2V25.4A2.6 2.6 0 0 1 25.4 28H20v-6a4 4 0 0 0-8 0v6H6.6A2.6 2.6 0 0 1 4 25.4Z'" +
  " fill='#12a58d' stroke='#12a58d' stroke-width='3.2' stroke-linejoin='round'/></svg>";

export const LOGO = `data:image/svg+xml,${encodeURIComponent(SVG)}`;
