import type { NextConfig } from "next";

// Shared hosts (e.g. CloudLinux NPROC limits) count every thread. Next defaults to
// os.cpus()-1 build workers, which reports the whole server's cores. Set
// NEXT_BUILD_CPUS=1 to build inside a small process/thread quota.
const buildCpus = Number(process.env.NEXT_BUILD_CPUS) || undefined;

const nextConfig: NextConfig = {
  experimental: buildCpus
    ? { cpus: buildCpus, webpackBuildWorker: false, parallelServerBuildTraces: false, parallelServerCompiles: false }
    : {},
};

export default nextConfig;
