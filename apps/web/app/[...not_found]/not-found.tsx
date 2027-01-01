import Link from "next/link";

export default function FourOhFour() {
  return (
    <div className="not-found">
      <h1>404 - Sidan hittades inte</h1>
      <p>Sidan har tagits bort, flyttats eller aldrig funnits.</p>
      <Link passHref tabIndex={-1} href={`/`}>
        Till startsidan
      </Link>
    </div>
  );
}
