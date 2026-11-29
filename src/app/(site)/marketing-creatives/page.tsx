import type { Metadata } from "next";
import WorkHeader from "../../components/WorkHeader";
import JsonLd from "../../components/JsonLd";
import { getWork } from "../../lib/site";
import { pageMetadata, videosJsonLd } from "../../lib/seo";
import VideoPlayer from "../../components/VideoPlayer";
import { videoTitle } from "../../lib/videos";

const item = getWork("marketing-creatives");

export const metadata: Metadata = pageMetadata({
  path: "/marketing-creatives",
  title: item.title,
  description: item.description,
});

const blackLedgerNote =
  "Everything except the illustrations is mine. The 2D animations were AI-generated in Unity to my specifications. Editing done in After Effects.";

const videos = [
  {
    src: "/media/reels/reels1.mp4",
    poster: "/media/reels/reels1.jpg",
    note: blackLedgerNote,
  },
  {
    src: "/media/reels/reels2.mp4",
    poster: "/media/reels/reels2.jpg",
    note: blackLedgerNote,
  },
  {
    src: "/media/reels/reels3.mp4",
    poster: "/media/reels/reels3.jpg",
    note: "Created the promotional video for my end-to-end playable ad project using After Effects MCP.",
  },
];

const featuredCreative = {
  src: "/media/reels/mobile-marketing.mp4",
  poster: "/media/reels/mobile-marketing-cover.png",
};

const playerFrame =
  "overflow-hidden rounded-2xl border border-line bg-black transition-colors hover:border-line-strong";

export default function MarketingCreativesPage() {
  return (
    <main className="w-full flex-1 pb-24 pt-28 sm:pb-32 sm:pt-36">
      <JsonLd data={videosJsonLd("marketing-creatives")} />

      <section className="mx-auto w-full max-w-6xl scroll-mt-28 px-4 sm:px-8">
        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[1fr_1fr] lg:gap-12">
          <div>
            <WorkHeader slug="marketing-creatives" />
            <h2 className="mb-4 font-display text-3xl font-semibold tracking-[-0.02em] text-ink sm:text-4xl">
              Mobile Game Marketing Creative
            </h2>
            <p className="text-lg leading-relaxed text-mist sm:text-xl">
              I led the marketing creative development and scripting, clearly showcasing game
              mechanics with strong potential to drive player engagement.
            </p>
            <div className="mt-8">
              <h3 className="mb-4 text-base font-semibold uppercase tracking-widest text-mist">
                Tools Used
              </h3>
              <ul className="space-y-3 text-base sm:text-lg">
                <li className="flex items-start gap-3">
                  <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-ink/40" />
                  <span className="text-ink">After Effects</span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-ink/40" />
                  <span className="text-ink">Unity C#</span>
                </li>
              </ul>
            </div>
          </div>

          <div className="flex w-full flex-col items-center lg:items-end">
            <div className={`w-full max-w-[24rem] ${playerFrame}`}>
              <VideoPlayer
                src={featuredCreative.src}
                poster={featuredCreative.poster}
                preload="metadata"
                className="block aspect-[9/16] w-full object-contain"
              />
            </div>
          </div>
        </div>
      </section>

      <hr className="my-20 w-full border-0 border-t border-line-strong sm:my-28" />

      {/* One video per row: note on the left, video on the right */}
      <div className="mx-auto w-full max-w-5xl divide-y divide-line px-4 sm:px-8">
        {videos.map((video) => (
          <div
            key={video.src}
            className="grid items-center gap-6 py-10 first:pt-0 last:pb-0 sm:py-14 md:grid-cols-[minmax(0,1fr)_22rem] md:gap-16"
          >
            <div className="max-w-md">
              {/* Plain text, not a heading, so the page's heading structure stays as it was */}
              <p className="mb-3 font-display text-2xl font-semibold tracking-[-0.02em] text-ink sm:text-3xl">
                {videoTitle(video.src)}
              </p>
              <p className="text-lg leading-relaxed sm:text-xl">{video.note}</p>
            </div>
            <div className={`mx-auto w-full max-w-[22rem] rounded-2xl md:mx-0 ${playerFrame}`}>
              <VideoPlayer
                src={video.src}
                poster={video.poster}
                className="w-full aspect-[9/16] object-contain bg-black"
              />
            </div>
          </div>
        ))}
      </div>
    </main>
  );
}
