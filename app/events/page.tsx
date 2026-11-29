import { PillarPage } from "@/components/pillar-page";

export const metadata = {
  title: "FLEXON Events · Corporate & Community Tournaments",
  description: "Corporate leagues, club championships, brand activations and community playdays.",
};

export default function EventsPage() {
  return (
    <PillarPage
      initial={{
        key: "events",
        title: "FLEXON Events",
        line: "Corporate leagues, club championships, brand activations and community playdays powered by live court scoring.",
        status: "enquire",
        action_label: "Plan an Event",
        highlights: [
          "End-to-end tournament operations, draws & certified referees",
          "Live court scoreboards, bracket links & player WhatsApp alerts",
          "Corporate offsites, brand pop-ups & inter-club leagues",
        ],
      }}
    />
  );
}
