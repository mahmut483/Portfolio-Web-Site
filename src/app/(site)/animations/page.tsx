import type { Metadata } from "next";
import JsonLd from "../../components/JsonLd";
import VideoPlayer from "../../components/VideoPlayer";
import WorkHeader from "../../components/WorkHeader";
import { pageMetadata, videosJsonLd } from "../../lib/seo";
import { getWork } from "../../lib/site";

const item = getWork("animations");

export const metadata: Metadata = pageMetadata({
  path: "/animations",
  title: item.title,
  description: item.description,
});

const rigVideo = {
  src: "/media/charanim/charanim1.mp4",
  poster: "/media/charanim/charanim1.jpg",
};

const characterAnimations = [
  {
    src: "/media/charanim/charanim2.mp4",
    poster: "/media/charanim/charanim2.jpg",
  },
  {
    src: "/media/charanim/charanim3.mp4",
    poster: "/media/charanim/charanim3.jpg",
  },
];

const playerFrame =
  "overflow-hidden rounded-2xl border border-line bg-black transition-colors hover:border-line-strong";

export default function AnimationsPage() {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-24 pt-28 sm:px-8 sm:pb-32 sm:pt-36">
      <JsonLd data={videosJsonLd("animations")} />
      <section className="grid items-start gap-8 lg:grid-cols-2 lg:gap-12">
        <div>
          <WorkHeader slug="animations" />
          <h2 className="text-center font-display text-2xl font-semibold tracking-tight sm:text-left sm:text-3xl">
            Chest Animation
          </h2>
        </div>
        <div className={playerFrame}>
          <VideoPlayer
            src={item.preview}
            poster={item.poster}
            className="block aspect-[4/5] w-full object-contain"
          />
        </div>
      </section>

      <section id="other-animations" data-section className="mt-16 scroll-mt-28 sm:mt-20">
        <div className="mb-6 max-w-2xl text-center sm:text-left">
          <h2 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">
            2D Character Rigging &amp; Animation
          </h2>
          <p className="mt-3 text-base leading-relaxed text-mist sm:text-lg">
            I rigged and animated the characters in Unity using 2D Animation,
            bone rigging and 2D IK, with help from AI tools during production.
            The illustrations are by other artists.
          </p>
        </div>
        <div className="grid items-start gap-4 md:grid-cols-[1fr_1.2fr]">
          <div className={playerFrame}>
            <VideoPlayer
              src={rigVideo.src}
              poster={rigVideo.poster}
              className="block aspect-[1164/1386] w-full object-contain"
            />
          </div>
          <div className="grid gap-4">
            {characterAnimations.map((video) => (
              <div key={video.src} className={playerFrame}>
                <VideoPlayer
                  src={video.src}
                  poster={video.poster}
                  className="block aspect-video w-full object-contain"
                />
              </div>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}
