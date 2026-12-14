#!/bin/bash
# Paste into the launch template's User data. Replace the three values first.
cat > /etc/gamegrid.env <<ENV
DB_HOST=YOUR-RDS-WRITER-ENDPOINT
DB_USER=admin
DB_PASSWORD=YOUR-DB-PASSWORD
DB_NAME=gamegrid
PORT=3000
ENV
chmod 600 /etc/gamegrid.env
systemctl restart gamegrid
