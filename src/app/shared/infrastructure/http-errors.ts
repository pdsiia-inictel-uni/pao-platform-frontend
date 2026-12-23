import { HttpContext, HttpContextToken } from '@angular/common/http';

/** Codes shown by the component that made the request, not by the interceptor. */
export const HANDLED_BY_THE_COMPONENT: ReadonlySet<number> = new Set([404, 413, 415, 422]);

export const ERRORS_SHOWN_BY_THE_FORM = new HttpContextToken<boolean>(() => false);

/** The page writes the error next to its form: no toast repeats it. */
export function errorsInForm(): HttpContext {
  return new HttpContext().set(ERRORS_SHOWN_BY_THE_FORM, true);
}
