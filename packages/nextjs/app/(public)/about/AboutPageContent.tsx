import Image from "next/image";
import Link from "next/link";
import { PortfolioLink } from "~~/components/home/PortfolioLink";

const communities = [
  ["GitHub", "https://github.com/StefanIliev545/kapan"],
  ["Discord", "https://discord.gg/Vjk6NhkxGv"],
  ["Telegram", "https://t.me/+vYCKr2TrOXRiODg0"],
  ["X", "https://x.com/KapanFinance"],
] as const;

export default function AboutPageContent() {
  return (
    <article className="mx-auto w-full max-w-3xl px-6 pb-20 pt-12 sm:pt-20">
      <h1 className="text-4xl font-semibold tracking-tight sm:text-6xl">About Kapan Finance</h1>
      <p className="text-base-content/80 mt-7 max-w-2xl text-lg leading-relaxed">
        Managing a lending position often means checking a rate in one tab, finding your collateral in another and
        piecing together several transactions. Kapan brings those steps into one place.
      </p>
      <p className="text-base-content/80 mt-4 max-w-2xl leading-relaxed">
        Explore public markets, connect a wallet to see your positions, and review the actions available on your
        network. The underlying lending protocols hold the positions. Your wallet authorizes changes.
      </p>
      <div className="mt-7 flex flex-wrap gap-x-6 gap-y-3">
        <Link href="/info" className="text-primary underline underline-offset-4">
          Read the product guide
        </Link>
        <PortfolioLink location="About Page CTA" className="text-primary underline underline-offset-4">
          Open portfolio
        </PortfolioLink>
      </div>
      <section className="border-base-content/15 mt-14 border-t pt-8">
        <h2 className="text-2xl font-semibold tracking-tight">Who builds Kapan?</h2>
        <div className="mt-5 flex items-center gap-5">
          <Image src="/team/me.jpg" width={80} height={80} alt="" className="size-20 rounded-full object-cover" />
          <div>
            <p className="font-semibold">StefanCantCode</p>
            <p className="text-base-content/75 mt-1 text-sm">Founder · Finance and Layer 2 infrastructure</p>
          </div>
        </div>
        <p className="text-base-content/80 mt-6 leading-relaxed">
          Follow development on GitHub or bring a question about a market or integration to the community.
        </p>
        <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-3">
          {communities.map(([name, href]) => (
            <li key={name}>
              <a className="text-primary underline underline-offset-4" href={href}>
                {name}
              </a>
            </li>
          ))}
        </ul>
      </section>
    </article>
  );
}
