import { z } from 'zod';

/** HTTP(S) URL schema rejecting non-web schemes such as `javascript:` or `file:`. */
export const HttpUrlSchema = z.url({ protocol: /^https?$/ });

/** Trimmed HTTP(S) URL input schema bounded to 2000 characters. */
export const HttpUrlInputSchema = z.string().trim().max(2000).pipe(HttpUrlSchema);
