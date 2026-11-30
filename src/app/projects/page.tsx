import type { Metadata } from "next";
import { projects } from "@/lib/projects";
import { getContributionHistory } from "@/lib/contributions";
import { PageHeader } from "@/components/page-header";
import { ProjectCard } from "@/components/project-card";
import { ContributionHeatmap } from "@/components/contribution-heatmap";

export const metadata: Metadata = {
  title: "Projects",
  description:
    "Open-source benchmarks and tools by Michał Wojdylak: RAG strategies, LLM inference engines, multi-model GPU serving and AI research tracking.",
};

// Refresh the GitHub contribution history once a day.
export const revalidate = 86400;

export default async function ProjectsPage() {
  const contributions = await getContributionHistory();

  return (
    <div className="mx-auto max-w-4xl px-4 py-16">
      <PageHeader
        title="Projects"
        description="Open-source benchmarks and tools. Each one is reproducible from its repository, and most have a write-up on the blog. The activity graph combines my personal and work GitHub accounts - most of it is in private repositories, so it shows as counts only."
      />
      {contributions && (
        <section className="mt-8" aria-label="GitHub contribution history">
          <ContributionHeatmap
            years={contributions}
            today={new Date().toISOString().slice(0, 10)}
          />
        </section>
      )}

      <section className="mt-12">
        <h2 className="text-xl font-semibold tracking-tight">
          Open-source projects
        </h2>
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          {projects.map((project) => (
            <ProjectCard key={project.title} project={project} />
          ))}
        </div>
      </section>
    </div>
  );
}
