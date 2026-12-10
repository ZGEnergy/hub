#!/bin/sh
set -eu

snapshot_directory="$(mktemp -d)"
trap 'rm -rf "$snapshot_directory"' EXIT

# Upstream's journal and this fork's own journal, each checked from its own config.
for pair in drizzle.config.ts:drizzle drizzle.fork.config.ts:drizzle-fork; do
  config="${pair%%:*}"
  out="${pair#*:}"
  cp -R "$out" "$snapshot_directory/$out"
  ./node_modules/.bin/drizzle-kit check --config "$config"
  ./node_modules/.bin/drizzle-kit generate --config "$config"
  diff -ru "$snapshot_directory/$out" "$out"
done
