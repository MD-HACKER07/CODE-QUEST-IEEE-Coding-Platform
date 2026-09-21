/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  output: "standalone",
  // Skip ESLint during production build. Next would otherwise prompt to install
  // an ESLint config interactively, which hangs a non-interactive CI/build shell.
  eslint: { ignoreDuringBuilds: true },
};
export default nextConfig;
