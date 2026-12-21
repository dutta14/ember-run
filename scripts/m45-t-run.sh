#!/bin/sh
# M4.5 track T: serve node_modules/.dist-t on :4335 for the duration of the shot runs (PREFIX, SCENES, PERF passed through).
npx vite preview --outDir node_modules/.dist-t --port 4335 --strictPort --bypass-lock >/dev/null 2>&1 &
SRV=$!
for i in 1 2 3 4 5 6 7 8 9 10; do curl -s -o /dev/null http://localhost:4335/ && break; sleep 1; done
DPR=1 node scripts/m45-t-shots.mjs docs/milestones/m4.5/screens/raw http://localhost:4335/ &
A=$!
DPR=2 node scripts/m45-t-shots.mjs docs/milestones/m4.5/screens/raw http://localhost:4335/ &
B=$!
wait $A $B
kill $SRV
