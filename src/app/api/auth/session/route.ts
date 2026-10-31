import { api } from "@/lib/http";

export const GET = api(async ({ actor }) => ({ actor }));
