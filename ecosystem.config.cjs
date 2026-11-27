/**
 * CXVRE Production PM2 Configuration (OVHcloud VPS Debian/Ubuntu)
 * Tuned for 2-vCore / 4GB RAM VPS-1
 */
module.exports = {
  apps: [
    {
      name: "cxvre",
      script: "./node_modules/next/dist/bin/next",
      args: "start -p 3000",
      instances: 1,
      exec_mode: "fork",
      watch: false,
      max_memory_restart: "1G",
      kill_timeout: 5000,
      wait_ready: true,
      listen_timeout: 10000,
      env: {
        NODE_ENV: "production",
        PORT: 3000,
      },
      error_file: "./logs/pm2-error.log",
      out_file: "./logs/pm2-out.log",
      merge_logs: true,
      time: true,
    },
  ],
};

