/** @type {import('next').NextConfig} */
const nextConfig = {
  // It reads its font files from its own folder
  serverExternalPackages: ['pdfkit'],
  // Lets phones and tablets on the same Wi-Fi open the site while developing
  allowedDevOrigins: ['192.168.*.*', '10.*.*.*', '172.*.*.*'],
  async redirects() {
    return [{ source: '/admin', destination: '/admin/dashboard', permanent: false }];
  },
};

export default nextConfig;
