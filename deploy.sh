#!/bin/bash
set -euo pipefail

cd "$(dirname "$0")"

echo "Pulling latest changes..."
git pull origin master

echo "Installing dependencies..."
npm install

echo "Building..."
npm run build

echo "Restarting API..."
sudo systemctl restart pivaldi-api

echo "Deploy complete."
