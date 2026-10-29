import { api } from "@/lib/http";

export const GET = api(async ({ actor }) => ({
  user: actor ? { id: actor.userId, name: actor.name, email: actor.email, role: actor.role, vendorStatus: actor.vendorStatus } : null,
}));
