import { PillarPage } from "@/components/pillar-page";

export const metadata = {
  title: "FLEXON Venues · Partner Clubs & Courts",
  description: "Court booking, coaching academies and partner club network.",
};

export default function VenuesPage() {
  return (
    <PillarPage
      initial={{
        key: "venues",
        title: "FLEXON Venues",
        line: "Court booking, coaching academies and partner club network.",
        status: "coming_soon",
        action_label: "Coming soon",
        highlights: [
          "Pay-and-play court reservations across partner clubs",
          "Certified coaching clinics & DUPR rating nights",
          "Unified membership pass across FLEXON partner venues",
        ],
      }}
    />
  );
}
