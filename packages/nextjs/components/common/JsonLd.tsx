// Escape '<' so strings from article front matter cannot terminate the script element.
export function JsonLd({ value }: { value: object }) {
  const script = { __html: JSON.stringify(value).replace(/</g, "\\u003c") };
  return <script type="application/ld+json" dangerouslySetInnerHTML={script} />;
}
