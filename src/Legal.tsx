import { Brand, useTitle } from "./shared";
import { policiesUpdated, type policies } from "./site";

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
        <div className="space-y-1">
          <h1>{policy.title}</h1>
          <p className="text-sm">Last updated: {policiesUpdated}</p>
        </div>
        {policy.sections.map(([heading, ...body]) => (
          <section key={heading} className="space-y-3">
            <h2>{heading}</h2>
            {body.map((block, i) =>
              Array.isArray(block) ? (
                <ul key={i} className="list-disc pl-5 space-y-1">
                  {block.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              ) : (
                <p key={i}>{block}</p>
              ),
            )}
          </section>
        ))}
        <nav className="flex gap-6 text-orange-800 underline">
          <a href="/">Back to MenuPetal</a>
          <a href="/#contact">Contact</a>
        </nav>
      </main>
    </div>
  );
}
