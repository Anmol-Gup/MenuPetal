import { Globe, Mail, Phone } from "lucide-react";
import type { Restaurant } from "./data";

function Instagram() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    >
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}
function Facebook() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" fill="currentColor">
      <path d="M14 22v-9h3l.5-3.5H14V7c0-1.2.4-1.7 1.9-1.7H18V2.2L15 2c-3.1 0-5 1.9-5 5v2.5H7V13h3v9Z" />
    </svg>
  );
}
export function MenuContacts({ r }: { r: Restaurant }) {
  const contacts = [
    [Phone, r.phone, r.phone && "tel:" + r.phone],
    [Mail, r.email, r.email && "mailto:" + r.email],
    [Globe, "Website", r.website_url],
    [Instagram, "Instagram", r.instagram_url],
    [Facebook, "Facebook", r.facebook_url],
  ] as const;
  return (
    <div className="flex flex-wrap gap-x-5 justify-center">
      {contacts.map(
        ([Icon, label, url]) =>
          url &&
          label &&
          /^(https:\/\/|tel:|mailto:)/.test(url) && (
            <a
              key={label+url}
              className="inline-flex min-w-0 items-center gap-2 text-sm text-orange-800 font-semibold py-3 hover:underline [&_svg]:shrink-0"
              href={url}
            >
              <Icon aria-hidden />
              <span className="min-w-0">{label}</span>
            </a>
          ),
      )}
    </div>
  );
}
