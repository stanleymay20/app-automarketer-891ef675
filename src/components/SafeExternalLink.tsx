import { forwardRef, type AnchorHTMLAttributes, type ReactNode } from "react";
import { safeExternalUrl } from "@/lib/safeUrl";

type Props = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href" | "target" | "rel"> & {
  /** Untrusted URL from the database, a scraper, an AI response or the user. */
  href: unknown;
  children: ReactNode;
  /**
   * Rendered instead of a link when the URL is unsafe or invalid.
   * Defaults to the children as plain, non-clickable text.
   */
  fallback?: ReactNode;
};

/**
 * External link that only renders an <a> for absolute http(s) URLs and always
 * opens in a new tab without opener or referrer.
 */
export const SafeExternalLink = forwardRef<HTMLAnchorElement, Props>(
  ({ href, children, fallback, className, ...rest }, ref) => {
    const safe = safeExternalUrl(href);
    if (!safe) {
      if (fallback !== undefined) return <>{fallback}</>;
      return (
        <span className={className} data-unsafe-url="" title="Link unavailable: invalid or unsafe URL">
          {children}
        </span>
      );
    }
    return (
      <a ref={ref} href={safe} target="_blank" rel="noopener noreferrer" className={className} {...rest}>
        {children}
      </a>
    );
  },
);
SafeExternalLink.displayName = "SafeExternalLink";
