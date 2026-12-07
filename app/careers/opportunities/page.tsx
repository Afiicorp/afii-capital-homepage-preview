import type { Metadata } from "next";
import CareersDirectory from "@/components/careers-directory";
import { loadPublishedCareers } from "@/lib/afii-careers-feed";
import "../careers.css";
import "./opportunities.css";

export const metadata: Metadata = {
  title: "Career Opportunities | AFII",
  description: "Find current AFII career opportunities by company, country, city, department and experience.",
  robots: {index: false, follow: true}, // Enable indexing only after approved live roles launch.
};
export const dynamic = "force-dynamic";

export default async function OpportunitiesPage() {
  const feed = await loadPublishedCareers();
  return <CareersDirectory jobs={feed.jobs} configured={feed.configured} unavailable={feed.unavailable}/>;
}
