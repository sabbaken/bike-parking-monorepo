import { readFile } from "node:fs/promises";
import { join } from "node:path";
import Link from "next/link";
import Markdown from "react-markdown";

/** Renders a document from `apps/web/content`. The documents are in English for every language of the site. */
export async function LegalPage({ file }: { file: "privacy.md" | "terms.md" }) {
  const text = await readFile(join(process.cwd(), "content", file), "utf8");
  return <main lang="en" className="frame text-page legal-page">
    <Markdown components={{ a: ({ href = "", children }) => <Link href={href}>{children}</Link> }}>{text}</Markdown>
  </main>;
}
