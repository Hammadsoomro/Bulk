#!/bin/bash
set -e

# Install pnpm globally to bypass Corepack version issues
npm install -g pnpm@9.12.3 --force

# Run pnpm install
pnpm install --no-frozen-lockfile
