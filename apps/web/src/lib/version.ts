// Injected by the CI build (VITE_BUILD_NUMBER = GitHub run number). "dev" for local builds.
export const BUILD = (import.meta.env.VITE_BUILD_NUMBER as string | undefined) || "dev";
