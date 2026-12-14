#!/bin/bash
# Run once as root on a build instance (Amazon Linux 2023) from inside this folder.
# Then create an AMI from it and use that AMI in the launch template.
set -e
dnf install -y nodejs npm || dnf install -y nodejs
mkdir -p /opt/gamegrid && cp -r . /opt/gamegrid && cd /opt/gamegrid
npm install --omit=dev
cat > /etc/systemd/system/gamegrid.service <<UNIT
[Unit]
Description=GameGrid
After=network.target
[Service]
WorkingDirectory=/opt/gamegrid
EnvironmentFile=-/etc/gamegrid.env
ExecStart=/usr/bin/node server.js
Restart=always
[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload && systemctl enable gamegrid
echo "Done. Test with: node -v && ls /opt/gamegrid"
