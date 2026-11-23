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

const otherAnimations = [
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

function ToolsUsed({ tools }: { tools: { label: string; value: string }[] }) {
  return (
    <div className="mt-8">
      <h3 className="mb-4 text-base font-semibold uppercase tracking-widest text-mist">Tools Used</h3>
      <ul className="space-y-3 text-base sm:text-lg">
        {tools.map((tool) => (
          <li key={tool.label} className="flex items-start gap-3">
            <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-ink/40" />
            <span>
              <span className="font-medium text-ink">{tool.label}:</span>{" "}
              <span className="text-mist">{tool.value}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function AnimationsPage() {
  return (
    <main className="w-full flex-1 pb-24 pt-28 sm:pb-32 sm:pt-36">
      <JsonLd data={videosJsonLd("animations")} />

      {/* ── Project 1: Chest Animation ── */}
      <section id="chest-animation" data-section className="mx-auto w-full max-w-6xl scroll-mt-28 px-4 sm:px-8">
        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[1fr_1fr] lg:gap-12">
          <div>
            <WorkHeader slug="animations" />
            <h2 className="mb-4 font-display text-3xl font-semibold tracking-[-0.02em] text-ink sm:text-4xl">
              Chest Animation
            </h2>
            <p className="text-lg leading-relaxed text-mist sm:text-xl">
              A chest-opening animation I made in Spine 2D. I used 2.5D techniques to give it a
              stronger sense of depth, then added the VFX, sound effects and camera moves in After
              Effects.
            </p>
            <ToolsUsed
              tools={[
                { label: "Animation", value: "Spine 2D (2.5D techniques)" },
                { label: "VFX, SFX & Camera", value: "After Effects" },
              ]}
            />
          </div>

          <div className="flex w-full flex-col items-center lg:items-end">
            <div className={`w-full max-w-[26rem] ${playerFrame}`}>
              <VideoPlayer
                src={item.preview}
                poster={item.poster}
                className="block aspect-[4/5] w-full object-contain"
              />
            </div>
          </div>
        </div>
      </section>

      {/* ── Full Width Divider ── */}
      <hr className="my-20 w-full border-0 border-t border-line-strong sm:my-28" />

      {/* ── Project 2: 2D Character Rigging & Animation ── */}
      <section id="character-rigging" data-section className="mx-auto w-full max-w-6xl scroll-mt-28 px-4 sm:px-8">
        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[1fr_1fr] lg:gap-12">
          <div>
            <h2 className="mb-4 font-display text-3xl font-semibold tracking-[-0.02em] text-ink sm:text-4xl">
              2D Character Rigging &amp; Animation
            </h2>
            <p className="text-lg leading-relaxed text-mist sm:text-xl">
              Except for the illustrations, all work is mine. Handled character rigging and
              animations in Unity, assisted by AI tools throughout the production process.
            </p>
            <ToolsUsed
              tools={[
                { label: "Animation", value: "Unity 2D Animation" },
                { label: "Rigging", value: "Unity Bone Rigging & 2D IK" },
              ]}
            />
          </div>

          <div className="flex w-full flex-col items-center lg:items-end">
            <div className={`w-full ${playerFrame}`}>
              <VideoPlayer
                src={rigVideo.src}
                poster={rigVideo.poster}
                className="block aspect-[1164/1386] w-full object-contain"
              />
            </div>
          </div>
        </div>

        <div id="other-animations" data-section className="mt-16 scroll-mt-28 sm:mt-20">
          <h3 className="mb-6 text-center font-display text-2xl font-semibold tracking-tight sm:text-left sm:text-3xl">
            Other Animations
          </h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {otherAnimations.map((video) => (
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
