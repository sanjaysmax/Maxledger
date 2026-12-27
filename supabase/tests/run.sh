#!/usr/bin/env bash
# Runs the access-rule test on an EMPTY, throwaway Postgres given by PG* variables.
set -euo pipefail
cd "$(dirname "$0")"
run() { psql -v ON_ERROR_STOP=1 -q -o /dev/null "$@"; }
run -f stub.sql
for file in ../migrations/*.sql; do run -f "$file"; done
psql -q -o /dev/null -f access_rules.sql
