import { Brand, useTitle } from "./shared";
import { contact, type policies } from "./site";

export default function Legal({
  policy,
}: {
  policy: (typeof policies)[number];
}) {
  useTitle(policy.title + " • MenuPetal", policy.text);
  return (
    <div className="wrap">
      <header>
        <Brand />
      </header>
      <main className="card max-w-3xl mx-auto my-12 space-y-6">
        <h1>{policy.title}</h1>
        <p>{policy.text}</p>
        {contact.company && <p>{contact.company}</p>}
        <nav className="flex gap-6 text-orange-800 underline">
          <a href="/">Back to MenuPetal</a>
          <a href="/#contact">Contact</a>
        </nav>
      </main>
    </div>
  );
}
