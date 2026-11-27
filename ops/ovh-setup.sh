#!/usr/bin/env bash

# ==============================================================================
# CXVRE OVHCLOUD VPS HARDENING & PROVISIONING SCRIPT
# Target OS: Debian 12 / Ubuntu 22.04 LTS (OVHcloud VPS-1, 2 vCore / 4GB RAM)
# ==============================================================================

set -euo pipefail

echo "=========================================================="
echo "STARTING OVHCLOUD VPS HARDENING & PROVISIONING"
echo "=========================================================="

if [ "$EUID" -ne 0 ]; then
  echo "Error: This provisioning script must be run as root."
  exit 1
fi

# 1. Update Base Packages
echo ">>> [1/7] Updating system packages..."
apt-get update -y && apt-get upgrade -y
apt-get install -y curl git rsync sqlite3 fail2ban ufw nginx sudo ca-certificates gnupg build-essential

# 2. Install Node.js 22 LTS & PM2
echo ">>> [2/7] Installing Node.js LTS & PM2..."
if ! command -v node &> /dev/null; then
  mkdir -p /etc/apt/keyrings
  curl -fsSL https://deb.nodesource.com/gpgkey/nodesource-repo.gpg.key | gpg --dearmor -o /etc/apt/keyrings/nodesource.gpg
  NODE_MAJOR=22
  echo "deb [signed-by=/etc/apt/keyrings/nodesource.gpg] https://deb.nodesource.com/node_$NODE_MAJOR.x nodistro main" | tee /etc/apt/sources.list.d/nodesource.list
  apt-get update -y
  apt-get install -y nodejs
fi
npm install -g pm2

# 3. Create Dedicated Non-Root Deployer User
echo ">>> [3/7] Setting up dedicated deployer user (cxvre-deploy)..."
DEPLOY_USER="cxvre-deploy"
if ! id "$DEPLOY_USER" &>/dev/null; then
  useradd -m -s /bin/bash -d "/home/$DEPLOY_USER" "$DEPLOY_USER"
  mkdir -p "/home/$DEPLOY_USER/.ssh"
  chmod 700 "/home/$DEPLOY_USER/.ssh"
  touch "/home/$DEPLOY_USER/.ssh/authorized_keys"
  chmod 600 "/home/$DEPLOY_USER/.ssh/authorized_keys"
  chown -R "$DEPLOY_USER:$DEPLOY_USER" "/home/$DEPLOY_USER/.ssh"
fi

# Scoped sudoers rights for deployer user (safe, non-destructive privileges)
cat << 'EOF' > /etc/sudoers.d/cxvre-deploy
cxvre-deploy ALL=(ALL) NOPASSWD: /usr/bin/systemctl reload nginx
cxvre-deploy ALL=(ALL) NOPASSWD: /usr/bin/systemctl restart nginx
cxvre-deploy ALL=(ALL) NOPASSWD: /usr/sbin/nginx -t
cxvre-deploy ALL=(ALL) NOPASSWD: /usr/bin/pm2 *
EOF
chmod 440 /etc/sudoers.d/cxvre-deploy

# 4. Prepare Application Directory
echo ">>> [4/7] Preparing application directories (/var/www/cxvre)..."
mkdir -p /var/www/cxvre/data
mkdir -p /var/www/cxvre/backups
mkdir -p /var/www/cxvre/logs
chown -R "$DEPLOY_USER:$DEPLOY_USER" /var/www/cxvre
chmod -R 775 /var/www/cxvre

# 5. Restore Cloudflare Real IP in Nginx
echo ">>> [5/7] Configuring Cloudflare Real-IP restoration in Nginx..."
cat << 'EOF' > /etc/nginx/conf.d/cloudflare.conf
# Cloudflare IPv4 CIDR blocks
set_real_ip_from 173.245.48.0/20;
set_real_ip_from 103.21.244.0/22;
set_real_ip_from 103.22.200.0/22;
set_real_ip_from 103.31.4.0/22;
set_real_ip_from 141.101.64.0/18;
set_real_ip_from 108.162.192.0/18;
set_real_ip_from 190.93.240.0/20;
set_real_ip_from 188.114.96.0/20;
set_real_ip_from 197.234.240.0/22;
set_real_ip_from 198.41.128.0/17;
set_real_ip_from 162.158.0.0/15;
set_real_ip_from 104.16.0.0/13;
set_real_ip_from 104.24.0.0/14;
set_real_ip_from 172.64.0.0/13;
set_real_ip_from 131.0.72.0/22;

# Cloudflare IPv6 CIDR blocks
set_real_ip_from 2400:cb00::/32;
set_real_ip_from 2606:4700::/32;
set_real_ip_from 2803:f800::/32;
set_real_ip_from 2405:b500::/32;
set_real_ip_from 2405:8100::/32;
set_real_ip_from 2a06:98c0::/29;
set_real_ip_from 2c0f:f248::/32;

real_ip_header CF-Connecting-IP;
real_ip_recursive on;
EOF

# 6. Configure UFW Firewall Hardening
echo ">>> [6/7] Hardening UFW firewall..."
ufw --force reset
ufw default deny incoming
ufw default allow outgoing

# Allow SSH (Default 22 or custom port)
SSH_PORT="${SSH_PORT:-22}"
ufw allow "$SSH_PORT"/tcp comment "Custom SSH"

# Allow Cloudflare IP blocks on HTTP (80) & HTTPS (443)
curl -s https://www.cloudflare.com/ips-v4 | while read -r ip; do
  [ -n "$ip" ] && ufw allow proto tcp from "$ip" to any port 80,443 comment "Cloudflare IPv4"
done
curl -s https://www.cloudflare.com/ips-v6 | while read -r ip; do
  [ -n "$ip" ] && ufw allow proto tcp from "$ip" to any port 80,443 comment "Cloudflare IPv6"
done

# Enable UFW
echo "y" | ufw enable

# 7. Fail2ban Protection
echo ">>> [7/7] Enabling Fail2ban for SSH..."
systemctl enable fail2ban
systemctl restart fail2ban

echo "=========================================================="
echo "OVHCLOUD VPS PROVISIONING COMPLETE!"
echo "- Deploy User: $DEPLOY_USER"
echo "- App Directory: /var/www/cxvre"
echo "- Cloudflare Real-IP: Configured"
echo "- Firewall: Strict Cloudflare-only ingress on 80/443"
echo "=========================================================="

