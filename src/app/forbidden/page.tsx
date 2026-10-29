import { ButtonLink } from "@/components/ui";

export default function ForbiddenPage() {
  return (
    <div className="container-page max-w-lg py-20 text-center">
      <h1 className="text-3xl font-semibold">You don&apos;t have access to this page</h1>
      <p className="mt-2 text-muted">Your account doesn&apos;t have permission to view it. If you think this is a mistake, contact support.</p>
      <div className="mt-6 flex justify-center gap-3"><ButtonLink href="/">Go home</ButtonLink><ButtonLink href="/support" variant="secondary">Contact support</ButtonLink></div>
    </div>
  );
}
