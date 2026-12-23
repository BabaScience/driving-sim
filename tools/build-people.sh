#!/bin/sh
# All twelve people, four at a time.
cd "$(dirname "$0")/.." || exit 1
printf '%s\n' "Female_Adult_01 walk_neutral 0" "Female_Adult_03 walk_neutral_01 1" "Female_Adult_05 walk_neutral_02 2" "Female_Adult_08 walk_neutral_03 3" "Female_Adult_11 walk_neutral 4" "Female_Adult_14 walk_neutral_01 5" "Male_Adult_01 walk_neutral 6" "Male_Adult_04 walk_neutral_01 7" "Male_Adult_06 walk_neutral_02 8" "Male_Adult_08 walk_neutral_03 9" "Male_Adult_12 walk_neutral 10" "Male_Adult_16 walk_neutral_01 11" | xargs -P 4 -L 1 blender -b --python tools/build-people.py -- 2>&1 | grep -E "^(ROOT|SIZE|DONE|Trace|  File|[A-Za-z]*Error)"
