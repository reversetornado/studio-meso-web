#!/bin/sh
# usage: PGHOST=... PGPORT=... PGUSER=... ./run.sh   (makes a throwaway database)
cd "$(dirname "$0")" && dropdb --if-exists studio_test; createdb studio_test && psql -d studio_test -v ON_ERROR_STOP=1 -q -f permissions.sql
