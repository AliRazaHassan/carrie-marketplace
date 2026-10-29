import { ButtonLink } from "@/components/ui";

export default function NotFound() {
  return (
    <div className="container-page max-w-lg py-20 text-center">
      <h1 className="text-3xl font-semibold">Page not found</h1>
      <p className="mt-2 text-muted">The page you&apos;re looking for doesn&apos;t exist or is no longer available.</p>
      <div className="mt-6 flex justify-center gap-3"><ButtonLink href="/products">Browse products</ButtonLink><ButtonLink href="/" variant="secondary">Home</ButtonLink></div>
    </div>
  );
}
