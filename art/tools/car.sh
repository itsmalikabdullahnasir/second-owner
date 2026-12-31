#!/bin/sh
# sh art/tools/car.sh minnow: model, then pack
cd "$(dirname "$0")/../.." && (cd art/cars && python make.py "$1" | tail -3) && node art/tools/pack.mjs "$1" 2>&1 | tail -1
