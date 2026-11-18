/** @type {import('next').NextConfig} */
// cpus limitado: en esta máquina (6 GB de RAM) el build con un worker por
// núcleo agota la memoria ("Zone Allocation failed"). 2 workers alcanzan.
const nextConfig = {
  experimental: { cpus: 2 },
};

export default nextConfig;
