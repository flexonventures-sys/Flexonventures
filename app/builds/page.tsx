import { PillarPage } from "@/components/pillar-page";

export const metadata = {
  title: "FLEXON Builds · Court Construction",
  description: "Turnkey pickleball and padel court construction, surfaces, lighting, and fencing.",
};

export default function BuildsPage() {
  return (
    <PillarPage
      initial={{
        key: "builds",
        title: "FLEXON Builds",
        line: "Turnkey pickleball & padel court construction, acrylic cushioned surfaces, LED lighting and perimeter fencing.",
        status: "enquire",
        action_label: "Request a Build Quote",
        highlights: [
          "Cushioned multi-layer acrylic & tournament-grade court surfacing",
          "Anti-glare LED sports lighting & perimeter mesh fencing",
          "Rooftop, club, residential & institutional court turnkeys",
        ],
      }}
    />
  );
}
